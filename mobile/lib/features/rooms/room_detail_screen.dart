import 'dart:ui';

import 'package:cospace_shared/cospace_shared.dart';
import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../../core/format/app_format.dart';
import '../../core/widgets/room_card.dart';
import '../bookings/booking_summary_screen.dart';
import 'room_models.dart';

/// Detail Ruangan + Kalender Tanggal Horizontal + Grid Jam Real-time (Mockup 3.2).
class RoomDetailScreen extends StatefulWidget {
  const RoomDetailScreen({super.key, required this.room});

  final RoomModel room;

  @override
  State<RoomDetailScreen> createState() => _RoomDetailScreenState();
}

class _RoomDetailScreenState extends State<RoomDetailScreen> {
  static const List<int> _operationalHours = [
    8, 9, 10, 11, 12, 13, 14, 15, 16, 17, 18, 19, 20,
  ];
  static const List<String> _weekdayShort = [
    'Sen',
    'Sel',
    'Rab',
    'Kam',
    'Jum',
    'Sab',
    'Min',
  ];
  static const List<String> _monthShort = [
    'Jan',
    'Feb',
    'Mar',
    'Apr',
    'Mei',
    'Jun',
    'Jul',
    'Agu',
    'Sep',
    'Okt',
    'Nov',
    'Des',
  ];

  DateTime _selectedDate = DateTime.now();
  List<RoomBookedSlotModel> _bookedSlots = const [];
  final Set<int> _selectedHours = {};
  bool _loadingSlots = true;
  bool _realtimeConnected = false;
  RealtimeChannel? _channel;

  String get _formattedDate {
    final y = _selectedDate.year.toString().padLeft(4, '0');
    final m = _selectedDate.month.toString().padLeft(2, '0');
    final d = _selectedDate.day.toString().padLeft(2, '0');
    return '$y-$m-$d';
  }

  String _humanDateLabel(DateTime dt) {
    final dayName = _weekdayShort[dt.weekday - 1];
    final monthName = _monthShort[dt.month - 1];
    return '$dayName, ${dt.day} $monthName';
  }

  @override
  void initState() {
    super.initState();
    _loadBookedSlots();
    _subscribeRealtime();
  }

  @override
  void dispose() {
    if (_channel != null) {
      Supabase.instance.client.removeChannel(_channel!);
    }
    super.dispose();
  }

  Future<void> _loadBookedSlots() async {
    setState(() => _loadingSlots = true);
    try {
      final rows = await Supabase.instance.client
          .from('room_booked_slots')
          .select()
          .eq('room_id', widget.room.id)
          .eq('date', _formattedDate);

      if (!mounted) return;
      setState(() {
        _bookedSlots = (rows as List<dynamic>)
            .map((e) => RoomBookedSlotModel.fromJson(e as Map<String, dynamic>))
            .toList();
      });
    } finally {
      if (mounted) {
        setState(() => _loadingSlots = false);
      }
    }
  }

  void _subscribeRealtime() {
    final client = Supabase.instance.client;
    _channel = client
        .channel('mobile-room-slots-${widget.room.id}')
        .onPostgresChanges(
          event: PostgresChangeEvent.all,
          schema: 'public',
          table: 'room_booked_slots',
          filter: PostgresChangeFilter(
            type: PostgresChangeFilterType.eq,
            column: 'room_id',
            value: widget.room.id,
          ),
          callback: (_) {
            _loadBookedSlots();
          },
        )
        .subscribe((status, _) {
      if (!mounted) return;
      setState(() {
        _realtimeConnected = status == RealtimeSubscribeStatus.subscribed;
      });
    });
  }

  int _toMinutes(String timeStr) {
    final parts = timeStr.split(':');
    final h = int.tryParse(parts[0]) ?? 0;
    final m = parts.length > 1 ? (int.tryParse(parts[1]) ?? 0) : 0;
    return h * 60 + m;
  }

  bool _isHourBooked(int hour) {
    final slotStart = hour * 60;
    final slotEnd = (hour + 1) * 60;
    for (final slot in _bookedSlots) {
      final startMin = _toMinutes(slot.startTime);
      final endMin = _toMinutes(slot.endTime);
      if (slotStart < endMin && slotEnd > startMin) {
        return true;
      }
    }
    return false;
  }

