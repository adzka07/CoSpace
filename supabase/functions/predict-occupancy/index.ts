import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { corsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { computeAndStorePredictionsForOwner } from '../retrain-occupancy-job/index.ts';

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'GET') {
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

  const { data: ownerProfile } = await adminClient
    .from('profiles')
    .select('login_type')
    .eq('id', user.id)
    .single();

  if (ownerProfile?.login_type !== 'owner') {
    return errorResponse('Hanya Owner yang dapat mengakses prediksi okupansi.', 'OWNER_ONLY', 403);
  }

  const url = new URL(req.url);
  const roomIdParam = url.searchParams.get('room_id');
  const rangeParam = url.searchParams.get('range') === 'monthly' ? 'monthly' : 'weekly';
  const limitDays = rangeParam === 'monthly' ? 30 : 7;

  const tomorrow = new Date();
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  const tomorrowStr = tomorrow.toISOString().slice(0, 10);

  let query = adminClient
    .from('room_occupancy_predictions')
    .select('predict_date, room_id, predicted_bookings, predicted_revenue, model_version')
    .eq('owner_id', user.id)
    .gte('predict_date', tomorrowStr)
    .order('predict_date', { ascending: true })
    .limit(limitDays);

  if (roomIdParam && roomIdParam !== 'all') {
    query = query.eq('room_id', roomIdParam);
  } else {
    query = query.is('room_id', null);
  }

  let { data: predictions } = await query;

  // Jika belum pernah di-train untuk Owner ini, hitung on-the-fly agar dashboard langsung terisi
  if (!predictions || predictions.length === 0) {
    await computeAndStorePredictionsForOwner(adminClient, user.id, 30);
    const retry = await query;
    predictions = retry.data ?? [];
  }

  return jsonResponse(
    {
      owner_id: user.id,
      range: rangeParam,
      predictions,
    },
    200,
  );
});
