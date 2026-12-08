import Link from "next/link";
import { notFound } from "next/navigation";
import { createClient } from "@/lib/supabase/server";
import { formatRoomTypeLabel, formatRupiah } from "@/lib/format";
import { RoomAvailabilityCalendar } from "@/components/RoomAvailabilityCalendar";
import type { Room, RoomType } from "@shared/types/api";

export const instant = false;

interface RoomDetailData extends Room {
  profiles?: { business_name: string | null } | null;
}

function getHeroGradient(type: RoomType): string {
  if (type === "meeting_room") return "from-navy to-primary-hover";
  if (type === "private_office") return "from-terracotta to-terracotta-hover";
  return "from-teal to-secondary-hover";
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
    <div className="min-h-screen bg-background pb-12">
      <header className="border-b border-border bg-surface px-6 py-4">
        <div className="mx-auto flex max-w-5xl items-center justify-between gap-4">
          <Link
            href="/rooms"
            className="inline-flex min-h-[40px] items-center gap-2 rounded-[12px] border border-border bg-background px-3.5 py-2 text-sm font-semibold text-ink transition hover:bg-surface"
          >
            <span aria-hidden="true">←</span>
            <span>Kembali ke Katalog</span>
          </Link>
          <Link href="/" className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-terracotta" />
            <span className="font-heading text-lg font-bold text-navy">
              CoSpace
            </span>
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-5xl space-y-6 p-4 sm:p-6">
        <section className="overflow-hidden rounded-[20px] border border-border bg-surface">
          <div
            className={`relative aspect-video max-h-80 w-full bg-gradient-to-br ${getHeroGradient(
              room.type
            )}`}
          >
            {room.photo_url ? (
              // eslint-disable-next-line @next/next/no-img-element
              <img
                src={room.photo_url}
                alt={room.name}
                className="h-full w-full object-cover"
              />
            ) : (
              <div className="flex h-full items-center justify-center text-white/45">
                <svg
                  aria-hidden="true"
                  className="h-12 w-12"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="1.5"
                >
                  <rect x="3" y="3" width="18" height="18" rx="3" />
                  <circle cx="8.5" cy="8.5" r="1.5" />
                  <path d="m21 15-5-5L5 21" />
                </svg>
              </div>
            )}
            <span className="absolute left-4 top-4 rounded-full bg-surface px-3.5 py-1 text-xs font-semibold text-navy">
              {formatRoomTypeLabel(room.type)}
            </span>
          </div>

          <div className="space-y-5 p-6">
            <div className="flex flex-wrap items-start justify-between gap-4">
              <div>
                <h1 className="font-heading text-2xl font-bold text-ink">
                  {room.name}
                </h1>
                <p className="mt-1.5 flex items-center gap-1.5 text-sm text-text-secondary">
                  <svg
                    aria-hidden="true"
                    className="h-4 w-4 shrink-0 text-teal"
                    viewBox="0 0 24 24"
                    fill="none"
                    stroke="currentColor"
                    strokeWidth="2"
                  >
                    <path d="M20 10c0 6-8 12-8 12s-8-6-8-12a8 8 0 0 1 16 0Z" />
                    <circle cx="12" cy="10" r="3" />
                  </svg>
                  <span>
                    {room.address} · {room.city}
                  </span>
                </p>
                {room.profiles?.business_name && (
                  <p className="mt-1 text-xs font-medium text-text-secondary">
                    Dikelola oleh{" "}
                    <span className="font-semibold text-navy">
                      {room.profiles.business_name}
                    </span>
                  </p>
                )}
              </div>

              <span className="inline-flex items-center gap-1.5 rounded-full bg-teal/10 px-3.5 py-1.5 text-xs font-semibold text-teal">
                <svg
                  aria-hidden="true"
                  className="h-4 w-4"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                >
                  <path d="M16 21v-2a4 4 0 0 0-4-4H6a4 4 0 0 0-4 4v2" />
                  <circle cx="9" cy="7" r="4" />
                </svg>
                {room.capacity} orang
              </span>
            </div>

            <div className="border-t border-border pt-4">
              <p className="font-heading text-2xl font-bold text-terracotta">
                {formatRupiah(Number(room.price))}
                <span className="font-sans text-sm font-normal text-text-secondary">
                  {" "}
                  / jam
                </span>
              </p>
            </div>

            {Array.isArray(room.facilities) && room.facilities.length > 0 && (
              <div className="border-t border-border pt-4">
                <h2 className="font-heading text-sm font-bold text-ink">
                  Fasilitas
                </h2>
                <div className="mt-3 flex flex-wrap gap-2">
                  {room.facilities.map((fac, idx) => (
                    <span
                      key={`${room.id}-fac-${idx}`}
                      className="inline-flex items-center gap-1.5 rounded-[10px] border border-border bg-background px-3 py-1.5 text-xs font-medium text-ink"
                    >
                      <span className="h-1.5 w-1.5 rounded-full bg-teal" />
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
