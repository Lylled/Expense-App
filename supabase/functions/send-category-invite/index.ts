// Supabase Edge Function: send-category-invite
//
// Sends the actual invite email for a category_invites row the caller just
// created (issue #56) - inviteToCategory() only writes that row; nothing
// else notifies the invited person, who otherwise has to already know to
// open the app and check Luokat. Looks everything up itself from `inviteId`
// (service role, bypassing RLS) rather than trusting a client-supplied
// category/inviter name, and checks whether the invited email belongs to an
// existing account to pick the right wording and deep link.
//
// Deploy via the Supabase Dashboard (Edge Functions -> Deploy a new
// function, paste this file) or `supabase functions deploy
// send-category-invite`. Requires a RESEND_API_KEY secret (Edge Functions ->
// Secrets) from https://resend.com/api-keys; SUPABASE_URL and
// SUPABASE_SERVICE_ROLE_KEY are provided automatically. "Verify JWT" is left
// on (the default), so only a signed-in caller can reach this code.
// Needs migrations 017 (last_emailed_at column, email_has_account()) and 020
// (increment_invite_email_usage()).

import { createClient } from 'npm:@supabase/supabase-js@2';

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

// How soon the same invite may be emailed again. Without this an inviter
// could call the function in a loop and use it to flood any address with
// mail sent in the app's name.
const RESEND_COOLDOWN_MS = 10 * 60 * 1000;
// How many invite emails one user can have sent per day, across all their
// invites - the cooldown above is per invite, so without this an inviter
// could still invite many addresses and have each one emailed (020).
const DAILY_INVITE_EMAIL_LIMIT = Number(Deno.env.get('INVITE_DAILY_EMAIL_LIMIT') ?? '20');

// "Today" in Finland, not UTC, so the daily cap rolls over at Finnish
// midnight. en-CA formats a date as YYYY-MM-DD.
function todayIsoDate(): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Helsinki',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(new Date());
}

