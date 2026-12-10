import 'package:cospace_shared/design_tokens.dart';
import 'package:flutter/material.dart';

import 'auth_controller.dart';

/// Layar Login & Registrasi berbasis Google Login & Email OTP untuk Pengguna dan Owner (F-01, F-02).
/// Diselaraskan dengan desain modern CoSpace hasil eksplorasi Google Stitch (Editorial Header + Elevated Card).
class LoginScreen extends StatefulWidget {
  const LoginScreen({super.key, required this.authController});

  final AuthController authController;

  @override
  State<LoginScreen> createState() => _LoginScreenState();
}

class _LoginScreenState extends State<LoginScreen> {
  final _emailController = TextEditingController();
  final _fullNameController = TextEditingController();
  final _phoneController = TextEditingController();
  final _businessNameController = TextEditingController();
  final _otpController = TextEditingController();

  String _loginType = 'pengguna';
  bool _isNewUser = false;
  bool _otpSent = false;

  @override
  void dispose() {
    _emailController.dispose();
    _fullNameController.dispose();
    _phoneController.dispose();
    _businessNameController.dispose();
    _otpController.dispose();
    super.dispose();
  }

  Future<void> _handleSendOtp() async {
    final email = _emailController.text.trim();
    if (email.isEmpty) {
      _showSnackBar('Email wajib diisi.');
      return;
    }
    if (_isNewUser && _fullNameController.text.trim().isEmpty) {
      _showSnackBar('Nama lengkap wajib diisi untuk pengguna baru.');
      return;
    }
    if (_isNewUser &&
        _loginType == 'owner' &&
        _businessNameController.text.trim().isEmpty) {
      _showSnackBar('Nama usaha wajib diisi untuk Owner.');
      return;
    }

    final ok = await widget.authController.sendOtp(
      email: email,
      loginType: _loginType,
      fullName: _fullNameController.text,
      phone: _phoneController.text,
      businessName: _businessNameController.text,
    );
    if (ok && mounted) {
      setState(() => _otpSent = true);
      _showSnackBar('Kode OTP 6 digit telah dikirim ke $email.');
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
    );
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
        final topPad = MediaQuery.of(context).padding.top;

        return Scaffold(
          backgroundColor: AppColors.cream,
          body: SingleChildScrollView(
            child: Column(
              children: [
                // Editorial Deep Navy Top Banner (Selaras Stitch Variant 2)
                Container(
                  width: double.infinity,
                  padding: EdgeInsets.fromLTRB(
                    AppSpacing.lg,
                    topPad + AppSpacing.lg,
                    AppSpacing.lg,
                    AppSpacing.xl + 12,
                  ),
                  decoration: const BoxDecoration(
                    color: AppColors.navy,
                    borderRadius: BorderRadius.vertical(
                      bottom: Radius.circular(AppRadius.xxl + 6),
                    ),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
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
                      const SizedBox(height: AppSpacing.md),
                      Text(
                        'Ruang Kerja Fleksibel,\nReservasi Instan.',
                        style: Theme.of(context)
                            .textTheme
                            .headlineSmall
                            ?.copyWith(
                              color: AppColors.primaryForeground,
                              height: 1.25,
                            ),
                      ),
                      const SizedBox(height: AppSpacing.xs + 2),
                      Text(
                        'Jadwal real-time, pembayaran aman, dan check-in QR dalam satu aplikasi.',
                        style: Theme.of(context).textTheme.bodySmall?.copyWith(
                              color: AppColors.primaryForeground
                                  .withValues(alpha: 0.8),
                            ),
                      ),
                    ],
                  ),
                ),

                // Overlapping Elevated Auth Card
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
                              _otpSent
                                  ? 'Verifikasi Kode OTP'
                                  : 'Selamat datang kembali',
                              style: Theme.of(context)
                                  .textTheme
                                  .titleLarge
                                  ?.copyWith(color: AppColors.navy),
                            ),
                            const SizedBox(height: AppSpacing.xs),
                            Text(
                              _otpSent
                                  ? 'Masukkan 6 digit kode yang dikirim ke ${_emailController.text.trim()}.'
                                  : 'Masuk cepat dengan Google atau Email OTP tanpa kata sandi.',
                              style: Theme.of(context).textTheme.bodySmall,
                            ),
                            const SizedBox(height: AppSpacing.mdLg),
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
                                child: Text(
                                  error,
                                  style: Theme.of(context)
                                      .textTheme
                                      .bodySmall
                                      ?.copyWith(color: AppColors.dangerText),
                                ),
                              ),
                              const SizedBox(height: AppSpacing.md),
                            ],
                            if (!_otpSent) ...[
                              // Pill Role Switcher
                              Container(
                                padding: const EdgeInsets.all(4),
                                decoration: BoxDecoration(
                                  color: AppColors.cream,
                                  borderRadius:
                                      BorderRadius.circular(AppRadius.lg),
                                  border: Border.all(color: AppColors.border),
                                ),
                                child: Row(
                                  children: [
                                    Expanded(
                                      child: _RolePill(
                                        icon: Icons.person_outline,
                                        label: 'Pengguna',
                                        selected: _loginType == 'pengguna',
                                        onTap: () => setState(
                                          () => _loginType = 'pengguna',
                                        ),
                                      ),
                                    ),
                                    const SizedBox(width: 4),
                                    Expanded(
                                      child: _RolePill(
                                        icon: Icons.storefront_outlined,
                                        label: 'Owner Ruang',
                                        selected: _loginType == 'owner',
                                        onTap: () => setState(
                                          () => _loginType = 'owner',
                                        ),
                                      ),
                                    ),
                                  ],
                                ),
                              ),
                              const SizedBox(height: AppSpacing.md),

                              // Prominent Google Login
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

                              Row(
                                children: [
                                  const Expanded(child: Divider()),
                                  Padding(
                                    padding: const EdgeInsets.symmetric(
                                      horizontal: AppSpacing.smMd,
                                    ),
                                    child: Text(
                                      'atau masuk dengan Email OTP',
                                      style:
                                          Theme.of(context).textTheme.labelSmall,
                                    ),
                                  ),
                                  const Expanded(child: Divider()),
                                ],
                              ),
                              const SizedBox(height: AppSpacing.md),

                              TextField(
                                controller: _emailController,
                                keyboardType: TextInputType.emailAddress,
                                decoration: const InputDecoration(
                                  labelText: 'Alamat Email',
                                  hintText: 'nama@email.com',
                                  prefixIcon: Icon(
                                    Icons.mail_outline,
                                    size: 20,
                                    color: AppColors.slate,
                                  ),
                                ),
                              ),
                              const SizedBox(height: AppSpacing.xs),
                              CheckboxListTile(
                                value: _isNewUser,
                                contentPadding: EdgeInsets.zero,
                                controlAffinity:
                                    ListTileControlAffinity.leading,
                                activeColor: AppColors.navy,
                                title: Text(
                                  'Saya pengguna baru',
                                  style: Theme.of(context).textTheme.bodySmall,
                                ),
                                onChanged: (val) =>
                                    setState(() => _isNewUser = val ?? false),
                              ),
                              if (_isNewUser) ...[
                                Container(
                                  padding: const EdgeInsets.all(AppSpacing.smMd),
                                  decoration: BoxDecoration(
                                    color: AppColors.cream,
                                    borderRadius:
                                        BorderRadius.circular(AppRadius.lg),
                                    border: Border.all(color: AppColors.border),
                                  ),
                                  child: Column(
                                    children: [
                                      TextField(
                                        controller: _fullNameController,
                                        decoration: const InputDecoration(
                                          labelText: 'Nama Lengkap',
                                        ),
                                      ),
                                      const SizedBox(height: AppSpacing.sm),
                                      TextField(
                                        controller: _phoneController,
                                        keyboardType: TextInputType.phone,
                                        decoration: const InputDecoration(
                                          labelText: 'No. HP (opsional)',
                                        ),
                                      ),
                                      if (_loginType == 'owner') ...[
                                        const SizedBox(height: AppSpacing.sm),
                                        TextField(
                                          controller: _businessNameController,
                                          decoration: const InputDecoration(
                                            labelText:
                                                'Nama Usaha Coworking Space',
                                          ),
                                        ),
                                      ],
                                    ],
                                  ),
                                ),
                              ],
                              const SizedBox(height: AppSpacing.mdLg),
                              ElevatedButton(
                                onPressed: isLoading ? null : _handleSendOtp,
                                child: Text(
                                  isLoading
                                      ? 'Mengirim OTP...'
                                      : 'Kirim Kode OTP',
                                ),
                              ),
                            ] else ...[
                              TextField(
                                controller: _otpController,
                                keyboardType: TextInputType.number,
                                maxLength: 6,
                                textAlign: TextAlign.center,
                                style: Theme.of(context)
                                    .textTheme
                                    .titleLarge
                                    ?.copyWith(letterSpacing: 8),
                                decoration: const InputDecoration(
                                  labelText: 'Kode OTP (6 digit)',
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
                              OutlinedButton(
                                onPressed: isLoading
                                    ? null
                                    : () {
                                        widget.authController.clearError();
                                        setState(() {
                                          _otpSent = false;
                                          _otpController.clear();
                                        });
                                      },
                                child: const Text('Ubah Email'),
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
      borderRadius: BorderRadius.circular(AppRadius.md),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(AppRadius.md),
        child: Container(
          height: 40,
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
