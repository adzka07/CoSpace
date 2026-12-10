import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

/// Hasil langkah pertama (Login Password / Pendaftaran) sebelum masuk tahap OTP.
enum OtpFlowResult {
  failed,
  ownerNotFound,
  otpSentEmail,
  otpSentSignup,
}

/// Model ringkas profil pengguna dari tabel `profiles`.
class UserProfile {
  const UserProfile({
    required this.id,
    required this.fullName,
    required this.loginType,
    this.phone,
    this.businessName,
    this.verificationStatus,
    this.verificationNotes,
  });

  final String id;
  final String fullName;
  final String? phone;
  final String loginType;
  final String? businessName;
  final String? verificationStatus;
  final String? verificationNotes;

  bool get isOwner => loginType == 'owner';
  bool get isVerifiedOwner =>
      isOwner && verificationStatus == 'terverifikasi';

  factory UserProfile.fromJson(Map<String, dynamic> json) {
    return UserProfile(
      id: json['id'] as String,
      fullName: (json['full_name'] as String?) ?? 'Pengguna',
      phone: json['phone'] as String?,
      loginType: (json['login_type'] as String?) ?? 'pengguna',
      businessName: json['business_name'] as String?,
      verificationStatus: json['verification_status'] as String?,
      verificationNotes: json['verification_notes'] as String?,
    );
  }
}

/// Controller autentikasi berbasis ChangeNotifier (Email+Password -> OTP, Daftar, & Google OAuth).
class AuthController extends ChangeNotifier {
  AuthController([this._client]);

  final SupabaseClient? _client;

  SupabaseClient get _supabase => _client ?? Supabase.instance.client;

  bool _isLoading = false;
  String? _errorMessage;
  bool _ownerNotFound = false;
  bool _awaitingOtp = false;
  UserProfile? _profile;
  bool _initialized = false;
  StreamSubscription<AuthState>? _authSub;

  bool get isLoading => _isLoading;
  String? get errorMessage => _errorMessage;
  bool get ownerNotFound => _ownerNotFound;
  UserProfile? get profile => _profile;
  bool get isAuthenticated =>
      !_awaitingOtp && _supabase.auth.currentUser != null;
  bool get initialized => _initialized;

  Future<void> bootstrap() async {
    if (_initialized) return;
    _initialized = true;
    _authSub ??= _supabase.auth.onAuthStateChange.listen((data) {
      if (_awaitingOtp) return;
      if (data.event == AuthChangeEvent.signedIn ||
          data.event == AuthChangeEvent.tokenRefreshed) {
        fetchProfile();
      } else if (data.event == AuthChangeEvent.signedOut) {
        _profile = null;
        notifyListeners();
      }
    });
    if (_supabase.auth.currentUser != null) {
      await fetchProfile();
    }
    notifyListeners();
  }

  @override
  void dispose() {
    _authSub?.cancel();
    super.dispose();
  }

  Future<bool> signInWithGoogle() async {
    _awaitingOtp = false;
    _ownerNotFound = false;
    _setLoading(true);
    _errorMessage = null;
    try {
      final launched = await _supabase.auth.signInWithOAuth(
        OAuthProvider.google,
        redirectTo: kIsWeb ? null : 'cospace://auth-callback',
        authScreenLaunchMode: LaunchMode.externalApplication,
      );
      if (!launched) {
        _errorMessage = 'Tidak dapat membuka halaman login Google.';
        return false;
      }
      return true;
    } on AuthException catch (e) {
      _errorMessage = e.message;
      return false;
    } catch (_) {
      _errorMessage = 'Gagal memulai login dengan Google.';
      return false;
    } finally {
      _setLoading(false);
    }
  }

  /// Tahap 1 Login: verifikasi Email & Kata Sandi -> cek kepemilikan Owner bila tab Owner -> kirim OTP ke Gmail/Email.
  Future<OtpFlowResult> loginWithPasswordAndSendOtp({
    required String email,
    required String password,
    required String expectedRole,
  }) async {
    _awaitingOtp = true;
    _ownerNotFound = false;
    _errorMessage = null;
    _setLoading(true);

    final trimmedEmail = email.trim();
    try {
      final res = await _supabase.auth.signInWithPassword(
        email: trimmedEmail,
        password: password,
      );

      final user = res.user;
      if (user == null) {
        _awaitingOtp = false;
        _errorMessage = 'Email atau kata sandi salah.';
        return OtpFlowResult.failed;
      }

      if (expectedRole == 'owner') {
        final profileData = await _supabase
            .from('profiles')
            .select('login_type')
            .eq('id', user.id)
            .maybeSingle();

        if (profileData?['login_type'] != 'owner') {
          await _supabase.auth.signOut();
          _awaitingOtp = false;
          _ownerNotFound = true;
          _errorMessage =
              'Anda tidak memiliki ruangan. Akun ini belum terdaftar sebagai Owner Ruang.';
          return OtpFlowResult.ownerNotFound;
        }
      }

      // Lepas sesi sementara agar sesi penuh hanya diberikan setelah verifikasi OTP
      await _supabase.auth.signOut();
      await _supabase.auth.signInWithOtp(
        email: trimmedEmail,
        shouldCreateUser: false,
      );
      return OtpFlowResult.otpSentEmail;
    } on AuthException catch (e) {
      if (e.message.toLowerCase().contains('email not confirmed')) {
        try {
          await _supabase.auth.resend(
            type: OtpType.signup,
            email: trimmedEmail,
          );
          _errorMessage =
              'Email belum terverifikasi. Kode OTP baru sudah dikirim ke email Anda.';
          return OtpFlowResult.otpSentSignup;
        } catch (_) {
          // Lanjut tampilkan pesan error standar
        }
      }
      _awaitingOtp = false;
      _errorMessage = 'Email atau kata sandi salah. Silakan periksa kembali.';
      return OtpFlowResult.failed;
    } catch (_) {
      _awaitingOtp = false;
      _errorMessage = 'Gagal memproses login. Periksa koneksi jaringan Anda.';
      return OtpFlowResult.failed;
    } finally {
      _setLoading(false);
    }
  }