function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: CORS_HEADERS });
  if (req.method !== 'POST') return new Response('Method not allowed', { status: 405, headers: CORS_HEADERS });

  const authHeader = req.headers.get('Authorization');
  if (!authHeader) return jsonResponse({ error: 'Valtuutus puuttuu.' }, 401);

  const supabaseUrl = Deno.env.get('SUPABASE_URL');
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY');
  const resendApiKey = Deno.env.get('RESEND_API_KEY');
  if (!supabaseUrl || !serviceRoleKey || !resendApiKey) {
    return jsonResponse({ error: 'Palvelinta ei ole määritetty oikein.' }, 500);
  }

  let inviteId: string | undefined;
  try {
    ({ inviteId } = await req.json());
  } catch {
    return jsonResponse({ error: 'Virheellinen pyyntö.' }, 400);
  }
  if (!inviteId || typeof inviteId !== 'string') {
    return jsonResponse({ error: 'inviteId puuttuu.' }, 400);
  }

  const admin = createClient(supabaseUrl, serviceRoleKey);
  const accessToken = authHeader.replace(/^Bearer /, '');

  const { data: callerData, error: callerError } = await admin.auth.getUser(accessToken);
  if (callerError || !callerData.user) return jsonResponse({ error: 'Virheellinen istunto.' }, 401);

  const { data: invite, error: inviteError } = await admin
    .from('category_invites')
    .select('category_id, inviter_id, invited_email, status, last_emailed_at')
    .eq('id', inviteId)
    .single();
  if (inviteError || !invite) return jsonResponse({ error: 'Kutsua ei löytynyt.' }, 404);
  if (invite.inviter_id !== callerData.user.id) {
    return jsonResponse({ error: 'Kutsu ei kuulu sinulle.' }, 403);
  }
  if (invite.status !== 'pending') {
    return jsonResponse({ error: 'Kutsuun on jo vastattu.' }, 409);
  }
  if (invite.last_emailed_at && Date.now() - Date.parse(invite.last_emailed_at) < RESEND_COOLDOWN_MS) {
    return jsonResponse({ error: 'Kutsu on juuri lähetetty. Odota hetki ennen kuin lähetät sen uudelleen.' }, 429);
  }

  // Counted before sending, so parallel calls can't all slip under the cap.
  const { data: emailsToday, error: usageError } = await admin.rpc('increment_invite_email_usage', {
    p_user_id: callerData.user.id,
    p_day: todayIsoDate(),
  });
  if (usageError) {
    console.error('send-category-invite: increment_invite_email_usage failed', usageError);
    return jsonResponse({ error: 'Kutsun lähetys epäonnistui.' }, 500);
  }
  if (emailsToday > DAILY_INVITE_EMAIL_LIMIT) {
    return jsonResponse(
      { error: 'Olet lähettänyt tänään jo niin monta kutsua kuin päivässä voi. Yritä huomenna uudelleen.' },
      429
    );
  }

  const { data: category } = await admin
    .from('categories')
    .select('name')
    .eq('id', invite.category_id)
    .single();
  const { data: inviterProfile } = await admin
    .from('profiles')
    .select('display_name')
    .eq('id', callerData.user.id)
    .single();

  const categoryName = category?.name ?? 'luokka';
  const inviterName = inviterProfile?.display_name || callerData.user.email || 'Joku';
  const inviterEmail = callerData.user.email ?? '';

  // A service-role-only SQL function (migration 017) rather than
  // admin.listUsers(), whose first page of 50 silently gave the wrong answer
  // for every account beyond it.
  const { data: hasAccount, error: lookupError } = await admin.rpc('email_has_account', {
    p_email: invite.invited_email,
  });
  if (lookupError) {
    console.error('send-category-invite: email_has_account failed', lookupError);
    return jsonResponse({ error: 'Kutsun lähetys epäonnistui.' }, 500);
  }
  const recipientHasAccount = hasAccount === true;

  const inviterLine = `${escapeHtml(inviterName)} (${escapeHtml(inviterEmail)})`;
  const categoryLabel = escapeHtml(categoryName);

  const subject = recipientHasAccount
    ? `Kutsu luokkaan "${categoryName}"`
    : `Kutsu luokkaan "${categoryName}" - luo ensin tili`;

  const html = recipientHasAccount
    ? `<p>${inviterLine} on kutsunut sinut liittymään luokkaan "${categoryLabel}".</p>
       <p><a href="menoluotsi:///categories">Klikkaa tästä</a> avataksesi Menoluotsin ja hyväksyäksesi kutsun tai hylätäksesi sen Luokat-välilehdeltä.</p>`
    : `<p>${inviterLine} on kutsunut sinut liittymään luokkaan "${categoryLabel}" Menoluotsi-sovelluksessa.</p>
       <p>Sinulla ei vielä ole tiliä. Jos sovellus on jo asennettuna, <a href="menoluotsi:///register?email=${encodeURIComponent(invite.invited_email)}">klikkaa tästä</a> luodaksesi tilin osoitteella ${escapeHtml(invite.invited_email)} - kutsu odottaa sinua Luokat-välilehdellä heti kun olet kirjautunut.</p>`;

  const sendResult = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${resendApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: 'Menoluotsi <onboarding@resend.dev>',
      to: [invite.invited_email],
      subject,
      html,
    }),
  });

  if (!sendResult.ok) {
    // Logged, not echoed - Resend's error body describes the account setup.
    console.error('send-category-invite: Resend error', sendResult.status, await sendResult.text());
    return jsonResponse({ error: 'Sähköpostin lähetys epäonnistui.' }, 502);
  }

  const { error: stampError } = await admin
    .from('category_invites')
    .update({ last_emailed_at: new Date().toISOString() })
    .eq('id', inviteId);
  // The mail already went out; a failed stamp only weakens the cooldown.
  if (stampError) console.error('send-category-invite: last_emailed_at update failed', stampError);

  return jsonResponse({ success: true }, 200);
});
