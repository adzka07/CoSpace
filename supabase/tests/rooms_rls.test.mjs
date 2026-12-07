import test from 'node:test';
import assert from 'node:assert/strict';
import crypto from 'node:crypto';

const SUPABASE_URL = process.env.SUPABASE_URL || 'http://127.0.0.1:54321';
const ANON_KEY =
  process.env.SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0';
const SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU';
const JWT_SECRET =
  process.env.SUPABASE_JWT_SECRET ||
  'super-secret-jwt-token-with-at-least-32-characters-long';

const OWNER_JOGJA_ID = '11111111-1111-1111-1111-111111111111';
const OWNER_BANDUNG_ID = '22222222-2222-2222-2222-222222222222';
const PENGGUNA_ID = '33333333-3333-3333-3333-333333333333';
const BANDUNG_ROOM_ID = 'bbbb1111-1111-1111-1111-111111111111';

function signUserJwt(userId) {
  const header = Buffer.from(JSON.stringify({ alg: 'HS256', typ: 'JWT' })).toString('base64url');
  const now = Math.floor(Date.now() / 1000);
  const payload = Buffer.from(
    JSON.stringify({
      sub: userId,
      aud: 'authenticated',
      role: 'authenticated',
      iat: now,
      exp: now + 3600,
    }),
  ).toString('base64url');
  const signature = crypto
    .createHmac('sha256', JWT_SECRET)
    .update(`${header}.${payload}`)
    .digest('base64url');
  return `${header}.${payload}.${signature}`;
}

async function rest(path, { method = 'GET', token = ANON_KEY, body, headers = {} } = {}) {
  const res = await fetch(`${SUPABASE_URL}/rest/v1${path}`, {
    method,
    headers: {
      apikey: ANON_KEY,
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      ...headers,
    },
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  const text = await res.text();
  let data = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = text;
    }
  }
  return { status: res.status, data };
}

