import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { corsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts';
import {
  type BookingInput,
  calculateBookingAmount,
  generateInvoiceNo,
  validateBookingInput,
} from './logic.ts';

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
  const midtransServerKey = Deno.env.get('MIDTRANS_SERVER_KEY') ?? '';
  const isProduction = Deno.env.get('MIDTRANS_IS_PRODUCTION') === 'true';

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

  let body: BookingInput;
  try {
    body = (await req.json()) as BookingInput;
  } catch {
    return errorResponse('Format JSON tidak valid.', 'INVALID_TIME_RANGE', 400);
  }

  const validation = validateBookingInput(body);
  if (!validation.ok) {
    const status = validation.code === 'ROOM_NOT_FOUND' ? 404 : 400;
    return errorResponse(validation.error, validation.code, status);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey);

  // Rate limit sederhana: maks 10 booking per menit per user (Bagian 25)
  const oneMinuteAgo = new Date(Date.now() - 60_000).toISOString();
  const { count: recentCount } = await adminClient
    .from('bookings')
    .select('id', { count: 'exact', head: true })
    .eq('user_id', user.id)
    .gte('created_at', oneMinuteAgo);

  if ((recentCount ?? 0) >= 10) {
    return errorResponse(
      'Terlalu banyak percobaan booking. Coba lagi dalam 1 menit.',
      'RATE_LIMITED',
      429,
    );
  }

  // Ambil ruangan + status verifikasi Owner
  const { data: room, error: roomError } = await adminClient
    .from('rooms')
    .select('id, name, price, owner_id, deleted_at, profiles!rooms_owner_id_fkey(verification_status)')
    .eq('id', body.room_id!)
    .is('deleted_at', null)
    .single();

  if (roomError || !room) {
    return errorResponse('Ruangan tidak ditemukan.', 'ROOM_NOT_FOUND', 404);
  }

  const ownerProfile = Array.isArray(room.profiles) ? room.profiles[0] : room.profiles;
  if (ownerProfile?.verification_status !== 'terverifikasi') {
    return errorResponse(
      'Ruangan ini belum tersedia karena Owner belum terverifikasi.',
      'OWNER_NOT_VERIFIED',
      403,
    );
  }

  // Insert booking (mengandalkan exclusion constraint no_overlap untuk anti-bentrok)
  const { data: booking, error: bookingError } = await adminClient
    .from('bookings')
    .insert({
      user_id: user.id,
      room_id: room.id,
      date: body.date!,
      start_time: body.start_time!,
      end_time: body.end_time!,
      status: 'menunggu_bayar',
      created_by: 'pengguna',
      updated_by: user.id,
    })
    .select('id')
    .single();

  if (bookingError || !booking) {
    if (bookingError?.code === '23P01' || bookingError?.message?.includes('no_overlap')) {
      return errorResponse(
        'Ruangan sudah dibooking pada rentang waktu ini.',
        'SLOT_UNAVAILABLE',
        409,
      );
    }
    return errorResponse('Gagal membuat reservasi.', 'BOOKING_FAILED', 500);
  }

  const amount = calculateBookingAmount(Number(room.price), validation.durationHours);
  const invoiceNo = generateInvoiceNo('INV');

  if (!midtransServerKey || midtransServerKey.startsWith('your-')) {
    await adminClient.from('bookings').delete().eq('id', booking.id);
    return errorResponse(
      'Konfigurasi MIDTRANS_SERVER_KEY belum diatur.',
      'PAYMENT_GATEWAY_NOT_CONFIGURED',
      500,
    );
  }

  // Panggil Midtrans Snap API
  const snapUrl = isProduction
    ? 'https://app.midtrans.com/snap/v1/transactions'
    : 'https://app.sandbox.midtrans.com/snap/v1/transactions';

  const authToken = btoa(`${midtransServerKey}:`);
  const snapRes = await fetch(snapUrl, {
    method: 'POST',
    headers: {
      Authorization: `Basic ${authToken}`,
      'Content-Type': 'application/json',
      Accept: 'application/json',
    },
    body: JSON.stringify({
      transaction_details: {
        order_id: invoiceNo,
        gross_amount: amount,
      },
      item_details: [
        {
          id: room.id,
          price: amount,
          quantity: 1,
          name: `Sewa ${room.name}`.slice(0, 50),
        },
      ],
      customer_details: {
        email: user.email,
      },
    }),
  });

  if (!snapRes.ok) {
    await adminClient.from('bookings').delete().eq('id', booking.id);
    return errorResponse(
      'Gagal membuat transaksi di Midtrans.',
      'PAYMENT_GATEWAY_ERROR',
      502,
    );
  }

  const snapData = (await snapRes.json()) as { token?: string; redirect_url?: string };
  if (!snapData.redirect_url) {
    await adminClient.from('bookings').delete().eq('id', booking.id);
    return errorResponse(
      'Midtrans tidak mengembalikan redirect URL.',
      'PAYMENT_GATEWAY_ERROR',
      502,
    );
  }

  const { data: payment, error: paymentError } = await adminClient
    .from('payments')
    .insert({
      reference_type: 'booking',
      reference_id: booking.id,
      method: validation.method,
      amount,
      platform_fee: 0,
      owner_payout_amount: 0,
      status: 'pending',
      invoice_no: invoiceNo,
      gateway_transaction_id: snapData.token ?? null,
    })
    .select('id')
    .single();

  if (paymentError || !payment) {
    await adminClient.from('bookings').delete().eq('id', booking.id);
    return errorResponse('Gagal mencatat data pembayaran.', 'PAYMENT_INSERT_FAILED', 500);
  }

  return jsonResponse(
    {
      booking_id: booking.id,
      payment_id: payment.id,
      invoice_no: invoiceNo,
      amount,
      midtrans_redirect_url: snapData.redirect_url,
    },
    200,
  );
});
