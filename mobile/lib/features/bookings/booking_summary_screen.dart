import 'package:cospace_shared/cospace_shared.dart';
import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../../core/format/app_format.dart';
import '../rooms/room_models.dart';
import 'midtrans_webview_screen.dart';

/// Layar Ringkasan Booking sebelum membuka Midtrans Snap (Mockup 3.3).
/// Tidak menampilkan radio metode bayar karena Midtrans Snap menangani pemilihan pembayaran.
class BookingSummaryScreen extends StatefulWidget {
  const BookingSummaryScreen({
    super.key,
    required this.room,
    required this.dateIso,
    required this.dateLabel,
    required this.startTime,
    required this.endTime,
    required this.durationHours,
    required this.totalAmount,
  });

  final RoomModel room;
  final String dateIso;
  final String dateLabel;
  final String startTime;
  final String endTime;
  final int durationHours;
  final num totalAmount;

  @override
  State<BookingSummaryScreen> createState() => _BookingSummaryScreenState();
}

class _BookingSummaryScreenState extends State<BookingSummaryScreen> {
  bool _submitting = false;

  Future<void> _proceedToMidtrans() async {
    setState(() => _submitting = true);
    try {
      final res = await Supabase.instance.client.functions.invoke(
        ApiConstants.fnCreateBookingAndPayment,
        body: {
          'room_id': widget.room.id,
          'date': widget.dateIso,
          'start_time': widget.startTime,
          'end_time': widget.endTime,
        },
      );

      final data = res.data as Map<String, dynamic>?;
      final redirectUrl = data?['midtrans_redirect_url'] as String?;
      final invoiceNo = (data?['invoice_no'] as String?) ?? 'Invoice';

      if (redirectUrl != null && mounted) {
        await Navigator.of(context).pushReplacement(
          MaterialPageRoute(
            builder: (_) => MidtransWebViewScreen(
              redirectUrl: redirectUrl,
              invoiceNo: invoiceNo,
            ),
          ),
        );
      }
    } on FunctionException catch (e) {
      final details = e.details;
      final msg = details is Map && details['error'] is String
          ? details['error'] as String
          : 'Gagal membuat booking. Silakan coba lagi.';
      if (mounted) {
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(msg)));
      }
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Gagal terhubung ke server booking.')),
        );
      }
    } finally {
      if (mounted) setState(() => _submitting = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return Scaffold(
      appBar: AppBar(
        title: const Text('Ringkasan Booking'),
        backgroundColor: AppColors.surface,
        leading: Padding(
          padding: const EdgeInsets.all(AppSpacing.sm),
          child: InkWell(
            onTap: () => Navigator.of(context).pop(),
            borderRadius: BorderRadius.circular(AppRadius.md),
            child: Container(
              decoration: BoxDecoration(
                color: AppColors.cream,
                borderRadius: BorderRadius.circular(AppRadius.md),
              ),
              child: const Icon(Icons.arrow_back, size: 20, color: AppColors.ink),
            ),
          ),
        ),
      ),
      body: ListView(
        padding: const EdgeInsets.all(AppSpacing.md),
        children: [
          // Kartu Ringkasan Booking (Mockup 3.3)
          Container(
            padding: const EdgeInsets.all(AppSpacing.mdLg),
            decoration: BoxDecoration(
              color: AppColors.surface,
              borderRadius: BorderRadius.circular(AppRadius.xl),
              border: Border.all(color: AppColors.border, width: 1.2),
            ),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                Text(
                  'RINGKASAN BOOKING',
                  style: Theme.of(context).textTheme.labelMedium?.copyWith(
                        color: AppColors.slate,
                        letterSpacing: 0.6,
                        fontWeight: FontWeight.w700,
                      ),
                ),
                const SizedBox(height: AppSpacing.md),
                _SummaryRow(label: 'Ruangan', value: widget.room.name),
                const SizedBox(height: AppSpacing.smMd),
                _SummaryRow(
                  label: 'Lokasi',
                  value: widget.room.businessName != null
                      ? '${widget.room.city} · ${widget.room.businessName}'
                      : widget.room.city,
                ),
                const SizedBox(height: AppSpacing.smMd),
                _SummaryRow(
                  label: 'Jadwal',
                  value:
                      '${widget.dateLabel} · ${widget.startTime}–${widget.endTime}',
                ),
                const SizedBox(height: AppSpacing.smMd),
                _SummaryRow(
                  label: 'Durasi',
                  value: '${widget.durationHours} jam',
                ),
                const Padding(
                  padding: EdgeInsets.symmetric(vertical: AppSpacing.md),
                  child: Divider(),
                ),
                _SummaryRow(
                  label: 'Subtotal (${widget.durationHours} jam)',
                  value: AppFormat.rupiah(widget.totalAmount),
                ),
                const Padding(
                  padding: EdgeInsets.symmetric(vertical: AppSpacing.md),
                  child: Divider(),
                ),
                Row(
                  mainAxisAlignment: MainAxisAlignment.spaceBetween,
                  children: [
                    Text(
                      'Total bayar',
                      style: Theme.of(context).textTheme.titleMedium,
                    ),
                    Text(
                      AppFormat.rupiah(widget.totalAmount),
                      style: Theme.of(context).textTheme.titleLarge?.copyWith(
                            color: AppColors.terracotta,
                            fontWeight: FontWeight.w700,
                          ),
                    ),
                  ],
                ),
              ],
            ),
          ),
          const SizedBox(height: AppSpacing.md),

          // Kotak Peringatan Kuning Konsisten (Mockup 3.3)
          Container(
            padding: const EdgeInsets.all(AppSpacing.md),
            decoration: BoxDecoration(
              color: AppColors.warningSurface,
              borderRadius: BorderRadius.circular(AppRadius.lg),
              border: Border.all(
                color: AppColors.warning.withValues(alpha: 0.35),
                width: 1.2,
              ),
            ),
            child: Row(
              crossAxisAlignment: CrossAxisAlignment.start,
              children: [
                const Icon(
                  Icons.warning_amber_rounded,
                  size: 20,
                  color: AppColors.warning,
                ),
                const SizedBox(width: AppSpacing.smMd),
                Expanded(
                  child: Text(
                    'Selesaikan pembayaran dalam 60 menit melalui Midtrans Snap (QRIS, Virtual Account, e-wallet, atau kartu), atau slot ruangan akan dilepas otomatis untuk pengguna lain.',
                    style: Theme.of(context).textTheme.bodySmall?.copyWith(
                          color: AppColors.warningText,
                          height: 1.45,
                        ),
                  ),
                ),
              ],
            ),
          ),
        ],
      ),
      bottomNavigationBar: Container(
        padding: EdgeInsets.fromLTRB(
          AppSpacing.md,
          AppSpacing.smMd,
          AppSpacing.md,
          AppSpacing.md + MediaQuery.of(context).padding.bottom,
        ),
        decoration: const BoxDecoration(
          color: AppColors.surface,
          border: Border(top: BorderSide(color: AppColors.border)),
        ),
        child: Row(
          children: [
            Expanded(
              child: Column(
                mainAxisSize: MainAxisSize.min,
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    'Total bayar',
                    style: Theme.of(context).textTheme.labelSmall,
                  ),
                  const SizedBox(height: 2),
                  Text(
                    AppFormat.rupiah(widget.totalAmount),
                    style: Theme.of(context).textTheme.titleLarge?.copyWith(
                          color: AppColors.terracotta,
                          fontWeight: FontWeight.w700,
                        ),
                  ),
                ],
              ),
            ),
            const SizedBox(width: AppSpacing.md),
            Expanded(
              child: ElevatedButton(
                onPressed: _submitting ? null : _proceedToMidtrans,
                child: Text(
                  _submitting ? 'Memproses...' : 'Lanjutkan ke Pembayaran',
                  textAlign: TextAlign.center,
                ),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _SummaryRow extends StatelessWidget {
  const _SummaryRow({required this.label, required this.value});

  final String label;
  final String value;

  @override
  Widget build(BuildContext context) {
    return Row(
      crossAxisAlignment: CrossAxisAlignment.start,
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      children: [
        Text(
          label,
          style: Theme.of(context)
              .textTheme
              .bodyMedium
              ?.copyWith(color: AppColors.slate),
        ),
        const SizedBox(width: AppSpacing.md),
        Flexible(
          child: Text(
            value,
            textAlign: TextAlign.end,
            style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                  fontWeight: FontWeight.w600,
                  color: AppColors.ink,
                ),
          ),
        ),
      ],
    );
  }
}
