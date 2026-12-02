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
    .select('category_id, inviter_id, invited_email')
    .eq('id', inviteId)
    .single();
  if (inviteError || !invite) return jsonResponse({ error: 'Kutsua ei löytynyt.' }, 404);
  if (invite.inviter_id !== callerData.user.id) {
    return jsonResponse({ error: 'Kutsu ei kuulu sinulle.' }, 403);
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

  // listUsers() rather than a direct auth.users query - the admin SDK
  // doesn't expose a getUserByEmail, and pagination's default (50/page) is
  // far more than this app will ever have signed-up users.
  const { data: usersPage } = await admin.auth.admin.listUsers();
  const invitedEmailLower = invite.invited_email.toLowerCase();
  const recipientHasAccount = (usersPage?.users ?? []).some(
    (user) => user.email?.toLowerCase() === invitedEmailLower
  );

  const inviterLine = `${escapeHtml(inviterName)} (${escapeHtml(inviterEmail)})`;
  const categoryLabel = escapeHtml(categoryName);

  const subject = recipientHasAccount
    ? `Kutsu luokkaan "${categoryName}"`
    : `Kutsu luokkaan "${categoryName}" - luo ensin tili`;

  const html = recipientHasAccount
    ? `<p>${inviterLine} on kutsunut sinut liittymään luokkaan "${categoryLabel}".</p>
       <p><a href="kuittisovellus:///categories">Klikkaa tästä</a> avataksesi Kuittikamun ja hyväksyäksesi kutsun tai hylätäksesi sen Luokat-välilehdeltä.</p>`
    : `<p>${inviterLine} on kutsunut sinut liittymään luokkaan "${categoryLabel}" Kuittikamu-sovelluksessa.</p>
       <p>Sinulla ei vielä ole tiliä. Jos sovellus on jo asennettuna, <a href="kuittisovellus:///register?email=${encodeURIComponent(invite.invited_email)}">klikkaa tästä</a> luodaksesi tilin osoitteella ${escapeHtml(invite.invited_email)} - kutsu odottaa sinua Luokat-välilehdellä heti kun olet kirjautunut.</p>`;

  const sendResult = await fetch('https://api.resend.com/emails', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${resendApiKey}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      from: 'Kuittikamu <onboarding@resend.dev>',
      to: [invite.invited_email],
      subject,
      html,
    }),
  });

  if (!sendResult.ok) {
    const detail = await sendResult.text();
    return jsonResponse({ error: `Sähköpostin lähetys epäonnistui: ${detail}` }, 502);
  }

  return jsonResponse({ success: true }, 200);
});
