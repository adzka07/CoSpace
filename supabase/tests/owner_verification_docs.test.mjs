import test from 'node:test';
import assert from 'node:assert/strict';

const SUPABASE_URL = process.env.SUPABASE_URL || 'http://127.0.0.1:54321';
const ANON_KEY =
  process.env.SUPABASE_ANON_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6ImFub24iLCJleHAiOjE5ODM4MTI5OTZ9.CRXP1A7WOeoJeXxjNni43kdQwgnWNReilDMblYTn_I0';
const SERVICE_ROLE_KEY =
  process.env.SUPABASE_SERVICE_ROLE_KEY ||
  'eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZS1kZW1vIiwicm9sZSI6InNlcnZpY2Vfcm9sZSIsImV4cCI6MTk4MzgxMjk5Nn0.EGIM96RAZx35lJzdJsyH-qQwv8Hdp7fsn3W0YpN81IU';

async function getSessionJwt(email) {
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

test('T-20 Integration: register-owner-documents Edge Function', async (t) => {
  const endpoint = `${SUPABASE_URL}/functions/v1/register-owner-documents`;
  const penggunaJwt = await getSessionJwt('andi.freelancer@cospace.test');

  const tempEmail = `new.owner.${Date.now()}@cospace.test`;
  const createRes = await fetch(`${SUPABASE_URL}/auth/v1/admin/users`, {
    method: 'POST',
    headers: {
      apikey: SERVICE_ROLE_KEY,
      Authorization: `Bearer ${SERVICE_ROLE_KEY}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      email: tempEmail,
      email_confirm: true,
      user_metadata: {
        full_name: 'Owner Baru Test',
        login_type: 'owner',
        business_name: 'Awal Space',
      },
    }),
  });
  const tempUser = await createRes.json();
  const tempOwnerId = tempUser.id;
  assert.ok(tempOwnerId);

  try {
    const ownerJwt = await getSessionJwt(tempEmail);

    await t.test('Menolak Pengguna biasa (403 OWNER_ONLY)', async () => {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          apikey: ANON_KEY,
          Authorization: `Bearer ${penggunaJwt}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({ business_name: 'Test', documents: [] }),
      });
      assert.equal(res.status, 403);
      const body = await res.json();
      assert.equal(body.code, 'OWNER_ONLY');
    });

    await t.test('Menolak jika dokumen kurang dari 3 (400 INCOMPLETE_DOCUMENTS)', async () => {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          apikey: ANON_KEY,
          Authorization: `Bearer ${ownerJwt}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          business_name: 'Space Baru',
          documents: [{ document_type: 'ktp', file_url: `${tempOwnerId}/ktp.jpg` }],
        }),
      });
      assert.equal(res.status, 400);
      const body = await res.json();
      assert.equal(body.code, 'INCOMPLETE_DOCUMENTS');
    });

    await t.test('Berhasil menyimpan 3 dokumen verifikasi & set status menunggu', async () => {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: {
          apikey: ANON_KEY,
          Authorization: `Bearer ${ownerJwt}`,
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          business_name: 'Space Terverifikasi Nanti',
          documents: [
            { document_type: 'ktp', file_url: `${tempOwnerId}/ktp.jpg` },
            { document_type: 'nib_surat_usaha', file_url: `${tempOwnerId}/nib.pdf` },
            { document_type: 'bukti_kepemilikan_sewa', file_url: `${tempOwnerId}/sewa.pdf` },
          ],
        }),
      });
      assert.equal(res.status, 200);
      const body = await res.json();
      assert.equal(body.verification_status, 'menunggu');
      assert.equal(body.uploaded_count, 3);
    });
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
