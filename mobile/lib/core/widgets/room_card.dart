import 'package:cospace_shared/design_tokens.dart';
import 'package:flutter/material.dart';

import '../format/app_format.dart';

/// Kartu ruangan reusable sesuai Mockup 3.1 (Beranda Pengguna).
class RoomCard extends StatelessWidget {
  const RoomCard({
    super.key,
    required this.name,
    required this.type,
    required this.city,
    required this.address,
    required this.capacity,
    required this.price,
    required this.facilities,
    this.photoUrl,
    this.businessName,
    this.onTap,
  });

  final String name;
  final String type;
  final String city;
  final String address;
  final int capacity;
  final num price;
  final List<String> facilities;
  final String? photoUrl;
  final String? businessName;
  final VoidCallback? onTap;

  static List<Color> placeholderGradientForType(String roomType) {
    return switch (roomType) {
      'meeting_room' => const [AppColors.navy, AppColors.navyDark],
      'private_office' => const [
          AppColors.terracotta,
          AppColors.terracottaDark,
        ],
      _ => const [AppColors.teal, AppColors.tealDark],
    };
  }

  static IconData iconForFacility(String facility) {
    final lower = facility.toLowerCase();
    if (lower.contains('wifi') || lower.contains('wi-fi')) {
      return Icons.wifi;
    }
    if (lower.contains('kopi') || lower.contains('coffee') || lower.contains('teh')) {
      return Icons.coffee_outlined;
    }
    if (lower.contains('print')) {
      return Icons.print_outlined;
    }
    if (lower.contains('tv') || lower.contains('proyektor') || lower.contains('layar')) {
      return Icons.tv_outlined;
    }
    if (lower.contains('ac')) {
      return Icons.ac_unit;
    }
    return Icons.check_circle_outline;
  }

  @override
  Widget build(BuildContext context) {
    final gradientColors = placeholderGradientForType(type);
    final subtitleLocation =
        businessName != null && businessName!.isNotEmpty
            ? '$city · $businessName'
            : '$city · $address';

    return Material(
      color: AppColors.surface,
      borderRadius: BorderRadius.circular(AppRadius.xl),
      clipBehavior: Clip.antiAlias,
      child: InkWell(
        onTap: onTap,
        child: Container(
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(AppRadius.xl),
            border: Border.all(color: AppColors.border, width: 1.2),
          ),
          clipBehavior: Clip.antiAlias,
          child: Column(
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              // Foto / Gradient Placeholder + Badge Tipe (pojok kiri atas)
              SizedBox(
                height: 152,
                width: double.infinity,
                child: Stack(
                  fit: StackFit.expand,
                  children: [
                    if (photoUrl != null && photoUrl!.isNotEmpty)
                      Image.network(
                        photoUrl!,
                        fit: BoxFit.cover,
                        errorBuilder: (_, _, _) =>
                            _GradientPlaceholder(colors: gradientColors),
                      )
                    else
                      _GradientPlaceholder(colors: gradientColors),
                    Positioned(
                      top: AppSpacing.smMd,
                      left: AppSpacing.smMd,
                      child: Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: AppSpacing.smMd,
                          vertical: AppSpacing.xs + 1,
                        ),
                        decoration: BoxDecoration(
                          color: AppColors.surface,
                          borderRadius: BorderRadius.circular(AppRadius.full),
                        ),
                        child: Text(
                          AppFormat.roomTypeLabel(type),
                          style:
                              Theme.of(context).textTheme.labelSmall?.copyWith(
                                    color: AppColors.navy,
                                    fontWeight: FontWeight.w600,
                                  ),
                        ),
                      ),
                    ),
                  ],
                ),
              ),
              Padding(
                padding: const EdgeInsets.all(AppSpacing.md),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      name,
                      maxLines: 1,
                      overflow: TextOverflow.ellipsis,
                      style: Theme.of(context).textTheme.titleMedium,
                    ),
                    const SizedBox(height: AppSpacing.xs),
                    Row(
                      children: [
                        const Icon(
                          Icons.location_on_outlined,
                          size: 14,
                          color: AppColors.slate,
                        ),
                        const SizedBox(width: AppSpacing.xs),
                        Expanded(
                          child: Text(
                            subtitleLocation,
                            maxLines: 1,
                            overflow: TextOverflow.ellipsis,
                            style: Theme.of(context).textTheme.bodySmall,
                          ),
                        ),
                      ],
                    ),
                    if (facilities.isNotEmpty) ...[
                      const SizedBox(height: AppSpacing.smMd),
                      Wrap(
                        spacing: AppSpacing.sm,
                        runSpacing: AppSpacing.xs,
                        children: facilities.take(4).map((f) {
                          return Tooltip(
                            message: f,
                            child: Container(
                              padding: const EdgeInsets.symmetric(
                                horizontal: AppSpacing.sm,
                                vertical: AppSpacing.xs + 1,
                              ),
                              decoration: BoxDecoration(
                                color: AppColors.teal.withValues(alpha: 0.08),
                                borderRadius:
                                    BorderRadius.circular(AppRadius.sm),
                              ),
                              child: Icon(
                                iconForFacility(f),
                                size: 15,
                                color: AppColors.teal,
                              ),
                            ),
                          );
                        }).toList(),
                      ),
                    ],
                    const SizedBox(height: AppSpacing.smMd),
                    Row(
                      mainAxisAlignment: MainAxisAlignment.spaceBetween,
                      crossAxisAlignment: CrossAxisAlignment.end,
                      children: [
                        RichText(
                          text: TextSpan(
                            children: [
                              TextSpan(
                                text: AppFormat.rupiah(price),
                                style: Theme.of(context)
                                    .textTheme
                                    .titleMedium
                                    ?.copyWith(
                                      color: AppColors.terracotta,
                                      fontWeight: FontWeight.w700,
                                    ),
                              ),
                              TextSpan(
                                text: '/jam',
                                style: Theme.of(context).textTheme.bodySmall,
                              ),
                            ],
                          ),
                        ),
                        Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            const Icon(
                              Icons.people_outline,
                              size: 15,
                              color: AppColors.slate,
                            ),
                            const SizedBox(width: AppSpacing.xs),
                            Text(
                              '$capacity orang',
                              style: Theme.of(context)
                                  .textTheme
                                  .labelMedium
                                  ?.copyWith(color: AppColors.ink),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
      ),
    );
  }
}

class _GradientPlaceholder extends StatelessWidget {
  const _GradientPlaceholder({required this.colors});

  final List<Color> colors;

  @override
  Widget build(BuildContext context) {
    return Container(
      decoration: BoxDecoration(
        gradient: LinearGradient(
          begin: Alignment.topLeft,
          end: Alignment.bottomRight,
          colors: colors,
        ),
      ),
      child: Center(
        child: Icon(
          Icons.image_outlined,
          size: 32,
          color: AppColors.primaryForeground.withValues(alpha: 0.45),
        ),
      ),
    );
  }
}
