import type { SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';

interface ServiceAccountJson {
  project_id?: string;
  client_email?: string;
  private_key?: string;
}

function base64UrlEncode(input: string | Uint8Array): string {
  const bytes = typeof input === 'string' ? new TextEncoder().encode(input) : input;
  let binary = '';
  for (const b of bytes) binary += String.fromCharCode(b);
  return btoa(binary).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function getGoogleAccessToken(sa: ServiceAccountJson): Promise<string | null> {
  if (!sa.client_email || !sa.private_key) return null;

  const now = Math.floor(Date.now() / 1000);
  const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
  const claim = base64UrlEncode(
    JSON.stringify({
      iss: sa.client_email,
      scope: 'https://www.googleapis.com/auth/firebase.messaging',
      aud: 'https://oauth2.googleapis.com/token',
      iat: now,
      exp: now + 3600,
    }),
  );

  const pemBody = sa.private_key
    .replace(/-----BEGIN PRIVATE KEY-----/g, '')
    .replace(/-----END PRIVATE KEY-----/g, '')
    .replace(/\s+/g, '');
  const keyDer = Uint8Array.from(atob(pemBody), (c) => c.charCodeAt(0));

  const cryptoKey = await crypto.subtle.importKey(
    'pkcs8',
    keyDer,
    { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' },
    false,
    ['sign'],
  );

  const signingInput = new TextEncoder().encode(`${header}.${claim}`);
  const signature = await crypto.subtle.sign('RSASSA-PKCS1-v1_5', cryptoKey, signingInput);
  const jwt = `${header}.${claim}.${base64UrlEncode(new Uint8Array(signature))}`;

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion: jwt,
    }),
  });

  if (!tokenRes.ok) return null;
  const tokenData = (await tokenRes.json()) as { access_token?: string };
  return tokenData.access_token ?? null;
}

/**
 * Mengirim push notification FCM ke daftar user jika `FCM_SERVICE_ACCOUNT_JSON` tersedia
 * dan user mengaktifkan `push_notifications_enabled`.
 */
export async function sendPushToUsers(
  adminClient: SupabaseClient,
  items: Array<{ userId: string; title: string; body: string; data?: Record<string, string> }>,
): Promise<void> {
  const rawSa = Deno.env.get('FCM_SERVICE_ACCOUNT_JSON') ?? '';
  if (!rawSa || rawSa.includes('"your-project"')) {
    return;
  }

  let sa: ServiceAccountJson;
  try {
    sa = JSON.parse(rawSa) as ServiceAccountJson;
  } catch {
    return;
  }
  if (!sa.project_id) return;

  const userIds = Array.from(new Set(items.map((i) => i.userId)));
  if (userIds.length === 0) return;

  const { data: profiles } = await adminClient
    .from('profiles')
    .select('id, fcm_token, push_notifications_enabled')
    .in('id', userIds);

  const tokenMap = new Map<string, string>();
  for (const p of profiles ?? []) {
    if (p.push_notifications_enabled && p.fcm_token) {
      tokenMap.set(p.id, p.fcm_token);
    }
  }
  if (tokenMap.size === 0) return;

  const accessToken = await getGoogleAccessToken(sa);
  if (!accessToken) return;

  const fcmUrl = `https://fcm.googleapis.com/v1/projects/${sa.project_id}/messages:send`;
  await Promise.allSettled(
    items.map(async (item) => {
      const fcmToken = tokenMap.get(item.userId);
      if (!fcmToken) return;
      await fetch(fcmUrl, {
        method: 'POST',
        headers: {
          Authorization: `Bearer ${accessToken}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          message: {
            token: fcmToken,
            notification: { title: item.title, body: item.body },
            data: item.data ?? {},
          },
        }),
      });
    }),
  );
}
