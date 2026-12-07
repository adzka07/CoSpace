import { createClient, type SupabaseClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { corsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts';
import { buildForecastSeries, type DailyMetric } from './logic.ts';

export const MODEL_VERSION = 'linreg-v1';

export async function computeAndStorePredictionsForOwner(
  adminClient: SupabaseClient,
  ownerId: string,
  horizonDays = 30,
): Promise<number> {
  const { data: rooms } = await adminClient
    .from('rooms')
    .select('id, price')
    .eq('owner_id', ownerId)
    .is('deleted_at', null);

  const ownerRooms = (rooms ?? []) as Array<{ id: string; price: number }>;
  if (ownerRooms.length === 0) return 0;

  const roomIds = ownerRooms.map((r) => r.id);
  const priceMap = new Map(ownerRooms.map((r) => [r.id, Number(r.price)]));

  const sinceDate = new Date();
  sinceDate.setUTCDate(sinceDate.getUTCDate() - 30);
  const sinceStr = sinceDate.toISOString().slice(0, 10);

  const { data: bookings } = await adminClient
    .from('bookings')
    .select('room_id, date, start_time, end_time')
    .in('room_id', roomIds)
    .in('status', ['terkonfirmasi', 'berlangsung', 'selesai'])
    .gte('date', sinceStr)
    .is('deleted_at', null);

  const allBookings = (bookings ?? []) as Array<{
    room_id: string;
    date: string;
    start_time: string;
    end_time: string;
  }>;

  const baseDate = new Date(`${sinceStr}T00:00:00Z`);
  const todayUtc = new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00Z`);
  const totalHistoryDays = 30;

  function toDurationHours(start: string, end: string): number {
    const [sh, sm] = start.split(':').map((v) => Number.parseInt(v, 10));
    const [eh, em] = end.split(':').map((v) => Number.parseInt(v, 10));
    return Math.max(1, (eh * 60 + (em || 0) - (sh * 60 + (sm || 0))) / 60);
  }

  function buildHistory(filterRoomId: string | null): DailyMetric[] {
    const dailyMap = new Map<string, { bookings: number; revenue: number }>();
    for (const b of allBookings) {
      if (filterRoomId && b.room_id !== filterRoomId) continue;
      const cur = dailyMap.get(b.date) ?? { bookings: 0, revenue: 0 };
      const hours = toDurationHours(b.start_time, b.end_time);
      const rev = hours * (priceMap.get(b.room_id) ?? 0);
      cur.bookings += 1;
      cur.revenue += rev;
      dailyMap.set(b.date, cur);
    }

    const metrics: DailyMetric[] = [];
    for (let d = 0; d <= totalHistoryDays; d++) {
      const dt = new Date(baseDate);
      dt.setUTCDate(dt.getUTCDate() + d);
      const dateStr = dt.toISOString().slice(0, 10);
      const val = dailyMap.get(dateStr) ?? { bookings: 0, revenue: 0 };
      metrics.push({ dayIndex: d, bookings: val.bookings, revenue: val.revenue });
    }
    return metrics;
  }

  const rowsToInsert: Array<{
    owner_id: string;
    room_id: string | null;
    predict_date: string;
    predicted_bookings: number;
    predicted_revenue: number;
    model_version: string;
  }> = [];

  // 1. Agregat seluruh ruangan milik Owner (room_id = null)
  const aggForecast = buildForecastSeries(buildHistory(null), horizonDays, todayUtc);
  for (const f of aggForecast) {
    rowsToInsert.push({
      owner_id: ownerId,
      room_id: null,
      ...f,
      model_version: MODEL_VERSION,
    });
  }

  // 2. Per ruangan milik Owner
  for (const r of ownerRooms) {
    const roomForecast = buildForecastSeries(buildHistory(r.id), horizonDays, todayUtc);
    for (const f of roomForecast) {
      rowsToInsert.push({
        owner_id: ownerId,
        room_id: r.id,
        ...f,
        model_version: MODEL_VERSION,
      });
    }
  }

  // Idempotent: hapus prediksi masa depan lama untuk Owner ini lalu insert ulang
  const tomorrow = new Date(todayUtc);
  tomorrow.setUTCDate(tomorrow.getUTCDate() + 1);
  await adminClient
    .from('room_occupancy_predictions')
    .delete()
    .eq('owner_id', ownerId)
    .gte('predict_date', tomorrow.toISOString().slice(0, 10));

  if (rowsToInsert.length > 0) {
    await adminClient.from('room_occupancy_predictions').insert(rowsToInsert);
  }

  return rowsToInsert.length;
}

if (import.meta.main) {
  Deno.serve(async (req: Request) => {
    if (req.method === 'OPTIONS') {
      return new Response('ok', { headers: corsHeaders });
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const serviceRoleKey = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '';
    const authHeader = req.headers.get('Authorization') ?? '';

    if (authHeader !== `Bearer ${serviceRoleKey}`) {
      return errorResponse('Akses khusus service role.', 'UNAUTHORIZED', 401);
    }

    const adminClient = createClient(supabaseUrl, serviceRoleKey);
    const { data: owners } = await adminClient
      .from('profiles')
      .select('id')
      .eq('login_type', 'owner')
      .eq('verification_status', 'terverifikasi')
      .is('deleted_at', null);

    let totalRows = 0;
    for (const o of owners ?? []) {
      totalRows += await computeAndStorePredictionsForOwner(adminClient, o.id, 30);
    }

    return jsonResponse({ ok: true, owners_processed: (owners ?? []).length, rows_written: totalRows }, 200);
  });
}
