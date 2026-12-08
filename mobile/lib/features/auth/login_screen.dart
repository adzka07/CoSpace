import 'package:cospace_shared/design_tokens.dart';
import 'package:flutter/material.dart';

import 'auth_controller.dart';

/// Layar Login & Registrasi berbasis Email + OTP untuk Pengguna dan Owner (F-01, F-02).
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

        return Scaffold(
          backgroundColor: AppColors.cream,
          body: SafeArea(
            child: Center(
              child: SingleChildScrollView(
                padding: const EdgeInsets.all(AppSpacing.mdLg),
                child: Material(
                  color: AppColors.surface,
                  shape: RoundedRectangleBorder(
                    borderRadius: BorderRadius.circular(AppRadius.xxl),
                    side: const BorderSide(color: AppColors.border, width: 1.2),
                  ),
                  clipBehavior: Clip.antiAlias,
                  child: Padding(
                    padding: const EdgeInsets.all(AppSpacing.lg),
                    child: Column(
                    crossAxisAlignment: CrossAxisAlignment.stretch,
                    children: [
                      Row(
                        mainAxisAlignment: MainAxisAlignment.center,
                        children: [
                          Container(
                            width: 10,
                            height: 10,
                            decoration: const BoxDecoration(
                              color: AppColors.terracotta,
                              shape: BoxShape.circle,
                            ),
                          ),
                          const SizedBox(width: AppSpacing.sm),
                          Text(
                            'CoSpace',
                            style: Theme.of(context)
                                .textTheme
                                .headlineMedium
                                ?.copyWith(color: AppColors.navy),
                          ),
                        ],
                      ),
                      const SizedBox(height: AppSpacing.xs),
                      Text(
                        'Masuk atau daftar dengan email OTP atau Google',
                        textAlign: TextAlign.center,
                        style: Theme.of(context).textTheme.bodySmall,
                      ),
                      const SizedBox(height: AppSpacing.lg),
                    if (error != null) ...[
                      Container(
                        padding: const EdgeInsets.all(AppSpacing.sm),
                        decoration: BoxDecoration(
                          color: AppColors.dangerSurface,
                          borderRadius: BorderRadius.circular(AppRadius.sm),
                          border: Border.all(color: AppColors.danger),
                        ),
                        child: Text(
                          error,
                          style: const TextStyle(color: AppColors.dangerText),
                        ),
                      ),
                      const SizedBox(height: AppSpacing.md),
                    ],
                    if (!_otpSent) ...[
                      SegmentedButton<String>(
                        segments: const [
                          ButtonSegment(
                            value: 'pengguna',
                            label: Text('Pengguna'),
                          ),
                          ButtonSegment(
                            value: 'owner',
                            label: Text('Owner Ruang'),
                          ),
                        ],
                        selected: {_loginType},
                        onSelectionChanged: (val) {
                          setState(() => _loginType = val.first);
                        },
                      ),
                      const SizedBox(height: AppSpacing.md),
                      TextField(
                        controller: _emailController,
                        keyboardType: TextInputType.emailAddress,
                        decoration: const InputDecoration(
                          labelText: 'Alamat Email',
                          hintText: 'nama@email.com',
                          border: OutlineInputBorder(),
                        ),
                      ),
                      const SizedBox(height: AppSpacing.sm),
                      CheckboxListTile(
                        value: _isNewUser,
                        contentPadding: EdgeInsets.zero,
                        controlAffinity: ListTileControlAffinity.leading,
                        title: const Text('Saya pengguna baru'),
                        onChanged: (val) =>
                            setState(() => _isNewUser = val ?? false),
                      ),
                      if (_isNewUser) ...[
                        const SizedBox(height: AppSpacing.xs),
                        TextField(
                          controller: _fullNameController,
                          decoration: const InputDecoration(
                            labelText: 'Nama Lengkap',
                            border: OutlineInputBorder(),
                          ),
                        ),
                        const SizedBox(height: AppSpacing.sm),
                        TextField(
                          controller: _phoneController,
                          keyboardType: TextInputType.phone,
                          decoration: const InputDecoration(
                            labelText: 'No. HP (opsional)',
                            border: OutlineInputBorder(),
                          ),
                        ),
                        if (_loginType == 'owner') ...[
                          const SizedBox(height: AppSpacing.sm),
                          TextField(
                            controller: _businessNameController,
                            decoration: const InputDecoration(
                              labelText: 'Nama Usaha Coworking Space',
                              border: OutlineInputBorder(),
                            ),
                          ),
                        ],
                      ],
                      const SizedBox(height: AppSpacing.lg),
                      ElevatedButton(
                        onPressed: isLoading ? null : _handleSendOtp,
                        child: Text(
                          isLoading ? 'Mengirim OTP...' : 'Kirim Kode OTP',
                        ),
                      ),
                      const SizedBox(height: AppSpacing.md),
                      Row(
                        children: [
                          const Expanded(child: Divider()),
                          Padding(
                            padding: const EdgeInsets.symmetric(
                              horizontal: AppSpacing.sm,
                            ),
                            child: Text(
                              'atau',
                              style: Theme.of(context)
                                  .textTheme
                                  .bodySmall
                                  ?.copyWith(color: AppColors.textSecondary),
                            ),
                          ),
                          const Expanded(child: Divider()),
                        ],
                      ),
                      const SizedBox(height: AppSpacing.md),
                      OutlinedButton.icon(
                        onPressed: isLoading ? null : _handleGoogleLogin,
                        style: OutlinedButton.styleFrom(
                          minimumSize: const Size(double.infinity, 44),
                        ),
                        icon: const Icon(Icons.g_mobiledata, size: 24),
                        label: const Text('Masuk dengan Google'),
                      ),
                    ] else ...[
                      TextField(
                        controller: _otpController,
                        keyboardType: TextInputType.number,
                        maxLength: 6,
                        textAlign: TextAlign.center,
                        decoration: const InputDecoration(
                          labelText: 'Kode OTP (6 digit)',
                          border: OutlineInputBorder(),
                        ),
                      ),
                      const SizedBox(height: AppSpacing.md),
                      ElevatedButton(
                        onPressed: isLoading ? null : _handleVerifyOtp,
                        child: Text(
                          isLoading ? 'Memverifikasi...' : 'Verifikasi & Masuk',
                        ),
                      ),
                      const SizedBox(height: AppSpacing.sm),
                      TextButton(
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
          ),
        );
      },
    );
  }
}
