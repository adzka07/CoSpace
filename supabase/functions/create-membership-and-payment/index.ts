import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { corsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { generateInvoiceNo } from '../create-booking-and-payment/logic.ts';

interface CreateMembershipBody {
  package_id?: string;
  auto_renewal?: boolean;
}

const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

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

  let body: CreateMembershipBody;
  try {
    body = (await req.json()) as CreateMembershipBody;
  } catch {
    return errorResponse('Format JSON tidak valid.', 'INVALID_PAYLOAD', 400);
  }

  if (!body.package_id || !UUID_REGEX.test(body.package_id)) {
    return errorResponse('Paket membership tidak ditemukan.', 'PACKAGE_NOT_FOUND', 404);
  }

  const adminClient = createClient(supabaseUrl, serviceRoleKey);

  const { data: pkg, error: pkgError } = await adminClient
    .from('membership_packages')
    .select('id, owner_id, name, price, duration_days, is_active, profiles!membership_packages_owner_id_fkey(verification_status)')
    .eq('id', body.package_id)
    .is('deleted_at', null)
    .single();

  if (pkgError || !pkg) {
    return errorResponse('Paket membership tidak ditemukan.', 'PACKAGE_NOT_FOUND', 404);
  }

  if (!pkg.is_active) {
    return errorResponse('Paket membership sedang tidak aktif.', 'PACKAGE_INACTIVE', 400);
  }

  const ownerProfile = Array.isArray(pkg.profiles) ? pkg.profiles[0] : pkg.profiles;
  if (ownerProfile?.verification_status !== 'terverifikasi') {
    return errorResponse('Owner paket belum terverifikasi.', 'OWNER_NOT_VERIFIED', 403);
  }

  if (!midtransServerKey || midtransServerKey.startsWith('your-')) {
    return errorResponse(
      'Konfigurasi MIDTRANS_SERVER_KEY belum diatur.',
      'PAYMENT_GATEWAY_NOT_CONFIGURED',
      500,
    );
  }

  // Cari membership existing untuk paket ini, atau buat record awal berstatus 'kedaluwarsa' sampai webhook lunas
  const { data: existingMembership } = await adminClient
    .from('memberships')
    .select('id')
    .eq('user_id', user.id)
    .eq('package_id', pkg.id)
    .is('deleted_at', null)
    .maybeSingle();

  let membershipId = existingMembership?.id as string | undefined;
  if (!membershipId) {
    const today = new Date().toISOString().slice(0, 10);
    const { data: createdMembership, error: createMemErr } = await adminClient
      .from('memberships')
      .insert({
        user_id: user.id,
        package_id: pkg.id,
        owner_id: pkg.owner_id,
        start_date: today,
        end_date: today,
        status: 'kedaluwarsa',
        auto_renewal: Boolean(body.auto_renewal),
      })
      .select('id')
      .single();

    if (createMemErr || !createdMembership) {
      return errorResponse('Gagal menyiapkan data membership.', 'MEMBERSHIP_CREATE_FAILED', 500);
    }
    membershipId = createdMembership.id;
  }

  const amount = Math.round(Number(pkg.price));
  const invoiceNo = generateInvoiceNo('MEM');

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
          id: pkg.id,
          price: amount,
          quantity: 1,
          name: `Membership ${pkg.name}`.slice(0, 50),
        },
      ],
      customer_details: {
        email: user.email,
      },
    }),
  });

  if (!snapRes.ok) {
    return errorResponse('Gagal membuat transaksi di Midtrans.', 'PAYMENT_GATEWAY_ERROR', 502);
  }

  const snapData = (await snapRes.json()) as { token?: string; redirect_url?: string };
  if (!snapData.redirect_url) {
    return errorResponse('Midtrans tidak mengembalikan redirect URL.', 'PAYMENT_GATEWAY_ERROR', 502);
  }

  const { data: payment, error: paymentError } = await adminClient
    .from('payments')
    .insert({
      reference_type: 'membership',
      reference_id: membershipId,
      method: 'qris',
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
    return errorResponse('Gagal mencatat transaksi pembayaran.', 'PAYMENT_INSERT_FAILED', 500);
  }

  return jsonResponse(
    {
      payment_id: payment.id,
      membership_id: membershipId,
      invoice_no: invoiceNo,
      amount,
      midtrans_redirect_url: snapData.redirect_url,
    },
    200,
  );
});
