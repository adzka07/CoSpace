-- Migration 000009: Tabel owner_verification_documents + RLS + policy bucket privat owner-verification-docs
-- Bagian 13, 17, dan T-20 Spesifikasi CoSpace

CREATE TYPE public.document_type_enum AS ENUM (
  'ktp',
  'nib_surat_usaha',
  'bukti_kepemilikan_sewa'
);

CREATE TABLE public.owner_verification_documents (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  document_type public.document_type_enum NOT NULL,
  file_url text NOT NULL,
  uploaded_at timestamptz NOT NULL DEFAULT now(),
  CONSTRAINT owner_verification_docs_unique_type UNIQUE (owner_id, document_type)
);

CREATE INDEX idx_owner_verification_docs_owner
  ON public.owner_verification_documents(owner_id);

ALTER TABLE public.owner_verification_documents ENABLE ROW LEVEL SECURITY;

CREATE POLICY "owner_docs_table_select_own"
  ON public.owner_verification_documents FOR SELECT
  USING (auth.uid() = owner_id);

CREATE POLICY "owner_docs_table_insert_own"
  ON public.owner_verification_documents FOR INSERT
  WITH CHECK (auth.uid() = owner_id);

CREATE POLICY "owner_docs_table_update_own"
  ON public.owner_verification_documents FOR UPDATE
  USING (auth.uid() = owner_id)
  WITH CHECK (auth.uid() = owner_id);

-- Bucket privat owner-verification-docs (maks 5 MiB, JPG/PNG/PDF)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
  'owner-verification-docs',
  'owner-verification-docs',
  false,
  5242880,
  ARRAY['image/jpeg', 'image/png', 'application/pdf']
)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "owner_verification_docs_select_own"
  ON storage.objects FOR SELECT
  USING (
    bucket_id = 'owner-verification-docs'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "owner_verification_docs_insert_own"
  ON storage.objects FOR INSERT
  WITH CHECK (
    bucket_id = 'owner-verification-docs'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "owner_verification_docs_update_own"
  ON storage.objects FOR UPDATE
  USING (
    bucket_id = 'owner-verification-docs'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );

CREATE POLICY "owner_verification_docs_delete_own"
  ON storage.objects FOR DELETE
  USING (
    bucket_id = 'owner-verification-docs'
    AND (storage.foldername(name))[1] = auth.uid()::text
  );
