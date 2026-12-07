import 'package:cospace_shared/cospace_shared.dart';
import 'package:flutter/material.dart';
import 'package:mobile_scanner/mobile_scanner.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

/// Layar Scan QR Check-in khusus Owner di lokasi (F-12).
class OwnerCheckinScreen extends StatefulWidget {
  const OwnerCheckinScreen({super.key});

  @override
  State<OwnerCheckinScreen> createState() => _OwnerCheckinScreenState();
}

class _OwnerCheckinScreenState extends State<OwnerCheckinScreen> {
  final MobileScannerController _scannerController = MobileScannerController();
  final TextEditingController _manualController = TextEditingController();

  bool _scannerActive = false;
  bool _processing = false;
  String? _lastResultMessage;
  bool _lastResultSuccess = false;

  @override
  void dispose() {
    _scannerController.dispose();
    _manualController.dispose();
    super.dispose();
  }

  Future<void> _submitQrPayload(String payload) async {
    final trimmed = payload.trim();
    if (trimmed.isEmpty || _processing) return;

    setState(() {
      _processing = true;
      _lastResultMessage = null;
    });

    try {
      final res = await Supabase.instance.client.functions.invoke(
        ApiConstants.fnCheckin,
        body: {'qr_payload': trimmed},
      );
      final data = res.data as Map<String, dynamic>?;
      final roomName = (data?['room_name'] as String?) ?? 'Ruangan';
      final guestName = (data?['guest_name'] as String?) ?? 'Tamu';

      if (!mounted) return;
      setState(() {
        _lastResultSuccess = true;
        _lastResultMessage =
            'Check-in berhasil! $guestName — $roomName (Status: Berlangsung).';
        _scannerActive = false;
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
      });
    } catch (_) {
      if (!mounted) return;
      setState(() {
        _lastResultSuccess = false;
        _lastResultMessage = 'Gagal terhubung ke server check-in.';
      });
    } finally {
      if (mounted) setState(() => _processing = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    return ListView(
      padding: const EdgeInsets.all(AppSpacing.md),
      children: [
        if (_lastResultMessage != null) ...[
          Container(
            padding: const EdgeInsets.all(AppSpacing.md),
            decoration: BoxDecoration(
              color: _lastResultSuccess
                  ? AppColors.successSurface
                  : AppColors.dangerSurface,
              borderRadius: BorderRadius.circular(AppRadius.md),
              border: Border.all(
                color: _lastResultSuccess ? AppColors.success : AppColors.danger,
              ),
            ),
            child: Text(
              _lastResultMessage!,
              style: TextStyle(
                fontWeight: FontWeight.w600,
                color: _lastResultSuccess
                    ? AppColors.successText
                    : AppColors.dangerText,
              ),
            ),
          ),
          const SizedBox(height: AppSpacing.md),
        ],
        Card(
          child: Padding(
            padding: const EdgeInsets.all(AppSpacing.md),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const Text(
                  'Scan QR Check-in Tamu',
                  style: TextStyle(
                    fontSize: 16,
                    fontWeight: FontWeight.bold,
                    color: AppColors.primary,
                  ),
                ),
                const SizedBox(height: AppSpacing.xs),
                const Text(
                  'Izin kamera hanya diminta saat Anda mengaktifkan scanner.',
                  style: TextStyle(fontSize: 12, color: AppColors.textSecondary),
                ),
                const SizedBox(height: AppSpacing.md),
                if (_scannerActive) ...[
                  ClipRRect(
                    borderRadius: BorderRadius.circular(AppRadius.md),
                    child: SizedBox(
                      height: 260,
                      child: MobileScanner(
                        controller: _scannerController,
                        onDetect: (capture) {
                          final code = capture.barcodes.firstOrNull?.rawValue;
                          if (code != null && !_processing) {
                            _submitQrPayload(code);
                          }
                        },
                      ),
                    ),
                  ),
                  const SizedBox(height: AppSpacing.sm),
                  OutlinedButton(
                    onPressed: () => setState(() => _scannerActive = false),
                    child: const Text('Tutup Kamera'),
                  ),
                ] else
                  ElevatedButton.icon(
                    onPressed: _processing
                        ? null
                        : () => setState(() => _scannerActive = true),
                    icon: const Icon(Icons.qr_code_scanner),
                    label: const Text('Buka Scanner Kamera'),
                  ),
              ],
            ),
          ),
        ),
        const SizedBox(height: AppSpacing.md),
        Card(
          child: Padding(
            padding: const EdgeInsets.all(AppSpacing.md),
            child: Column(
              crossAxisAlignment: CrossAxisAlignment.stretch,
              children: [
                const Text(
                  'Input Kode Booking Manual',
                  style: TextStyle(
                    fontSize: 15,
                    fontWeight: FontWeight.bold,
                    color: AppColors.primary,
                  ),
                ),
                const SizedBox(height: AppSpacing.sm),
                TextField(
                  controller: _manualController,
                  decoration: const InputDecoration(
                    hintText: 'Masukkan ID booking atau payload QR...',
                    border: OutlineInputBorder(),
                  ),
                ),
                const SizedBox(height: AppSpacing.sm),
                ElevatedButton(
                  onPressed: _processing
                      ? null
                      : () => _submitQrPayload(_manualController.text),
                  child: Text(
                    _processing ? 'Memverifikasi...' : 'Proses Check-in',
                  ),
                ),
              ],
            ),
          ),
        ),
      ],
    );
  }
}
