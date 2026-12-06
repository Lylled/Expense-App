// Supabase Edge Function: parse-receipt
//
// Sends a receipt photo to Gemini's vision API and returns structured
// store/date/items/total data, plus a suggested category per item when the
// caller provides the user's category list and recent purchase history.
// Replaces on-device OCR + heuristic row reconstruction (src/lib/parse-receipt.ts,
// now removed) for the receipt-scan screen: a vision model reads the whole
// receipt holistically instead of reassembling rows from OCR bounding boxes,
// which was unreliable whenever a row's name and price landed in slightly
// different positions.
//
// Deploy via the Supabase Dashboard (Edge Functions -> Deploy a new
// function, paste this file) or `supabase functions deploy parse-receipt`.
// Requires a GEMINI_API_KEY secret (Edge Functions -> Secrets), from
// https://aistudio.google.com/apikey. SUPABASE_URL and SUPABASE_ANON_KEY are
// provided automatically.
//
// The gateway's "Verify JWT" check alone is not enough here: the public anon
// key shipped in the app is itself a valid JWT, so anyone holding it could
// call this function and spend the project's Gemini quota. The handler
// therefore resolves the caller's own session (auth.getUser) and refuses
// anything that isn't a signed-in user. A per-user daily scan cap
// (receipt_scan_usage, migration 018 - run it before deploying this) then
// bounds what even a signed-in user can spend.

import { createClient } from 'npm:@supabase/supabase-js@2';

const GEMINI_MODEL = Deno.env.get('GEMINI_MODEL') ?? 'gemini-flash-lite-latest';
// Far above a household's real use, low enough to cap a runaway client -
// override with a RECEIPT_DAILY_SCAN_LIMIT secret if needed.
const DAILY_SCAN_LIMIT = Number(Deno.env.get('RECEIPT_DAILY_SCAN_LIMIT') ?? '50');
// How long to wait for Gemini before giving up - a hung request would
// otherwise hold the user on the scanning screen until the platform's own
// limit cuts the function off with no usable error.
const GEMINI_TIMEOUT_MS = 60_000;

// "Today" in Finland, not UTC: the daily cap rolls over at Finnish midnight
// rather than two or three hours later. en-CA formats a date as YYYY-MM-DD.
function todayIsoDate(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Helsinki',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

const BASE_PROMPT = `Olet kuitintunnistusavustaja. Saat kuvan suomalaisesta kauppakuitista. Lue kuva tarkasti ja poimi siitä tiedot alla kuvatun skeeman mukaisesti.

Säännöt:
- "items" sisältää VAIN oikeasti ostetut tuotteet hintoineen, EI seuraavia: ALV-erittelyt, yhteenveto-/summarivit ("YHTEENSÄ", "SUMMA"), maksutapahtuman tiedot (kortti, viite, tapahtumanumero), kanta-asiakastiedot, pyöristysrivit, palautusehdot tai muu kuittiin painettu lisäteksti.
- Jos tuotteen alla on oma rivi, jossa lukee paino ja yksikköhinta (esim. "0,404 KG" ja "11,90 €/KG"), ÄLÄ lisää sitä omaksi riviksi - se kuuluu yllä olevaan tuotteeseen, jonka hinta on jo oikea.
- Jos tuotteen alla on oma rivi "2 KPL" ja "2,99 €/KPL" -tyyliin, sama koskee sitä: älä lisää omaksi riviksi.
- Jos kuitilla on erillinen alennusrivi (esim. "PLUSSAETU" tai muu alennus), vähennä sen summa edellisen tuotteen hinnasta äläkä lisää alennusta omaksi riviksi.
- "date" on muodossa pp.kk.vvvv.
- Jos et pysty lukemaan jotain kohtaa luotettavasti, tee paras arvauksesi äläkä jätä riviä pois - käyttäjä voi korjata virheet käsin jälkeenpäin.
- "suggestedCategoryId" jokaiselle tuotteelle: ehdota sopivin luokka, jos luokkalista annetaan alla. Jätä null jos luokkalistaa ei annettu tai et ole riittävän varma.`;

const RESPONSE_SCHEMA = {
  type: 'OBJECT',
  properties: {
    storeName: { type: 'STRING', nullable: true },
    date: { type: 'STRING', nullable: true },
    items: {
      type: 'ARRAY',
      items: {
        type: 'OBJECT',
        properties: {
          name: { type: 'STRING' },
          price: { type: 'NUMBER' },
          suggestedCategoryId: { type: 'STRING', nullable: true },
        },
        required: ['name', 'price'],
      },
    },
    total: { type: 'NUMBER', nullable: true },
  },
  required: ['items'],
};

type CategoryOption = { id: string; label: string };
type HistoryEntry = { description: string; categoryId: string };

type RequestBody = {
  imageBase64?: string;
  mimeType?: string;
  categories?: CategoryOption[];
  history?: HistoryEntry[];
};

// Bounds on an otherwise-trusted-but-client-supplied request: a signed-in
// user can only hurt their own Gemini quota/bill by sending something
// outside these, but validating still keeps a malformed or huge payload
// from reaching the Gemini API at all (cost/latency, not a security
// boundary - RLS/auth already stop cross-user access everywhere else).
const ALLOWED_MIME_TYPES = ['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif'];
// ~15 MB of decoded image data (base64 is ~4/3 the size of the raw bytes) -
// comfortably above a quality-0.8 JPEG from a phone camera.
const MAX_IMAGE_BASE64_LENGTH = 20_000_000;
const MAX_CATEGORIES = 200;
const MAX_HISTORY_ENTRIES = 150;
const MAX_DESCRIPTION_LENGTH = 200;

function isCategoryOption(value: unknown): value is CategoryOption {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as CategoryOption).id === 'string' &&
    typeof (value as CategoryOption).label === 'string'
  );
}

