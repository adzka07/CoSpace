import 'package:cospace_shared/cospace_shared.dart';
import 'package:flutter/material.dart';
import 'package:mobile_scanner/mobile_scanner.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../../core/widgets/status_badge.dart';

/// Data pratinjau QR sebelum Owner menekan tombol "Konfirmasi Check-in" (Mockup 4.1).
class _DetectedQrPreview {
  const _DetectedQrPreview({
    required this.rawPayload,
    required this.codeLabel,
    required this.roomName,
    required this.guestName,
    required this.scheduleLabel,
    required this.statusLabel,
    required this.isPaidOrActive,
  });

  final String rawPayload;
  final String codeLabel;
  final String roomName;
  final String guestName;
  final String scheduleLabel;
  final String statusLabel;
  final bool isPaidOrActive;
}

/// Layar Scan QR Check-in khusus Owner di lokasi (Mockup 4.1).
/// Menampilkan bingkai sudut (corner brackets), garis pemindai terracotta, input kode manual,
/// dan bottom sheet konfirmasi visual sebelum mengeksekusi Edge Function check-in.
class OwnerCheckinScreen extends StatefulWidget {
  const OwnerCheckinScreen({super.key});

  @override
  State<OwnerCheckinScreen> createState() => _OwnerCheckinScreenState();
}

class _OwnerCheckinScreenState extends State<OwnerCheckinScreen> {
  final MobileScannerController _scannerController = MobileScannerController();
  final TextEditingController _manualController = TextEditingController();

  bool _scannerActive = true;
  bool _loadingPreview = false;
  bool _processing = false;
  _DetectedQrPreview? _detected;
  String? _lastResultMessage;
  bool _lastResultSuccess = false;

  @override
  void dispose() {
    _scannerController.dispose();
    _manualController.dispose();
    super.dispose();
  }

  /// Muat pratinjau booking agar Owner melihat informasi lengkap sebelum konfirmasi check-in.
  Future<void> _onCodeDetected(String rawPayload) async {
    final trimmed = rawPayload.trim();
    if (trimmed.isEmpty || _loadingPreview || _processing) return;
    if (_detected?.rawPayload == trimmed) return;

    setState(() {
      _loadingPreview = true;
      _lastResultMessage = null;
    });

    try {
      String? bookingId;
      if (trimmed.startsWith('cospace:checkin:v1:')) {
        bookingId = trimmed.replaceFirst('cospace:checkin:v1:', '').trim();
      } else if (trimmed.length >= 32 && !trimmed.contains(':')) {
        bookingId = trimmed;
      }

      if (bookingId != null && bookingId.isNotEmpty) {
        final row = await Supabase.instance.client
            .from('bookings')
            .select(
              'id, date, start_time, end_time, status, rooms(name), profiles!bookings_user_id_fkey(full_name)',
            )
            .eq('id', bookingId)
            .maybeSingle();

        if (row != null) {
          final room = row['rooms'] as Map<String, dynamic>?;
          final userProfile = row['profiles'] as Map<String, dynamic>?;
          final status = (row['status'] as String?) ?? '';
          final startStr = ((row['start_time'] as String?) ?? '00:00');
          final endStr = ((row['end_time'] as String?) ?? '00:00');

          if (!mounted) return;
          setState(() {
            _detected = _DetectedQrPreview(
              rawPayload: trimmed,
              codeLabel: 'Booking #${bookingId!.substring(0, 6).toUpperCase()}',
              roomName: (room?['name'] as String?) ?? 'Ruangan',
              guestName: (userProfile?['full_name'] as String?) ?? 'Pengguna',
              scheduleLabel:
                  '${row['date']} · ${startStr.substring(0, 5)}–${endStr.substring(0, 5)}',
              statusLabel: status == 'terkonfirmasi' ? 'Lunas' : status,
              isPaidOrActive: status == 'terkonfirmasi',
            );
          });
          return;
        }
      }

      // Fallback untuk QR membership atau kode lain yang tetap divalidasi oleh Edge Function
      final shortCode = trimmed.length > 14
          ? '${trimmed.substring(0, 14)}...'
          : trimmed;
      if (!mounted) return;
      setState(() {
        _detected = _DetectedQrPreview(
          rawPayload: trimmed,
          codeLabel: 'Kode $shortCode',
          roomName: trimmed.startsWith('cospace:membership:')
              ? 'Kartu Membership Digital'
              : 'Booking Check-in',
          guestName: 'Terverifikasi saat konfirmasi',
          scheduleLabel: 'Hari ini',
          statusLabel: 'Siap dicek',
          isPaidOrActive: true,
        );
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _detected = _DetectedQrPreview(
          rawPayload: trimmed,
          codeLabel: trimmed.length > 12 ? trimmed.substring(0, 12) : trimmed,
          roomName: 'Kode Booking Terdeteksi',
          guestName: 'Akan divalidasi server',
          scheduleLabel: '—',
          statusLabel: 'Siap konfirmasi',
          isPaidOrActive: true,
        );
      });
    } finally {
      if (mounted) setState(() => _loadingPreview = false);
    }
  }