  bool _isContiguousSelection() {
    if (_selectedHours.length <= 1) return true;
    final sorted = _selectedHours.toList()..sort();
    for (var i = 1; i < sorted.length; i++) {
      if (sorted[i] != sorted[i - 1] + 1) return false;
    }
    return true;
  }

  Future<void> _pickDate() async {
    final now = DateTime.now();
    final picked = await showDatePicker(
      context: context,
      initialDate: _selectedDate,
      firstDate: DateTime(now.year, now.month, now.day),
      lastDate: now.add(const Duration(days: 60)),
    );
    if (picked != null) {
      setState(() {
        _selectedDate = picked;
        _selectedHours.clear();
      });
      _loadBookedSlots();
    }
  }

  Future<void> _goToSummary() async {
    if (_selectedHours.isEmpty || !_isContiguousSelection()) {
      ScaffoldMessenger.of(context).showSnackBar(
        const SnackBar(
          content: Text('Pilih slot jam yang berurutan (tanpa jeda).'),
        ),
      );
      return;
    }

    final sorted = _selectedHours.toList()..sort();
    final startStr = '${sorted.first.toString().padLeft(2, '0')}:00';
    final endStr = '${(sorted.last + 1).toString().padLeft(2, '0')}:00';
    final totalAmount = _selectedHours.length * widget.room.price;

    await Navigator.of(context).push(
      MaterialPageRoute(
        builder: (_) => BookingSummaryScreen(
          room: widget.room,
          dateIso: _formattedDate,
          dateLabel: _humanDateLabel(_selectedDate),
          startTime: startStr,
          endTime: endStr,
          durationHours: _selectedHours.length,
          totalAmount: totalAmount,
        ),
      ),
    );

    if (mounted) {
      setState(() => _selectedHours.clear());
      _loadBookedSlots();
    }
  }

