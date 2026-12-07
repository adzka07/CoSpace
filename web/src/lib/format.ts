import type { RoomType } from "@shared/types/api";

export function formatRupiah(amount: number): string {
  const formatted = new Intl.NumberFormat("id-ID", {
    maximumFractionDigits: 0,
  }).format(amount);
  return `Rp ${formatted}`;
}

export function formatRoomTypeLabel(type: RoomType): string {
  switch (type) {
    case "hot_desk":
      return "Hot Desk";
    case "meeting_room":
      return "Meeting Room";
    case "private_office":
      return "Private Office";
  }
}

export function formatTanggalIndonesia(dateInput: string | Date): string {
  const date = typeof dateInput === "string" ? new Date(dateInput) : dateInput;
  return new Intl.DateTimeFormat("id-ID", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "Asia/Jakarta",
  }).format(date);
}
