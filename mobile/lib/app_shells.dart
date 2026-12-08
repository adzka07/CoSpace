import 'package:cospace_shared/design_tokens.dart';
import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import 'features/auth/auth_controller.dart';
import 'features/bookings/booking_history_screen.dart';
import 'features/checkin/owner_checkin_screen.dart';
import 'features/checkin/owner_dashboard_mobile_screen.dart';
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
    final fullName = profile?.fullName ?? 'Pengguna';
    final initials = fullName
        .trim()
        .split(' ')
        .where((s) => s.isNotEmpty)
        .map((s) => s[0])
        .take(2)
        .join()
        .toUpperCase();

    final pages = [
      RoomCatalogScreen(
        userName: fullName,
        onTapNotifications: () => setState(() => _selectedIndex = 3),
      ),
      const BookingHistoryScreen(),
      MembershipScreen(memberName: fullName),
      const NotificationsScreen(),
      // Profil Pengguna (Bagian 6: daftar baris ikon + label + chevron kanan ala 3.3)
      ListView(
        padding: EdgeInsets.fromLTRB(
          AppSpacing.md,
          MediaQuery.of(context).padding.top + AppSpacing.md,
          AppSpacing.md,
          AppSpacing.lg,
        ),
        children: [
          Text(
            'Profil Saya',
            style: Theme.of(context).textTheme.headlineMedium,
          ),
          const SizedBox(height: AppSpacing.md),
          Container(
            padding: const EdgeInsets.all(AppSpacing.mdLg),
            decoration: BoxDecoration(
              color: AppColors.surface,
              borderRadius: BorderRadius.circular(AppRadius.xl),
              border: Border.all(color: AppColors.border, width: 1.2),
            ),
            child: Row(
              children: [
                Container(
                  width: 52,
                  height: 52,
                  decoration: BoxDecoration(
                    gradient: const LinearGradient(
                      colors: [AppColors.navy, AppColors.teal],
                    ),
                    borderRadius: BorderRadius.circular(AppRadius.lg),
                  ),
                  alignment: Alignment.center,
                  child: Text(
                    initials.isEmpty ? 'CS' : initials,
                    style: Theme.of(context).textTheme.titleMedium?.copyWith(
                          color: AppColors.primaryForeground,
                        ),
                  ),
                ),
                const SizedBox(width: AppSpacing.md),
                Expanded(
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Text(
                        fullName,
                        style: Theme.of(context).textTheme.titleMedium,
                      ),
                      const SizedBox(height: 2),
                      Text(
                        profile?.phone ?? 'Belum ada nomor HP',
                        style: Theme.of(context).textTheme.bodySmall,
                      ),
                    ],
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: AppSpacing.md),
          Material(
            color: AppColors.surface,
            shape: RoundedRectangleBorder(
              borderRadius: BorderRadius.circular(AppRadius.xl),
              side: const BorderSide(color: AppColors.border, width: 1.2),
            ),
            clipBehavior: Clip.antiAlias,
            child: Column(
              children: [
                SwitchListTile(
                  secondary: Container(
                    width: 36,
                    height: 36,
                    decoration: BoxDecoration(
                      color: AppColors.teal.withValues(alpha: 0.1),
                      borderRadius: BorderRadius.circular(AppRadius.sm),
                    ),
                    child: const Icon(
                      Icons.notifications_active_outlined,
                      size: 18,
                      color: AppColors.teal,
                    ),
                  ),
                  title: Text(
                    'Notifikasi Push',
                    style: Theme.of(context).textTheme.titleSmall,
                  ),
                  subtitle: Text(
                    'Status booking, pembayaran & membership',
                    style: Theme.of(context).textTheme.bodySmall,
                  ),
                  activeThumbColor: AppColors.terracotta,
                  value: _pushEnabled,
                  onChanged: (val) async {
                    setState(() => _pushEnabled = val);
                    await PushNotificationService.setPushEnabled(val);
                  },
                ),
                const Divider(),
                ListTile(
                  leading: Container(
                    width: 36,
                    height: 36,
                    decoration: BoxDecoration(
                      color: AppColors.navy.withValues(alpha: 0.08),
                      borderRadius: BorderRadius.circular(AppRadius.sm),
                    ),
                    child: const Icon(
                      Icons.privacy_tip_outlined,
                      size: 18,
                      color: AppColors.navy,
                    ),
                  ),
                  title: Text(
                    'Kebijakan Privasi',
                    style: Theme.of(context).textTheme.titleSmall,
                  ),
                  trailing: const Icon(
                    Icons.chevron_right,
                    color: AppColors.slate,
                  ),
                  onTap: () => _showLegalDialog(
                    'Kebijakan Privasi',
                    'CoSpace mengumpulkan nama, email, dan nomor HP untuk layanan reservasi dan keanggotaan sesuai UU PDP No. 27 Tahun 2022. Anda dapat menghapus akun kapan saja.',
                  ),
                ),
                const Divider(),
                ListTile(
                  leading: Container(
                    width: 36,
                    height: 36,
                    decoration: BoxDecoration(
                      color: AppColors.navy.withValues(alpha: 0.08),
                      borderRadius: BorderRadius.circular(AppRadius.sm),
                    ),
                    child: const Icon(
                      Icons.description_outlined,
                      size: 18,
                      color: AppColors.navy,
                    ),
                  ),
                  title: Text(
                    'Syarat & Ketentuan',
                    style: Theme.of(context).textTheme.titleSmall,
                  ),
                  trailing: const Icon(
                    Icons.chevron_right,
                    color: AppColors.slate,
                  ),
                  onTap: () => _showLegalDialog(
                    'Syarat & Ketentuan',
                    'Booking yang belum dibayar dalam 1 jam dibatalkan otomatis. Pembatalan oleh Pengguna diizinkan minimal 2 jam sebelum jadwal mulai.',
                  ),
                ),
              ],
            ),
          ),
          const SizedBox(height: AppSpacing.mdLg),
          ElevatedButton.icon(
            onPressed: widget.authController.signOut,
            icon: const Icon(Icons.logout, size: 18),
            label: const Text('Keluar'),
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
    ];

    return Scaffold(
      body: pages[_selectedIndex],
      bottomNavigationBar: Container(
        decoration: const BoxDecoration(
          border: Border(top: BorderSide(color: AppColors.border)),
        ),
        child: NavigationBar(
          selectedIndex: _selectedIndex,
          onDestinationSelected: (idx) => setState(() => _selectedIndex = idx),
          destinations: const [
            NavigationDestination(
              icon: Icon(Icons.home_outlined),
              selectedIcon: Icon(Icons.home),
              label: 'Beranda',
            ),
            NavigationDestination(
              icon: Icon(Icons.calendar_today_outlined),
              selectedIcon: Icon(Icons.calendar_today),
              label: 'Booking',
            ),
            NavigationDestination(
              icon: Icon(Icons.grid_view_outlined),
              selectedIcon: Icon(Icons.grid_view),
              label: 'Membership',
            ),
            NavigationDestination(
              icon: Icon(Icons.notifications_outlined),
              selectedIcon: Icon(Icons.notifications),
              label: 'Notifikasi',
            ),
            NavigationDestination(
              icon: Icon(Icons.person_outline),
              selectedIcon: Icon(Icons.person),
              label: 'Profil',
            ),
          ],
        ),
      ),
    );
  }
}

/// Shell untuk Owner di mobile: Dashboard Ringkas + Scan QR Check-in (Mockup 4.1 & Bagian 6),
/// atau status verifikasi jika belum terverifikasi.
class OwnerMobileShell extends StatefulWidget {
  const OwnerMobileShell({super.key, required this.authController});

  final AuthController authController;

  @override
  State<OwnerMobileShell> createState() => _OwnerMobileShellState();
}

class _OwnerMobileShellState extends State<OwnerMobileShell> {
  int _selectedIndex = 0;

  @override
  Widget build(BuildContext context) {
    final profile = widget.authController.profile;
    final isVerified = profile?.isVerifiedOwner ?? false;

    if (!isVerified) {
      return Scaffold(
        appBar: AppBar(
          backgroundColor: AppColors.navy,
          foregroundColor: AppColors.primaryForeground,
          title: Text(
            profile?.businessName ?? 'Owner CoSpace',
            style: Theme.of(context)
                .textTheme
                .titleMedium
                ?.copyWith(color: AppColors.primaryForeground),
          ),
          actions: [
            IconButton(
              tooltip: 'Keluar',
              onPressed: widget.authController.signOut,
              icon: const Icon(Icons.logout),
            ),
          ],
        ),
        body: Padding(
          padding: const EdgeInsets.all(AppSpacing.lg),
          child: Center(
            child: Container(
              padding: const EdgeInsets.all(AppSpacing.mdLg),
              decoration: BoxDecoration(
                color: AppColors.warningSurface,
                borderRadius: BorderRadius.circular(AppRadius.xl),
                border: Border.all(
                  color: AppColors.warning.withValues(alpha: 0.4),
                  width: 1.2,
                ),
              ),
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  const Icon(
                    Icons.verified_user_outlined,
                    size: 40,
                    color: AppColors.warning,
                  ),
                  const SizedBox(height: AppSpacing.smMd),
                  Text(
                    'Verifikasi Owner Diperlukan',
                    style: Theme.of(context).textTheme.titleMedium?.copyWith(
                          color: AppColors.warningText,
                        ),
                  ),
                  const SizedBox(height: AppSpacing.xs),
                  Text(
                    'Status saat ini: ${profile?.verificationStatus ?? 'menunggu'}. '
                    'Silakan lengkapi dokumen verifikasi Owner di Panel Web CoSpace.',
                    textAlign: TextAlign.center,
                    style: Theme.of(context)
                        .textTheme
                        .bodySmall
                        ?.copyWith(color: AppColors.warningText),
                  ),
                ],
              ),
            ),
          ),
        ),
      );
    }

    final pages = [
      OwnerDashboardMobileScreen(
        businessName: profile?.businessName ?? 'Owner CoSpace',
        ownerName: profile?.fullName ?? 'Owner',
        onLogout: widget.authController.signOut,
      ),
      const OwnerCheckinScreen(),
    ];

    return Scaffold(
      body: pages[_selectedIndex],
      bottomNavigationBar: Container(
        decoration: const BoxDecoration(
          border: Border(top: BorderSide(color: AppColors.border)),
        ),
        child: NavigationBar(
          selectedIndex: _selectedIndex,
          onDestinationSelected: (idx) => setState(() => _selectedIndex = idx),
          destinations: const [
            NavigationDestination(
              icon: Icon(Icons.dashboard_outlined),
              selectedIcon: Icon(Icons.dashboard),
              label: 'Dashboard',
            ),
            NavigationDestination(
              icon: Icon(Icons.qr_code_scanner_outlined),
              selectedIcon: Icon(Icons.qr_code_scanner),
              label: 'Scan QR',
            ),
          ],
        ),
      ),
    );
  }
}
