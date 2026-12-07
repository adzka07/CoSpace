import 'package:cospace_shared/cospace_shared.dart';
import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../../core/format/app_format.dart';
import '../bookings/midtrans_webview_screen.dart';
import 'room_models.dart';

/// Detail Ruangan + Kalender Ketersediaan Real-time (F-04).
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

  DateTime _selectedDate = DateTime.now();
  List<RoomBookedSlotModel> _bookedSlots = const [];
  final Set<int> _selectedHours = {};
  bool _loadingSlots = true;
  bool _submittingBooking = false;
  bool _realtimeConnected = false;
  RealtimeChannel? _channel;

  String get _formattedDate {
    final y = _selectedDate.year.toString().padLeft(4, '0');
    final m = _selectedDate.month.toString().padLeft(2, '0');
    final d = _selectedDate.day.toString().padLeft(2, '0');
    return '$y-$m-$d';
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

  Future<void> _submitBooking() async {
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

    setState(() => _submittingBooking = true);
    try {
      final res = await Supabase.instance.client.functions.invoke(
        ApiConstants.fnCreateBookingAndPayment,
        body: {
          'room_id': widget.room.id,
          'date': _formattedDate,
          'start_time': startStr,
          'end_time': endStr,
        },
      );

      final data = res.data as Map<String, dynamic>?;
      final redirectUrl = data?['midtrans_redirect_url'] as String?;
      final invoiceNo = (data?['invoice_no'] as String?) ?? 'Invoice';

      if (redirectUrl != null && mounted) {
        setState(() => _selectedHours.clear());
        await _loadBookedSlots();
        if (!mounted) return;
        await Navigator.of(context).push(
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
        ScaffoldMessenger.of(context).showSnackBar(
          SnackBar(content: Text(msg)),
        );
      }
      await _loadBookedSlots();
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Gagal terhubung ke server booking.')),
        );
      }
    } finally {
      if (mounted) setState(() => _submittingBooking = false);
    }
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

  @override
  Widget build(BuildContext context) {
    final room = widget.room;
    final totalEstimate = _selectedHours.length * room.price;

    return Scaffold(
      appBar: AppBar(title: Text(room.name)),
      body: ListView(
        padding: const EdgeInsets.all(AppSpacing.md),
        children: [
          ClipRRect(
            borderRadius: BorderRadius.circular(AppRadius.md),
            child: SizedBox(
              height: 190,
              width: double.infinity,
              child: room.photoUrl != null
                  ? Image.network(room.photoUrl!, fit: BoxFit.cover)
                  : Container(
                      color: AppColors.surface,
                      alignment: Alignment.center,
                      child: const Icon(
                        Icons.meeting_room_outlined,
                        size: 48,
                        color: AppColors.textSecondary,
                      ),
                    ),
            ),
          ),
          const SizedBox(height: AppSpacing.md),
          Text(
            room.name,
            style: Theme.of(context).textTheme.headlineSmall?.copyWith(
                  color: AppColors.primary,
                  fontWeight: FontWeight.bold,
                ),
          ),
          if (room.businessName != null) ...[
            const SizedBox(height: 2),
            Text(
              room.businessName!,
              style: const TextStyle(
                color: AppColors.secondary,
                fontWeight: FontWeight.w600,
              ),
            ),
          ],
          const SizedBox(height: AppSpacing.xs),
          Text(
            '${room.city} • ${room.address}',
            style: const TextStyle(color: AppColors.textSecondary),
          ),
          const SizedBox(height: AppSpacing.sm),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(
                '${AppFormat.rupiah(room.price)}/jam',
                style: const TextStyle(
                  fontSize: 18,
                  fontWeight: FontWeight.bold,
                  color: AppColors.accent,
                ),
              ),
              Text('Kapasitas ${room.capacity} orang'),
            ],
          ),
          if (room.facilities.isNotEmpty) ...[
            const SizedBox(height: AppSpacing.md),
            Wrap(
              spacing: AppSpacing.xs,
              runSpacing: AppSpacing.xs,
              children: room.facilities
                  .map(
                    (f) => Chip(
                      label: Text(f, style: const TextStyle(fontSize: 12)),
                    ),
                  )
                  .toList(),
            ),
          ],
          const Divider(height: AppSpacing.xl),
          Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              const Text(
                'Ketersediaan Slot (WIB)',
                style: TextStyle(fontSize: 16, fontWeight: FontWeight.bold),
              ),
              Container(
                padding: const EdgeInsets.symmetric(horizontal: 8, vertical: 4),
                decoration: BoxDecoration(
                  color: _realtimeConnected
                      ? AppColors.successSurface
                      : AppColors.disabledSurface,
                  borderRadius: BorderRadius.circular(AppRadius.sm),
                ),
                child: Text(
                  _realtimeConnected ? '● Realtime' : '○ Menghubungkan',
                  style: TextStyle(
                    fontSize: 11,
                    fontWeight: FontWeight.w600,
                    color: _realtimeConnected
                        ? AppColors.successText
                        : AppColors.disabledText,
                  ),
                ),
              ),
            ],
          ),
          const SizedBox(height: AppSpacing.sm),
          OutlinedButton.icon(
            onPressed: _pickDate,
            icon: const Icon(Icons.calendar_today),
            label: Text('Tanggal: $_formattedDate'),
          ),
          const SizedBox(height: AppSpacing.sm),
          if (_loadingSlots)
            const Padding(
              padding: EdgeInsets.all(AppSpacing.md),
              child: Center(child: CircularProgressIndicator()),
            )
          else
            GridView.builder(
              shrinkWrap: true,
              physics: const NeverScrollableScrollPhysics(),
              gridDelegate: const SliverGridDelegateWithFixedCrossAxisCount(
                crossAxisCount: 2,
                mainAxisSpacing: 8,
                crossAxisSpacing: 8,
                childAspectRatio: 2.6,
              ),
              itemCount: _operationalHours.length,
              itemBuilder: (context, idx) {
                final hour = _operationalHours[idx];
                final isBooked = _isHourBooked(hour);
                final isSelected = _selectedHours.contains(hour);
                final startStr = '${hour.toString().padLeft(2, '0')}:00';
                final endStr = '${(hour + 1).toString().padLeft(2, '0')}:00';

                return InkWell(
                  onTap: isBooked
                      ? null
                      : () {
                          setState(() {
                            if (isSelected) {
                              _selectedHours.remove(hour);
                            } else {
                              _selectedHours.add(hour);
                            }
                          });
                        },
                  child: Container(
                    padding: const EdgeInsets.symmetric(horizontal: 10, vertical: 6),
                    decoration: BoxDecoration(
                      color: isBooked
                          ? AppColors.disabledSurface
                          : isSelected
                              ? AppColors.primary
                              : AppColors.surface,
                      border: Border.all(
                        color: isSelected ? AppColors.primary : AppColors.border,
                      ),
                      borderRadius: BorderRadius.circular(AppRadius.sm),
                    ),
                    child: Column(
                      mainAxisAlignment: MainAxisAlignment.center,
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          '$startStr - $endStr',
                          style: TextStyle(
                            fontSize: 12,
                            fontWeight: FontWeight.bold,
                            color: isBooked
                                ? AppColors.disabledText
                                : isSelected
                                    ? AppColors.primaryForeground
                                    : AppColors.textPrimary,
                          ),
                        ),
                        Text(
                          isBooked
                              ? '✕ Sudah Dipesan'
                              : isSelected
                                  ? '✓ Dipilih'
                                  : '○ Tersedia',
                          style: TextStyle(
                            fontSize: 11,
                            color: isBooked
                                ? AppColors.disabledText
                                : isSelected
                                    ? AppColors.primaryForeground
                                    : AppColors.textSecondary,
                          ),
                        ),
                      ],
                    ),
                  ),
                );
              },
            ),
          const SizedBox(height: AppSpacing.lg),
          ElevatedButton(
            onPressed: _selectedHours.isEmpty || _submittingBooking
                ? null
                : _submitBooking,
            child: Text(
              _submittingBooking
                  ? 'Memproses Booking...'
                  : _selectedHours.isEmpty
                      ? 'Pilih Slot Jam'
                      : 'Booking & Bayar (${AppFormat.rupiah(totalEstimate)})',
            ),
          ),
        ],
      ),
    );
  }
}
