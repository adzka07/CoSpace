import 'dart:async';

import 'package:cospace_shared/design_tokens.dart';
import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../../core/widgets/room_card.dart';
import 'room_detail_screen.dart';
import 'room_models.dart';

/// Beranda & Katalog Ruangan Pengguna (Mockup 3.1).
/// Header navy + search bar melayang overlap + chip filter horizontal + banner info CoSpace + RoomCard.
class RoomCatalogScreen extends StatefulWidget {
  const RoomCatalogScreen({
    super.key,
    this.userName,
    this.onTapNotifications,
  });

  final String? userName;
  final VoidCallback? onTapNotifications;

  @override
  State<RoomCatalogScreen> createState() => _RoomCatalogScreenState();
}

class _RoomCatalogScreenState extends State<RoomCatalogScreen> {
  final _searchController = TextEditingController();
  Timer? _debounce;

  List<RoomModel> _rooms = const [];
  List<String> _cities = const [];
  bool _loading = true;
  String? _errorMsg;

  String _searchQuery = '';
  String _selectedCity = '';
  String _selectedType = '';
  int? _minCapacity;

  @override
  void initState() {
    super.initState();
    _loadRooms();
  }

  @override
  void dispose() {
    _debounce?.cancel();
    _searchController.dispose();
    super.dispose();
  }

