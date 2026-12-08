import 'package:cospace_shared/design_tokens.dart';
import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../../core/format/app_format.dart';
import '../../core/widgets/stat_card.dart';
import '../../core/widgets/status_badge.dart';

/// Dashboard ringkas Owner di Mobile (Bagian 6: versi sempit Dashboard Web 5.1).
/// Kartu statistik 2 kolom + grafik proyeksi ringkas + daftar booking terbaru.
class OwnerDashboardMobileScreen extends StatefulWidget {
  const OwnerDashboardMobileScreen({
    super.key,
    required this.businessName,
    required this.ownerName,
    required this.onLogout,
  });

  final String businessName;
  final String ownerName;
  final VoidCallback onLogout;

  @override
  State<OwnerDashboardMobileScreen> createState() =>
      _OwnerDashboardMobileScreenState();
}

class _OwnerDashboardMobileScreenState
    extends State<OwnerDashboardMobileScreen> {
  bool _loading = true;
  int _occupancyPct = 0;
  int _todayBookingCount = 0;
  double _monthlyRevenue = 0;
  int _activeMembers = 0;
  double _availableBalance = 0;
  List<Map<String, dynamic>> _predictions = const [];
  List<Map<String, dynamic>> _recentBookings = const [];

  @override
  void initState() {
    super.initState();
    _loadDashboard();
  }

  Future<void> _loadDashboard() async {
    final user = Supabase.instance.client.auth.currentUser;
    if (user == null) return;

    setState(() => _loading = true);
    try {
      final client = Supabase.instance.client;
      final now = DateTime.now();
      final todayIso =
          '${now.year.toString().padLeft(4, '0')}-${now.month.toString().padLeft(2, '0')}-${now.day.toString().padLeft(2, '0')}';
      final monthStartIso =
          '${now.year.toString().padLeft(4, '0')}-${now.month.toString().padLeft(2, '0')}-01T00:00:00+07:00';

      final roomsRes = await client
          .from('rooms')
          .select('id')
          .eq('owner_id', user.id)
          .isFilter('deleted_at', null);

      final todayBookingsRes = await client
          .from('bookings')
          .select('id, start_time, end_time, rooms!inner(owner_id)')
          .eq('rooms.owner_id', user.id)
          .eq('date', todayIso)
          .inFilter('status', ['menunggu_bayar', 'terkonfirmasi', 'berlangsung'])
          .isFilter('deleted_at', null);

      final membersRes = await client
          .from('memberships')
          .select('id')
          .eq('owner_id', user.id)
          .eq('status', 'aktif')
          .isFilter('deleted_at', null);

      final paymentsRes = await client
          .from('payments')
          .select('amount, owner_payout_amount')
          .eq('status', 'berhasil')
          .gte('updated_at', monthStartIso)
          .isFilter('deleted_at', null);

      final walletRes = await client
          .from('owner_wallets')
          .select('available_balance')
          .eq('owner_id', user.id)
          .maybeSingle();

      final predictionsRes = await client
          .from('room_occupancy_predictions')
          .select('predict_date, predicted_bookings')
          .eq('owner_id', user.id)
          .isFilter('room_id', null)
          .gt('predict_date', todayIso)
          .order('predict_date', ascending: true)
          .limit(7);

      final recentRes = await client
          .from('bookings')
          .select(
            'id, date, start_time, end_time, status, rooms!inner(name, owner_id, price)',
          )
          .eq('rooms.owner_id', user.id)
          .isFilter('deleted_at', null)
          .order('created_at', ascending: false)
          .limit(5);

      final roomCount = (roomsRes as List<dynamic>).length;
      final todayList = todayBookingsRes as List<dynamic>;
      double bookedHours = 0;
      for (final b in todayList) {
        final start = (b['start_time'] as String).split(':');
        final end = (b['end_time'] as String).split(':');
        final sm = (int.tryParse(start[0]) ?? 0) * 60 +
            (start.length > 1 ? (int.tryParse(start[1]) ?? 0) : 0);
        final em = (int.tryParse(end[0]) ?? 0) * 60 +
            (end.length > 1 ? (int.tryParse(end[1]) ?? 0) : 0);
        if (em > sm) bookedHours += (em - sm) / 60.0;
      }
      final totalOps = roomCount * 13.0;
      final occ =
          totalOps > 0 ? ((bookedHours / totalOps) * 100).round().clamp(0, 100) : 0;

      double revenue = 0;
      for (final p in (paymentsRes as List<dynamic>)) {
        final payout = (p['owner_payout_amount'] as num?) ?? (p['amount'] as num?) ?? 0;
        revenue += payout.toDouble();
      }

      if (!mounted) return;
      setState(() {
        _occupancyPct = occ;
        _todayBookingCount = todayList.length;
        _monthlyRevenue = revenue;
        _activeMembers = (membersRes as List<dynamic>).length;
        _availableBalance =
            ((walletRes?['available_balance'] as num?) ?? 0).toDouble();
        _predictions = (predictionsRes as List<dynamic>)
            .map((e) => e as Map<String, dynamic>)
            .toList();
        _recentBookings = (recentRes as List<dynamic>)
            .map((e) => e as Map<String, dynamic>)
            .toList();
      });
    } catch (_) {
      // Tetap tampilkan ringkasan kosong bila offline
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return RefreshIndicator(
      color: AppColors.terracotta,
      onRefresh: _loadDashboard,
      child: CustomScrollView(
        slivers: [
          // Header Navy (Jangkar Visual Sisi Owner)
          SliverToBoxAdapter(
            child: Container(
              padding: EdgeInsets.fromLTRB(
                AppSpacing.mdLg,
                MediaQuery.of(context).padding.top + AppSpacing.md,
                AppSpacing.mdLg,
                AppSpacing.mdLg,
              ),
              decoration: const BoxDecoration(
                color: AppColors.navy,
                borderRadius: BorderRadius.vertical(
                  bottom: Radius.circular(AppRadius.xxl),
                ),
              ),
              child: Row(
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          children: [
                            Container(
                              width: 8,
                              height: 8,
                              decoration: const BoxDecoration(
                                color: AppColors.terracotta,
                                shape: BoxShape.circle,
                              ),
                            ),
                            const SizedBox(width: AppSpacing.xs + 2),
                            Text(
                              'CoSpace Owner',
                              style: Theme.of(context)
                                  .textTheme
                                  .labelSmall
                                  ?.copyWith(
                                    color: AppColors.primaryForeground
                                        .withValues(alpha: 0.78),
                                  ),
                            ),
                          ],
                        ),
                        const SizedBox(height: AppSpacing.xs),
                        Text(
                          widget.businessName,
                          maxLines: 1,
                          overflow: TextOverflow.ellipsis,
                          style: Theme.of(context)
                              .textTheme
                              .headlineSmall
                              ?.copyWith(color: AppColors.primaryForeground),
                        ),
                        const SizedBox(height: 2),
                        Text(
                          '${widget.ownerName} · Terverifikasi',
                          style: Theme.of(context)
                              .textTheme
                              .bodySmall
                              ?.copyWith(
                                color: AppColors.primaryForeground
                                    .withValues(alpha: 0.8),
                              ),
                        ),
                      ],
                    ),
                  ),
                  IconButton(
                    tooltip: 'Keluar',
                    onPressed: widget.onLogout,
                    icon: const Icon(
                      Icons.logout,
                      color: AppColors.primaryForeground,
                    ),
                  ),
                ],
              ),
            ),
          ),

          if (_loading)
            const SliverFillRemaining(
              hasScrollBody: false,
              child: Center(
                child: CircularProgressIndicator(color: AppColors.terracotta),
              ),
            )
          else
            SliverPadding(
              padding: const EdgeInsets.all(AppSpacing.md),
              sliver: SliverList.list(
                children: [
                  // Grid 2 Kolom StatCard (Bagian 6)
                  GridView.count(
                    shrinkWrap: true,
                    physics: const NeverScrollableScrollPhysics(),
                    crossAxisCount: 2,
                    crossAxisSpacing: AppSpacing.smMd,
                    mainAxisSpacing: AppSpacing.smMd,
                    childAspectRatio: 1.15,
                    children: [
                      StatCard(
                        label: 'Okupansi Hari Ini',
                        value: '$_occupancyPct%',
                        trend: '$_todayBookingCount booking aktif',
                        icon: Icons.apartment_outlined,
                        iconColor: AppColors.navy,
                      ),
                      StatCard(
                        label: 'Pendapatan Bulan Ini',
                        value: AppFormat.rupiah(_monthlyRevenue),
                        trend: 'Net setelah 3%',
                        icon: Icons.credit_card_outlined,
                        iconColor: AppColors.terracotta,
                      ),
                      StatCard(
                        label: 'Member Aktif',
                        value: '$_activeMembers',
                        trend: 'Keanggotaan berjalan',
                        icon: Icons.people_outline,
                        iconColor: AppColors.teal,
                      ),
                      StatCard(
                        label: 'Saldo Tersedia',
                        value: AppFormat.rupiah(_availableBalance),
                        trend: 'Siap dicairkan',
                        icon: Icons.account_balance_wallet_outlined,
                        iconColor: AppColors.success,
                      ),
                    ],
                  ),
                  const SizedBox(height: AppSpacing.md),

                  // Grafik Proyeksi Ringkas (Bagian 6: lebih pendek)
                  Container(
                    padding: const EdgeInsets.all(AppSpacing.md),
                    decoration: BoxDecoration(
                      color: AppColors.surface,
                      borderRadius: BorderRadius.circular(AppRadius.xl),
                      border: Border.all(color: AppColors.border, width: 1.2),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'Proyeksi Okupansi 7 Hari',
                          style: Theme.of(context).textTheme.titleMedium,
                        ),
                        const SizedBox(height: 2),
                        Text(
                          'Perkiraan booking per hari (Linear Regression)',
                          style: Theme.of(context).textTheme.bodySmall,
                        ),
                        const SizedBox(height: AppSpacing.md),
                        if (_predictions.isEmpty)
                          Text(
                            'Belum ada data proyeksi tersedia.',
                            style: Theme.of(context).textTheme.bodySmall,
                          )
                        else
                          _CompactBarChart(predictions: _predictions),
                      ],
                    ),
                  ),
                  const SizedBox(height: AppSpacing.md),

                  // Booking Terbaru
                  Container(
                    padding: const EdgeInsets.all(AppSpacing.md),
                    decoration: BoxDecoration(
                      color: AppColors.surface,
                      borderRadius: BorderRadius.circular(AppRadius.xl),
                      border: Border.all(color: AppColors.border, width: 1.2),
                    ),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          'Booking Terbaru',
                          style: Theme.of(context).textTheme.titleMedium,
                        ),
                        const SizedBox(height: AppSpacing.smMd),
                        if (_recentBookings.isEmpty)
                          Text(
                            'Belum ada booking masuk.',
                            style: Theme.of(context).textTheme.bodySmall,
                          )
                        else
                          for (var i = 0; i < _recentBookings.length; i++) ...[
                            _RecentBookingRow(booking: _recentBookings[i]),
                            if (i < _recentBookings.length - 1)
                              const Padding(
                                padding: EdgeInsets.symmetric(
                                  vertical: AppSpacing.sm,
                                ),
                                child: Divider(),
                              ),
                          ],
                      ],
                    ),
                  ),
                ],
              ),
            ),
        ],
      ),
    );
  }
}