  Future<void> _confirmCheckin() async {
    final target = _detected;
    if (target == null || _processing) return;

    setState(() {
      _processing = true;
      _lastResultMessage = null;
    });

    try {
      final res = await Supabase.instance.client.functions.invoke(
        ApiConstants.fnCheckin,
        body: {'qr_payload': target.rawPayload},
      );
      final data = res.data as Map<String, dynamic>?;
      final roomName = (data?['room_name'] as String?) ?? target.roomName;
      final guestName = (data?['guest_name'] as String?) ?? target.guestName;

      if (!mounted) return;
      setState(() {
        _lastResultSuccess = true;
        _lastResultMessage =
            'Check-in berhasil! $guestName — $roomName (Berlangsung).';
        _detected = null;
        _manualController.clear();
      });
    } on FunctionException catch (e) {
      final details = e.details;
      final msg = details is Map && details['error'] is String
          ? details['error'] as String
          : 'Check-in gagal. Pastikan QR valid dan booking sudah lunas.';
      if (!mounted) return;
      setState(() {
        _lastResultSuccess = false;
        _lastResultMessage = msg;
        _detected = null;
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _lastResultSuccess = false;
        _lastResultMessage = 'Gagal terhubung ke server check-in.';
        _detected = null;
      });
    } finally {
      if (mounted) setState(() => _processing = false);
    }
  }

