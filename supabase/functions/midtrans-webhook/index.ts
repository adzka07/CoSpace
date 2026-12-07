import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { corsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { sendPushToUsers } from '../_shared/fcm.ts';
import {
  calculateCommission,
  classifyMidtransTransaction,
  computeMidtransSignature,
  mapMidtransPaymentType,
  type MappedPaymentMethod,
  type MidtransWebhookPayload,
} from './logic.ts';

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return errorResponse('Metode tidak diizinkan.', 'METHOD_NOT_ALLOWED', 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
  const midtransServerKey = Deno.env.get('MIDTRANS_SERVER_KEY') ?? '';

  if (!midtransServerKey) {
    return errorResponse(
      'Konfigurasi MIDTRANS_SERVER_KEY belum diatur.',
      'PAYMENT_GATEWAY_NOT_CONFIGURED',
      500,
    );
  }

  let payload: MidtransWebhookPayload;
  try {
    payload = (await req.json()) as MidtransWebhookPayload;
  } catch {
    return errorResponse('Format JSON tidak valid.', 'INVALID_PAYLOAD', 400);
  }

  const orderId = payload.order_id ?? '';
  const statusCode = payload.status_code ?? '';
  const grossAmount = payload.gross_amount ?? '';
  const signatureKey = (payload.signature_key ?? '').toLowerCase();

  if (!orderId || !statusCode || !grossAmount || !signatureKey) {
    return errorResponse('Payload webhook tidak lengkap.', 'INVALID_PAYLOAD', 400);
  }

  const expectedSignature = await computeMidtransSignature(
    orderId,
    statusCode,
    grossAmount,
    midtransServerKey,
  );

  if (signatureKey !== expectedSignature.toLowerCase()) {
    return errorResponse('Signature Midtrans tidak valid.', 'INVALID_SIGNATURE', 401);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey);

  const { data: payment, error: paymentError } = await adminClient
    .from('payments')
    .select('*')
    .eq('invoice_no', orderId)
    .single();

  if (paymentError || !payment) {
    return errorResponse('Data pembayaran tidak ditemukan.', 'PAYMENT_NOT_FOUND', 404);
  }

  // Idempotent: jika sudah berhasil, langsung kembalikan 200 tanpa proses ulang
  if (payment.status === 'berhasil') {
    return jsonResponse({ ok: true, idempotent: true }, 200);
  }

  const outcome = classifyMidtransTransaction(
    payload.transaction_status,
    payload.fraud_status,
  );
  const mappedMethod = mapMidtransPaymentType(
    payload.payment_type,
    payment.method as MappedPaymentMethod,
  );

  if (outcome === 'success') {
    const amount = Number(payment.amount);
    const { platformFee, ownerPayoutAmount } = calculateCommission(amount);

    const { error: updatePayErr } = await adminClient
      .from('payments')
      .update({
        status: 'berhasil',
        method: mappedMethod,
        platform_fee: platformFee,
        owner_payout_amount: ownerPayoutAmount,
        gateway_transaction_id: payload.transaction_id ?? payment.gateway_transaction_id,
      })
      .eq('id', payment.id);

    if (updatePayErr) {
      return errorResponse('Gagal memperbarui status pembayaran.', 'PAYMENT_UPDATE_FAILED', 500);
    }

    if (payment.reference_type === 'booking') {
      const { data: booking } = await adminClient
        .from('bookings')
        .update({ status: 'terkonfirmasi' })
        .eq('id', payment.reference_id)
        .select('id, user_id, room_id, date, start_time, rooms(name, owner_id)')
        .single();

      if (booking) {
        const roomObj = Array.isArray(booking.rooms) ? booking.rooms[0] : booking.rooms;
        const roomName = roomObj?.name ?? 'Ruangan';
        const ownerId = roomObj?.owner_id as string | undefined;

        const notificationsToInsert = [
          {
            user_id: booking.user_id,
            type: 'booking_confirmed',
            message: `Pembayaran ${payment.invoice_no} berhasil! Booking ${roomName} pada ${booking.date} pukul ${String(booking.start_time).slice(0, 5)} telah terkonfirmasi.`,
          },
        ];

        if (ownerId) {
          await adminClient.rpc('credit_owner_wallet', {
            p_owner_id: ownerId,
            p_amount: ownerPayoutAmount,
          });
          notificationsToInsert.push({
            user_id: ownerId,
            type: 'new_booking',
            message: `Booking baru terkonfirmasi untuk ${roomName} pada ${booking.date} pukul ${String(booking.start_time).slice(0, 5)}.`,
          });
        }

        await adminClient.from('notifications').insert(notificationsToInsert);
        await sendPushToUsers(
          adminClient,
          notificationsToInsert.map((n) => ({
            userId: n.user_id,
            title: n.type === 'booking_confirmed' ? 'Booking Terkonfirmasi' : 'Booking Baru',
            body: n.message,
            data: { type: n.type, booking_id: booking.id },
          })),
        );
      }
    } else if (payment.reference_type === 'membership') {
      const { data: membership } = await adminClient
        .from('memberships')
        .select('id, user_id, owner_id, start_date, end_date, status, membership_packages(name, duration_days)')
        .eq('id', payment.reference_id)
        .single();

      if (membership) {
        const pkgObj = Array.isArray(membership.membership_packages)
          ? membership.membership_packages[0]
          : membership.membership_packages;
        const durationDays = Number(pkgObj?.duration_days ?? 30);
        const pkgName = pkgObj?.name ?? 'Membership';

        const todayStr = new Date().toISOString().slice(0, 10);
        const isCurrentlyActive =
          membership.status === 'aktif' && String(membership.end_date) >= todayStr;

        const baseDate = isCurrentlyActive
          ? new Date(`${membership.end_date}T00:00:00Z`)
          : new Date(`${todayStr}T00:00:00Z`);
        baseDate.setUTCDate(baseDate.getUTCDate() + durationDays);
        const newEndDate = baseDate.toISOString().slice(0, 10);
        const newStartDate = isCurrentlyActive ? String(membership.start_date) : todayStr;

        await adminClient
          .from('memberships')
          .update({
            status: 'aktif',
            start_date: newStartDate,
            end_date: newEndDate,
          })
          .eq('id', membership.id);

        await adminClient.rpc('credit_owner_wallet', {
          p_owner_id: membership.owner_id,
          p_amount: ownerPayoutAmount,
        });

        await adminClient.from('notifications').insert([
          {
            user_id: membership.user_id,
            type: 'membership_activated',
            message: `Pembayaran ${payment.invoice_no} berhasil! Membership ${pkgName} aktif hingga ${newEndDate}.`,
          },
          {
            user_id: membership.owner_id,
            type: 'new_member',
            message: `Member baru/perpanjangan terkonfirmasi untuk paket ${pkgName}.`,
          },
        ]);
      }
    }

    return jsonResponse({ ok: true, status: 'berhasil' }, 200);
  }

  if (outcome === 'failed') {
    await adminClient
      .from('payments')
      .update({
        status: 'gagal',
        method: mappedMethod,
        gateway_transaction_id: payload.transaction_id ?? payment.gateway_transaction_id,
      })
      .eq('id', payment.id);

    if (payment.reference_type === 'booking') {
      const { data: booking } = await adminClient
        .from('bookings')
        .update({ status: 'dibatalkan' })
        .eq('id', payment.reference_id)
        .eq('status', 'menunggu_bayar')
        .select('user_id')
        .single();

      if (booking?.user_id) {
        await adminClient.from('notifications').insert({
          user_id: booking.user_id,
          type: 'payment_failed',
          message: `Pembayaran ${payment.invoice_no} gagal atau kedaluwarsa. Booking Anda dibatalkan.`,
        });
      }
    }

    return jsonResponse({ ok: true, status: 'gagal' }, 200);
  }

  // Pending
  if (payload.transaction_id) {
    await adminClient
      .from('payments')
      .update({
        method: mappedMethod,
        gateway_transaction_id: payload.transaction_id,
      })
      .eq('id', payment.id);
  }

  return jsonResponse({ ok: true, status: 'pending' }, 200);
});
