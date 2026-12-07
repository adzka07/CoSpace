import 'package:cospace_shared/design_tokens.dart';
import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import 'features/auth/auth_controller.dart';
import 'features/bookings/booking_history_screen.dart';
import 'features/checkin/owner_checkin_screen.dart';
import 'features/membership/membership_screen.dart';
import 'features/notifications/notifications_screen.dart';
import 'features/notifications/push_notification_service.dart';
import 'features/rooms/room_catalog_screen.dart';

/// Shell navigasi utama untuk Pengguna (5 tab bawah sesuai Bagian 7).
class PenggunaShell extends StatefulWidget {
  const PenggunaShell({super.key, required this.authController});

  final AuthController authController;

  @override
  State<PenggunaShell> createState() => _PenggunaShellState();
}

class _PenggunaShellState extends State<PenggunaShell> {
  int _selectedIndex = 0;
  bool _pushEnabled = true;
  bool _deletingAccount = false;

  @override
  void initState() {
    super.initState();
    PushNotificationService.initializeAndSyncToken();
  }

  Future<void> _confirmDeleteAccount() async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: const Text('Hapus Akun Permanen?'),
        content: const Text(
          'Seluruh data profil, booking, dan keanggotaan Anda akan dihapus secara permanen sesuai UU PDP.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(false),
            child: const Text('Batal'),
          ),
          ElevatedButton(
            style: ElevatedButton.styleFrom(
              backgroundColor: AppColors.danger,
              foregroundColor: AppColors.primaryForeground,
            ),
            onPressed: () => Navigator.of(ctx).pop(true),
            child: const Text('Hapus Permanen'),
          ),
        ],
      ),
    );
    if (confirmed != true) return;

    setState(() => _deletingAccount = true);
    try {
      await Supabase.instance.client.functions.invoke('delete-account');
      await widget.authController.signOut();
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Gagal menghapus akun. Coba lagi nanti.')),
      );
    } finally {
      if (mounted) setState(() => _deletingAccount = false);
    }
  }

  void _showLegalDialog(String title, String body) {
    showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        title: Text(title),
        content: SingleChildScrollView(child: Text(body)),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(),
            child: const Text('Tutup'),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    final profile = widget.authController.profile;
    final pages = [
      const RoomCatalogScreen(),
      const BookingHistoryScreen(),
      const MembershipScreen(),
      const NotificationsScreen(),
      SingleChildScrollView(
        padding: const EdgeInsets.all(AppSpacing.lg),
        child: Column(
          mainAxisAlignment: MainAxisAlignment.center,
          children: [
            Text(
              profile?.fullName ?? 'Pengguna',
              style: Theme.of(context).textTheme.titleLarge,
            ),
            const SizedBox(height: AppSpacing.xs),
            Text(
              profile?.phone ?? 'Belum ada nomor HP',
              style: const TextStyle(color: AppColors.textSecondary),
            ),
            const SizedBox(height: AppSpacing.lg),
            SwitchListTile(
              title: const Text('Notifikasi Push'),
              subtitle: const Text(
                'Status booking, pembayaran, dan pengingat membership',
              ),
              value: _pushEnabled,
              onChanged: (val) async {
                setState(() => _pushEnabled = val);
                await PushNotificationService.setPushEnabled(val);
              },
            ),
            const SizedBox(height: AppSpacing.md),
            ListTile(
              leading: const Icon(Icons.privacy_tip_outlined),
              title: const Text('Kebijakan Privasi'),
              onTap: () => _showLegalDialog(
                'Kebijakan Privasi',
                'CoSpace mengumpulkan nama, email, dan nomor HP untuk layanan reservasi dan keanggotaan sesuai UU PDP No. 27 Tahun 2022. Anda dapat menghapus akun kapan saja.',
              ),
            ),
            ListTile(
              leading: const Icon(Icons.description_outlined),
              title: const Text('Syarat & Ketentuan'),
              onTap: () => _showLegalDialog(
                'Syarat & Ketentuan',
                'Booking yang belum dibayar dalam 1 jam dibatalkan otomatis. Pembatalan oleh Pengguna diizinkan minimal 2 jam sebelum jadwal mulai.',
              ),
            ),
            const SizedBox(height: AppSpacing.md),
            ElevatedButton(
              onPressed: widget.authController.signOut,
              child: const Text('Keluar'),
            ),
            const SizedBox(height: AppSpacing.sm),
            TextButton(
              onPressed: _deletingAccount ? null : _confirmDeleteAccount,
              style: TextButton.styleFrom(foregroundColor: AppColors.danger),
              child: Text(
                _deletingAccount ? 'Menghapus Akun...' : 'Hapus Akun Saya',
              ),
            ),
          ],
        ),
      ),
    ];

    return Scaffold(
      appBar: AppBar(title: const Text('CoSpace')),
      body: pages[_selectedIndex],
      bottomNavigationBar: NavigationBar(
        selectedIndex: _selectedIndex,
        onDestinationSelected: (idx) => setState(() => _selectedIndex = idx),
        destinations: const [
          NavigationDestination(icon: Icon(Icons.home_outlined), label: 'Beranda'),
          NavigationDestination(icon: Icon(Icons.calendar_today_outlined), label: 'Booking'),
          NavigationDestination(icon: Icon(Icons.card_membership_outlined), label: 'Membership'),
          NavigationDestination(icon: Icon(Icons.notifications_outlined), label: 'Notifikasi'),
          NavigationDestination(icon: Icon(Icons.person_outline), label: 'Profil'),
        ],
      ),
    );
  }
}

/// Shell untuk Owner di mobile: Check-in QR & ringkasan, atau status verifikasi jika belum terverifikasi.
class OwnerMobileShell extends StatelessWidget {
  const OwnerMobileShell({super.key, required this.authController});

  final AuthController authController;

  @override
  Widget build(BuildContext context) {
    final profile = authController.profile;
    final isVerified = profile?.isVerifiedOwner ?? false;

    return Scaffold(
      appBar: AppBar(
        title: Text(profile?.businessName ?? 'Owner CoSpace'),
        actions: [
          IconButton(
            tooltip: 'Keluar',
            onPressed: authController.signOut,
            icon: const Icon(Icons.logout),
          ),
        ],
      ),
      body: isVerified
          ? const OwnerCheckinScreen()
          : Padding(
              padding: const EdgeInsets.all(AppSpacing.lg),
              child: Column(
                mainAxisAlignment: MainAxisAlignment.center,
                crossAxisAlignment: CrossAxisAlignment.stretch,
                children: [
                  Container(
                    padding: const EdgeInsets.all(AppSpacing.md),
                    decoration: BoxDecoration(
                      color: AppColors.warningSurface,
                      borderRadius: BorderRadius.circular(AppRadius.md),
                      border: Border.all(color: AppColors.warning),
                    ),
                    child: Text(
                      'Status verifikasi: ${profile?.verificationStatus ?? 'menunggu'}. '
                      'Silakan lengkapi dokumen verifikasi Owner di Panel Web.',
                      style: const TextStyle(color: AppColors.warningText),
                    ),
                  ),
                ],
              ),
            ),
    );
  }
}
