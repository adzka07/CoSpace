import Link from "next/link";

export default function PrivacyPolicyPage() {
  return (
    <main className="mx-auto max-w-3xl space-y-6 bg-background p-6 text-text-primary">
      <Link href="/" className="text-sm font-semibold text-primary hover:underline">
        ← Kembali ke Beranda
      </Link>
      <div className="space-y-4 rounded-xl border border-border bg-surface p-6 shadow-sm">
        <h1 className="text-2xl font-bold text-primary">Kebijakan Privasi CoSpace</h1>
        <p className="text-xs text-text-secondary">
          Mengacu pada UU Perlindungan Data Pribadi (UU PDP) No. 27 Tahun 2022.
        </p>
        <section className="space-y-2 text-sm text-text-secondary">
          <h2 className="font-semibold text-text-primary">1. Data yang Dikumpulkan</h2>
          <p>
            CoSpace mengumpulkan nama, alamat email, dan nomor telepon untuk keperluan autentikasi OTP, reservasi ruang kerja, dan keanggotaan. Untuk Owner, CoSpace menyimpan dokumen verifikasi usaha (KTP, NIB/surat usaha, bukti kepemilikan/sewa) dan data rekening pencairan di penyimpanan privat.
          </p>
        </section>
        <section className="space-y-2 text-sm text-text-secondary">
          <h2 className="font-semibold text-text-primary">2. Penggunaan & Keamanan Data</h2>
          <p>
            Data hanya digunakan untuk menjalankan layanan pemesanan, pembayaran Midtrans, notifikasi, serta operasional pencairan dana. Pembayaran kartu tidak melewati server CoSpace.
          </p>
        </section>
        <section className="space-y-2 text-sm text-text-secondary">
          <h2 className="font-semibold text-text-primary">3. Hak Penghapusan Akun</h2>
          <p>
            Pengguna berhak menghapus akun dan data pribadinya kapan saja melalui menu Profil di aplikasi mobile CoSpace.
          </p>
        </section>
      </div>
    </main>
  );
}
