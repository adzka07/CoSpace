import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildForecastSeries,
  fitLinearRegression,
  predictNonNegative,
} from '../functions/retrain-occupancy-job/logic.ts';

const SUPABASE_URL = process.env.SUPABASE_URL || 'http://127.0.0.1:54321';
const ANON_KEY =
  process.env.SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0';
const SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU';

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

test('T-15 Unit: OLS Linear Regression & buildForecastSeries', () => {
  // y = 2 + 3x
  const model = fitLinearRegression([
    { x: 0, y: 2 },
    { x: 1, y: 5 },
    { x: 2, y: 8 },
    { x: 3, y: 11 },
  ]);
  assert.equal(Math.round(model.intercept), 2);
  assert.equal(Math.round(model.slope), 3);
  assert.equal(predictNonNegative(model, 4), 14);

  // Clamp non-negative jika tren turun
  assert.equal(predictNonNegative({ intercept: 1, slope: -5 }, 2), 0);

  const series = buildForecastSeries(
    [
      { dayIndex: 0, bookings: 2, revenue: 100000 },
      { dayIndex: 1, bookings: 4, revenue: 200000 },
    ],
    7,
    new Date('2026-12-06T00:00:00Z'),
  );
  assert.equal(series.length, 7);
  assert.equal(series[0].predict_date, '2026-12-07');
  assert.equal(series[0].predicted_bookings, 6);
  assert.equal(series[0].predicted_revenue, 300000);
});

test('T-15 Integration: predict-occupancy Edge Function', async (t) => {
  const endpoint = `${SUPABASE_URL}/functions/v1/predict-occupancy`;
  const ownerJwt = await getRealUserJwt('owner.jogja@cospace.test');
  const penggunaJwt = await getRealUserJwt('andi.freelancer@cospace.test');

  await t.test('Menolak Pengguna biasa (403 OWNER_ONLY)', async () => {
    const res = await fetch(`${endpoint}?range=weekly`, {
      method: 'GET',
      headers: {
        apikey: ANON_KEY,
        Authorization: `Bearer ${penggunaJwt}`,
      },
    });
    assert.equal(res.status, 403);
    const body = await res.json();
    assert.equal(body.code, 'OWNER_ONLY');
  });

  await t.test('Owner mendapat proyeksi 7 hari ke depan (range=weekly)', async () => {
    const res = await fetch(`${endpoint}?range=weekly`, {
      method: 'GET',
      headers: {
        apikey: ANON_KEY,
        Authorization: `Bearer ${ownerJwt}`,
      },
    });
    assert.equal(res.status, 200);
    const body = await res.json();
    assert.equal(body.range, 'weekly');
    assert.equal(body.predictions.length, 7);
    assert.equal(body.predictions[0].model_version, 'linreg-v1');
  });
});