  Future<void> _openManualInputSheet() async {
    _manualController.clear();
    final submitted = await showModalBottomSheet<String>(
      context: context,
      isScrollControlled: true,
      backgroundColor: AppColors.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(AppRadius.xxl)),
      ),
      builder: (ctx) => Padding(
        padding: EdgeInsets.fromLTRB(
          AppSpacing.mdLg,
          AppSpacing.mdLg,
          AppSpacing.mdLg,
          MediaQuery.of(ctx).viewInsets.bottom + AppSpacing.lg,
        ),
        child: Column(
          mainAxisSize: MainAxisSize.min,
          crossAxisAlignment: CrossAxisAlignment.stretch,
          children: [
            Text(
              'Masukkan Kode Booking Manual',
              style: Theme.of(ctx).textTheme.titleMedium,
            ),
            const SizedBox(height: AppSpacing.xs),
            Text(
              'Tempel ID booking atau payload QR dari Pengguna.',
              style: Theme.of(ctx).textTheme.bodySmall,
            ),
            const SizedBox(height: AppSpacing.md),
            TextField(
              controller: _manualController,
              autofocus: true,
              decoration: const InputDecoration(
                hintText: 'cospace:checkin:v1:... atau ID booking',
              ),
            ),
            const SizedBox(height: AppSpacing.md),
            ElevatedButton(
              onPressed: () =>
                  Navigator.of(ctx).pop(_manualController.text.trim()),
              child: const Text('Periksa Kode Booking'),
            ),
          ],
        ),
      ),
    );

    if (submitted != null && submitted.isNotEmpty) {
      await _onCodeDetected(submitted);
    }
  }

  @override
  Widget build(BuildContext context) {
    final topPad = MediaQuery.of(context).padding.top;

    return Container(
      color: AppColors.navyDark,
      child: Stack(
        fit: StackFit.expand,
        children: [
          // Latar Kamera Live / Placeholder Gelap
          if (_scannerActive)
            MobileScanner(
              controller: _scannerController,
              onDetect: (capture) {
                final code = capture.barcodes.firstOrNull?.rawValue;
                if (code != null && !_loadingPreview && !_processing) {
                  _onCodeDetected(code);
                }
              },
            )
          else
            Container(
              color: AppColors.navyDark,
              alignment: Alignment.center,
              child: Column(
                mainAxisSize: MainAxisSize.min,
                children: [
                  Icon(
                    Icons.qr_code_scanner,
                    size: 56,
                    color: AppColors.primaryForeground.withValues(alpha: 0.4),
                  ),
                  const SizedBox(height: AppSpacing.smMd),
                  OutlinedButton(
                    onPressed: () => setState(() => _scannerActive = true),
                    style: OutlinedButton.styleFrom(
                      foregroundColor: AppColors.primaryForeground,
                      side: BorderSide(
                        color: AppColors.primaryForeground
                            .withValues(alpha: 0.35),
                      ),
                    ),
                    child: const Text('Aktifkan Kamera'),
                  ),
                ],
              ),
            ),

          // Dimming Overlay + Corner Brackets + Terracotta Scan Line (Mockup 4.1)
          IgnorePointer(
            child: CustomPaint(
              painter: _ScannerOverlayPainter(),
              child: const SizedBox.expand(),
            ),
          ),

          // Top Bar Overlay
          Positioned(
            top: topPad + AppSpacing.smMd,
            left: AppSpacing.md,
            right: AppSpacing.md,
            child: Row(
              mainAxisAlignment: MainAxisAlignment.spaceBetween,
              children: [
                _CircleOverlayButton(
                  icon: _scannerActive
                      ? Icons.videocam_off_outlined
                      : Icons.videocam_outlined,
                  tooltip: _scannerActive ? 'Jeda Kamera' : 'Buka Kamera',
                  onTap: () => setState(() => _scannerActive = !_scannerActive),
                ),
                Text(
                  'Scan QR Check-in',
                  style: Theme.of(context).textTheme.titleMedium?.copyWith(
                        color: AppColors.primaryForeground,
                        fontSize: 17,
                      ),
                ),
                _CircleOverlayButton(
                  icon: Icons.keyboard_outlined,
                  tooltip: 'Input Manual',
                  onTap: _openManualInputSheet,
                ),
              ],
            ),
          ),

          // Banner Hasil Check-in Terakhir (Sukses / Gagal)
          if (_lastResultMessage != null)
            Positioned(
              top: topPad + 66,
              left: AppSpacing.md,
              right: AppSpacing.md,
              child: Container(
                padding: const EdgeInsets.all(AppSpacing.smMd),
                decoration: BoxDecoration(
                  color: _lastResultSuccess
                      ? AppColors.successSurface
                      : AppColors.dangerSurface,
                  borderRadius: BorderRadius.circular(AppRadius.lg),
                  border: Border.all(
                    color: _lastResultSuccess
                        ? AppColors.success
                        : AppColors.danger,
                  ),
                ),
                child: Row(
                  children: [
                    Icon(
                      _lastResultSuccess
                          ? Icons.check_circle_outline
                          : Icons.error_outline,
                      size: 18,
                      color: _lastResultSuccess
                          ? AppColors.successText
                          : AppColors.dangerText,
                    ),
                    const SizedBox(width: AppSpacing.sm),
                    Expanded(
                      child: Text(
                        _lastResultMessage!,
                        style: Theme.of(context).textTheme.bodySmall?.copyWith(
                              color: _lastResultSuccess
                                  ? AppColors.successText
                                  : AppColors.dangerText,
                              fontWeight: FontWeight.w600,
                            ),
                      ),
                    ),
                    InkWell(
                      onTap: () => setState(() => _lastResultMessage = null),
                      child: Icon(
                        Icons.close,
                        size: 16,
                        color: _lastResultSuccess
                            ? AppColors.successText
                            : AppColors.dangerText,
                      ),
                    ),
                  ],
                ),
              ),
            ),

          // Teks Petunjuk & Tautan Input Manual di bawah frame (Mockup 4.1)
          Positioned(
            left: AppSpacing.mdLg,
            right: AppSpacing.mdLg,
            bottom: _detected != null ? 296 : AppSpacing.xl,
            child: Column(
              mainAxisSize: MainAxisSize.min,
              children: [
                Text(
                  _loadingPreview
                      ? 'Membaca informasi booking...'
                      : 'Arahkan kamera ke QR code booking Pengguna',
                  textAlign: TextAlign.center,
                  style: Theme.of(context).textTheme.bodySmall?.copyWith(
                        color: AppColors.primaryForeground
                            .withValues(alpha: 0.85),
                      ),
                ),
                const SizedBox(height: AppSpacing.sm),
                GestureDetector(
                  onTap: _openManualInputSheet,
                  child: Text(
                    'Masukkan kode booking manual',
                    style: Theme.of(context).textTheme.labelLarge?.copyWith(
                          color: AppColors.primaryForeground,
                          decoration: TextDecoration.underline,
                          decorationColor: AppColors.primaryForeground,
                        ),
                  ),
                ),
              ],
            ),
          ),

          // Kartu Bottom Sheet Konfirmasi Visual Setelah QR Terdeteksi (Mockup 4.1)
          if (_detected != null)
            Positioned(
              left: 0,
              right: 0,
              bottom: 0,
              child: Container(
                padding: const EdgeInsets.fromLTRB(
                  AppSpacing.mdLg,
                  AppSpacing.mdLg,
                  AppSpacing.mdLg,
                  AppSpacing.lg,
                ),
                decoration: const BoxDecoration(
                  color: AppColors.surface,
                  borderRadius: BorderRadius.vertical(
                    top: Radius.circular(AppRadius.xxl),
                  ),
                ),
                child: Column(
                  mainAxisSize: MainAxisSize.min,
                  crossAxisAlignment: CrossAxisAlignment.stretch,
                  children: [
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      children: [
                        const StatusBadge(
                          label: 'QR terdeteksi',
                          tone: StatusBadgeTone.success,
                          icon: Icons.check_circle_outline,
                        ),
                        IconButton(
                          visualDensity: VisualDensity.compact,
                          onPressed: _processing
                              ? null
                              : () => setState(() => _detected = null),
                          icon: const Icon(
                            Icons.close,
                            size: 20,
                            color: AppColors.slate,
                          ),
                        ),
                      ],
                    ),
                    const SizedBox(height: AppSpacing.sm),
                    Text(
                      _detected!.roomName,
                      style: Theme.of(context).textTheme.headlineSmall,
                    ),
                    const SizedBox(height: 2),
                    Text(
                      _detected!.codeLabel,
                      style: Theme.of(context).textTheme.bodySmall,
                    ),
                    const SizedBox(height: AppSpacing.md),
                    Container(
                      padding: const EdgeInsets.all(AppSpacing.md),
                      decoration: BoxDecoration(
                        color: AppColors.cream,
                        borderRadius: BorderRadius.circular(AppRadius.lg),
                      ),
                      child: Column(
                        children: [
                          _PreviewRow(
                            label: 'Pengguna',
                            value: _detected!.guestName,
                          ),
                          const SizedBox(height: AppSpacing.sm),
                          _PreviewRow(
                            label: 'Jadwal',
                            value: _detected!.scheduleLabel,
                          ),
                          const SizedBox(height: AppSpacing.sm),
                          _PreviewRow(
                            label: 'Status bayar',
                            value: _detected!.statusLabel,
                            valueColor: _detected!.isPaidOrActive
                                ? AppColors.successText
                                : AppColors.warningText,
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(height: AppSpacing.md),
                    ElevatedButton(
                      onPressed: _processing ? null : _confirmCheckin,
                      child: Text(
                        _processing
                            ? 'Memproses Check-in...'
                            : 'Konfirmasi Check-in',
                      ),
                    ),
                  ],
                ),
              ),
            ),
        ],
      ),
    );
  }
}

class _CircleOverlayButton extends StatelessWidget {
  const _CircleOverlayButton({
    required this.icon,
    required this.tooltip,
    required this.onTap,
  });

  final IconData icon;
  final String tooltip;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Tooltip(
      message: tooltip,
      child: Material(
        color: AppColors.primaryForeground.withValues(alpha: 0.14),
        borderRadius: BorderRadius.circular(AppRadius.lg),
        child: InkWell(
          onTap: onTap,
          borderRadius: BorderRadius.circular(AppRadius.lg),
          child: SizedBox(
            width: 42,
            height: 42,
            child: Icon(icon, color: AppColors.primaryForeground, size: 20),
          ),
        ),
      ),
    );
  }
}

class _PreviewRow extends StatelessWidget {
  const _PreviewRow({
    required this.label,
    required this.value,
    this.valueColor,
  });

  final String label;
  final String value;
  final Color? valueColor;

  @override
  Widget build(BuildContext context) {
    return Row(
      mainAxisAlignment: MainAxisAlignment.spaceBetween,
      children: [
        Text(
          label,
          style: Theme.of(context).textTheme.bodySmall,
        ),
        const SizedBox(width: AppSpacing.sm),
        Flexible(
          child: Text(
            value,
            textAlign: TextAlign.end,
            style: Theme.of(context).textTheme.labelLarge?.copyWith(
                  color: valueColor ?? AppColors.ink,
                ),
          ),
        ),
      ],
    );
  }
}

/// Bingkai sudut (corner brackets) + garis pemindai terracotta (Mockup 4.1).
class _ScannerOverlayPainter extends CustomPainter {
  @override
  void paint(Canvas canvas, Size size) {
    final frameSize = (size.width * 0.62).clamp(200.0, 260.0);
    final left = (size.width - frameSize) / 2;
    final top = (size.height * 0.24).clamp(96.0, 220.0);
    final rect = Rect.fromLTWH(left, top, frameSize, frameSize);

    // Subtle dark scrim around viewfinder
    final scrimPaint = Paint()..color = AppColors.navyDark.withValues(alpha: 0.45);
    final fullPath = Path()..addRect(Offset.zero & size);
    final holePath = Path()
      ..addRRect(RRect.fromRectAndRadius(rect, const Radius.circular(20)));
    final overlayPath =
        Path.combine(PathOperation.difference, fullPath, holePath);
    canvas.drawPath(overlayPath, scrimPaint);

    // Corner brackets (white rounded L-corners)
    final cornerPaint = Paint()
      ..color = AppColors.primaryForeground
      ..strokeWidth = 4
      ..strokeCap = StrokeCap.round
      ..style = PaintingStyle.stroke;

    const len = 28.0;
    const r = 14.0;

    // Top-left
    canvas.drawPath(
      Path()
        ..moveTo(rect.left, rect.top + len)
        ..lineTo(rect.left, rect.top + r)
        ..quadraticBezierTo(rect.left, rect.top, rect.left + r, rect.top)
        ..lineTo(rect.left + len, rect.top),
      cornerPaint,
    );
    // Top-right
    canvas.drawPath(
      Path()
        ..moveTo(rect.right - len, rect.top)
        ..lineTo(rect.right - r, rect.top)
        ..quadraticBezierTo(rect.right, rect.top, rect.right, rect.top + r)
        ..lineTo(rect.right, rect.top + len),
      cornerPaint,
    );
    // Bottom-left
    canvas.drawPath(
      Path()
        ..moveTo(rect.left, rect.bottom - len)
        ..lineTo(rect.left, rect.bottom - r)
        ..quadraticBezierTo(rect.left, rect.bottom, rect.left + r, rect.bottom)
        ..lineTo(rect.left + len, rect.bottom),
      cornerPaint,
    );
    // Bottom-right
    canvas.drawPath(
      Path()
        ..moveTo(rect.right - len, rect.bottom)
        ..lineTo(rect.right - r, rect.bottom)
        ..quadraticBezierTo(rect.right, rect.bottom, rect.right, rect.bottom - r)
        ..lineTo(rect.right, rect.bottom - len),
      cornerPaint,
    );

    // Terracotta glowing horizontal scan line
    final midY = rect.center.dy;
    final glowPaint = Paint()
      ..color = AppColors.terracotta.withValues(alpha: 0.35)
      ..strokeWidth = 10
      ..strokeCap = StrokeCap.round
      ..maskFilter = const MaskFilter.blur(BlurStyle.normal, 8);
    canvas.drawLine(
      Offset(rect.left + 16, midY),
      Offset(rect.right - 16, midY),
      glowPaint,
    );

    final linePaint = Paint()
      ..color = AppColors.terracotta
      ..strokeWidth = 3
      ..strokeCap = StrokeCap.round;
    canvas.drawLine(
      Offset(rect.left + 16, midY),
      Offset(rect.right - 16, midY),
      linePaint,
    );
  }

  @override
  bool shouldRepaint(covariant CustomPainter oldDelegate) => false;
}
