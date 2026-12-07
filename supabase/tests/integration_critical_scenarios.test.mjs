import test from 'node:test';
import assert from 'node:assert/strict';
import { computeMidtransSignature } from '../functions/midtrans-webhook/logic.ts';

const SUPABASE_URL = process.env.SUPABASE_URL || 'http://127.0.0.1:54321';
const ANON_KEY =
  process.env.SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0';
const SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU';
const TEST_SERVER_KEY = process.env.MIDTRANS_SERVER_KEY || 'SB-Mid-server-test-key-local';

const OWNER_JOGJA_EMAIL = 'owner.jogja@cospace.test';
const PENGGUNA_1_ID = '33333333-3333-3333-3333-333333333333';
const PENGGUNA_2_ID = '44444444-4444-4444-4444-444444444444';
const JOGJA_ROOM_ID = 'aaaa1111-1111-1111-1111-111111111111';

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

async function adminRest(path, { method = 'GET', body, headers = {} } = {}) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1${path}`, {
    method,
    headers: {
      apikey: SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
      'Content-Type': 'application/json',
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  return { status: res.status, data: text ? JSON.parse(text) : null };
}

test('T-19 Skenario Kritis Lintas Platform (Bagian 38)', async (t) => {
  await t.test('Skenario 1 & 2: Race condition booking bersamaan -> hanya 1 berhasil (no_overlap)', async () => {
    const testDate = '2026-12-28';
    await adminRest(`/bookings?room_id=eq.${JOGJA_ROOM_ID}&date=eq.${testDate}`, {
      method: 'DELETE',
    });

    const payloadA = {
      user_id: PENGGUNA_1_ID,
      room_id: JOGJA_ROOM_ID,
      date: testDate,
      start_time: '10:00',
      end_time: '12:00',
      status: 'menunggu_bayar',
      created_by: 'pengguna',
    };
    const payloadB = {
      user_id: PENGGUNA_2_ID,
      room_id: JOGJA_ROOM_ID,
      date: testDate,
      start_time: '11:00',
      end_time: '13:00',
      status: 'menunggu_bayar',
      created_by: 'pengguna',
    };

    const [resA, resB] = await Promise.all([
      adminRest('/bookings', {
        method: 'POST',
        headers: { Prefer: 'return=representation' },
        body: payloadA,
      }),
      adminRest('/bookings', {
        method: 'POST',
        headers: { Prefer: 'return=representation' },
        body: payloadB,
      }),
    ]);

    const statuses = [resA.status, resB.status].sort();
    assert.deepEqual(statuses, [201, 400]);
    const loser = resA.status === 400 ? resA : resB;
    assert.equal(loser.data.code, '23P01');

    const winner = resA.status === 201 ? resA.data[0] : resB.data[0];

    // Pastikan juga slot terisi langsung terlihat di room_booked_slots (kalender real-time)
    const slotRes = await fetch(
      `${SUPABASE_URL}/rest/v1/room_booked_slots?booking_id=eq.${winner.id}`,
      { headers: { apikey: ANON_KEY, Authorization: `Bearer ${ANON_KEY}` } },
    );
    const slotData = await slotRes.json();
    assert.equal(slotData.length, 1);

    await adminRest(`/bookings?id=eq.${winner.id}`, { method: 'DELETE' });
  });

  await t.test('Skenario 3 & 4: Check-in menolak booking belum dibayar, lalu sukses setelah webhook Midtrans', async () => {
    const ownerJwt = await getSessionJwt(OWNER_JOGJA_EMAIL);
    const invoiceNo = `INV-E2E-${Date.now()}`;

    const bRes = await adminRest('/bookings', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: {
        user_id: PENGGUNA_1_ID,
        room_id: JOGJA_ROOM_ID,
        date: '2026-12-29',
        start_time: '09:00',
        end_time: '11:00',
        status: 'menunggu_bayar',
        created_by: 'pengguna',
      },
    });
    const bookingId = bRes.data[0].id;

    const pRes = await adminRest('/payments', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: {
        reference_type: 'booking',
        reference_id: bookingId,
        method: 'qris',
        amount: 50000,
        status: 'pending',
        invoice_no: invoiceNo,
      },
    });
    const paymentId = pRes.data[0].id;

    try {
      // Sebelum bayar -> check-in wajib ditolak 402
      const checkinBefore = await fetch(`${SUPABASE_URL}/functions/v1/checkin`, {
        method: 'POST',
        headers: {
          apikey: ANON_KEY,
          Authorization: `Bearer ${ownerJwt}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ qr_payload: `cospace:checkin:v1:${bookingId}` }),
      });
      assert.equal(checkinBefore.status, 402);

      // Simulasikan webhook Midtrans settlement
      const sig = await computeMidtransSignature(invoiceNo, '200', '50000.00', TEST_SERVER_KEY);
      const webhookRes = await fetch(`${SUPABASE_URL}/functions/v1/midtrans-webhook`, {
        method: 'POST',
        headers: { apikey: ANON_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          order_id: invoiceNo,
          status_code: '200',
          gross_amount: '50000.00',
          signature_key: sig,
          transaction_status: 'settlement',
          payment_type: 'qris',
        }),
      });
      assert.equal(webhookRes.status, 200);

      // Setelah bayar -> check-in berhasil (200 -> berlangsung)
      const checkinAfter = await fetch(`${SUPABASE_URL}/functions/v1/checkin`, {
        method: 'POST',
        headers: {
          apikey: ANON_KEY,
          Authorization: `Bearer ${ownerJwt}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ qr_payload: `cospace:checkin:v1:${bookingId}` }),
      });
      assert.equal(checkinAfter.status, 200);
      const bodyAfter = await checkinAfter.json();
      assert.equal(bodyAfter.status, 'berlangsung');
    } finally {
      await adminRest(`/notifications?message=ilike.*${invoiceNo}*`, { method: 'DELETE' });
      await adminRest(`/payments?id=eq.${paymentId}`, { method: 'DELETE' });
      await adminRest(`/bookings?id=eq.${bookingId}`, { method: 'DELETE' });
    }
  });

  await t.test('Skenario 5 & app-version: Multi-session login & endpoint app-version', async () => {
    const [jwt1, jwt2, verRes] = await Promise.all([
      getSessionJwt('andi.freelancer@cospace.test'),
      getSessionJwt('andi.freelancer@cospace.test'),
      fetch(`${SUPABASE_URL}/functions/v1/app-version`, {
        headers: { apikey: ANON_KEY },
      }),
    ]);
    assert.ok(jwt1 && jwt2);
    assert.equal(verRes.status, 200);
    const ver = await verRes.json();
    assert.equal(ver.min_supported_version, '1.0.0');
  });
});