function isHistoryEntry(value: unknown): value is HistoryEntry {
  return (
    typeof value === 'object' &&
    value !== null &&
    typeof (value as HistoryEntry).description === 'string' &&
    typeof (value as HistoryEntry).categoryId === 'string'
  );
}

/** Validates and clamps the parts of the request body that get forwarded to
 * Gemini (as the image payload or interpolated into the prompt text).
 * Returns an error message, or null if `body` is safe to use as-is. */
function validateRequestBody(body: RequestBody): string | null {
  if (typeof body.imageBase64 !== 'string' || body.imageBase64.length === 0) {
    return 'imageBase64 puuttuu pyynnöstä.';
  }
  if (body.imageBase64.length > MAX_IMAGE_BASE64_LENGTH) {
    return 'Kuva on liian suuri.';
  }
  if (body.mimeType !== undefined && !ALLOWED_MIME_TYPES.includes(body.mimeType)) {
    return 'Kuvatyyppiä ei tueta.';
  }
  if (body.categories !== undefined) {
    if (!Array.isArray(body.categories) || body.categories.length > MAX_CATEGORIES) {
      return 'categories-kenttä on virheellinen.';
    }
    if (!body.categories.every(isCategoryOption)) return 'categories-kenttä on virheellinen.';
  }
  if (body.history !== undefined) {
    if (!Array.isArray(body.history) || body.history.length > MAX_HISTORY_ENTRIES) {
      return 'history-kenttä on virheellinen.';
    }
    if (!body.history.every(isHistoryEntry)) return 'history-kenttä on virheellinen.';
  }
  return null;
}

function buildCategorySection(categories: CategoryOption[]): string {
  if (!categories.length) return '';
  const lines = categories.map((c) => `${c.id}: ${c.label}`).join('\n');
  return `\n\nKäytettävissä olevat luokat (id: nimi). Anna "suggestedCategoryId"-kenttään jokin näistä id-arvoista, tai null:\n${lines}`;
}

function buildHistorySection(history: HistoryEntry[]): string {
  if (!history.length) return '';
  // Truncating each description bounds how much of the prompt a single
  // crafted expense description (the user's own data - entered by
  // themselves elsewhere in the app) can influence.
  const lines = history
    .map((h) => `"${h.description.slice(0, MAX_DESCRIPTION_LENGTH).replace(/"/g, "'")}" -> ${h.categoryId}`)
    .join('\n');
  return `\n\nKäyttäjän aiemmin tallentamia tuote -> luokka-id -pareja (uusimmat ensin). Painota näitä VOIMAKKAASTI luokkien nimiin perustuvan päättelyn sijaan: jos uusi tuote on sama tai hyvin samankaltainen kuin jokin näistä, käytä samaa luokkaa kuin silloin. Käytä luokkien nimiä vain jos sopivaa vastaavuutta ei löydy täältä:\n${lines}`;
}

