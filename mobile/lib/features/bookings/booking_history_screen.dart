import 'package:cospace_shared/design_tokens.dart';
import 'package:flutter/material.dart';
import 'package:qr_flutter/qr_flutter.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../../core/format/app_format.dart';

/// Layar Riwayat Booking Pengguna dengan pembaruan Realtime & pembatalan (F-07, F-08).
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

  ({String label, Color bg, Color fg}) _statusBadge(String status) {
    switch (status) {
      case 'menunggu_bayar':
        return (
          label: '⏳ Menunggu Bayar',
          bg: AppColors.warningSurface,
          fg: AppColors.warningText,
        );
      case 'terkonfirmasi':
        return (
          label: '✓ Terkonfirmasi',
          bg: AppColors.successSurface,
          fg: AppColors.successText,
        );
      case 'berlangsung':
        return (
          label: '● Berlangsung',
          bg: AppColors.infoSurface,
          fg: AppColors.infoText,
        );
      case 'selesai':
        return (
          label: '✓ Selesai',
          bg: AppColors.disabledSurface,
          fg: AppColors.disabledText,
        );
      default:
        return (
          label: '✕ Dibatalkan',
          bg: AppColors.dangerSurface,
          fg: AppColors.dangerText,
        );
    }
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
      children: [
        SingleChildScrollView(
          scrollDirection: Axis.horizontal,
          padding: const EdgeInsets.fromLTRB(
            AppSpacing.md,
            AppSpacing.md,
            AppSpacing.md,
            AppSpacing.xs,
          ),
          child: Row(
            children: [
              for (final item in [
                ('semua', 'Semua'),
                ('aktif', 'Aktif'),
                ('selesai', 'Selesai'),
                ('dibatalkan', 'Dibatalkan'),
              ])
                Padding(
                  padding: const EdgeInsets.only(right: AppSpacing.xs),
                  child: ChoiceChip(
                    label: Text(item.$2),
                    selected: _filter == item.$1,
                    onSelected: (_) => setState(() => _filter = item.$1),
                  ),
                ),
            ],
          ),
        ),
        Expanded(
          child: _loading
              ? const Center(child: CircularProgressIndicator())
              : _errorMsg != null
                  ? Center(child: Text(_errorMsg!))
                  : filtered.isEmpty
                      ? const Center(child: Text('Belum ada riwayat booking.'))
                      : RefreshIndicator(
                          onRefresh: _loadBookings,
                          child: ListView.separated(
                            padding: const EdgeInsets.all(AppSpacing.md),
                            itemCount: filtered.length,
                            separatorBuilder: (_, _) =>
                                const SizedBox(height: AppSpacing.sm),
                            itemBuilder: (context, idx) {
                              final b = filtered[idx];
                              final room =
                                  b['rooms'] as Map<String, dynamic>?;
                              final status = (b['status'] as String?) ?? '';
                              final badge = _statusBadge(status);
                              final cancellable = _canCancel(b);

                              return Card(
                                child: Padding(
                                  padding: const EdgeInsets.all(AppSpacing.md),
                                  child: Column(
                                    crossAxisAlignment:
                                        CrossAxisAlignment.start,
                                    children: [
                                      Container(
                                        padding: const EdgeInsets.symmetric(
                                          horizontal: 8,
                                          vertical: 3,
                                        ),
                                        decoration: BoxDecoration(
                                          color: badge.bg,
                                          borderRadius: BorderRadius.circular(
                                            AppRadius.sm,
                                          ),
                                        ),
                                        child: Text(
                                          badge.label,
                                          style: TextStyle(
                                            fontSize: 12,
                                            fontWeight: FontWeight.w600,
                                            color: badge.fg,
                                          ),
                                        ),
                                      ),
                                      const SizedBox(height: AppSpacing.xs),
                                      Text(
                                        (room?['name'] as String?) ?? 'Ruangan',
                                        style: const TextStyle(
                                          fontSize: 16,
                                          fontWeight: FontWeight.bold,
                                          color: AppColors.primary,
                                        ),
                                      ),
                                      Text(
                                        '${b['date']} • ${(b['start_time'] as String).substring(0, 5)} - ${(b['end_time'] as String).substring(0, 5)} WIB',
                                        style: const TextStyle(
                                          color: AppColors.textSecondary,
                                        ),
                                      ),
                                      if (room?['price'] != null)
                                        Text(
                                          '${AppFormat.rupiah((room!['price'] as num).toDouble())}/jam',
                                          style: const TextStyle(
                                            fontSize: 12,
                                            fontWeight: FontWeight.w600,
                                            color: AppColors.accent,
                                          ),
                                        ),
                                      if (status == 'terkonfirmasi') ...[
                                        const SizedBox(height: AppSpacing.sm),
                                        ElevatedButton.icon(
                                          onPressed: () {
                                            final qrData =
                                                'cospace:checkin:v1:${b['id']}';
                                            showDialog<void>(
                                              context: context,
                                              builder: (ctx) => AlertDialog(
                                                title: const Text('QR Check-in'),
                                                content: Column(
                                                  mainAxisSize: MainAxisSize.min,
                                                  children: [
                                                    SizedBox(
                                                      width: 180,
                                                      height: 180,
                                                      child: QrImageView(
                                                        data: qrData,
                                                        version: QrVersions.auto,
                                                        backgroundColor:
                                                            AppColors.surface,
                                                      ),
                                                    ),
                                                    const SizedBox(height: 8),
                                                    const Text(
                                                      'Tunjukkan QR ini ke Owner saat tiba di lokasi.',
                                                      textAlign: TextAlign.center,
                                                      style: TextStyle(fontSize: 12),
                                                    ),
                                                  ],
                                                ),
                                                actions: [
                                                  TextButton(
                                                    onPressed: () =>
                                                        Navigator.of(ctx).pop(),
                                                    child: const Text('Tutup'),
                                                  ),
                                                ],
                                              ),
                                            );
                                          },
                                          icon: const Icon(Icons.qr_code),
                                          label: const Text('Tampilkan QR Check-in'),
                                        ),
                                      ],
                                      if (cancellable) ...[
                                        const SizedBox(height: AppSpacing.sm),
                                        OutlinedButton(
                                          onPressed: () => _cancelBooking(
                                            b['id'] as String,
                                          ),
                                          child: const Text('Batalkan Booking'),
                                        ),
                                      ],
                                    ],
                                  ),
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