  @override
  Widget build(BuildContext context) {
    final room = widget.room;
    final totalEstimate = _selectedHours.length * room.price;
    final gradientColors = RoomCard.placeholderGradientForType(room.type);
    final today = DateTime.now();
    final dateStrip = List.generate(
      7,
      (i) => DateTime(today.year, today.month, today.day + i),
    );

    return Scaffold(
      backgroundColor: AppColors.surface,
      body: CustomScrollView(
        slivers: [
          // Galeri foto full-width + tombol kembali bulat (Mockup 3.2)
          SliverToBoxAdapter(
            child: SizedBox(
              height: 240,
              width: double.infinity,
              child: Stack(
                fit: StackFit.expand,
                children: [
                  if (room.photoUrl != null && room.photoUrl!.isNotEmpty)
                    Image.network(
                      room.photoUrl!,
                      fit: BoxFit.cover,
                      errorBuilder: (_, _, _) =>
                          _DetailPlaceholder(colors: gradientColors),
                    )
                  else
                    _DetailPlaceholder(colors: gradientColors),
                  Positioned(
                    top: MediaQuery.of(context).padding.top + AppSpacing.smMd,
                    left: AppSpacing.md,
                    child: Material(
                      color: AppColors.navy.withValues(alpha: 0.55),
                      shape: const CircleBorder(),
                      child: InkWell(
                        customBorder: const CircleBorder(),
                        onTap: () => Navigator.of(context).pop(),
                        child: const SizedBox(
                          width: 42,
                          height: 42,
                          child: Icon(
                            Icons.arrow_back,
                            color: AppColors.primaryForeground,
                            size: 20,
                          ),
                        ),
                      ),
                    ),
                  ),
                  Positioned(
                    bottom: AppSpacing.smMd,
                    left: AppSpacing.md,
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
                        AppFormat.roomTypeLabel(room.type),
                        style: Theme.of(context).textTheme.labelSmall?.copyWith(
                              color: AppColors.navy,
                              fontWeight: FontWeight.w600,
                            ),
                      ),
                    ),
                  ),
                ],
              ),
            ),
          ),

          // Detail Info + Fasilitas + Kalender Tanggal + Grid Jam
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.all(AppSpacing.mdLg),
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Row(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Expanded(
                        child: Text(
                          room.name,
                          style: Theme.of(context).textTheme.headlineMedium,
                        ),
                      ),
                      const SizedBox(width: AppSpacing.smMd),
                      Container(
                        padding: const EdgeInsets.symmetric(
                          horizontal: AppSpacing.smMd,
                          vertical: AppSpacing.xs + 2,
                        ),
                        decoration: BoxDecoration(
                          color: AppColors.teal.withValues(alpha: 0.1),
                          borderRadius: BorderRadius.circular(AppRadius.full),
                        ),
                        child: Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            const Icon(
                              Icons.people_outline,
                              size: 15,
                              color: AppColors.teal,
                            ),
                            const SizedBox(width: AppSpacing.xs),
                            Text(
                              '${room.capacity} orang',
                              style: Theme.of(context)
                                  .textTheme
                                  .labelMedium
                                  ?.copyWith(color: AppColors.teal),
                            ),
                          ],
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: AppSpacing.xs + 2),
                  Row(
                    children: [
                      const Icon(
                        Icons.location_on_outlined,
                        size: 16,
                        color: AppColors.slate,
                      ),
                      const SizedBox(width: AppSpacing.xs),
                      Expanded(
                        child: Text(
                          '${room.address}, ${room.city}',
                          style: Theme.of(context).textTheme.bodySmall,
                        ),
                      ),
                    ],
                  ),
                  if (room.businessName != null &&
                      room.businessName!.isNotEmpty) ...[
                    const SizedBox(height: AppSpacing.xs),
                    Text(
                      'Dikelola oleh ${room.businessName!}',
                      style: Theme.of(context).textTheme.labelMedium?.copyWith(
                            color: AppColors.navy,
                          ),
                    ),
                  ],
                  const SizedBox(height: AppSpacing.md),
                  RichText(
                    text: TextSpan(
                      children: [
                        TextSpan(
                          text: AppFormat.rupiah(room.price),
                          style: Theme.of(context)
                              .textTheme
                              .headlineMedium
                              ?.copyWith(color: AppColors.terracotta),
                        ),
                        TextSpan(
                          text: ' / jam',
                          style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                                color: AppColors.slate,
                              ),
                        ),
                      ],
                    ),
                  ),

                  if (room.facilities.isNotEmpty) ...[
                    const Padding(
                      padding: EdgeInsets.symmetric(vertical: AppSpacing.mdLg),
                      child: Divider(),
                    ),
                    Text(
                      'Fasilitas',
                      style: Theme.of(context).textTheme.titleMedium,
                    ),
                    const SizedBox(height: AppSpacing.smMd),
                    ...room.facilities.map(
                      (f) => Padding(
                        padding: const EdgeInsets.only(bottom: AppSpacing.sm),
                        child: Row(
                          children: [
                            Icon(
                              RoomCard.iconForFacility(f),
                              size: 18,
                              color: AppColors.teal,
                            ),
                            const SizedBox(width: AppSpacing.smMd),
                            Expanded(
                              child: Text(
                                f,
                                style: Theme.of(context).textTheme.bodyMedium,
                              ),
                            ),
                          ],
                        ),
                      ),
                    ),
                  ],

                  const Padding(
                    padding: EdgeInsets.symmetric(vertical: AppSpacing.mdLg),
                    child: Divider(),
                  ),

                  // Pilih Tanggal Horizontal (Mockup 3.2)
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Text(
                        'Pilih tanggal',
                        style: Theme.of(context).textTheme.titleMedium,
                      ),
                      TextButton.icon(
                        onPressed: _pickDate,
                        icon: const Icon(
                          Icons.calendar_month_outlined,
                          size: 16,
                          color: AppColors.teal,
                        ),
                        label: Text(
                          'Kalender',
                          style: Theme.of(context)
                              .textTheme
                              .labelMedium
                              ?.copyWith(color: AppColors.teal),
                        ),
                      ),
                    ],
                  ),
                  const SizedBox(height: AppSpacing.sm),
                  SizedBox(
                    height: 70,
                    child: ListView.separated(
                      scrollDirection: Axis.horizontal,
                      itemCount: dateStrip.length,
                      separatorBuilder: (_, _) =>
                          const SizedBox(width: AppSpacing.sm),
                      itemBuilder: (context, idx) {
                        final dt = dateStrip[idx];
                        final isSelected = dt.year == _selectedDate.year &&
                            dt.month == _selectedDate.month &&
                            dt.day == _selectedDate.day;
                        return InkWell(
                          onTap: () {
                            setState(() {
                              _selectedDate = dt;
                              _selectedHours.clear();
                            });
                            _loadBookedSlots();
                          },
                          borderRadius: BorderRadius.circular(AppRadius.lg),
                          child: Container(
                            width: 56,
                            decoration: BoxDecoration(
                              color: isSelected
                                  ? AppColors.navy
                                  : AppColors.surface,
                              borderRadius: BorderRadius.circular(AppRadius.lg),
                              border: Border.all(
                                color: isSelected
                                    ? AppColors.navy
                                    : AppColors.border,
                                width: 1.2,
                              ),
                            ),
                            child: Column(
                              mainAxisAlignment: MainAxisAlignment.center,
                              children: [
                                Text(
                                  _weekdayShort[dt.weekday - 1],
                                  style: Theme.of(context)
                                      .textTheme
                                      .labelSmall
                                      ?.copyWith(
                                        color: isSelected
                                            ? AppColors.primaryForeground
                                                .withValues(alpha: 0.8)
                                            : AppColors.slate,
                                      ),
                                ),
                                const SizedBox(height: 2),
                                Text(
                                  '${dt.day}',
                                  style: Theme.of(context)
                                      .textTheme
                                      .titleMedium
                                      ?.copyWith(
                                        color: isSelected
                                            ? AppColors.primaryForeground
                                            : AppColors.ink,
                                      ),
                                ),
                              ],
                            ),
                          ),
                        );
                      },
                    ),
                  ),

                  const SizedBox(height: AppSpacing.mdLg),

                  // Jam Tersedia Header + Realtime indicator
                  Row(
                    mainAxisAlignment: MainAxisAlignment.spaceBetween,
                    children: [
                      Expanded(
                        child: Text(
                          'Jam tersedia · ${_humanDateLabel(_selectedDate)}',
                          style: Theme.of(context).textTheme.titleMedium,
                        ),
                      ),
                      if (_realtimeConnected)
                        Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: AppSpacing.sm,
                            vertical: 3,
                          ),
                          decoration: BoxDecoration(
                            color: AppColors.successSurface,
                            borderRadius: BorderRadius.circular(AppRadius.full),
                          ),
                          child: Text(
                            '● Live',
                            style: Theme.of(context)
                                .textTheme
                                .labelSmall
                                ?.copyWith(
                                  color: AppColors.successText,
                                  fontWeight: FontWeight.w600,
                                ),
                          ),
                        ),
                    ],
                  ),
                  const SizedBox(height: AppSpacing.smMd),

                  if (_loadingSlots)
                    const Padding(
                      padding: EdgeInsets.symmetric(vertical: AppSpacing.lg),
                      child: Center(
                        child: CircularProgressIndicator(
                          color: AppColors.terracotta,
                        ),
                      ),
                    )
                  else
                    GridView.builder(
                      shrinkWrap: true,
                      physics: const NeverScrollableScrollPhysics(),
                      gridDelegate:
                          const SliverGridDelegateWithFixedCrossAxisCount(
                        crossAxisCount: 3,
                        crossAxisSpacing: AppSpacing.sm,
                        mainAxisSpacing: AppSpacing.sm,
                        childAspectRatio: 2.0,
                      ),
                      itemCount: _operationalHours.length,
                      itemBuilder: (context, index) {
                        final hour = _operationalHours[index];
                        final isBooked = _isHourBooked(hour);
                        final isSelected = _selectedHours.contains(hour);
                        final label =
                            '${hour.toString().padLeft(2, '0')}:00–${(hour + 1).toString().padLeft(2, '0')}:00';

                        if (isBooked) {
                          return CustomPaint(
                            painter: _DashedBorderPainter(
                              color: AppColors.border,
                              radius: AppRadius.md,
                            ),
                            child: Container(
                              decoration: BoxDecoration(
                                color: AppColors.disabledSurface,
                                borderRadius:
                                    BorderRadius.circular(AppRadius.md),
                              ),
                              alignment: Alignment.center,
                              padding: const EdgeInsets.symmetric(
                                horizontal: AppSpacing.xs,
                              ),
                              child: Column(
                                mainAxisAlignment: MainAxisAlignment.center,
                                children: [
                                  Text(
                                    label,
                                    style: Theme.of(context)
                                        .textTheme
                                        .labelSmall
                                        ?.copyWith(
                                          color: AppColors.disabledText,
                                          fontWeight: FontWeight.w600,
                                        ),
                                  ),
                                  Text(
                                    'Terisi',
                                    style: Theme.of(context)
                                        .textTheme
                                        .labelSmall
                                        ?.copyWith(
                                          fontSize: 10,
                                          color: AppColors.disabledText,
                                        ),
                                  ),
                                ],
                              ),
                            ),
                          );
                        }

                        return InkWell(
                          onTap: () {
                            setState(() {
                              if (isSelected) {
                                _selectedHours.remove(hour);
                              } else {
                                _selectedHours.add(hour);
                              }
                            });
                          },
                          borderRadius: BorderRadius.circular(AppRadius.md),
                          child: Container(
                            decoration: BoxDecoration(
                              color: isSelected
                                  ? AppColors.navy
                                  : AppColors.surface,
                              borderRadius: BorderRadius.circular(AppRadius.md),
                              border: Border.all(
                                color: isSelected
                                    ? AppColors.navy
                                    : AppColors.border,
                                width: 1.2,
                              ),
                            ),
                            alignment: Alignment.center,
                            padding: const EdgeInsets.symmetric(
                              horizontal: AppSpacing.xs,
                            ),
                            child: Text(
                              label,
                              style: Theme.of(context)
                                  .textTheme
                                  .labelSmall
                                  ?.copyWith(
                                    color: isSelected
                                        ? AppColors.primaryForeground
                                        : AppColors.ink,
                                    fontWeight: FontWeight.w600,
                                  ),
                            ),
                          ),
                        );
                      },
                    ),

                  if (_selectedHours.isNotEmpty &&
                      !_isContiguousSelection()) ...[
                    const SizedBox(height: AppSpacing.sm),
                    Text(
                      'Pilih slot jam yang berurutan (tanpa jeda).',
                      style: Theme.of(context).textTheme.bodySmall?.copyWith(
                            color: AppColors.dangerText,
                          ),
                    ),
                  ],
                ],
              ),
            ),
          ),
        ],
      ),
      // Sticky Bottom Bar (Mockup 3.2)
      bottomNavigationBar: Container(
        padding: EdgeInsets.fromLTRB(
          AppSpacing.mdLg,
          AppSpacing.smMd,
          AppSpacing.mdLg,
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
                    'Total ${_selectedHours.length} jam',
                    style: Theme.of(context).textTheme.labelSmall,
                  ),
                  const SizedBox(height: 2),
                  Text(
                    AppFormat.rupiah(totalEstimate),
                    style: Theme.of(context).textTheme.titleLarge?.copyWith(
                          color: AppColors.terracotta,
                          fontWeight: FontWeight.w700,
                        ),
                  ),
                ],
              ),
            ),
            const SizedBox(width: AppSpacing.md),
            SizedBox(
              width: 164,
              child: ElevatedButton(
                onPressed:
                    _selectedHours.isEmpty || !_isContiguousSelection()
                        ? null
                        : _goToSummary,
                child: const Text('Lanjutkan'),
              ),
            ),
          ],
        ),
      ),
    );
  }
}