test('T-05 & T-25: CRUD ruangan + RLS (F-13, F-23)', async (t) => {
  const ownerJogjaJwt = signUserJwt(OWNER_JOGJA_ID);
  const penggunaJwt = signUserJwt(PENGGUNA_ID);
  let createdRoomId = null;

  await t.test('Publik (anon) dapat melihat 5 ruangan terverifikasi dan filter kota/tipe', async () => {
    const allRes = await rest('/rooms?select=id,name,city,type,price&deleted_at=is.null');
    assert.equal(allRes.status, 200);
    assert.equal(allRes.data.length, 5);

    const jogjaRes = await rest('/rooms?select=name&city=eq.Yogyakarta&deleted_at=is.null');
    assert.equal(jogjaRes.status, 200);
    assert.equal(jogjaRes.data.length, 3);

    const meetingRes = await rest('/rooms?select=name&type=eq.meeting_room&deleted_at=is.null');
    assert.equal(meetingRes.status, 200);
    assert.equal(meetingRes.data.length, 2);
  });

  await t.test('Owner terverifikasi dapat membuat, mengubah, dan soft-delete ruangannya sendiri', async () => {
    const createRes = await rest('/rooms', {
      method: 'POST',
      token: ownerJogjaJwt,
      headers: { Prefer: 'return=representation' },
      body: {
        owner_id: OWNER_JOGJA_ID,
        name: 'Prambanan Pod',
        type: 'private_office',
        capacity: 2,
        price: 95000,
        facilities: ['WiFi', 'AC'],
        city: 'Yogyakarta',
        address: 'Jl. Kaliurang KM 5 No. 18, Sleman, Yogyakarta',
      },
    });
    assert.equal(createRes.status, 201);
    assert.equal(createRes.data.length, 1);
    createdRoomId = createRes.data[0].id;
    assert.equal(createRes.data[0].updated_by, OWNER_JOGJA_ID);

    const updateRes = await rest(`/rooms?id=eq.${createdRoomId}`, {
      method: 'PATCH',
      token: ownerJogjaJwt,
      headers: { Prefer: 'return=representation' },
      body: { price: 110000, capacity: 3 },
    });
    assert.equal(updateRes.status, 200);
    assert.equal(Number(updateRes.data[0].price), 110000);
    assert.equal(updateRes.data[0].capacity, 3);

    const softDeleteRes = await rest(`/rooms?id=eq.${createdRoomId}`, {
      method: 'PATCH',
      token: ownerJogjaJwt,
      headers: { Prefer: 'return=minimal' },
      body: { deleted_at: new Date().toISOString() },
    });
    assert.equal(softDeleteRes.status, 204);

    const checkRes = await rest(`/rooms?id=eq.${createdRoomId}&deleted_at=is.null`);
    assert.equal(checkRes.status, 200);
    assert.equal(checkRes.data.length, 0);

    await rest(`/rooms?id=eq.${createdRoomId}`, {
      method: 'DELETE',
      token: SERVICE_ROLE_KEY,
    });
  });

  await t.test('Owner tidak dapat membuat atau mengubah ruangan milik Owner lain', async () => {
    const insertOtherRes = await rest('/rooms', {
      method: 'POST',
      token: ownerJogjaJwt,
      body: {
        owner_id: OWNER_BANDUNG_ID,
        name: 'Ruangan Ilegal',
        type: 'hot_desk',
        capacity: 5,
        price: 10000,
        city: 'Bandung',
        address: 'Jl. Dago',
      },
    });
    assert.equal(insertOtherRes.status, 403);

    const updateOtherRes = await rest(`/rooms?id=eq.${BANDUNG_ROOM_ID}`, {
      method: 'PATCH',
      token: ownerJogjaJwt,
      headers: { Prefer: 'return=representation' },
      body: { price: 1 },
    });
    assert.equal(updateOtherRes.status, 200);
    assert.equal(updateOtherRes.data.length, 0);
  });

  await t.test('Pengguna biasa ditolak saat mencoba membuat atau mengubah ruangan', async () => {
    const insertRes = await rest('/rooms', {
      method: 'POST',
      token: penggunaJwt,
      body: {
        owner_id: PENGGUNA_ID,
        name: 'Bukan Owner',
        type: 'hot_desk',
        capacity: 1,
        price: 10000,
        city: 'Yogyakarta',
        address: 'Jl. Test',
      },
    });
    assert.equal(insertRes.status, 403);
  });

  await t.test('Owner berstatus menunggu verifikasi ditolak menambah ruangan (F-23)', async () => {
    const createUserRes = await fetch(`${SUPABASE_URL}/auth/v1/admin/users`, {
      method: 'POST',
      headers: {
        apikey: SERVICE_ROLE_KEY,
        Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email: `unverified.${Date.now()}@cospace.test`,
        email_confirm: true,
        user_metadata: {
          full_name: 'Owner Baru',
          login_type: 'owner',
          business_name: 'Baru Space',
        },
      }),
    });
    const userData = await createUserRes.json();
    const unverifiedOwnerId = userData.id;
    assert.ok(unverifiedOwnerId);

    try {
      const unverifiedJwt = signUserJwt(unverifiedOwnerId);
      const insertRes = await rest('/rooms', {
        method: 'POST',
        token: unverifiedJwt,
        body: {
          owner_id: unverifiedOwnerId,
          name: 'Belum Terverifikasi',
          type: 'hot_desk',
          capacity: 4,
          price: 20000,
          city: 'Surabaya',
          address: 'Jl. Tunjungan No. 1',
        },
      });
      assert.equal(insertRes.status, 403);
    } finally {
      await fetch(`${SUPABASE_URL}/auth/v1/admin/users/${unverifiedOwnerId}`, {
        method: 'DELETE',
        headers: {
          apikey: SERVICE_ROLE_KEY,
          Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
        },
      });
    }
  });

  await t.test('Katalog publik & Pengguna hanya melihat ruangan milik Owner terverifikasi (T-25)', async () => {
    const createUserRes = await fetch(`${SUPABASE_URL}/auth/v1/admin/users`, {
      method: 'POST',
      headers: {
        apikey: SERVICE_ROLE_KEY,
        Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
        'Content-Type': 'application/json',
      },
      body: JSON.stringify({
        email: `t25.owner.${Date.now()}@cospace.test`,
        email_confirm: true,
        user_metadata: {
          full_name: 'Owner T25',
          login_type: 'owner',
          business_name: 'T25 Space',
        },
      }),
    });
    const userData = await createUserRes.json();
    const tempOwnerId = userData.id;
    assert.ok(tempOwnerId);

    try {
      const insertRoom = await rest('/rooms', {
        method: 'POST',
        token: SERVICE_ROLE_KEY,
        headers: { Prefer: 'return=representation' },
        body: {
          owner_id: tempOwnerId,
          name: 'Ruangan Tersembunyi T25',
          type: 'hot_desk',
          capacity: 4,
          price: 15000,
          city: 'Semarang',
          address: 'Jl. Pemuda No. 10',
        },
      });
      assert.equal(insertRoom.status, 201);
      const tempRoomId = insertRoom.data[0].id;

      // Pengguna biasa & anon tidak boleh melihat ruangan Owner 'menunggu'
      const anonCheck = await rest(`/rooms?id=eq.${tempRoomId}&deleted_at=is.null`);
      assert.equal(anonCheck.data.length, 0);

      const userCheck = await rest(`/rooms?id=eq.${tempRoomId}&deleted_at=is.null`, {
        token: penggunaJwt,
      });
      assert.equal(userCheck.data.length, 0);

      // Setelah Owner diubah jadi 'terverifikasi', ruangan langsung muncul di katalog
      await fetch(`${SUPABASE_URL}/rest/v1/profiles?id=eq.${tempOwnerId}`, {
        method: 'PATCH',
        headers: {
          apikey: SERVICE_ROLE_KEY,
          Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ verification_status: 'terverifikasi' }),
      });

      const verifiedCheck = await rest(`/rooms?id=eq.${tempRoomId}&deleted_at=is.null`, {
        token: penggunaJwt,
      });
      assert.equal(verifiedCheck.data.length, 1);
    } finally {
      await fetch(`${SUPABASE_URL}/auth/v1/admin/users/${tempOwnerId}`, {
        method: 'DELETE',
        headers: {
          apikey: SERVICE_ROLE_KEY,
          Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
        },
      });
    }
  });
});
