import Link from "next/link";

export default function TermsOfServicePage() {
  return (
    <main className="mx-auto max-w-3xl space-y-6 bg-background p-6 text-text-primary">
      <Link href="/" className="text-sm font-semibold text-primary hover:underline">
        ← Kembali ke Beranda
      </Link>
      <div className="space-y-4 rounded-xl border border-border bg-surface p-6 shadow-sm">
        <h1 className="text-2xl font-bold text-primary">Syarat & Ketentuan Layanan</h1>
        <section className="space-y-2 text-sm text-text-secondary">
          <h2 className="font-semibold text-text-primary">1. Reservasi & Pembayaran</h2>
          <p>
            Booking yang belum dibayar dalam 1 jam akan dibatalkan otomatis oleh sistem. Pembatalan oleh Pengguna diizinkan minimal 2 jam sebelum jadwal mulai.
          </p>
        </section>
        <section className="space-y-2 text-sm text-text-secondary">
          <h2 className="font-semibold text-text-primary">2. Ketentuan Owner & Komisi</h2>
          <p>
            Setiap Owner wajib menyelesaikan verifikasi dokumen usaha sebelum menayangkan ruangan. Platform mengenakan komisi 3% dari setiap transaksi booking dan membership yang berhasil dibayar.
          </p>
        </section>
      </div>
    </main>
  );
}
