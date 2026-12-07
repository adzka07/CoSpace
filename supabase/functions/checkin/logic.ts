const UUID_REGEX = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export type ParsedQrPayload =
  | { kind: 'booking'; bookingId: string }
  | { kind: 'membership'; membershipId: string; userId: string }
  | { kind: 'invalid' };

export function parseCheckinQrPayload(raw: string): ParsedQrPayload {
  const trimmed = raw.trim();
  if (!trimmed) return { kind: 'invalid' };

  // Format langsung UUID booking (untuk input manual kode booking)
  if (UUID_REGEX.test(trimmed)) {
    return { kind: 'booking', bookingId: trimmed };
  }

  const parts = trimmed.split(':');
  // cospace:checkin:v1:<booking_id>[:<signature>]
  if (parts.length >= 4 && parts[0] === 'cospace' && parts[1] === 'checkin' && parts[2] === 'v1') {
    if (UUID_REGEX.test(parts[3])) {
      return { kind: 'booking', bookingId: parts[3] };
    }
    return { kind: 'invalid' };
  }

  // cospace:membership:v1:<membership_id>:<user_id>
  if (parts.length >= 5 && parts[0] === 'cospace' && parts[1] === 'membership' && parts[2] === 'v1') {
    if (UUID_REGEX.test(parts[3]) && UUID_REGEX.test(parts[4])) {
      return { kind: 'membership', membershipId: parts[3], userId: parts[4] };
    }
    return { kind: 'invalid' };
  }

  return { kind: 'invalid' };
}