// Needed only because the web build calls this function straight from the
// browser (supabase.functions.invoke) - a native app isn't subject to CORS
// preflight checks, so this stayed unnoticed until web support was added.
const CORS_HEADERS = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function jsonResponse(body: unknown, status: number) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { 'Content-Type': 'application/json', ...CORS_HEADERS },
  });
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response(null, { status: 204, headers: CORS_HEADERS });
  }

  if (req.method !== 'POST') {
    return new Response('Method not allowed', { status: 405, headers: CORS_HEADERS });
  }

  const authHeader = req.headers.get('Authorization');
  if (!authHeader) return jsonResponse({ error: 'Valtuutus puuttuu.' }, 401);

  const apiKey = Deno.env.get('GEMINI_API_KEY');
  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY');
  if (!apiKey || !supabaseUrl || !supabaseAnonKey) {
    console.error('parse-receipt: GEMINI_API_KEY, SUPABASE_URL or SUPABASE_ANON_KEY missing');
    return jsonResponse({ error: 'Palvelinta ei ole määritetty oikein.' }, 500);
  }

  const userClient = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const { data: userData, error: userError } = await userClient.auth.getUser();
  if (userError || !userData.user) {
    return jsonResponse({ error: 'Kirjautumista ei voitu vahvistaa.' }, 401);
  }

  let body: RequestBody;
  try {
    body = await req.json();
  } catch {
    return jsonResponse({ error: 'Pyynnön JSON-sisältö on virheellinen.' }, 400);
  }

  const validationError = validateRequestBody(body);
  if (validationError) {
    return jsonResponse({ error: validationError }, 400);
  }

  // Counted only once the request is known to be valid, so a malformed one
  // doesn't use up the user's scans. One atomic insert-or-bump (018).
  const { data: scansToday, error: usageError } = await userClient.rpc('increment_receipt_scan_usage', {
    p_day: todayIsoDate(),
  });
  if (usageError) {
    console.error('parse-receipt: increment_receipt_scan_usage failed', usageError);
    return jsonResponse({ error: 'Kuitin lukeminen ei ole juuri nyt käytettävissä.' }, 500);
  }
  if (scansToday > DAILY_SCAN_LIMIT) {
    return jsonResponse(
      { error: 'Olet lukenut tänään jo niin monta kuittia kuin päivässä voi. Yritä huomenna uudelleen.' },
      429
    );
  }

  const prompt =
    BASE_PROMPT +
    buildCategorySection(body.categories ?? []) +
    buildHistorySection(body.history ?? []);

  // The key goes in a header, not the `?key=` query parameter: URLs end up
  // in proxy and platform request logs, headers don't.
  // A network failure or timeout still gets a JSON body with CORS headers -
  // an uncaught throw would reach the web build as an opaque CORS error.
  let geminiResponse: Response;
  try {
    geminiResponse = await fetch(
      `https://generativelanguage.googleapis.com/v1beta/models/${GEMINI_MODEL}:generateContent`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', 'x-goog-api-key': apiKey },
        body: JSON.stringify({
          contents: [
            {
              parts: [
                { text: prompt },
                {
                  inline_data: {
                    mime_type: body.mimeType ?? 'image/jpeg',
                    data: body.imageBase64,
                  },
                },
              ],
            },
          ],
          generationConfig: {
            responseMimeType: 'application/json',
            responseSchema: RESPONSE_SCHEMA,
          },
        }),
        signal: AbortSignal.timeout(GEMINI_TIMEOUT_MS),
      }
    );
  } catch (err) {
    console.error('parse-receipt: Gemini request failed', err);
    return jsonResponse({ error: 'Kuitin lukeminen epäonnistui. Yritä hetken päästä uudelleen.' }, 502);
  }

  if (!geminiResponse.ok) {
    // Logged for the developer, not echoed to the client: Gemini's error
    // body can describe the project's own API configuration.
    console.error('parse-receipt: Gemini error', geminiResponse.status, await geminiResponse.text());
    return jsonResponse({ error: 'Kuitin lukeminen epäonnistui. Yritä hetken päästä uudelleen.' }, 502);
  }

  let text: string | undefined;
  try {
    const geminiResult = await geminiResponse.json();
    text = geminiResult.candidates?.[0]?.content?.parts?.[0]?.text;
  } catch (err) {
    console.error('parse-receipt: Gemini response unreadable', err);
  }
  if (!text) {
    return jsonResponse({ error: 'Gemini ei palauttanut vastausta.' }, 502);
  }

  try {
    const parsed = JSON.parse(text);
    return jsonResponse(parsed, 200);
  } catch {
    return jsonResponse({ error: 'Gemini ei palauttanut kelvollista JSONia.' }, 502);
  }
});