  void _onSearchChanged(String val) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 350), () {
      setState(() => _searchQuery = val.trim());
      _loadRooms();
    });
  }

  Future<void> _loadRooms() async {
    setState(() {
      _loading = true;
      _errorMsg = null;
    });

    try {
      final supabase = Supabase.instance.client;
      var query = supabase
          .from('rooms')
          .select('*, profiles!rooms_owner_id_fkey(business_name)')
          .isFilter('deleted_at', null);

      if (_searchQuery.isNotEmpty) {
        query = query.ilike('name', '%$_searchQuery%');
      }
      if (_selectedCity.isNotEmpty) {
        query = query.eq('city', _selectedCity);
      }
      if (_selectedType.isNotEmpty) {
        query = query.eq('type', _selectedType);
      }
      if (_minCapacity != null && _minCapacity! > 0) {
        query = query.gte('capacity', _minCapacity!);
      }

      final rows = await query.order('price', ascending: true);
      final parsed = (rows as List<dynamic>)
          .map((e) => RoomModel.fromJson(e as Map<String, dynamic>))
          .toList();

      if (_cities.isEmpty &&
          _selectedCity.isEmpty &&
          _selectedType.isEmpty &&
          _searchQuery.isEmpty) {
        _cities = parsed.map((r) => r.city).toSet().toList()..sort();
      }

      if (!mounted) return;
      setState(() => _rooms = parsed);
    } catch (_) {
      if (!mounted) return;
      setState(() => _errorMsg = 'Gagal memuat ruangan. Periksa koneksi Anda.');
    } finally {
      if (mounted) {
        setState(() => _loading = false);
      }
    }
  }

  void _resetFilters() {
    _searchController.clear();
    setState(() {
      _searchQuery = '';
      _selectedCity = '';
      _selectedType = '';
      _minCapacity = null;
    });
    _loadRooms();
  }

  String _greetingByHour() {
    final hour = DateTime.now().hour;
    if (hour < 11) return 'Selamat pagi';
    if (hour < 15) return 'Selamat siang';
    if (hour < 18) return 'Selamat sore';
    return 'Selamat malam';
  }

  Future<void> _openCityPicker() async {
    final chosen = await showModalBottomSheet<String>(
      context: context,
      backgroundColor: AppColors.surface,
      shape: const RoundedRectangleBorder(
        borderRadius: BorderRadius.vertical(top: Radius.circular(AppRadius.xxl)),
      ),
      builder: (ctx) => SafeArea(
        child: Padding(
          padding: const EdgeInsets.all(AppSpacing.md),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            crossAxisAlignment: CrossAxisAlignment.start,
            children: [
              Text('Pilih Lokasi Kota',
                  style: Theme.of(ctx).textTheme.titleMedium),
              const SizedBox(height: AppSpacing.sm),
              ListTile(
                leading: const Icon(Icons.public, color: AppColors.teal),
                title: const Text('Semua Kota'),
                trailing: _selectedCity.isEmpty
                    ? const Icon(Icons.check, color: AppColors.terracotta)
                    : null,
                onTap: () => Navigator.of(ctx).pop(''),
              ),
              ..._cities.map(
                (c) => ListTile(
                  leading: const Icon(Icons.location_on_outlined,
                      color: AppColors.teal),
                  title: Text(c),
                  trailing: _selectedCity == c
                      ? const Icon(Icons.check, color: AppColors.terracotta)
                      : null,
                  onTap: () => Navigator.of(ctx).pop(c),
                ),
              ),
            ],
          ),
        ),
      ),
    );
    if (chosen != null && chosen != _selectedCity) {
      setState(() => _selectedCity = chosen);
      _loadRooms();
    }
  }

  @override
  Widget build(BuildContext context) {
    final firstName = (widget.userName ?? 'Pengguna').trim().split(' ').first;
    final hasActiveFilters = _searchQuery.isNotEmpty ||
        _selectedCity.isNotEmpty ||
        _selectedType.isNotEmpty ||
        _minCapacity != null;

    return RefreshIndicator(
      color: AppColors.terracotta,
      onRefresh: _loadRooms,
      child: CustomScrollView(
        slivers: [
          // Header Navy + Floating Overlap Search Bar (Mockup 3.1)
          SliverToBoxAdapter(
            child: Stack(
              clipBehavior: Clip.none,
              children: [
                Container(
                  width: double.infinity,
                  padding: EdgeInsets.fromLTRB(
                    AppSpacing.mdLg,
                    MediaQuery.of(context).padding.top + AppSpacing.md,
                    AppSpacing.mdLg,
                    48,
                  ),
                  decoration: const BoxDecoration(
                    color: AppColors.navy,
                    borderRadius: BorderRadius.vertical(
                      bottom: Radius.circular(AppRadius.xxl),
                    ),
                  ),
                  child: Column(
                    crossAxisAlignment: CrossAxisAlignment.start,
                    children: [
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          Column(
                            crossAxisAlignment: CrossAxisAlignment.start,
                            children: [
                              Text(
                                _greetingByHour(),
                                style: Theme.of(context)
                                    .textTheme
                                    .bodySmall
                                    ?.copyWith(
                                      color: AppColors.primaryForeground
                                          .withValues(alpha: 0.78),
                                    ),
                              ),
                              const SizedBox(height: 2),
                              Text(
                                'Halo, $firstName',
                                style: Theme.of(context)
                                    .textTheme
                                    .headlineMedium
                                    ?.copyWith(
                                      color: AppColors.primaryForeground,
                                    ),
                              ),
                            ],
                          ),
                          InkWell(
                            onTap: widget.onTapNotifications,
                            borderRadius: BorderRadius.circular(AppRadius.lg),
                            child: Container(
                              width: 44,
                              height: 44,
                              decoration: BoxDecoration(
                                color: AppColors.primaryForeground
                                    .withValues(alpha: 0.12),
                                borderRadius:
                                    BorderRadius.circular(AppRadius.lg),
                              ),
                              child: const Icon(
                                Icons.notifications_outlined,
                                color: AppColors.primaryForeground,
                                size: 22,
                              ),
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: AppSpacing.smMd),
                      InkWell(
                        onTap: _openCityPicker,
                        borderRadius: BorderRadius.circular(AppRadius.full),
                        child: Container(
                          padding: const EdgeInsets.symmetric(
                            horizontal: AppSpacing.smMd,
                            vertical: AppSpacing.xs + 2,
                          ),
                          decoration: BoxDecoration(
                            color: AppColors.primaryForeground
                                .withValues(alpha: 0.14),
                            borderRadius:
                                BorderRadius.circular(AppRadius.full),
                          ),
                          child: Row(
                            mainAxisSize: MainAxisSize.min,
                            children: [
                              const Icon(
                                Icons.location_on_outlined,
                                size: 15,
                                color: AppColors.primaryForeground,
                              ),
                              const SizedBox(width: AppSpacing.xs),
                              Text(
                                _selectedCity.isEmpty
                                    ? 'Semua Kota'
                                    : _selectedCity,
                                style: Theme.of(context)
                                    .textTheme
                                    .labelMedium
                                    ?.copyWith(
                                      color: AppColors.primaryForeground,
                                    ),
                              ),
                              const SizedBox(width: AppSpacing.xs),
                              const Icon(
                                Icons.keyboard_arrow_down,
                                size: 16,
                                color: AppColors.primaryForeground,
                              ),
                            ],
                          ),
                        ),
                      ),
                    ],
                  ),
                ),
                // Search Bar Melayang Overlap (Mockup 3.1)
                Positioned(
                  left: AppSpacing.md,
                  right: AppSpacing.md,
                  bottom: -24,
                  child: Container(
                    decoration: BoxDecoration(
                      color: AppColors.surface,
                      borderRadius: BorderRadius.circular(AppRadius.xl),
                      border: Border.all(color: AppColors.border, width: 1.2),
                      boxShadow: [
                        BoxShadow(
                          color: AppColors.navy.withValues(alpha: 0.10),
                          blurRadius: 16,
                          offset: const Offset(0, 6),
                        ),
                      ],
                    ),
                    child: TextField(
                      controller: _searchController,
                      onChanged: _onSearchChanged,
                      decoration: InputDecoration(
                        hintText: 'Cari ruangan, kota, atau tipe...',
                        hintStyle: Theme.of(context)
                            .textTheme
                            .bodyMedium
                            ?.copyWith(color: AppColors.slate),
                        prefixIcon: const Icon(
                          Icons.search,
                          color: AppColors.slate,
                        ),
                        border: InputBorder.none,
                        enabledBorder: InputBorder.none,
                        focusedBorder: InputBorder.none,
                        contentPadding: const EdgeInsets.symmetric(
                          horizontal: AppSpacing.md,
                          vertical: 14,
                        ),
                      ),
                    ),
                  ),
                ),
              ],
            ),
          ),

          // Spacing kompensasi search bar overlap + Horizontal Filter Chips
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(
                0,
                38,
                0,
                AppSpacing.md,
              ),
              child: SizedBox(
                height: 40,
                child: ListView(
                  scrollDirection: Axis.horizontal,
                  padding:
                      const EdgeInsets.symmetric(horizontal: AppSpacing.md),
                  children: [
                    _TypeChip(
                      label: 'Semua',
                      selected: _selectedType.isEmpty && _minCapacity == null,
                      onTap: () {
                        setState(() {
                          _selectedType = '';
                          _minCapacity = null;
                        });
                        _loadRooms();
                      },
                    ),
                    const SizedBox(width: AppSpacing.sm),
                    _TypeChip(
                      label: 'Hot Desk',
                      selected: _selectedType == 'hot_desk',
                      onTap: () {
                        setState(() => _selectedType = 'hot_desk');
                        _loadRooms();
                      },
                    ),
                    const SizedBox(width: AppSpacing.sm),
                    _TypeChip(
                      label: 'Meeting Room',
                      selected: _selectedType == 'meeting_room',
                      onTap: () {
                        setState(() => _selectedType = 'meeting_room');
                        _loadRooms();
                      },
                    ),
                    const SizedBox(width: AppSpacing.sm),
                    _TypeChip(
                      label: 'Private Office',
                      selected: _selectedType == 'private_office',
                      onTap: () {
                        setState(() => _selectedType = 'private_office');
                        _loadRooms();
                      },
                    ),
                    const SizedBox(width: AppSpacing.sm),
                    _TypeChip(
                      label: 'Kapasitas ≥ 4',
                      selected: _minCapacity == 4,
                      onTap: () {
                        setState(() =>
                            _minCapacity = _minCapacity == 4 ? null : 4);
                        _loadRooms();
                      },
                    ),
                  ],
                ),
              ),
            ),
          ),

          // Banner Info CoSpace (Jujur & Informatif - Mockup 3.1)
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(
                AppSpacing.md,
                0,
                AppSpacing.md,
                AppSpacing.mdLg,
              ),
              child: Container(
                padding: const EdgeInsets.all(AppSpacing.mdLg),
                decoration: BoxDecoration(
                  gradient: const LinearGradient(
                    begin: Alignment.topLeft,
                    end: Alignment.bottomRight,
                    colors: [AppColors.terracotta, AppColors.terracottaDark],
                  ),
                  borderRadius: BorderRadius.circular(AppRadius.xxl),
                ),
                child: Row(
                  children: [
                    Expanded(
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Text(
                            'Ruangan terverifikasi, booking aman',
                            style: Theme.of(context)
                                .textTheme
                                .titleMedium
                                ?.copyWith(
                                  color: AppColors.primaryForeground,
                                  fontWeight: FontWeight.w700,
                                ),
                          ),
                          const SizedBox(height: AppSpacing.xs),
                          Text(
                            'Jadwal real-time, bayar instan via Midtrans, dan check-in QR',
                            style: Theme.of(context)
                                .textTheme
                                .bodySmall
                                ?.copyWith(
                                  color: AppColors.primaryForeground
                                      .withValues(alpha: 0.9),
                                ),
                          ),
                          const SizedBox(height: AppSpacing.smMd),
                          Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: AppSpacing.smMd,
                              vertical: AppSpacing.xs + 1,
                            ),
                            decoration: BoxDecoration(
                              color: AppColors.primaryForeground
                                  .withValues(alpha: 0.2),
                              borderRadius:
                                  BorderRadius.circular(AppRadius.full),
                            ),
                            child: Text(
                              'Owner Terverifikasi',
                              style: Theme.of(context)
                                  .textTheme
                                  .labelSmall
                                  ?.copyWith(
                                    color: AppColors.primaryForeground,
                                    fontWeight: FontWeight.w600,
                                  ),
                            ),
                          ),
                        ],
                      ),
                    ),
                    const SizedBox(width: AppSpacing.smMd),
                    Icon(
                      Icons.verified_outlined,
                      size: 36,
                      color: AppColors.primaryForeground.withValues(alpha: 0.85),
                    ),
                  ],
                ),
              ),
            ),
          ),

          // Section Header
          SliverToBoxAdapter(
            child: Padding(
              padding: const EdgeInsets.fromLTRB(
                AppSpacing.md,
                0,
                AppSpacing.md,
                AppSpacing.smMd,
              ),
              child: Row(
                mainAxisAlignment: MainAxisAlignment.spaceBetween,
                children: [
                  Text(
                    _selectedCity.isEmpty
                        ? 'Ruangan populer'
                        : 'Ruangan di $_selectedCity',
                    style: Theme.of(context).textTheme.titleMedium?.copyWith(
                          fontSize: 17,
                          fontWeight: FontWeight.w700,
                        ),
                  ),
                  if (hasActiveFilters)
                    GestureDetector(
                      onTap: _resetFilters,
                      child: Text(
                        'Reset filter',
                        style: Theme.of(context)
                            .textTheme
                            .labelMedium
                            ?.copyWith(color: AppColors.teal),
                      ),
                    ),
                ],
              ),
            ),
          ),

          // Room List / Loading / Error / Empty
          if (_loading)
            const SliverFillRemaining(
              hasScrollBody: false,
              child: Center(
                child: CircularProgressIndicator(color: AppColors.terracotta),
              ),
            )
          else if (_errorMsg != null)
            SliverFillRemaining(
              hasScrollBody: false,
              child: Center(
                child: Padding(
                  padding: const EdgeInsets.all(AppSpacing.lg),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(
                        _errorMsg!,
                        textAlign: TextAlign.center,
                        style: const TextStyle(color: AppColors.dangerText),
                      ),
                      const SizedBox(height: AppSpacing.md),
                      ElevatedButton(
                        onPressed: _loadRooms,
                        child: const Text('Coba Lagi'),
                      ),
                    ],
                  ),
                ),
              ),
            )
          else if (_rooms.isEmpty)
            SliverFillRemaining(
              hasScrollBody: false,
              child: Center(
                child: Padding(
                  padding: const EdgeInsets.all(AppSpacing.lg),
                  child: Column(
                    mainAxisSize: MainAxisSize.min,
                    children: [
                      Text(
                        'Tidak ada ruangan yang sesuai filter.',
                        style: Theme.of(context).textTheme.titleSmall,
                      ),
                      const SizedBox(height: AppSpacing.sm),
                      OutlinedButton(
                        onPressed: _resetFilters,
                        child: const Text('Reset Filter'),
                      ),
                    ],
                  ),
                ),
              ),
            )
          else
            SliverPadding(
              padding: const EdgeInsets.fromLTRB(
                AppSpacing.md,
                0,
                AppSpacing.md,
                AppSpacing.lg,
              ),
              sliver: SliverList.separated(
                itemCount: _rooms.length,
                separatorBuilder: (_, _) =>
                    const SizedBox(height: AppSpacing.md),
                itemBuilder: (context, index) {
                  final room = _rooms[index];
                  return RoomCard(
                    name: room.name,
                    type: room.type,
                    city: room.city,
                    address: room.address,
                    capacity: room.capacity,
                    price: room.price,
                    facilities: room.facilities,
                    photoUrl: room.photoUrl,
                    businessName: room.businessName,
                    onTap: () {
                      Navigator.of(context).push(
                        MaterialPageRoute(
                          builder: (_) => RoomDetailScreen(room: room),
                        ),
                      );
                    },
                  );
                },
              ),
            ),
        ],
      ),
    );
  }
}

class _TypeChip extends StatelessWidget {
  const _TypeChip({
    required this.label,
    required this.selected,
    required this.onTap,
  });

  final String label;
  final bool selected;
  final VoidCallback onTap;

  @override
  Widget build(BuildContext context) {
    return Material(
      color: selected ? AppColors.terracotta : AppColors.surface,
      borderRadius: BorderRadius.circular(AppRadius.full),
      child: InkWell(
        onTap: onTap,
        borderRadius: BorderRadius.circular(AppRadius.full),
        child: Container(
          padding: const EdgeInsets.symmetric(
            horizontal: AppSpacing.md,
            vertical: AppSpacing.sm,
          ),
          decoration: BoxDecoration(
            borderRadius: BorderRadius.circular(AppRadius.full),
            border: Border.all(
              color: selected ? AppColors.terracotta : AppColors.border,
              width: 1.2,
            ),
          ),
          alignment: Alignment.center,
          child: Text(
            label,
            style: Theme.of(context).textTheme.labelMedium?.copyWith(
                  color:
                      selected ? AppColors.accentForeground : AppColors.ink,
                  fontWeight: FontWeight.w600,
                ),
          ),
        ),
      ),
    );
  }
}
