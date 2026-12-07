import test from 'node:test';
import assert from 'node:assert/strict';

const SUPABASE_URL = process.env.SUPABASE_URL || 'http://127.0.0.1:54321';
const ANON_KEY =
  process.env.SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0';
const SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU';

const OWNER_JOGJA_ID = '11111111-1111-1111-1111-111111111111';

async function getSessionJwt(email) {
  const linkRes = await fetch(`${SUPABASE_URL}/auth/v1/admin/generate_link`, {
    method: 'POST',
    headers: {
      apikey: SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ type: 'magiclink', email }),
  });
  const linkData = await linkRes.json();
  const otp = linkData.properties?.email_otp ?? linkData.email_otp;
  assert.ok(otp);

  const verifyRes = await fetch(`${SUPABASE_URL}/auth/v1/verify`, {
    method: 'POST',
    headers: { apikey: ANON_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, token: otp, type: 'email' }),
  });
  const session = await verifyRes.json();
  assert.ok(session.access_token);
  return session.access_token;
}

test('T-23 Integration: request-withdrawal Edge Function', async (t) => {
  const endpoint = `${SUPABASE_URL}/functions/v1/request-withdrawal`;
  const ownerJwt = await getSessionJwt('owner.jogja@cospace.test');
  const penggunaJwt = await getSessionJwt('andi.freelancer@cospace.test');

  await t.test('Menolak Pengguna biasa (403 OWNER_ONLY)', async () => {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        apikey: ANON_KEY,
        Authorization: `Bearer ${penggunaJwt}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: 50000,
        bank_name: 'BCA',
        bank_account_number: '123456',
        bank_account_holder: 'Andi',
      }),
    });
    assert.equal(res.status, 403);
  });

  await t.test('Menolak nominal <= 0 (400 INVALID_AMOUNT)', async () => {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        apikey: ANON_KEY,
        Authorization: `Bearer ${ownerJwt}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: 0,
        bank_name: 'BCA',
        bank_account_number: '1234567890',
        bank_account_holder: 'Budi Santoso',
      }),
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.code, 'INVALID_AMOUNT');
  });

  await t.test('Menolak jika saldo tidak mencukupi (400 INSUFFICIENT_BALANCE)', async () => {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        apikey: ANON_KEY,
        Authorization: `Bearer ${ownerJwt}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        amount: 999999999,
        bank_name: 'BCA',
        bank_account_number: '1234567890',
        bank_account_holder: 'Budi Santoso',
      }),
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.code, 'INSUFFICIENT_BALANCE');
  });

  await t.test('Berhasil mengajukan pencairan & mengunci saldo wallet', async () => {
    const walletRes = await fetch(
      `${SUPABASE_URL}/rest/v1/owner_wallets?owner_id=eq.${OWNER_JOGJA_ID}`,
      {
        headers: {
          apikey: SERVICE_ROLE_KEY,
          Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
        },
      },
    );
    const walletRows = await walletRes.json();
    const initialBalance = Number(walletRows[0].balance);
    assert.ok(initialBalance >= 50000);

    let withdrawalId = null;
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          apikey: ANON_KEY,
          Authorization: `Bearer ${ownerJwt}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          amount: 50000,
          bank_name: 'BCA',
          bank_account_number: '1234567890',
          bank_account_holder: 'Budi Santoso',
        }),
      });
      assert.equal(res.status, 200);
      const body = await res.json();
      withdrawalId = body.withdrawal_id;
      assert.equal(body.status, 'diajukan');
      assert.equal(body.remaining_balance, initialBalance - 50000);
    } finally {
      if (withdrawalId) {
        await fetch(
          `${SUPABASE_URL}/rest/v1/withdrawal_requests?id=eq.${withdrawalId}`,
          {
            method: 'DELETE',
            headers: {
              apikey: SERVICE_ROLE_KEY,
              Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
            },
          },
        );
      }
      await fetch(
        `${SUPABASE_URL}/rest/v1/owner_wallets?owner_id=eq.${OWNER_JOGJA_ID}`,
        {
          method: 'PATCH',
          headers: {
            apikey: SERVICE_ROLE_KEY,
            Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
            'Content-Type': 'application/json',
          },
          body: JSON.stringify({ balance: initialBalance }),
        },
      );
    }
  });
});