class _CompactBarChart extends StatelessWidget {
  const _CompactBarChart({required this.predictions});

  final List<Map<String, dynamic>> predictions;

  @override
  Widget build(BuildContext context) {
    final values = predictions
        .map((p) => ((p['predicted_bookings'] as num?) ?? 0).toDouble())
        .toList();
    final maxVal = values.fold<double>(1, (a, b) => a > b ? a : b);

    return SizedBox(
      height: 96,
      child: Row(
        crossAxisAlignment: CrossAxisAlignment.end,
        children: [
          for (var i = 0; i < predictions.length; i++) ...[
            Expanded(
              child: Column(
                mainAxisAlignment: MainAxisAlignment.end,
                children: [
                  Expanded(
                    child: Align(
                      alignment: Alignment.bottomCenter,
                      child: FractionallySizedBox(
                        heightFactor: (values[i] / maxVal).clamp(0.18, 1.0),
                        widthFactor: 0.72,
                        child: Container(
                          decoration: const BoxDecoration(
                            gradient: LinearGradient(
                              begin: Alignment.topCenter,
                              end: Alignment.bottomCenter,
                              colors: [AppColors.teal, AppColors.navy],
                            ),
                            borderRadius: BorderRadius.vertical(
                              top: Radius.circular(AppRadius.sm),
                            ),
                          ),
                        ),
                      ),
                    ),
                  ),
                  const SizedBox(height: 6),
                  Text(
                    (predictions[i]['predict_date'] as String).substring(8, 10),
                    style: Theme.of(context).textTheme.labelSmall,
                  ),
                ],
              ),
            ),
          ],
        ],
      ),
    );
  }
}

class _RecentBookingRow extends StatelessWidget {
  const _RecentBookingRow({required this.booking});

  final Map<String, dynamic> booking;

  @override
  Widget build(BuildContext context) {
    final room = booking['rooms'] as Map<String, dynamic>?;
    final roomName = (room?['name'] as String?) ?? 'Ruangan';
    final status = (booking['status'] as String?) ?? '';

    return Row(
      children: [
        Expanded(
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text(
                roomName,
                maxLines: 1,
                overflow: TextOverflow.ellipsis,
                style: Theme.of(context).textTheme.titleSmall,
              ),
              const SizedBox(height: 2),
              Text(
                '${booking['date']} · ${(booking['start_time'] as String).substring(0, 5)}–${(booking['end_time'] as String).substring(0, 5)}',
                style: Theme.of(context).textTheme.bodySmall,
              ),
            ],
          ),
        ),
        const SizedBox(width: AppSpacing.sm),
        StatusBadge.fromStatus(status),
      ],
    );
  }
}
