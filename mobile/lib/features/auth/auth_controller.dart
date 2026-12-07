import 'dart:async';

import 'package:flutter/foundation.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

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

/// Controller autentikasi berbasis ChangeNotifier (Bagian 11).
class AuthController extends ChangeNotifier {
  AuthController([this._client]);

  final SupabaseClient? _client;

  SupabaseClient get _supabase => _client ?? Supabase.instance.client;

  bool _isLoading = false;
  String? _errorMessage;
  UserProfile? _profile;
  bool _initialized = false;
  StreamSubscription<AuthState>? _authSub;

  bool get isLoading => _isLoading;
  String? get errorMessage => _errorMessage;
  UserProfile? get profile => _profile;
  bool get isAuthenticated => _supabase.auth.currentUser != null;
  bool get initialized => _initialized;

  Future<void> bootstrap() async {
    if (_initialized) return;
    _initialized = true;
    _authSub ??= _supabase.auth.onAuthStateChange.listen((data) {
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

  Future<bool> sendOtp({
    required String email,
    required String loginType,
    String? fullName,
    String? phone,
    String? businessName,
  }) async {
    _setLoading(true);
    _errorMessage = null;
    try {
      final metadata = <String, dynamic>{'login_type': loginType};
      if (fullName != null && fullName.trim().isNotEmpty) {
        metadata['full_name'] = fullName.trim();
      }
      if (phone != null && phone.trim().isNotEmpty) {
        metadata['phone'] = phone.trim();
      }
      if (loginType == 'owner' &&
          businessName != null &&
          businessName.trim().isNotEmpty) {
        metadata['business_name'] = businessName.trim();
      }

      await _supabase.auth.signInWithOtp(
        email: email.trim(),
        shouldCreateUser: true,
        data: metadata,
      );
      return true;
    } on AuthException catch (e) {
      _errorMessage = e.message;
      return false;
    } catch (_) {
      _errorMessage = 'Gagal mengirim OTP. Periksa koneksi jaringan Anda.';
      return false;
    } finally {
      _setLoading(false);
    }
  }

  Future<bool> verifyOtp({
    required String email,
    required String token,
  }) async {
    _setLoading(true);
    _errorMessage = null;
    try {
      final response = await _supabase.auth.verifyOTP(
        email: email.trim(),
        token: token.trim(),
        type: OtpType.email,
      );
      if (response.user == null) {
        _errorMessage = 'Verifikasi OTP gagal. Silakan coba lagi.';
        return false;
      }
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
    notifyListeners();
  }

  void _setLoading(bool value) {
    _isLoading = value;
    notifyListeners();
  }
}
