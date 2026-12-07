// Kontrak Tipe Data & API Bersama CoSpace (sinkron dengan docs/api-contract.md)

export const PLATFORM_FEE_RATE = 0.03;

export type LoginType = 'owner' | 'pengguna';
export type VerificationStatus = 'menunggu' | 'terverifikasi' | 'ditolak';
export type RoomType = 'hot_desk' | 'meeting_room' | 'private_office';
export type BookingStatus =
  | 'menunggu_bayar'
  | 'terkonfirmasi'
  | 'berlangsung'
  | 'selesai'
  | 'dibatalkan';
export type BookingCreator = 'pengguna' | 'owner';
export type MembershipStatus = 'aktif' | 'kedaluwarsa';
export type PaymentRefType = 'booking' | 'membership';
export type PaymentMethod = 'va' | 'ewallet' | 'qris' | 'kartu';
export type PaymentStatus = 'pending' | 'berhasil' | 'gagal' | 'refund';
export type DocumentType = 'ktp' | 'nib_surat_usaha' | 'bukti_kepemilikan_sewa';
export type WithdrawalStatus = 'diajukan' | 'diproses' | 'selesai' | 'ditolak';

export const ApiErrorCodes = {
  INVALID_TIME_RANGE: 'INVALID_TIME_RANGE',
  OWNER_NOT_VERIFIED: 'OWNER_NOT_VERIFIED',
  ROOM_NOT_FOUND: 'ROOM_NOT_FOUND',
  SLOT_UNAVAILABLE: 'SLOT_UNAVAILABLE',
  RATE_LIMITED: 'RATE_LIMITED',
  PACKAGE_NOT_FOUND: 'PACKAGE_NOT_FOUND',
  PACKAGE_INACTIVE: 'PACKAGE_INACTIVE',
  INVALID_SIGNATURE: 'INVALID_SIGNATURE',
  PAYMENT_NOT_FOUND: 'PAYMENT_NOT_FOUND',
  INVALID_QR: 'INVALID_QR',
  PAYMENT_REQUIRED: 'PAYMENT_REQUIRED',
  FORBIDDEN_ROOM: 'FORBIDDEN_ROOM',
  BOOKING_NOT_FOUND: 'BOOKING_NOT_FOUND',
  INVALID_BOOKING_STATUS: 'INVALID_BOOKING_STATUS',
  UNAUTHORIZED: 'UNAUTHORIZED',
  OWNER_ONLY: 'OWNER_ONLY',
  INCOMPLETE_DOCUMENTS: 'INCOMPLETE_DOCUMENTS',
  INSUFFICIENT_BALANCE: 'INSUFFICIENT_BALANCE',
  INVALID_AMOUNT: 'INVALID_AMOUNT',
} as const;

export type ApiErrorCode = (typeof ApiErrorCodes)[keyof typeof ApiErrorCodes];

export interface ApiErrorResponse {
  error: string;
  code: ApiErrorCode | string;
}

export interface Profile {
  id: string;
  full_name: string;
  phone: string | null;
  login_type: LoginType;
  business_name: string | null;
  verification_status: VerificationStatus | null;
  verification_notes: string | null;
  created_at: string;
  updated_at: string;
}

export interface Room {
  id: string;
  owner_id: string;
  name: string;
  type: RoomType;
  capacity: number;
  price: number;
  facilities: string[];
  photo_url: string | null;
  city: string;
  address: string;
  created_at: string;
  updated_at: string;
  deleted_at: string | null;
}

export interface RoomBookedSlot {
  booking_id: string;
  room_id: string;
  date: string;
  start_time: string;
  end_time: string;
  status: BookingStatus;
  updated_at: string;
}

export interface Booking {
  id: string;
  user_id: string;
  room_id: string;
  date: string;
  start_time: string;
  end_time: string;
  status: BookingStatus;
  created_by: BookingCreator;
  created_at: string;
  updated_at: string;
}

export interface MembershipPackage {
  id: string;
  owner_id: string;
  name: string;
  price: number;
  duration_days: number;
  benefits: string[];
  is_active: boolean;
}

export interface Membership {
  id: string;
  user_id: string;
  package_id: string;
  owner_id: string;
  start_date: string;
  end_date: string;
  status: MembershipStatus;
  auto_renewal: boolean;
}

export interface CreateBookingAndPaymentRequest {
  room_id: string;
  date: string;
  start_time: string;
  end_time: string;
  method?: PaymentMethod;
}

export interface CreateBookingAndPaymentResponse {
  booking_id: string;
  payment_id: string;
  invoice_no: string;
  amount: number;
  midtrans_redirect_url: string;
}

export interface CreateMembershipAndPaymentRequest {
  package_id: string;
  auto_renewal?: boolean;
}

export interface CreateMembershipAndPaymentResponse {
  payment_id: string;
  invoice_no: string;
  amount: number;
  midtrans_redirect_url: string;
}

export interface CheckinRequest {
  qr_payload: string;
}

export interface CheckinResponse {
  booking_id: string;
  status: BookingStatus;
  room_name: string;
  guest_name: string;
}

export interface OccupancyPredictionItem {
  predict_date: string;
  room_id: string | null;
  predicted_bookings: number;
  predicted_revenue: number;
  model_version: string;
}

export interface PredictOccupancyResponse {
  owner_id: string;
  range: 'weekly' | 'monthly';
  predictions: OccupancyPredictionItem[];
}

export interface RegisterOwnerDocumentsRequest {
  business_name: string;
  documents: Array<{
    document_type: DocumentType;
    file_url: string;
  }>;
}

export interface RegisterOwnerDocumentsResponse {
  verification_status: VerificationStatus;
  uploaded_count: number;
}

export interface RequestWithdrawalRequest {
  amount: number;
  bank_name: string;
  bank_account_number: string;
  bank_account_holder: string;
}

export interface RequestWithdrawalResponse {
  withdrawal_id: string;
  status: WithdrawalStatus;
  remaining_balance: number;
}

export interface AppVersionResponse {
  min_supported_version: string;
  latest_version: string;
  force_update: boolean;
}
