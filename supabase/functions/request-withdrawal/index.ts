import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { corsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts';

interface RequestWithdrawalBody {
  amount?: number;
  bank_name?: string;
  bank_account_number?: string;
  bank_account_holder?: string;
}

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

  const { data: profile } = await adminClient
    .from('profiles')
    .select('login_type, verification_status')
    .eq('id', user.id)
    .single();

  if (profile?.login_type !== 'owner') {
    return errorResponse('Hanya Owner yang dapat mengajukan pencairan saldo.', 'OWNER_ONLY', 403);
  }
  if (profile?.verification_status !== 'terverifikasi') {
    return errorResponse('Akun Owner belum terverifikasi.', 'OWNER_NOT_VERIFIED', 403);
  }

  let body: RequestWithdrawalBody;
  try {
    body = (await req.json()) as RequestWithdrawalBody;
  } catch {
    return errorResponse('Format JSON tidak valid.', 'INVALID_AMOUNT', 400);
  }

  const amount = Number(body.amount);
  const bankName = body.bank_name?.trim() ?? '';
  const accountNumber = body.bank_account_number?.trim() ?? '';
  const accountHolder = body.bank_account_holder?.trim() ?? '';

  if (!Number.isFinite(amount) || amount <= 0) {
    return errorResponse('Nominal pencairan harus lebih dari 0.', 'INVALID_AMOUNT', 400);
  }
  if (!bankName || !accountNumber || !accountHolder) {
    return errorResponse(
      'Nama bank, nomor rekening, dan nama pemilik rekening wajib diisi.',
      'INVALID_AMOUNT',
      400,
    );
  }

  const { data, error: rpcError } = await adminClient.rpc(
    'create_withdrawal_request',
    {
      p_owner_id: user.id,
      p_amount: amount,
      p_bank_name: bankName,
      p_bank_account_number: accountNumber,
      p_bank_account_holder: accountHolder,
    },
  );

  if (rpcError) {
    if (rpcError.message.includes('INSUFFICIENT_BALANCE')) {
      return errorResponse('Saldo tidak mencukupi.', 'INSUFFICIENT_BALANCE', 400);
    }
    return errorResponse('Gagal mengajukan pencairan saldo.', 'WITHDRAWAL_FAILED', 500);
  }

  const row = Array.isArray(data) ? data[0] : data;
  return jsonResponse(
    {
      withdrawal_id: row.withdrawal_id,
      status: 'diajukan',
      remaining_balance: Number(row.remaining_balance),
    },
    200,
  );
});
