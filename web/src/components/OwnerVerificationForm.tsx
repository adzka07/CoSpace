"use client";

import { useState } from "react";
import { createClient } from "@/lib/supabase/client";
import type {
  ApiErrorResponse,
  DocumentType,
  RegisterOwnerDocumentsResponse,
  VerificationStatus,
} from "@shared/types/api";

interface UploadedDocInfo {
  document_type: DocumentType;
  file_url: string;
  uploaded_at: string;
}

const MAX_DOC_BYTES = 5 * 1024 * 1024;
const ALLOWED_MIME = new Set([
  "image/jpeg",
  "image/png",
  "application/pdf",
]);

const DOC_LABELS: Array<{ type: DocumentType; label: string; hint: string }> = [
  {
    type: "ktp",
    label: "KTP Pemilik Usaha",
    hint: "Foto/scan KTP yang masih berlaku (JPG/PNG/PDF, maks 5 MB)",
  },
  {
    type: "nib_surat_usaha",
    label: "NIB / Surat Keterangan Usaha",
    hint: "Nomor Induk Berusaha atau surat izin usaha resmi (JPG/PNG/PDF, maks 5 MB)",
  },
  {
    type: "bukti_kepemilikan_sewa",
    label: "Bukti Kepemilikan / Sewa Ruangan",
    hint: "Sertifikat hak milik atau perjanjian sewa lokasi coworking space",
  },
];

