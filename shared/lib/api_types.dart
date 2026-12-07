library cospace_shared;

/// Konstanta dan kode error API bersama CoSpace (sinkron dengan docs/api-contract.md).
class ApiConstants {
  ApiConstants._();

  static const double platformFeeRate = 0.03;

  // Edge Function paths (relatif terhadap Supabase URL)
  static const String fnCreateBookingAndPayment = 'create-booking-and-payment';
  static const String fnCreateMembershipAndPayment = 'create-membership-and-payment';
  static const String fnCheckin = 'checkin';
  static const String fnPredictOccupancy = 'predict-occupancy';
  static const String fnRegisterOwnerDocuments = 'register-owner-documents';
  static const String fnRequestWithdrawal = 'request-withdrawal';
  static const String fnAppVersion = 'app-version';
}

class ApiErrorCodes {
  ApiErrorCodes._();

  static const String invalidTimeRange = 'INVALID_TIME_RANGE';
  static const String ownerNotVerified = 'OWNER_NOT_VERIFIED';
  static const String roomNotFound = 'ROOM_NOT_FOUND';
  static const String slotUnavailable = 'SLOT_UNAVAILABLE';
  static const String rateLimited = 'RATE_LIMITED';
  static const String packageNotFound = 'PACKAGE_NOT_FOUND';
  static const String packageInactive = 'PACKAGE_INACTIVE';
  static const String invalidQr = 'INVALID_QR';
  static const String paymentRequired = 'PAYMENT_REQUIRED';
  static const String forbiddenRoom = 'FORBIDDEN_ROOM';
  static const String bookingNotFound = 'BOOKING_NOT_FOUND';
  static const String invalidBookingStatus = 'INVALID_BOOKING_STATUS';
  static const String unauthorized = 'UNAUTHORIZED';
  static const String ownerOnly = 'OWNER_ONLY';
  static const String incompleteDocuments = 'INCOMPLETE_DOCUMENTS';
  static const String insufficientBalance = 'INSUFFICIENT_BALANCE';
  static const String invalidAmount = 'INVALID_AMOUNT';
}

class ApiErrorException implements Exception {
  final String message;
  final String code;

  const ApiErrorException({required this.message, required this.code});

  factory ApiErrorException.fromJson(Map<String, dynamic> json) {
    return ApiErrorException(
      message: (json['error'] as String?) ?? 'Terjadi kesalahan pada server.',
      code: (json['code'] as String?) ?? 'UNKNOWN_ERROR',
    );
  }

  @override
  String toString() => 'ApiErrorException($code): $message';
}
