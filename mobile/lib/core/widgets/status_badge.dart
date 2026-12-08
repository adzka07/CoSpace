import 'package:cospace_shared/design_tokens.dart';
import 'package:flutter/material.dart';

enum StatusBadgeTone { success, warning, danger, info, neutral }

/// Badge status semantik (pil radius penuh) sesuai Panduan UI/UX Bagian 2.1.
class StatusBadge extends StatelessWidget {
  const StatusBadge({
    super.key,
    required this.label,
    required this.tone,
    this.icon,
  });

  factory StatusBadge.fromStatus(
    String status, {
    Key? key,
    String? labelOverride,
    IconData? icon,
  }) {
    final normalized = status.toLowerCase();
    final (mappedLabel, tone) = switch (normalized) {
      'terkonfirmasi' => ('Terkonfirmasi', StatusBadgeTone.success),
      'lunas' => ('Lunas', StatusBadgeTone.success),
      'aktif' => ('Aktif', StatusBadgeTone.success),
      'terverifikasi' => ('Terverifikasi', StatusBadgeTone.success),
      'menunggu_bayar' => ('Menunggu Bayar', StatusBadgeTone.warning),
      'menunggu' => ('Menunggu Verifikasi', StatusBadgeTone.warning),
      'diajukan' => ('Diajukan', StatusBadgeTone.warning),
      'dibatalkan' => ('Dibatalkan', StatusBadgeTone.danger),
      'ditolak' => ('Ditolak', StatusBadgeTone.danger),
      'gagal' => ('Gagal', StatusBadgeTone.danger),
      'kedaluwarsa' => ('Kedaluwarsa', StatusBadgeTone.danger),
      'nonaktif' => ('Nonaktif', StatusBadgeTone.danger),
      'selesai' => ('Selesai', StatusBadgeTone.info),
      'checked_in' => ('Check-in', StatusBadgeTone.info),
      _ => (status.replaceAll('_', ' '), StatusBadgeTone.neutral),
    };

    return StatusBadge(
      key: key,
      label: labelOverride ?? mappedLabel,
      tone: tone,
      icon: icon,
    );
  }

  final String label;
  final StatusBadgeTone tone;
  final IconData? icon;

  @override
  Widget build(BuildContext context) {
    final (bg, fg) = switch (tone) {
      StatusBadgeTone.success => (
          AppColors.successSurface,
          AppColors.successText,
        ),
      StatusBadgeTone.warning => (
          AppColors.warningSurface,
          AppColors.warningText,
        ),
      StatusBadgeTone.danger => (
          AppColors.dangerSurface,
          AppColors.dangerText,
        ),
      StatusBadgeTone.info => (AppColors.infoSurface, AppColors.infoText),
      StatusBadgeTone.neutral => (
          AppColors.disabledSurface,
          AppColors.slate,
        ),
    };

    return Container(
      padding: const EdgeInsets.symmetric(
        horizontal: AppSpacing.smMd,
        vertical: AppSpacing.xs + 1,
      ),
      decoration: BoxDecoration(
        color: bg,
        borderRadius: BorderRadius.circular(AppRadius.full),
      ),
      child: Row(
        mainAxisSize: MainAxisSize.min,
        children: [
          if (icon != null) ...[
            Icon(icon, size: 13, color: fg),
            const SizedBox(width: AppSpacing.xs),
          ],
          Text(
            label,
            style: Theme.of(context).textTheme.labelMedium?.copyWith(
                  color: fg,
                  fontSize: 11.5,
                  fontWeight: FontWeight.w600,
                ),
          ),
        ],
      ),
    );
  }
}
