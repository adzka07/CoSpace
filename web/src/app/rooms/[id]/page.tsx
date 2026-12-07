import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { formatRoomTypeLabel, formatRupiah } from "@/lib/format";
import { RoomAvailabilityCalendar } from "@/components/RoomAvailabilityCalendar";
import type { Room } from "@shared/types/api";

export const instant = false;

interface RoomDetailData extends Room {
  profiles?: { business_name: string | null } | null;
}

export default async function RoomDetailPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const { id } = await params;
  const supabase = await createClient();

  const { data } = await supabase
    .from("rooms")
    .select("*, profiles!rooms_owner_id_fkey(business_name)")
    .eq("id", id)
    .is("deleted_at", null)
    .single();

  if (!data) {
    notFound();
  }

  const room = data as RoomDetailData;

  return (
    <div className="min-h-screen bg-background">
      <header className="border-b border-border bg-surface px-6 py-4">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4">
          <Link href="/rooms" className="text-sm font-semibold text-primary hover:underline">
            ← Kembali ke Katalog
          </Link>
          <span className="text-lg font-bold text-primary">CoSpace</span>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
        <section className="overflow-hidden rounded-xl border border-border bg-surface shadow-sm">
          <div className="aspect-video max-h-80 w-full bg-background">
            {room.photo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={room.photo_url}
                alt={room.name}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full items-center justify-center text-sm text-text-secondary">
                Belum ada foto ruangan
              </div>
            )}
          </div>

          <div className="space-y-4 p-6">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="rounded-full bg-info-surface px-3 py-1 text-xs font-semibold text-info-text">
                {formatRoomTypeLabel(room.type)}
              </span>
              <span className="text-sm font-semibold text-secondary">
                {room.city}
              </span>
            </div>

            <div>
              <h1 className="text-2xl font-bold text-primary">{room.name}</h1>
              {room.profiles?.business_name && (
                <p className="mt-1 text-sm font-medium text-text-secondary">
                  Dikelola oleh: {room.profiles.business_name}
                </p>
              )}
              <p className="mt-1 text-sm text-text-secondary">{room.address}</p>
            </div>

            <div className="flex flex-wrap items-baseline justify-between gap-4 border-t border-border pt-4">
              <div>
                <p className="text-xs text-text-secondary">Tarif Sewa</p>
                <p className="text-2xl font-bold text-accent">
                  {formatRupiah(Number(room.price))}
                  <span className="text-sm font-normal text-text-secondary">
                    /jam
                  </span>
                </p>
              </div>
              <div>
                <p className="text-xs text-text-secondary">Kapasitas</p>
                <p className="text-base font-semibold text-text-primary">
                  {room.capacity} orang
                </p>
              </div>
            </div>

            {Array.isArray(room.facilities) && room.facilities.length > 0 && (
              <div>
                <h2 className="text-sm font-semibold text-text-primary">
                  Fasilitas
                </h2>
                <div className="mt-2 flex flex-wrap gap-2">
                  {room.facilities.map((fac, idx) => (
                    <span
                      key={`${room.id}-fac-${idx}`}
                      className="rounded-lg border border-border bg-background px-3 py-1 text-xs text-text-primary"
                    >
                      {fac}
                    </span>
                  ))}
                </div>
              </div>
            )}
          </div>
        </section>

        <RoomAvailabilityCalendar
          roomId={room.id}
          roomName={room.name}
          hourlyPrice={Number(room.price)}
        />
      </main>
    </div>
  );
}
