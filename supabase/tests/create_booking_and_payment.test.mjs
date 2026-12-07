import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateBookingAmount,
  generateInvoiceNo,
  validateBookingInput,
} from '../functions/create-booking-and-payment/logic.ts';

const SUPABASE_URL = process.env.SUPABASE_URL || 'http://127.0.0.1:54321';
const ANON_KEY =
  process.env.SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0';
const SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU';

const SEEDED_ROOM_ID = 'aaaa2222-2222-2222-2222-222222222222';

async function createTempUserAndGetJwt() {
  const email = `booking.test.${Date.now()}@cospace.test`;
  const createRes = await fetch(`${SUPABASE_URL}/auth/v1/admin/users`, {
    method: 'POST',
    headers: {
      apikey: SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      email,
      email_confirm: true,
      user_metadata: { full_name: 'Tester Booking', login_type: 'pengguna' },
    }),
  });
  const created = await createRes.json();
  assert.ok(created.id, 'User test harus berhasil dibuat');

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
  assert.ok(otp, 'email_otp harus tersedia dari admin generate_link');

  const verifyRes = await fetch(`${SUPABASE_URL}/auth/v1/verify`, {
    method: 'POST',
    headers: {
      apikey: ANON_KEY,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ email, token: otp, type: 'email' }),
  });
  const session = await verifyRes.json();
  assert.ok(session.access_token, 'access_token harus tersedia setelah verify OTP');
  return { userId: created.id, accessToken: session.access_token };
}

test('T-08 Unit: validateBookingInput, calculateBookingAmount, generateInvoiceNo', () => {
  const fixedNow = new Date('2026-12-06T09:00:00+07:00');

  const valid = validateBookingInput(
    {
      room_id: SEEDED_ROOM_ID,
      date: '2026-12-10',
      start_time: '09:00',
      end_time: '11:00',
      method: 'qris',
    },
    fixedNow,
  );
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.durationHours, 2);
    assert.equal(valid.method, 'qris');
  }

  const invalidRange = validateBookingInput(
    {
      room_id: SEEDED_ROOM_ID,
      date: '2026-12-10',
      start_time: '11:00',
      end_time: '09:00',
    },
    fixedNow,
  );
  assert.equal(invalidRange.ok, false);
  if (!invalidRange.ok) {
    assert.equal(invalidRange.code, 'INVALID_TIME_RANGE');
  }

  const pastTime = validateBookingInput(
    {
      room_id: SEEDED_ROOM_ID,
      date: '2026-12-05',
      start_time: '09:00',
      end_time: '11:00',
    },
    fixedNow,
  );
  assert.equal(pastTime.ok, false);

  assert.equal(calculateBookingAmount(120000, 2), 240000);
  assert.match(generateInvoiceNo('INV', fixedNow), /^INV-20261206-[A-Z0-9]{6}$/);
});

test('T-08 Integration: create-booking-and-payment Edge Function', async (t) => {
  const { userId, accessToken: userJwt } = await createTempUserAndGetJwt();
  const endpoint = `${SUPABASE_URL}/functions/v1/create-booking-and-payment`;

  try {
    await t.test('Menolak request tanpa Authorization header (401)', async () => {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { apikey: ANON_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      });
      assert.equal(res.status, 401);
    });

    await t.test('Menolak rentang waktu tidak valid (400 INVALID_TIME_RANGE)', async () => {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          apikey: ANON_KEY,
          Authorization: `Bearer ${userJwt}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          room_id: SEEDED_ROOM_ID,
          date: '2026-12-10',
          start_time: '14:00',
          end_time: '12:00',
        }),
      });
      assert.equal(res.status, 400);
      const body = await res.json();
      assert.equal(body.code, 'INVALID_TIME_RANGE');
    });

    await t.test('Menolak ruangan yang tidak ada (404 ROOM_NOT_FOUND)', async () => {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          apikey: ANON_KEY,
          Authorization: `Bearer ${userJwt}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          room_id: '00000000-0000-0000-0000-000000000000',
          date: '2026-12-10',
          start_time: '12:00',
          end_time: '14:00',
        }),
      });
      assert.equal(res.status, 404);
      const body = await res.json();
      assert.equal(body.code, 'ROOM_NOT_FOUND');
    });

    await t.test('Menolak slot yang sudah dibooking dengan 409 SLOT_UNAVAILABLE', async () => {
      // Seeded booking berada di aaaa2222-... pada CURRENT_DATE + 1 jam 09:00-11:00
      const tomorrow = new Date(Date.now() + 24 * 60 * 60 * 1000)
        .toISOString()
        .slice(0, 10);

      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          apikey: ANON_KEY,
          Authorization: `Bearer ${userJwt}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          room_id: SEEDED_ROOM_ID,
          date: tomorrow,
          start_time: '10:00',
          end_time: '12:00',
        }),
      });
      assert.equal(res.status, 409);
      const body = await res.json();
      assert.equal(body.code, 'SLOT_UNAVAILABLE');
    });
  } finally {
    await fetch(`${SUPABASE_URL}/auth/v1/admin/users/${userId}`, {
      method: 'DELETE',
      headers: {
        apikey: SERVICE_ROLE_KEY,
        Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
      },
    });
  }
});
