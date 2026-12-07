import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateCommission,
  classifyMidtransTransaction,
  computeMidtransSignature,
  mapMidtransPaymentType,
} from '../functions/midtrans-webhook/logic.ts';

const SUPABASE_URL = process.env.SUPABASE_URL || 'http://127.0.0.1:54321';
const ANON_KEY =
  process.env.SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0';
const SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU';

const TEST_SERVER_KEY = process.env.MIDTRANS_SERVER_KEY || 'SB-Mid-server-test-key-local';
const PENGGUNA_ID = '33333333-3333-3333-3333-333333333333';
const SEEDED_ROOM_ID = 'aaaa1111-1111-1111-1111-111111111111';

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

test('T-10 Unit: komisi 3%, mapping payment_type, klasifikasi status, signature SHA-512', async () => {
  const { platformFee, ownerPayoutAmount } = calculateCommission(240000);
  assert.equal(platformFee, 7200);
  assert.equal(ownerPayoutAmount, 232800);

  assert.equal(mapMidtransPaymentType('qris'), 'qris');
  assert.equal(mapMidtransPaymentType('gopay'), 'ewallet');
  assert.equal(mapMidtransPaymentType('bca_va'), 'va');
  assert.equal(mapMidtransPaymentType('credit_card'), 'kartu');

  assert.equal(classifyMidtransTransaction('settlement'), 'success');
  assert.equal(classifyMidtransTransaction('capture', 'accept'), 'success');
  assert.equal(classifyMidtransTransaction('expire'), 'failed');
  assert.equal(classifyMidtransTransaction('pending'), 'pending');

  const sig = await computeMidtransSignature('INV-1', '200', '100000.00', TEST_SERVER_KEY);
  assert.equal(sig.length, 128);
});

