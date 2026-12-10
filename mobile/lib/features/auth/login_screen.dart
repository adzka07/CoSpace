import 'package:cospace_shared/design_tokens.dart';
import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import 'auth_controller.dart';

enum _AuthView { login, register, otp }

/// Layar Login, Pendaftaran (Pengguna & Owner), dan Verifikasi OTP 6 digit.
/// Mengadopsi desain Google Stitch "Lightweight Split Architectural" (zero-blur, ringan untuk HP pelan).
class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key, required this.authController});

  final AuthController authController;

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _emailController = TextEditingController();
  final _passwordController = TextEditingController();
  final _confirmPasswordController = TextEditingController();
  final _fullNameController = TextEditingController();
  final _phoneController = TextEditingController();
  final _businessNameController = TextEditingController();
  final _otpController = TextEditingController();

  _AuthView _view = _AuthView.login;
  String _loginType = 'pengguna';
  OtpType _otpType = OtpType.email;
  bool _obscurePassword = true;
  bool _resending = false;

  @override
  void dispose() {
    _emailController.dispose();
    _passwordController.dispose();
    _confirmPasswordController.dispose();
    _fullNameController.dispose();
    _phoneController.dispose();
    _businessNameController.dispose();
    _otpController.dispose();
    super.dispose();
  }

  void _switchRole(String role) {
    widget.authController.clearError();
    setState(() => _loginType = role);
  }

  void _openRegister(String targetRole) {
    widget.authController.clearError();
    _passwordController.clear();
    _confirmPasswordController.clear();
    setState(() {
      _loginType = targetRole;
      _view = _AuthView.register;
    });
  }

  void _backToLogin() {
    widget.authController.cancelOtpFlow();
    _otpController.clear();
    setState(() => _view = _AuthView.login);
  }

  Future<void> _handlePasswordLogin() async {
    final email = _emailController.text.trim();
    final password = _passwordController.text;
    if (email.isEmpty || password.isEmpty) {
      _showSnackBar('Alamat email dan kata sandi wajib diisi.');
      return;
    }

    final result = await widget.authController.loginWithPasswordAndSendOtp(
      email: email,
      password: password,
      expectedRole: _loginType,
    );

    if (!mounted) return;
    if (result == OtpFlowResult.otpSentEmail ||
        result == OtpFlowResult.otpSentSignup) {
      setState(() {
        _otpType = result == OtpFlowResult.otpSentSignup
            ? OtpType.signup
            : OtpType.email;
        _otpController.clear();
        _view = _AuthView.otp;
      });
      _showSnackBar('Kode OTP 6 digit telah dikirim ke $email.');
    }
  }

  Future<void> _handleRegister() async {
    final fullName = _fullNameController.text.trim();
    final email = _emailController.text.trim();
    final password = _passwordController.text;
    final confirm = _confirmPasswordController.text;

    if (fullName.isEmpty) {
      _showSnackBar('Nama lengkap wajib diisi.');
      return;
    }
    if (_loginType == 'owner' && _businessNameController.text.trim().isEmpty) {
      _showSnackBar('Nama usaha coworking space wajib diisi untuk Owner.');
      return;
    }
    if (email.isEmpty) {
      _showSnackBar('Alamat email wajib diisi.');
      return;
    }
    if (password.length < 6) {
      _showSnackBar('Kata sandi minimal 6 karakter.');
      return;
    }
    if (password != confirm) {
      _showSnackBar('Konfirmasi kata sandi tidak cocok.');
      return;
    }

    final result = await widget.authController.registerAndSendOtp(
      email: email,
      password: password,
      loginType: _loginType,
      fullName: fullName,
      phone: _phoneController.text,
      businessName: _businessNameController.text,
    );

    if (!mounted) return;
    if (result == OtpFlowResult.otpSentEmail ||
        result == OtpFlowResult.otpSentSignup) {
      setState(() {
        _otpType = result == OtpFlowResult.otpSentSignup
            ? OtpType.signup
            : OtpType.email;
        _otpController.clear();
        _view = _AuthView.otp;
      });
      _showSnackBar(
        'Akun dibuat! Masukkan kode OTP 6 digit dari email $email.',
      );
    }
  }

  Future<void> _handleVerifyOtp() async {
    final otp = _otpController.text.trim();
    if (otp.length < 6) {
      _showSnackBar('Masukkan 6 digit kode OTP.');
      return;
    }

    await widget.authController.verifyOtp(
      email: _emailController.text.trim(),
      token: otp,
      type: _otpType,
    );
  }

  Future<void> _handleResendOtp() async {
    setState(() => _resending = true);
    final ok = await widget.authController.resendOtp(
      email: _emailController.text.trim(),
      type: _otpType,
    );
    if (!mounted) return;
    setState(() => _resending = false);
    if (ok) {
      _showSnackBar('Kode OTP baru telah dikirim ulang ke email Anda.');
    }
  }

  Future<void> _handleGoogleLogin() async {
    await widget.authController.signInWithGoogle();
  }

  void _showSnackBar(String msg) {
    ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(msg)));
  }

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: widget.authController,
      builder: (context, _) {
        final isLoading = widget.authController.isLoading;
        final error = widget.authController.errorMessage;
        final ownerNotFound = widget.authController.ownerNotFound;
        final topPad = MediaQuery.of(context).padding.top;
        final isStep2 = _view == _AuthView.otp;

        return Scaffold(
          backgroundColor: AppColors.cream,
          body: SingleChildScrollView(
            child: Column(
              children: [
                // Header Deep Navy Ringan + Grid Geometris Tanpa Blur (Stitch)
                CustomPaint(
                  painter: _GeoGridPainter(),
                  child: Container(
                    width: double.infinity,
                    padding: EdgeInsets.fromLTRB(
                      AppSpacing.lg,
                      topPad + AppSpacing.mdLg,
                      AppSpacing.lg,
                      AppSpacing.xl + 14,
                    ),
                    decoration: const BoxDecoration(
                      color: AppColors.navy,
                      borderRadius: BorderRadius.vertical(
                        bottom: Radius.circular(AppRadius.xxl),
                      ),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Row(
                              children: [
                                Text(
                                  'CoSpace',
                                  style: Theme.of(context)
                                      .textTheme
                                      .headlineMedium
                                      ?.copyWith(
                                        color: AppColors.primaryForeground,
                                        fontWeight: FontWeight.w700,
                                      ),
                                ),
                                const SizedBox(width: 6),
                                Container(
                                  width: 8,
                                  height: 8,
                                  margin: const EdgeInsets.only(top: 6),
                                  decoration: const BoxDecoration(
                                    color: AppColors.terracotta,
                                    shape: BoxShape.circle,
                                  ),
                                ),
                              ],
                            ),
                            Container(
                              padding: const EdgeInsets.symmetric(
                                horizontal: AppSpacing.smMd,
                                vertical: 4,
                              ),
                              decoration: BoxDecoration(
                                color: AppColors.primaryForeground
                                    .withValues(alpha: 0.12),
                                borderRadius:
                                    BorderRadius.circular(AppRadius.full),
                                border: Border.all(
                                  color: AppColors.primaryForeground
                                      .withValues(alpha: 0.2),
                                ),
                              ),
                              child: Text(
                                _loginType == 'owner'
                                    ? 'Panel Owner'
                                    : 'Akses Pengguna',
                                style: Theme.of(context)
                                    .textTheme
                                    .labelSmall
                                    ?.copyWith(
                                      color: AppColors.primaryForeground,
                                      fontWeight: FontWeight.w600,
                                    ),
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: AppSpacing.md),
                        Text(
                          'Masuk Lebih Aman,\nKerja Lebih Tenang.',
                          style: Theme.of(context)
                              .textTheme
                              .headlineSmall
                              ?.copyWith(
                                color: AppColors.primaryForeground,
                                height: 1.25,
                              ),
                        ),
                        const SizedBox(height: AppSpacing.smMd),
                        // Indikator 2 Langkah Ringan
                        Row(
                          children: [
                            _StepBadge(
                              number: isStep2 ? '✓' : '1',
                              label: _view == _AuthView.register
                                  ? 'Buat Akun'
                                  : 'Email & Sandi',
                              active: true,
                              done: isStep2,
                            ),
                            Padding(
                              padding: const EdgeInsets.symmetric(
                                horizontal: AppSpacing.sm,
                              ),
                              child: Icon(
                                Icons.arrow_forward,
                                size: 14,
                                color: AppColors.primaryForeground
                                    .withValues(alpha: 0.5),
                              ),
                            ),
                            _StepBadge(
                              number: '2',
                              label: 'OTP Email',
                              active: isStep2,
                              done: false,
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                ),

                // Kartu Autentikasi Overlap (Zero Shadow Berat, Crisp Border 1.2px)
                Transform.translate(
                  offset: const Offset(0, -24),
                  child: Padding(
                    padding: const EdgeInsets.symmetric(
                      horizontal: AppSpacing.md,
                    ),
                    child: Material(
                      color: AppColors.surface,
                      shape: RoundedRectangleBorder(
                        borderRadius: BorderRadius.circular(AppRadius.xxl),
                        side: const BorderSide(
                          color: AppColors.border,
                          width: 1.2,
                        ),
                      ),
                      clipBehavior: Clip.antiAlias,
                      child: Padding(
                        padding: const EdgeInsets.all(AppSpacing.lg),
                        child: Column(
                          crossAxisAlignment: CrossAxisAlignment.stretch,
                          children: [
                            Text(
                              _view == _AuthView.login
                                  ? 'Masuk ke CoSpace'
                                  : _view == _AuthView.register
                                      ? (_loginType == 'owner'
                                          ? 'Buat Akun Owner Ruang'
                                          : 'Buat Akun CoSpace')
                                      : 'Masukkan Kode OTP',
                              style: Theme.of(context)
                                  .textTheme
                                  .titleLarge
                                  ?.copyWith(color: AppColors.navy),
                            ),
                            const SizedBox(height: AppSpacing.xs),
                            Text(
                              _view == _AuthView.login
                                  ? 'Masukkan email & kata sandi Anda, lalu verifikasi OTP dari Gmail.'
                                  : _view == _AuthView.register
                                      ? (_loginType == 'owner'
                                          ? 'Daftarkan coworking space Anda lalu lanjutkan verifikasi.'
                                          : 'Isi data singkat untuk membuat akun baru.')
                                      : 'Masukkan 6 digit kode OTP yang dikirim ke ${_emailController.text.trim()}.',
                              style: Theme.of(context).textTheme.bodySmall,
                            ),
                            const SizedBox(height: AppSpacing.md),

                            // Role Pill Switcher (pada Login & Register)
                            if (_view != _AuthView.otp) ...[
                              Container(
                                padding: const EdgeInsets.all(4),
                                decoration: BoxDecoration(
                                  color: AppColors.cream,
                                  borderRadius:
                                      BorderRadius.circular(AppRadius.full),
                                  border: Border.all(color: AppColors.border),
                                ),
                                child: Row(
                                  children: [
                                    Expanded(
                                      child: _RolePill(
                                        icon: Icons.person_outline,
                                        label: 'Pengguna',
                                        selected: _loginType == 'pengguna',
                                        onTap: () => _switchRole('pengguna'),
                                      ),
                                    ),
                                    const SizedBox(width: 4),
                                    Expanded(
                                      child: _RolePill(
                                        icon: Icons.apartment_outlined,
                                        label: 'Owner Ruang',
                                        selected: _loginType == 'owner',
                                        onTap: () => _switchRole('owner'),
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                              const SizedBox(height: AppSpacing.md),
                            ],

                            // Error Banner + Quick CTA Buat Akun Owner
                            if (error != null) ...[
                              Container(
                                padding: const EdgeInsets.all(AppSpacing.smMd),
                                decoration: BoxDecoration(
                                  color: AppColors.dangerSurface,
                                  borderRadius:
                                      BorderRadius.circular(AppRadius.md),
                                  border: Border.all(
                                    color:
                                        AppColors.danger.withValues(alpha: 0.4),
                                  ),
                                ),
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Text(
                                      error,
                                      style: Theme.of(context)
                                          .textTheme
                                          .bodySmall
                                          ?.copyWith(
                                            color: AppColors.dangerText,
                                            fontWeight: FontWeight.w500,
                                          ),
                                    ),
                                    if (ownerNotFound) ...[
                                      const SizedBox(height: AppSpacing.xs),
                                      GestureDetector(
                                        onTap: () => _openRegister('owner'),
                                        child: Text(
                                          'Buat akun Owner sekarang →',
                                          style: Theme.of(context)
                                              .textTheme
                                              .labelMedium
                                              ?.copyWith(
                                                color: AppColors.terracotta,
                                                fontWeight: FontWeight.w700,
                                              ),
                                        ),
                                      ),
                                    ],
                                  ],
                                ),
                              ),
                              const SizedBox(height: AppSpacing.md),
                            ],

                            // ── VIEW 1: LOGIN (Email + Password + Google) ──
                            if (_view == _AuthView.login) ...[
                              TextField(
                                controller: _emailController,
                                keyboardType: TextInputType.emailAddress,
                                decoration: const InputDecoration(
                                  labelText: 'Alamat Email',
                                  hintText: 'nama@gmail.com',
                                  prefixIcon: Icon(
                                    Icons.mail_outline,
                                    size: 20,
                                    color: AppColors.slate,
                                  ),
                                ),
                              ),
                              const SizedBox(height: AppSpacing.smMd),
                              TextField(
                                controller: _passwordController,
                                obscureText: _obscurePassword,
                                decoration: InputDecoration(
                                  labelText: 'Kata Sandi',
                                  hintText: 'Masukkan kata sandi',
                                  prefixIcon: const Icon(
                                    Icons.lock_outline,
                                    size: 20,
                                    color: AppColors.slate,
                                  ),
                                  suffixIcon: IconButton(
                                    onPressed: () => setState(
                                      () =>
                                          _obscurePassword = !_obscurePassword,
                                    ),
                                    icon: Icon(
                                      _obscurePassword
                                          ? Icons.visibility_outlined
                                          : Icons.visibility_off_outlined,
                                      size: 20,
                                      color: AppColors.slate,
                                    ),
                                  ),
                                ),
                              ),
                              const SizedBox(height: AppSpacing.mdLg),
                              ElevatedButton(
                                onPressed:
                                    isLoading ? null : _handlePasswordLogin,
                                child: Text(
                                  isLoading
                                      ? 'Memverifikasi...'
                                      : 'Lanjutkan & Kirim OTP',
                                ),
                              ),
                              const SizedBox(height: AppSpacing.md),
                              Row(
                                children: [
                                  const Expanded(child: Divider()),
                                  Padding(
                                    padding: const EdgeInsets.symmetric(
                                      horizontal: AppSpacing.smMd,
                                    ),
                                    child: Text(
                                      'atau masuk instan',
                                      style:
                                          Theme.of(context).textTheme.labelSmall,
                                    ),
                                  ),
                                  const Expanded(child: Divider()),
                                ],
                              ),
                              const SizedBox(height: AppSpacing.md),
                              OutlinedButton.icon(
                                onPressed:
                                    isLoading ? null : _handleGoogleLogin,
                                style: OutlinedButton.styleFrom(
                                  minimumSize: const Size(double.infinity, 48),
                                  shape: RoundedRectangleBorder(
                                    borderRadius:
                                        BorderRadius.circular(AppRadius.lg),
                                  ),
                                ),
                                icon: const Icon(Icons.g_mobiledata, size: 26),
                                label: const Text('Masuk dengan Google'),
                              ),
                              const SizedBox(height: AppSpacing.md),
                              // Tautan Kecil Buat Akun / Buat Akun Owner
                              Wrap(
                                alignment: WrapAlignment.center,
                                crossAxisAlignment: WrapCrossAlignment.center,
                                spacing: 4,
                                children: [
                                  Text(
                                    _loginType == 'owner'
                                        ? 'Ingin menjadi Owner Ruang?'
                                        : 'Belum punya akun?',
                                    style:
                                        Theme.of(context).textTheme.bodySmall,
                                  ),
                                  GestureDetector(
                                    onTap: () => _openRegister(_loginType),
                                    child: Text(
                                      _loginType == 'owner'
                                          ? 'Buat akun Owner'
                                          : 'Buat akun',
                                      style: Theme.of(context)
                                          .textTheme
                                          .labelMedium
                                          ?.copyWith(
                                            color: AppColors.terracotta,
                                            fontWeight: FontWeight.w700,
                                          ),
                                    ),
                                  ),
                                ],
                              ),
                            ]

                            // ── VIEW 2: BUAT AKUN (Pengguna / Owner) ──
                            else if (_view == _AuthView.register) ...[
                              TextField(
                                controller: _fullNameController,
                                decoration: const InputDecoration(
                                  labelText: 'Nama Lengkap',
                                  prefixIcon: Icon(
                                    Icons.person_outline,
                                    size: 20,
                                    color: AppColors.slate,
                                  ),
                                ),
                              ),
                              if (_loginType == 'owner') ...[
                                const SizedBox(height: AppSpacing.smMd),
                                TextField(
                                  controller: _businessNameController,
                                  decoration: const InputDecoration(
                                    labelText: 'Nama Usaha Coworking Space',
                                    prefixIcon: Icon(
                                      Icons.storefront_outlined,
                                      size: 20,
                                      color: AppColors.slate,
                                    ),
                                  ),
                                ),
                              ],
                              const SizedBox(height: AppSpacing.smMd),
                              TextField(
                                controller: _emailController,
                                keyboardType: TextInputType.emailAddress,
                                decoration: const InputDecoration(
                                  labelText: 'Alamat Email (Gmail)',
                                  hintText: 'nama@gmail.com',
                                  prefixIcon: Icon(
                                    Icons.mail_outline,
                                    size: 20,
                                    color: AppColors.slate,
                                  ),
                                ),
                              ),
                              const SizedBox(height: AppSpacing.smMd),
                              TextField(
                                controller: _phoneController,
                                keyboardType: TextInputType.phone,
                                decoration: const InputDecoration(
                                  labelText: 'No. HP (opsional)',
                                  prefixIcon: Icon(
                                    Icons.phone_outlined,
                                    size: 20,
                                    color: AppColors.slate,
                                  ),
                                ),
                              ),
                              const SizedBox(height: AppSpacing.smMd),
                              TextField(
                                controller: _passwordController,
                                obscureText: _obscurePassword,
                                decoration: InputDecoration(
                                  labelText: 'Kata Sandi (min. 6 karakter)',
                                  prefixIcon: const Icon(
                                    Icons.lock_outline,
                                    size: 20,
                                    color: AppColors.slate,
                                  ),
                                  suffixIcon: IconButton(
                                    onPressed: () => setState(
                                      () =>
                                          _obscurePassword = !_obscurePassword,
                                    ),
                                    icon: Icon(
                                      _obscurePassword
                                          ? Icons.visibility_outlined
                                          : Icons.visibility_off_outlined,
                                      size: 20,
                                      color: AppColors.slate,
                                    ),
                                  ),
                                ),
                              ),
                              const SizedBox(height: AppSpacing.smMd),
                              TextField(
                                controller: _confirmPasswordController,
                                obscureText: _obscurePassword,
                                decoration: const InputDecoration(
                                  labelText: 'Ulangi Kata Sandi',
                                  prefixIcon: Icon(
                                    Icons.lock_outline,
                                    size: 20,
                                    color: AppColors.slate,
                                  ),
                                ),
                              ),
                              const SizedBox(height: AppSpacing.mdLg),
                              ElevatedButton(
                                onPressed: isLoading ? null : _handleRegister,
                                child: Text(
                                  isLoading
                                      ? 'Membuat Akun...'
                                      : (_loginType == 'owner'
                                          ? 'Daftar Akun Owner'
                                          : 'Buat Akun & Kirim OTP'),
                                ),
                              ),
                              const SizedBox(height: AppSpacing.md),
                              Center(
                                child: GestureDetector(
                                  onTap: _backToLogin,
                                  child: Text(
                                    'Sudah punya akun? Kembali ke Masuk',
                                    style: Theme.of(context)
                                        .textTheme
                                        .labelMedium
                                        ?.copyWith(
                                          color: AppColors.navy,
                                          fontWeight: FontWeight.w700,
                                        ),
                                  ),
                                ),
                              ),
                            ]

                            // ── VIEW 3: MASUKKAN KODE OTP ──
                            else ...[
                              TextField(
                                controller: _otpController,
                                keyboardType: TextInputType.number,
                                maxLength: 6,
                                textAlign: TextAlign.center,
                                style: Theme.of(context)
                                    .textTheme
                                    .headlineSmall
                                    ?.copyWith(
                                      letterSpacing: 10,
                                      color: AppColors.navy,
                                    ),
                                decoration: const InputDecoration(
                                  labelText: 'Kode OTP (6 digit)',
                                  hintText: '123456',
                                ),
                              ),
                              const SizedBox(height: AppSpacing.md),
                              ElevatedButton(
                                onPressed: isLoading ? null : _handleVerifyOtp,
                                child: Text(
                                  isLoading
                                      ? 'Memverifikasi...'
                                      : 'Verifikasi & Masuk',
                                ),
                              ),
                              const SizedBox(height: AppSpacing.sm),
                              Row(
                                mainAxisAlignment:
                                    MainAxisAlignment.spaceBetween,
                                children: [
                                  TextButton(
                                    onPressed: isLoading ? null : _backToLogin,
                                    child: const Text('← Kembali'),
                                  ),
                                  TextButton(
                                    onPressed: isLoading || _resending
                                        ? null
                                        : _handleResendOtp,
                                    child: Text(
                                      _resending
                                          ? 'Mengirim...'
                                          : 'Kirim ulang OTP',
                                      style: const TextStyle(
                                        color: AppColors.teal,
                                      ),
                                    ),
                                  ),
                                ],
                              ),
                            ],
                          ],
                        ),
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ),
        );
      },
    );
  }
}

class _RolePill extends StatelessWidget {
  const _RolePill({
    required this.icon,
    required this.label,
    required this.selected,
    required this.onTap,
  });

  final IconData icon;
  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: selected ? AppColors.navy : Colors.transparent,
      borderRadius: BorderRadius.circular(AppRadius.full),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(AppRadius.full),
        child: Container(
          height: 38,
          alignment: Alignment.center,
          child: Row(
            mainAxisAlignment: MainAxisAlignment.center,
            children: [
              Icon(
                icon,
                size: 16,
                color: selected
                    ? AppColors.primaryForeground
                    : AppColors.slate,
              ),
              const SizedBox(width: 6),
              Text(
                label,
                style: Theme.of(context).textTheme.labelMedium?.copyWith(
                      color: selected
                          ? AppColors.primaryForeground
                          : AppColors.slate,
                      fontWeight:
                          selected ? FontWeight.w700 : FontWeight.w600,
                    ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _StepBadge extends StatelessWidget {
  const _StepBadge({
    required this.number,
    required this.label,
    required this.active,
    required this.done,
  });

  final String number;
  final String label;
  final bool active;
  final bool done;

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisSize: MainAxisSize.min,
      children: [
        Container(
          width: 20,
          height: 20,
          alignment: Alignment.center,
          decoration: BoxDecoration(
            color: done
                ? AppColors.success
                : active
                    ? AppColors.terracotta
                    : AppColors.primaryForeground.withValues(alpha: 0.15),
            shape: BoxShape.circle,
          ),
          child: Text(
            number,
            style: const TextStyle(
              color: AppColors.primaryForeground,
              fontSize: 11,
              fontWeight: FontWeight.w700,
            ),
          ),
        ),
        const SizedBox(width: 6),
        Text(
          label,
          style: Theme.of(context).textTheme.labelSmall?.copyWith(
                color: active
                    ? AppColors.primaryForeground
                    : AppColors.primaryForeground.withValues(alpha: 0.7),
                fontWeight: active ? FontWeight.w600 : FontWeight.w400,
              ),
        ),
      ],
    );
  }
}

/// Pola garis geometris ringan (zero-blur) untuk banner Navy.
class _GeoGridPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..color = AppColors.primaryForeground.withValues(alpha: 0.05)
      ..strokeWidth = 1;
    const step = 28.0;
    for (double x = 0; x < size.width; x += step) {
      canvas.drawLine(Offset(x, 0), Offset(x, size.height), paint);
    }
    for (double y = 0; y < size.height; y += step) {
      canvas.drawLine(Offset(0, y), Offset(size.width, y), paint);
    }
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}