export function OwnerVerificationForm({
  ownerId,
  initialBusinessName,
  initialStatus,
  initialNotes,
  existingDocs,
}: {
  ownerId: string;
  initialBusinessName: string;
  initialStatus: VerificationStatus;
  initialNotes: string | null;
  existingDocs: UploadedDocInfo[];
}) {
  const [businessName, setBusinessName] = useState(initialBusinessName);
  const [status, setStatus] = useState<VerificationStatus>(initialStatus);
  const [files, setFiles] = useState<Partial<Record<DocumentType, File>>>({});
  const [savedPaths, setSavedPaths] = useState<Partial<Record<DocumentType, string>>>(
    () => {
      const map: Partial<Record<DocumentType, string>> = {};
      for (const d of existingDocs) {
        map[d.document_type] = d.file_url;
      }
      return map;
    }
  );

  const [submitting, setSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  function handleFileChange(docType: DocumentType, e: React.ChangeEvent<HTMLInputElement>) {
    setErrorMsg(null);
    const file = e.target.files?.[0];
    if (!file) return;
    if (!ALLOWED_MIME.has(file.type)) {
      setErrorMsg("Format dokumen harus JPG, PNG, atau PDF.");
      e.target.value = "";
      return;
    }
    if (file.size > MAX_DOC_BYTES) {
      setErrorMsg("Ukuran dokumen maksimal 5 MB.");
      e.target.value = "";
      return;
    }
    setFiles((prev) => ({ ...prev, [docType]: file }));
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setErrorMsg(null);
    setSuccessMsg(null);

    if (!businessName.trim()) {
      setErrorMsg("Nama usaha wajib diisi.");
      return;
    }

    for (const item of DOC_LABELS) {
      if (!files[item.type] && !savedPaths[item.type]) {
        setErrorMsg(`Dokumen "${item.label}" wajib diunggah.`);
        return;
      }
    }

    setSubmitting(true);
    try {
      const supabase = createClient();
      const finalDocs: Array<{ document_type: DocumentType; file_url: string }> = [];

      for (const item of DOC_LABELS) {
        const selectedFile = files[item.type];
        if (selectedFile) {
          const ext = selectedFile.name.split(".").pop()?.toLowerCase() || "pdf";
          const storagePath = `${ownerId}/${item.type}.${ext}`;
          const { error: uploadErr } = await supabase.storage
            .from("owner-verification-docs")
            .upload(storagePath, selectedFile, { upsert: true });

          if (uploadErr) {
            throw new Error(`Gagal mengunggah ${item.label}: ${uploadErr.message}`);
          }
          finalDocs.push({ document_type: item.type, file_url: storagePath });
          setSavedPaths((prev) => ({ ...prev, [item.type]: storagePath }));
        } else if (savedPaths[item.type]) {
          finalDocs.push({
            document_type: item.type,
            file_url: savedPaths[item.type]!,
          });
        }
      }

      const { data, error } =
        await supabase.functions.invoke<RegisterOwnerDocumentsResponse>(
          "register-owner-documents",
          {
            body: {
              business_name: businessName.trim(),
              documents: finalDocs,
            },
          }
        );

      if (error) {
        let msg = "Gagal mengirim dokumen verifikasi.";
        try {
          const parsed = (await error.context?.json()) as ApiErrorResponse;
          if (parsed?.error) msg = parsed.error;
        } catch {
          if (error.message) msg = error.message;
        }
        throw new Error(msg);
      }

      if (data) {
        setStatus(data.verification_status);
        setFiles({});
        setSuccessMsg(
          "Dokumen berhasil dikirim! Tim kami akan memverifikasi akun Anda melalui dashboard."
        );
      }
    } catch (err) {
      setErrorMsg(
        err instanceof Error ? err.message : "Terjadi kesalahan saat mengunggah dokumen."
      );
    } finally {
      setSubmitting(false);
    }
  }

  const isRejected = status === "ditolak";

  return (
    <div className="space-y-5">
      <div className="flex flex-wrap items-center gap-2">
        <span
          className={`inline-block rounded-full px-3 py-1 text-xs font-semibold ${
            isRejected
              ? "bg-danger-surface text-danger-text"
              : "bg-warning-surface text-warning-text"
          }`}
        >
          {isRejected ? "✕ Verifikasi Ditolak" : "⏳ Menunggu Verifikasi"}
        </span>
        {existingDocs.length > 0 && (
          <span className="text-xs text-text-secondary">
            ({existingDocs.length}/3 dokumen tersimpan)
          </span>
        )}
      </div>

      {isRejected && initialNotes && (
        <div className="rounded-lg border border-danger bg-danger-surface p-3 text-sm text-danger-text">
          <strong>Alasan Penolakan:</strong> {initialNotes}
        </div>
      )}

      {errorMsg && (
        <div
          role="alert"
          className="rounded-lg border border-danger bg-danger-surface p-3 text-sm text-danger-text"
        >
          {errorMsg}
        </div>
      )}

      {successMsg && (
        <div className="rounded-lg border border-success bg-success-surface p-3 text-sm text-success-text">
          {successMsg}
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div>
          <label
            htmlFor="owner-business-name"
            className="mb-1 block text-sm font-medium text-text-primary"
          >
            Nama Usaha Coworking Space
          </label>
          <input
            id="owner-business-name"
            type="text"
            required
            value={businessName}
            onChange={(e) => setBusinessName(e.target.value)}
            placeholder="Jogja Creative Hub"
            className="min-h-[44px] w-full rounded-lg border border-border bg-surface px-3 py-2 text-sm text-text-primary focus:border-primary focus:outline-none"
          />
        </div>

        {DOC_LABELS.map((doc) => {
          const hasExisting = Boolean(savedPaths[doc.type]);
          const hasNewFile = Boolean(files[doc.type]);
          return (
            <div
              key={doc.type}
              className="rounded-lg border border-border bg-background p-4"
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <label
                  htmlFor={`doc-${doc.type}`}
                  className="text-sm font-semibold text-text-primary"
                >
                  {doc.label}
                </label>
                {hasExisting && !hasNewFile && (
                  <span className="rounded bg-success-surface px-2 py-0.5 text-[11px] font-semibold text-success-text">
                    ✓ Sudah Diunggah
                  </span>
                )}
              </div>
              <p className="mt-0.5 text-xs text-text-secondary">{doc.hint}</p>
              <input
                id={`doc-${doc.type}`}
                type="file"
                accept="image/jpeg,image/png,application/pdf"
                onChange={(e) => handleFileChange(doc.type, e)}
                className="mt-2 block w-full text-xs text-text-secondary file:mr-3 file:min-h-[40px] file:rounded-lg file:border-0 file:bg-secondary file:px-3 file:py-1.5 file:text-xs file:font-semibold file:text-secondary-foreground"
              />
            </div>
          );
        })}

        <button
          type="submit"
          disabled={submitting}
          className="font-heading min-h-[44px] w-full rounded-[12px] bg-terracotta px-5 py-2.5 text-sm font-semibold text-accent-foreground shadow-[0_2px_8px_rgba(194,87,26,0.22)] transition hover:bg-terracotta-hover disabled:opacity-60"
        >
          {submitting
            ? "Mengunggah Dokumen..."
            : existingDocs.length > 0
              ? "Perbarui Dokumen Verifikasi"
              : "Kirim Dokumen Verifikasi"}
        </button>
      </form>
    </div>
  );
}
