import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { corsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { sendPushToUsers } from '../_shared/fcm.ts';
import { parseCheckinQrPayload } from './logic.ts';

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return errorResponse('Metode tidak diizinkan.', 'METHOD_NOT_ALLOWED', 405);
  }

  const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
  const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
  const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';

  const authHeader = req.headers.get('Authorization');
  if (!authHeader) {
    return errorResponse('Autentikasi diperlukan.', 'UNAUTHORIZED', 401);
  }

  const userClient = createClient(supabaseUrl, supabaseAnonKey, {
    global: { headers: { Authorization: authHeader } },
  });
  const {
    data: { user },
    error: authError,
  } = await userClient.auth.getUser();

  if (authError || !user) {
    return errorResponse('Sesi tidak valid atau kedaluwarsa.', 'UNAUTHORIZED', 401);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey);

  // Pastikan pemanggil adalah Owner
  const { data: ownerProfile } = await adminClient
    .from('profiles')
    .select('login_type')
    .eq('id', user.id)
    .single();

  if (ownerProfile?.login_type !== 'owner') {
    return errorResponse('Hanya Owner yang dapat melakukan check-in.', 'OWNER_ONLY', 403);
  }

  let body: { qr_payload?: string };
  try {
    body = (await req.json()) as { qr_payload?: string };
  } catch {
    return errorResponse('Format JSON tidak valid.', 'INVALID_QR', 400);
  }

  const parsed = parseCheckinQrPayload(body.qr_payload ?? '');
  if (parsed.kind === 'invalid') {
    return errorResponse('Format QR code tidak valid.', 'INVALID_QR', 400);
  }

  if (parsed.kind === 'membership') {
    const today = new Date().toISOString().slice(0, 10);
    const { data: membership } = await adminClient
      .from('memberships')
      .select('id, user_id, owner_id, status, end_date, profiles!memberships_user_id_fkey(full_name)')
      .eq('id', parsed.membershipId)
      .eq('user_id', parsed.userId)
      .is('deleted_at', null)
      .single();

    if (!membership) {
      return errorResponse('Kartu membership tidak ditemukan.', 'BOOKING_NOT_FOUND', 404);
    }
    if (membership.owner_id !== user.id) {
      return errorResponse('Membership ini bukan milik coworking space Anda.', 'FORBIDDEN_ROOM', 403);
    }
    if (membership.status !== 'aktif' || String(membership.end_date) < today) {
      return errorResponse('Membership sudah kedaluwarsa atau tidak aktif.', 'PAYMENT_REQUIRED', 402);
    }

    const guestProfile = Array.isArray(membership.profiles)
      ? membership.profiles[0]
      : membership.profiles;

    return jsonResponse(
      {
        booking_id: membership.id,
        status: 'berlangsung',
        room_name: 'Akses Membership Aktif',
        guest_name: guestProfile?.full_name ?? 'Member',
      },
      200,
    );
  }

  // Booking check-in
  const { data: booking } = await adminClient
    .from('bookings')
    .select('id, user_id, room_id, status, created_by, rooms(name, owner_id), profiles!bookings_user_id_fkey(full_name)')
    .eq('id', parsed.bookingId)
    .is('deleted_at', null)
    .single();

  if (!booking) {
    return errorResponse('Booking tidak ditemukan.', 'BOOKING_NOT_FOUND', 404);
  }

  const roomObj = Array.isArray(booking.rooms) ? booking.rooms[0] : booking.rooms;
  if (roomObj?.owner_id !== user.id) {
    return errorResponse('Ruangan pada booking ini bukan milik Anda.', 'FORBIDDEN_ROOM', 403);
  }

  if (booking.status === 'menunggu_bayar') {
    return errorResponse('Booking belum dibayar lunas.', 'PAYMENT_REQUIRED', 402);
  }

  if (booking.status !== 'terkonfirmasi') {
    return errorResponse(
      `Booking tidak dapat check-in karena berstatus ${booking.status}.`,
      'INVALID_BOOKING_STATUS',
      409,
    );
  }

  if (booking.created_by === 'pengguna') {
    const { data: paidPayment } = await adminClient
      .from('payments')
      .select('id')
      .eq('reference_type', 'booking')
      .eq('reference_id', booking.id)
      .eq('status', 'berhasil')
      .maybeSingle();

    if (!paidPayment) {
      return errorResponse('Pembayaran booking belum terverifikasi lunas.', 'PAYMENT_REQUIRED', 402);
    }
  }

  const { error: updateErr } = await adminClient
    .from('bookings')
    .update({ status: 'berlangsung', updated_by: user.id })
    .eq('id', booking.id);

  if (updateErr) {
    return errorResponse('Gagal memperbarui status check-in.', 'CHECKIN_FAILED', 500);
  }

  const roomName = roomObj?.name ?? 'Ruangan';
  const guestProfile = Array.isArray(booking.profiles)
    ? booking.profiles[0]
    : booking.profiles;

  const checkinMessage = `Check-in berhasil untuk ${roomName}. Selamat bekerja!`;
  await adminClient.from('notifications').insert({
    user_id: booking.user_id,
    type: 'checkin_success',
    message: checkinMessage,
  });
  await sendPushToUsers(adminClient, [
    {
      userId: booking.user_id,
      title: 'Check-in Berhasil',
      body: checkinMessage,
      data: { type: 'checkin_success', booking_id: booking.id },
    },
  ]);

  return jsonResponse(
    {
      booking_id: booking.id,
      status: 'berlangsung',
      room_name: roomName,
      guest_name: guestProfile?.full_name ?? 'Tamu',
    },
    200,
  );
});
