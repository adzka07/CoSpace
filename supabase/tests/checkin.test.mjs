import test from 'node:test';
import assert from 'node:assert/strict';
import { parseCheckinQrPayload } from '../functions/checkin/logic.ts';

const SUPABASE_URL = process.env.SUPABASE_URL || 'http://127.0.0.1:54321';
const ANON_KEY =
  process.env.SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0';
const SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU';

// Seeded bookings:
// eeee1111-... = terkonfirmasi + lunas, milik Owner Jogja (owner.jogja@cospace.test)
// eeee2222-... = menunggu_bayar (belum lunas), milik Owner Bandung (owner.bandung@cospace.test)
const CONFIRMED_JOGJA_BOOKING = 'eeee1111-1111-1111-1111-111111111111';
const UNPAID_BANDUNG_BOOKING = 'eeee2222-2222-2222-2222-222222222222';

async function getRealUserJwt(email) {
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
  assert.ok(otp, `email_otp harus tersedia untuk ${email}`);

  const verifyRes = await fetch(`${SUPABASE_URL}/auth/v1/verify`, {
    method: 'POST',
    headers: { apikey: ANON_KEY, 'Content-Type': 'application/json' },
    body: JSON.stringify({ email, token: otp, type: 'email' }),
  });
  const session = await verifyRes.json();
  assert.ok(session.access_token);
  return session.access_token;
}

test('T-13 Unit: parseCheckinQrPayload', () => {
  const b = parseCheckinQrPayload(`cospace:checkin:v1:${CONFIRMED_JOGJA_BOOKING}`);
  assert.equal(b.kind, 'booking');

  const uuidOnly = parseCheckinQrPayload(CONFIRMED_JOGJA_BOOKING);
  assert.equal(uuidOnly.kind, 'booking');

  const m = parseCheckinQrPayload(
    'cospace:membership:v1:dddd1111-1111-1111-1111-111111111111:33333333-3333-3333-3333-333333333333',
  );
  assert.equal(m.kind, 'membership');

  assert.equal(parseCheckinQrPayload('invalid-qr').kind, 'invalid');
});

test('T-13 Integration: checkin Edge Function', async (t) => {
  const endpoint = `${SUPABASE_URL}/functions/v1/checkin`;
  const ownerJogjaJwt = await getRealUserJwt('owner.jogja@cospace.test');
  const ownerBandungJwt = await getRealUserJwt('owner.bandung@cospace.test');
  const penggunaJwt = await getRealUserJwt('andi.freelancer@cospace.test');

  await t.test('Menolak Pengguna biasa (403 OWNER_ONLY)', async () => {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        apikey: ANON_KEY,
        Authorization: `Bearer ${penggunaJwt}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ qr_payload: CONFIRMED_JOGJA_BOOKING }),
    });
    assert.equal(res.status, 403);
    const body = await res.json();
    assert.equal(body.code, 'OWNER_ONLY');
  });

  await t.test('Menolak QR tidak valid (400 INVALID_QR)', async () => {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        apikey: ANON_KEY,
        Authorization: `Bearer ${ownerJogjaJwt}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({ qr_payload: 'not-a-valid-qr' }),
    });
    assert.equal(res.status, 400);
    const body = await res.json();
    assert.equal(body.code, 'INVALID_QR');
  });

  await t.test('Menolak booking milik Owner lain (403 FORBIDDEN_ROOM)', async () => {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        apikey: ANON_KEY,
        Authorization: `Bearer ${ownerBandungJwt}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        qr_payload: `cospace:checkin:v1:${CONFIRMED_JOGJA_BOOKING}`,
      }),
    });
    assert.equal(res.status, 403);
    const body = await res.json();
    assert.equal(body.code, 'FORBIDDEN_ROOM');
  });

  await t.test('Menolak booking yang belum dibayar (402 PAYMENT_REQUIRED)', async () => {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: {
        apikey: ANON_KEY,
        Authorization: `Bearer ${ownerBandungJwt}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        qr_payload: `cospace:checkin:v1:${UNPAID_BANDUNG_BOOKING}`,
      }),
    });
    assert.equal(res.status, 402);
    const body = await res.json();
    assert.equal(body.code, 'PAYMENT_REQUIRED');
  });

  await t.test('Berhasil check-in booking terkonfirmasi & lunas (200 -> berlangsung)', async () => {
    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          apikey: ANON_KEY,
          Authorization: `Bearer ${ownerJogjaJwt}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          qr_payload: `cospace:checkin:v1:${CONFIRMED_JOGJA_BOOKING}`,
        }),
      });
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.equal(body.status, 'berlangsung');
      assert.equal(body.booking_id, CONFIRMED_JOGJA_BOOKING);
    } finally {
      // Kembalikan status seed agar tes tetap idempotent
      await fetch(`${SUPABASE_URL}/rest/v1/bookings?id=eq.${CONFIRMED_JOGJA_BOOKING}`, {
        method: 'PATCH',
        headers: {
          apikey: SERVICE_ROLE_KEY,
          Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ status: 'terkonfirmasi' }),
      });
    }
  });
});