class _DetailPlaceholder extends StatelessWidget {
  const _DetailPlaceholder({required this.colors});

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
          size: 48,
          color: AppColors.primaryForeground.withValues(alpha: 0.45),
        ),
      ),
    );
  }
}

/// Custom painter untuk border putus-putus pada slot "Terisi" (Mockup 3.2) tanpa tambah library pihak ketiga.
class _DashedBorderPainter extends CustomPainter {
  _DashedBorderPainter({required this.color, required this.radius});

  final Color color;
  final double radius;

  @override
  void paint(Canvas canvas, Size size) {
    final paint = Paint()
      ..color = color
      ..strokeWidth = 1.2
      ..style = PaintingStyle.stroke;

    final rrect = RRect.fromRectAndRadius(
      Offset.zero & size,
      Radius.circular(radius),
    );
    final path = Path()..addRRect(rrect);

    const dashWidth = 5.0;
    const dashSpace = 4.0;
    for (final PathMetric metric in path.computeMetrics()) {
      var distance = 0.0;
      while (distance < metric.length) {
        final next = (distance + dashWidth).clamp(0.0, metric.length);
        canvas.drawPath(metric.extractPath(distance, next), paint);
        distance += dashWidth + dashSpace;
      }
    }
  }

  @override
  bool shouldRepaint(covariant _DashedBorderPainter oldDelegate) =>
      oldDelegate.color != color || oldDelegate.radius != radius;
}