  /// Pendaftaran Akun Baru (Pengguna atau Owner Ruang) -> kirim kode OTP ke email.
  Future<OtpFlowResult> registerAndSendOtp({
    required String email,
    required String password,
    required String loginType,
    required String fullName,
    String? phone,
    String? businessName,
  }) async {
    _awaitingOtp = true;
    _ownerNotFound = false;
    _errorMessage = null;
    _setLoading(true);

    final trimmedEmail = email.trim();
    try {
      final metadata = <String, dynamic>{
        'login_type': loginType,
        'full_name': fullName.trim(),
      };
      if (phone != null && phone.trim().isNotEmpty) {
        metadata['phone'] = phone.trim();
      }
      if (loginType == 'owner' &&
          businessName != null &&
          businessName.trim().isNotEmpty) {
        metadata['business_name'] = businessName.trim();
      }

      final res = await _supabase.auth.signUp(
        email: trimmedEmail,
        password: password,
        data: metadata,
      );

      if (res.session != null) {
        await _supabase.auth.signOut();
        await _supabase.auth.signInWithOtp(
          email: trimmedEmail,
          shouldCreateUser: false,
        );
        return OtpFlowResult.otpSentEmail;
      }

      return OtpFlowResult.otpSentSignup;
    } on AuthException catch (e) {
      _awaitingOtp = false;
      _errorMessage = e.message;
      return OtpFlowResult.failed;
    } catch (_) {
      _awaitingOtp = false;
      _errorMessage = 'Gagal membuat akun. Periksa koneksi jaringan Anda.';
      return OtpFlowResult.failed;
    } finally {
      _setLoading(false);
    }
  }

  /// Tahap 2: Verifikasi kode OTP 6 digit dari Gmail/Email -> aktifkan sesi penuh.
  Future<bool> verifyOtp({
    required String email,
    required String token,
    OtpType type = OtpType.email,
  }) async {
    _setLoading(true);
    _errorMessage = null;
    try {
      final response = await _supabase.auth.verifyOTP(
        email: email.trim(),
        token: token.trim(),
        type: type,
      );
      if (response.user == null) {
        _errorMessage = 'Kode OTP tidak valid atau sudah kedaluwarsa.';
        return false;
      }
      _awaitingOtp = false;
      await fetchProfile();
      return true;
    } on AuthException catch (e) {
      _errorMessage = e.message;
      return false;
    } catch (_) {
      _errorMessage = 'Gagal memverifikasi OTP. Periksa koneksi jaringan Anda.';
      return false;
    } finally {
      _setLoading(false);
    }
  }

  Future<bool> resendOtp({
    required String email,
    required OtpType type,
  }) async {
    _errorMessage = null;
    try {
      if (type == OtpType.signup) {
        await _supabase.auth.resend(type: OtpType.signup, email: email.trim());
      } else {
        await _supabase.auth.signInWithOtp(
          email: email.trim(),
          shouldCreateUser: false,
        );
      }
      return true;
    } on AuthException catch (e) {
      _errorMessage = e.message;
      notifyListeners();
      return false;
    } catch (_) {
      _errorMessage = 'Gagal mengirim ulang OTP. Coba beberapa saat lagi.';
      notifyListeners();
      return false;
    }
  }

  void cancelOtpFlow() {
    _awaitingOtp = false;
    _ownerNotFound = false;
    _errorMessage = null;
    notifyListeners();
  }

  Future<void> fetchProfile() async {
    final user = _supabase.auth.currentUser;
    if (user == null) {
      _profile = null;
      notifyListeners();
      return;
    }
    try {
      final data = await _supabase
          .from('profiles')
          .select()
          .eq('id', user.id)
          .single();
      _profile = UserProfile.fromJson(data);
    } catch (_) {
      _profile = null;
    }
    notifyListeners();
  }

  Future<void> signOut() async {
    _awaitingOtp = false;
    _ownerNotFound = false;
    _setLoading(true);
    try {
      await _supabase.auth.signOut();
      _profile = null;
    } finally {
      _setLoading(false);
    }
  }

  void clearError() {
    _errorMessage = null;
    _ownerNotFound = false;
    notifyListeners();
  }

  void _setLoading(bool value) {
    _isLoading = value;
    notifyListeners();
  }
}
