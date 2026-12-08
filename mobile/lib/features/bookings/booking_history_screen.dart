import 'package:cospace_shared/design_tokens.dart';
import 'package:flutter/material.dart';
import 'package:qr_flutter/qr_flutter.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../../core/format/app_format.dart';
import '../../core/widgets/room_card.dart';
import '../../core/widgets/status_badge.dart';

/// Layar Riwayat Booking Pengguna dengan pembaruan Realtime & pembatalan (Bagian 6: pola 3.1 + 5.1).
class BookingHistoryScreen extends StatefulWidget {
  const BookingHistoryScreen({super.key});

  @override
  State<BookingHistoryScreen> createState() => _BookingHistoryScreenState();
}

class _BookingHistoryScreenState extends State<BookingHistoryScreen> {
  bool _loading = true;
  String? _errorMsg;
  List<Map<String, dynamic>> _bookings = const [];
  String _filter = 'semua';
  RealtimeChannel? _channel;

  @override
  void initState() {
    super.initState();
    _loadBookings();
    _subscribeRealtime();
  }

  @override
  void dispose() {
    if (_channel != null) {
      Supabase.instance.client.removeChannel(_channel!);
    }
    super.dispose();
  }

  Future<void> _loadBookings() async {
    final user = Supabase.instance.client.auth.currentUser;
    if (user == null) return;

    setState(() {
      _loading = true;
      _errorMsg = null;
    });

    try {
      final rows = await Supabase.instance.client
          .from('bookings')
          .select('*, rooms(name, city, type, price)')
          .eq('user_id', user.id)
          .isFilter('deleted_at', null)
          .order('date', ascending: false)
          .order('start_time', ascending: false);

      if (!mounted) return;
      setState(() {
        _bookings = (rows as List<dynamic>)
            .map((e) => e as Map<String, dynamic>)
            .toList();
      });
    } catch (_) {
      if (!mounted) return;
      setState(() => _errorMsg = 'Gagal memuat riwayat booking.');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  void _subscribeRealtime() {
    final user = Supabase.instance.client.auth.currentUser;
    if (user == null) return;

    _channel = Supabase.instance.client
        .channel('mobile-user-bookings-${user.id}')
        .onPostgresChanges(
          event: PostgresChangeEvent.all,
          schema: 'public',
          table: 'bookings',
          filter: PostgresChangeFilter(
            type: PostgresChangeFilterType.eq,
            column: 'user_id',
            value: user.id,
          ),
          callback: (_) => _loadBookings(),
        )
        .subscribe();
  }

  bool _canCancel(Map<String, dynamic> booking) {
    final status = booking['status'] as String?;
    if (status != 'menunggu_bayar' && status != 'terkonfirmasi') return false;
    final date = booking['date'] as String;
    final startTime = (booking['start_time'] as String).substring(0, 5);
    final start = DateTime.tryParse('${date}T$startTime:00+07:00');
    if (start == null) return false;
    return start.difference(DateTime.now()).inMinutes >= 120;
  }

  Future<void> _cancelBooking(String bookingId) async {
    final confirmed = await showDialog<bool>(
      context: context,
      builder: (ctx) => AlertDialog(
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(AppRadius.xl),
        ),
        title: const Text('Batalkan Booking?'),
        content: const Text(
          'Slot ruangan akan dilepas kembali untuk pengguna lain.',
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(false),
            child: const Text('Tidak'),
          ),
          ElevatedButton(
            style: ElevatedButton.styleFrom(
              backgroundColor: AppColors.danger,
              minimumSize: const Size(120, 42),
            ),
            onPressed: () => Navigator.of(ctx).pop(true),
            child: const Text('Ya, Batalkan'),
          ),
        ],
      ),
    );
    if (confirmed != true) return;

    try {
      await Supabase.instance.client
          .from('bookings')
          .update({'status': 'dibatalkan'})
          .eq('id', bookingId);
      await _loadBookings();
    } catch (_) {
      if (!mounted) return;
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(content: Text('Gagal membatalkan booking.')),
      );
    }
  }

  void _showCheckinQr(String bookingId, String roomName) {
    final qrData = 'cospace:checkin:v1:$bookingId';
    showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(AppRadius.xl),
        ),
        title: Text('QR Check-in · $roomName', textAlign: TextAlign.center),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              padding: const EdgeInsets.all(AppSpacing.smMd),
              decoration: BoxDecoration(
                color: AppColors.surface,
                borderRadius: BorderRadius.circular(AppRadius.lg),
                border: Border.all(color: AppColors.border),
              ),
              child: QrImageView(
                data: qrData,
                version: QrVersions.auto,
                size: 180,
                backgroundColor: AppColors.surface,
              ),
            ),
            const SizedBox(height: AppSpacing.smMd),
            Text(
              'Tunjukkan QR ini ke Owner saat tiba di lokasi.',
              textAlign: TextAlign.center,
              style: Theme.of(ctx).textTheme.bodySmall,
            ),
          ],
        ),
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
    final filtered = _bookings.where((b) {
      final status = b['status'] as String?;
      if (_filter == 'semua') return true;
      if (_filter == 'aktif') {
        return status == 'menunggu_bayar' ||
            status == 'terkonfirmasi' ||
            status == 'berlangsung';
      }
      return status == _filter;
    }).toList();

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Padding(
          padding: EdgeInsets.fromLTRB(
            AppSpacing.md,
            MediaQuery.of(context).padding.top + AppSpacing.md,
            AppSpacing.md,
            AppSpacing.smMd,
          ),
          child: Text(
            'Riwayat Booking',
            style: Theme.of(context).textTheme.headlineMedium,
          ),
        ),
        SizedBox(
          height: 38,
          child: ListView(
            scrollDirection: Axis.horizontal,
            padding: const EdgeInsets.symmetric(horizontal: AppSpacing.md),
            children: [
              for (final item in [
                ('semua', 'Semua'),
                ('aktif', 'Aktif'),
                ('selesai', 'Selesai'),
                ('dibatalkan', 'Dibatalkan'),
              ]) ...[
                Material(
                  color: _filter == item.$1
                      ? AppColors.terracotta
                      : AppColors.surface,
                  borderRadius: BorderRadius.circular(AppRadius.full),
                  child: InkWell(
                    onTap: () => setState(() => _filter = item.$1),
                    borderRadius: BorderRadius.circular(AppRadius.full),
                    child: Container(
                      padding: const EdgeInsets.symmetric(
                        horizontal: AppSpacing.md,
                        vertical: AppSpacing.sm,
                      ),
                      decoration: BoxDecoration(
                        borderRadius: BorderRadius.circular(AppRadius.full),
                        border: Border.all(
                          color: _filter == item.$1
                              ? AppColors.terracotta
                              : AppColors.border,
                          width: 1.2,
                        ),
                      ),
                      alignment: Alignment.center,
                      child: Text(
                        item.$2,
                        style: Theme.of(context).textTheme.labelMedium?.copyWith(
                              color: _filter == item.$1
                                  ? AppColors.accentForeground
                                  : AppColors.ink,
                            ),
                      ),
                    ),
                  ),
                ),
                const SizedBox(width: AppSpacing.sm),
              ],
            ],
          ),
        ),
        const SizedBox(height: AppSpacing.sm),
        Expanded(
          child: _loading
              ? const Center(
                  child: CircularProgressIndicator(color: AppColors.terracotta),
                )
              : _errorMsg != null
                  ? Center(
                      child: Text(
                        _errorMsg!,
                        style: const TextStyle(color: AppColors.dangerText),
                      ),
                    )
                  : filtered.isEmpty
                      ? Center(
                          child: Text(
                            'Belum ada riwayat booking.',
                            style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                                  color: AppColors.slate,
                                ),
                          ),
                        )
                      : RefreshIndicator(
                          color: AppColors.terracotta,
                          onRefresh: _loadBookings,
                          child: ListView.separated(
                            padding: const EdgeInsets.all(AppSpacing.md),
                            itemCount: filtered.length,
                            separatorBuilder: (_, _) =>
                                const SizedBox(height: AppSpacing.smMd),
                            itemBuilder: (context, idx) {
                              final b = filtered[idx];
                              final room =
                                  b['rooms'] as Map<String, dynamic>?;
                              final roomName =
                                  (room?['name'] as String?) ?? 'Ruangan';
                              final roomType =
                                  (room?['type'] as String?) ?? 'hot_desk';
                              final status = (b['status'] as String?) ?? '';
                              final cancellable = _canCancel(b);
                              final gradientColors =
                                  RoomCard.placeholderGradientForType(roomType);

                              return Container(
                                padding: const EdgeInsets.all(AppSpacing.md),
                                decoration: BoxDecoration(
                                  color: AppColors.surface,
                                  borderRadius:
                                      BorderRadius.circular(AppRadius.xl),
                                  border: Border.all(
                                    color: AppColors.border,
                                    width: 1.2,
                                  ),
                                ),
                                child: Column(
                                  crossAxisAlignment: CrossAxisAlignment.start,
                                  children: [
                                    Row(
                                      crossAxisAlignment:
                                          CrossAxisAlignment.start,
                                      children: [
                                        // Foto kecil / thumbnail ruangan (Bagian 6)
                                        Container(
                                          width: 56,
                                          height: 56,
                                          decoration: BoxDecoration(
                                            gradient: LinearGradient(
                                              begin: Alignment.topLeft,
                                              end: Alignment.bottomRight,
                                              colors: gradientColors,
                                            ),
                                            borderRadius: BorderRadius.circular(
                                              AppRadius.md,
                                            ),
                                          ),
                                          child: Icon(
                                            Icons.meeting_room_outlined,
                                            size: 24,
                                            color: AppColors.primaryForeground
                                                .withValues(alpha: 0.8),
                                          ),
                                        ),
                                        const SizedBox(width: AppSpacing.smMd),
                                        Expanded(
                                          child: Column(
                                            crossAxisAlignment:
                                                CrossAxisAlignment.start,
                                            children: [
                                              Text(
                                                roomName,
                                                maxLines: 1,
                                                overflow: TextOverflow.ellipsis,
                                                style: Theme.of(context)
                                                    .textTheme
                                                    .titleMedium,
                                              ),
                                              const SizedBox(height: 2),
                                              Text(
                                                '${b['date']} · ${(b['start_time'] as String).substring(0, 5)}–${(b['end_time'] as String).substring(0, 5)}',
                                                style: Theme.of(context)
                                                    .textTheme
                                                    .bodySmall,
                                              ),
                                              if (room?['price'] != null) ...[
                                                const SizedBox(height: 4),
                                                Text(
                                                  '${AppFormat.rupiah((room!['price'] as num).toDouble())}/jam',
                                                  style: Theme.of(context)
                                                      .textTheme
                                                      .labelMedium
                                                      ?.copyWith(
                                                        color:
                                                            AppColors.terracotta,
                                                        fontWeight:
                                                            FontWeight.w700,
                                                      ),
                                                ),
                                              ],
                                            ],
                                          ),
                                        ),
                                        const SizedBox(width: AppSpacing.sm),
                                        StatusBadge.fromStatus(status),
                                      ],
                                    ),
                                    if (status == 'terkonfirmasi' ||
                                        cancellable) ...[
                                      const Padding(
                                        padding: EdgeInsets.symmetric(
                                          vertical: AppSpacing.smMd,
                                        ),
                                        child: Divider(),
                                      ),
                                      Row(
                                        children: [
                                          if (status == 'terkonfirmasi')
                                            Expanded(
                                              child: ElevatedButton.icon(
                                                onPressed: () => _showCheckinQr(
                                                  b['id'] as String,
                                                  roomName,
                                                ),
                                                style: ElevatedButton.styleFrom(
                                                  minimumSize:
                                                      const Size(0, 42),
                                                ),
                                                icon: const Icon(
                                                  Icons.qr_code,
                                                  size: 18,
                                                ),
                                                label: const Text('QR Check-in'),
                                              ),
                                            ),
                                          if (status == 'terkonfirmasi' &&
                                              cancellable)
                                            const SizedBox(width: AppSpacing.sm),
                                          if (cancellable)
                                            OutlinedButton(
                                              onPressed: () => _cancelBooking(
                                                b['id'] as String,
                                              ),
                                              style: OutlinedButton.styleFrom(
                                                foregroundColor:
                                                    AppColors.dangerText,
                                                side: BorderSide(
                                                  color: AppColors.danger
                                                      .withValues(alpha: 0.35),
                                                ),
                                                minimumSize: const Size(0, 42),
                                              ),
                                              child: const Text('Batalkan'),
                                            ),
                                        ],
                                      ),
                                    ],
                                  ],
                                ),
                              );
                            },
                          ),
                        ),
        ),
      ],
    );
  }
}
