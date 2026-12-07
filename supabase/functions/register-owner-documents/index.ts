import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';
import { corsHeaders, errorResponse, jsonResponse } from '../_shared/cors.ts';

type DocType = 'ktp' | 'nib_surat_usaha' | 'bukti_kepemilikan_sewa';

interface RegisterDocsBody {
  business_name?: string;
  documents?: Array<{
    document_type?: string;
    file_url?: string;
  }>;
}

const REQUIRED_DOC_TYPES: DocType[] = [
  'ktp',
  'nib_surat_usaha',
  'bukti_kepemilikan_sewa',
];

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
    .select('login_type')
    .eq('id', user.id)
    .single();

  if (profile?.login_type !== 'owner') {
    return errorResponse(
      'Hanya akun Owner yang dapat mengunggah dokumen verifikasi.',
      'OWNER_ONLY',
      403,
    );
  }

  let body: RegisterDocsBody;
  try {
    body = (await req.json()) as RegisterDocsBody;
  } catch {
    return errorResponse('Format JSON tidak valid.', 'INCOMPLETE_DOCUMENTS', 400);
  }

  const businessName = body.business_name?.trim() ?? '';
  const docs = Array.isArray(body.documents) ? body.documents : [];

  if (!businessName) {
    return errorResponse('Nama usaha wajib diisi.', 'INCOMPLETE_DOCUMENTS', 400);
  }

  const docMap = new Map<DocType, string>();
  for (const d of docs) {
    if (
      d.document_type &&
      REQUIRED_DOC_TYPES.includes(d.document_type as DocType) &&
      d.file_url?.trim()
    ) {
      docMap.set(d.document_type as DocType, d.file_url.trim());
    }
  }

  if (docMap.size < REQUIRED_DOC_TYPES.length) {
    return errorResponse(
      'Ketiga dokumen verifikasi (KTP, NIB/Surat Usaha, dan Bukti Kepemilikan/Sewa) wajib lengkap.',
      'INCOMPLETE_DOCUMENTS',
      400,
    );
  }

  const rows = REQUIRED_DOC_TYPES.map((docType) => ({
    owner_id: user.id,
    document_type: docType,
    file_url: docMap.get(docType)!,
    uploaded_at: new Date().toISOString(),
  }));

  const { error: upsertErr } = await adminClient
    .from('owner_verification_documents')
    .upsert(rows, { onConflict: 'owner_id,document_type' });

  if (upsertErr) {
    return errorResponse('Gagal menyimpan data dokumen verifikasi.', 'DOCUMENTS_SAVE_FAILED', 500);
  }

  const { error: profileErr } = await adminClient
    .from('profiles')
    .update({
      business_name: businessName,
      verification_status: 'menunggu',
      verification_notes: null,
    })
    .eq('id', user.id);

  if (profileErr) {
    return errorResponse('Gagal memperbarui status verifikasi Owner.', 'PROFILE_UPDATE_FAILED', 500);
  }

  return jsonResponse(
    {
      verification_status: 'menunggu',
      uploaded_count: rows.length,
    },
    200,
  );
});