test('T-10 Integration: midtrans-webhook Edge Function', async (t) => {
  const endpoint = `${SUPABASE_URL}/functions/v1/midtrans-webhook`;

  await t.test('Menolak signature yang tidak valid (401 INVALID_SIGNATURE)', async () => {
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { apikey: ANON_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        order_id: 'INV-UNKNOWN',
        status_code: '200',
        gross_amount: '100000.00',
        signature_key: 'invalid_sig',
        transaction_status: 'settlement',
      }),
    });
    assert.equal(res.status, 401);
    const body = await res.json();
    assert.equal(body.code, 'INVALID_SIGNATURE');
  });

  await t.test('Mengembalikan 404 jika invoice_no tidak ditemukan', async () => {
    const sig = await computeMidtransSignature('INV-NONE', '200', '100000.00', TEST_SERVER_KEY);
    const res = await fetch(endpoint, {
      method: 'POST',
      headers: { apikey: ANON_KEY, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        order_id: 'INV-NONE',
        status_code: '200',
        gross_amount: '100000.00',
        signature_key: sig,
        transaction_status: 'settlement',
      }),
    });
    assert.equal(res.status, 404);
  });

  await t.test('Settlement webhook memperbarui payment, booking, notifikasi & bersifat idempotent', async () => {
    const invoiceNo = `INV-TEST-${Date.now()}`;
    const bookingRes = await adminRest('/bookings', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: {
        user_id: PENGGUNA_ID,
        room_id: SEEDED_ROOM_ID,
        date: '2026-12-20',
        start_time: '10:00',
        end_time: '12:00',
        status: 'menunggu_bayar',
        created_by: 'pengguna',
      },
    });
    assert.equal(bookingRes.status, 201);
    const bookingId = bookingRes.data[0].id;

    const payRes = await adminRest('/payments', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: {
        reference_type: 'booking',
        reference_id: bookingId,
        method: 'qris',
        amount: 100000,
        status: 'pending',
        invoice_no: invoiceNo,
      },
    });
    assert.equal(payRes.status, 201);
    const paymentId = payRes.data[0].id;

    try {
      const sig = await computeMidtransSignature(invoiceNo, '200', '100000.00', TEST_SERVER_KEY);
      const webhookPayload = {
        order_id: invoiceNo,
        status_code: '200',
        gross_amount: '100000.00',
        signature_key: sig,
        transaction_status: 'settlement',
        payment_type: 'gopay',
        transaction_id: 'midtrans-tx-123',
      };

      const walletBeforeRes = await adminRest(
        '/owner_wallets?owner_id=eq.11111111-1111-1111-1111-111111111111',
      );
      const balanceBefore = Number(walletBeforeRes.data?.[0]?.balance ?? 0);

      const res1 = await fetch(endpoint, {
        method: 'POST',
        headers: { apikey: ANON_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify(webhookPayload),
      });
      assert.equal(res1.status, 200);

      const updatedPay = await adminRest(`/payments?id=eq.${paymentId}`);
      assert.equal(updatedPay.data[0].status, 'berhasil');
      assert.equal(updatedPay.data[0].method, 'ewallet');
      assert.equal(Number(updatedPay.data[0].platform_fee), 3000);
      assert.equal(Number(updatedPay.data[0].owner_payout_amount), 97000);

      const walletAfter1 = await adminRest(
        '/owner_wallets?owner_id=eq.11111111-1111-1111-1111-111111111111',
      );
      assert.equal(Number(walletAfter1.data[0].balance), balanceBefore + 97000);

      const updatedBooking = await adminRest(`/bookings?id=eq.${bookingId}`);
      assert.equal(updatedBooking.data[0].status, 'terkonfirmasi');

      // Idempotent call
      const res2 = await fetch(endpoint, {
        method: 'POST',
        headers: { apikey: ANON_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify(webhookPayload),
      });
      assert.equal(res2.status, 200);
      const body2 = await res2.json();
      assert.equal(body2.idempotent, true);

      const walletAfter2 = await adminRest(
        '/owner_wallets?owner_id=eq.11111111-1111-1111-1111-111111111111',
      );
      assert.equal(Number(walletAfter2.data[0].balance), balanceBefore + 97000);

      // Kembalikan saldo wallet seperti semula
      await adminRest(
        '/owner_wallets?owner_id=eq.11111111-1111-1111-1111-111111111111',
        { method: 'PATCH', body: { balance: balanceBefore } },
      );
    } finally {
      await adminRest(`/notifications?message=ilike.*${invoiceNo}*`, { method: 'DELETE' });
      await adminRest(`/payments?id=eq.${paymentId}`, { method: 'DELETE' });
      await adminRest(`/bookings?id=eq.${bookingId}`, { method: 'DELETE' });
    }
  });

  await t.test('Expire webhook mengubah payment jadi gagal dan booking jadi dibatalkan', async () => {
    const invoiceNo = `INV-EXP-${Date.now()}`;
    const bookingRes = await adminRest('/bookings', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: {
        user_id: PENGGUNA_ID,
        room_id: SEEDED_ROOM_ID,
        date: '2026-12-21',
        start_time: '13:00',
        end_time: '14:00',
        status: 'menunggu_bayar',
        created_by: 'pengguna',
      },
    });
    const bookingId = bookingRes.data[0].id;

    const payRes = await adminRest('/payments', {
      method: 'POST',
      headers: { Prefer: 'return=representation' },
      body: {
        reference_type: 'booking',
        reference_id: bookingId,
        method: 'va',
        amount: 50000,
        status: 'pending',
        invoice_no: invoiceNo,
      },
    });
    const paymentId = payRes.data[0].id;

    try {
      const sig = await computeMidtransSignature(invoiceNo, '200', '50000.00', TEST_SERVER_KEY);
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { apikey: ANON_KEY, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          order_id: invoiceNo,
          status_code: '200',
          gross_amount: '50000.00',
          signature_key: sig,
          transaction_status: 'expire',
          payment_type: 'bank_transfer',
        }),
      });
      assert.equal(res.status, 200);

      const updatedPay = await adminRest(`/payments?id=eq.${paymentId}`);
      assert.equal(updatedPay.data[0].status, 'gagal');

      const updatedBooking = await adminRest(`/bookings?id=eq.${bookingId}`);
      assert.equal(updatedBooking.data[0].status, 'dibatalkan');
    } finally {
      await adminRest(`/notifications?message=ilike.*${invoiceNo}*`, { method: 'DELETE' });
      await adminRest(`/payments?id=eq.${paymentId}`, { method: 'DELETE' });
      await adminRest(`/bookings?id=eq.${bookingId}`, { method: 'DELETE' });
    }
  });
});
