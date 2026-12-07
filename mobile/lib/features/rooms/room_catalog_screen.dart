import 'dart:async';

import 'package:cospace_shared/design_tokens.dart';
import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../../core/format/app_format.dart';
import 'room_detail_screen.dart';
import 'room_models.dart';

/// Beranda Pengguna: Cari & Filter Ruangan (F-03).
class RoomCatalogScreen extends StatefulWidget {
  const RoomCatalogScreen({super.key});

  @override
  State<RoomCatalogScreen> createState() => _RoomCatalogScreenState();
}

class _RoomCatalogScreenState extends State<RoomCatalogScreen> {
  final _searchController = TextEditingController();
  Timer? _debounce;

  String _searchQuery = '';
  String _selectedCity = '';
  String _selectedType = '';
  int? _minCapacity;

  bool _loading = true;
  String? _errorMsg;
  List<RoomModel> _rooms = const [];
  List<String> _cities = const [];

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

  void _onSearchChanged(String value) {
    _debounce?.cancel();
    _debounce = Timer(const Duration(milliseconds: 350), () {
      if (!mounted) return;
      setState(() => _searchQuery = value.trim());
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

  @override
  Widget build(BuildContext context) {
    return Column(
      children: [
        Padding(
          padding: const EdgeInsets.fromLTRB(
            AppSpacing.md,
            AppSpacing.md,
            AppSpacing.md,
            AppSpacing.sm,
          ),
          child: Column(
            children: [
              TextField(
                controller: _searchController,
                onChanged: _onSearchChanged,
                decoration: InputDecoration(
                  hintText: 'Cari nama ruangan...',
                  prefixIcon: const Icon(Icons.search),
                  border: OutlineInputBorder(
                    borderRadius: BorderRadius.circular(AppRadius.md),
                  ),
                  filled: true,
                  fillColor: AppColors.surface,
                ),
              ),
              const SizedBox(height: AppSpacing.sm),
              SingleChildScrollView(
                scrollDirection: Axis.horizontal,
                child: Row(
                  children: [
                    DropdownButton<String>(
                      value: _selectedCity.isEmpty ? null : _selectedCity,
                      hint: const Text('Semua Kota'),
                      items: [
                        const DropdownMenuItem(value: '', child: Text('Semua Kota')),
                        ..._cities.map(
                          (c) => DropdownMenuItem(value: c, child: Text(c)),
                        ),
                      ],
                      onChanged: (val) {
                        setState(() => _selectedCity = val ?? '');
                        _loadRooms();
                      },
                    ),
                    const SizedBox(width: AppSpacing.sm),
                    DropdownButton<String>(
                      value: _selectedType.isEmpty ? null : _selectedType,
                      hint: const Text('Semua Tipe'),
                      items: const [
                        DropdownMenuItem(value: '', child: Text('Semua Tipe')),
                        DropdownMenuItem(value: 'hot_desk', child: Text('Hot Desk')),
                        DropdownMenuItem(value: 'meeting_room', child: Text('Meeting Room')),
                        DropdownMenuItem(value: 'private_office', child: Text('Private Office')),
                      ],
                      onChanged: (val) {
                        setState(() => _selectedType = val ?? '');
                        _loadRooms();
                      },
                    ),
                    const SizedBox(width: AppSpacing.sm),
                    FilterChip(
                      label: const Text('Kapasitas ≥ 4'),
                      selected: _minCapacity == 4,
                      onSelected: (selected) {
                        setState(() => _minCapacity = selected ? 4 : null);
                        _loadRooms();
                      },
                    ),
                  ],
                ),
              ),
            ],
          ),
        ),
        Expanded(
          child: _buildBody(),
        ),
      ],
    );
  }

  Widget _buildBody() {
    if (_loading) {
      return const Center(child: CircularProgressIndicator());
    }
    if (_errorMsg != null) {
      return Center(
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
      );
    }
    if (_rooms.isEmpty) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(AppSpacing.lg),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              const Text(
                'Tidak ada ruangan yang sesuai filter.',
                style: TextStyle(fontWeight: FontWeight.w600),
              ),
              const SizedBox(height: AppSpacing.sm),
              TextButton(
                onPressed: _resetFilters,
                child: const Text('Reset Filter'),
              ),
            ],
          ),
        ),
      );
    }

    return RefreshIndicator(
      onRefresh: _loadRooms,
      child: ListView.separated(
        padding: const EdgeInsets.all(AppSpacing.md),
        itemCount: _rooms.length,
        separatorBuilder: (_, _) => const SizedBox(height: AppSpacing.md),
        itemBuilder: (context, index) {
          final room = _rooms[index];
          return Card(
            clipBehavior: Clip.antiAlias,
            child: InkWell(
              onTap: () {
                Navigator.of(context).push(
                  MaterialPageRoute(
                    builder: (_) => RoomDetailScreen(room: room),
                  ),
                );
              },
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  SizedBox(
                    height: 150,
                    width: double.infinity,
                    child: room.photoUrl != null
                        ? Image.network(room.photoUrl!, fit: BoxFit.cover)
                        : Container(
                            color: AppColors.background,
                            alignment: Alignment.center,
                            child: const Icon(
                              Icons.meeting_room_outlined,
                              size: 40,
                              color: AppColors.textSecondary,
                            ),
                          ),
                  ),
                  Padding(
                    padding: const EdgeInsets.all(AppSpacing.md),
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Container(
                              padding: const EdgeInsets.symmetric(
                                horizontal: AppSpacing.sm,
                                vertical: 2,
                              ),
                              decoration: BoxDecoration(
                                color: AppColors.infoSurface,
                                borderRadius: BorderRadius.circular(AppRadius.sm),
                              ),
                              child: Text(
                                AppFormat.roomTypeLabel(room.type),
                                style: const TextStyle(
                                  fontSize: 12,
                                  fontWeight: FontWeight.w600,
                                  color: AppColors.infoText,
                                ),
                              ),
                            ),
                            Text(
                              room.city,
                              style: const TextStyle(
                                fontSize: 12,
                                color: AppColors.secondary,
                                fontWeight: FontWeight.w600,
                              ),
                            ),
                          ],
                        ),
                        const SizedBox(height: AppSpacing.xs),
                        Text(
                          room.name,
                          style: Theme.of(context).textTheme.titleMedium?.copyWith(
                                color: AppColors.primary,
                                fontWeight: FontWeight.bold,
                              ),
                        ),
                        if (room.businessName != null) ...[
                          Text(
                            room.businessName!,
                            style: const TextStyle(
                              fontSize: 12,
                              color: AppColors.textSecondary,
                            ),
                          ),
                        ],
                        const SizedBox(height: AppSpacing.sm),
                        Row(
                          mainAxisAlignment: MainAxisAlignment.spaceBetween,
                          children: [
                            Text(
                              '${AppFormat.rupiah(room.price)}/jam',
                              style: const TextStyle(
                                fontWeight: FontWeight.bold,
                                color: AppColors.accent,
                              ),
                            ),
                            Text(
                              'Kapasitas ${room.capacity} org',
                              style: const TextStyle(
                                fontSize: 12,
                                color: AppColors.textSecondary,
                              ),
                            ),
                          ],
                        ),
                      ],
                    ),
                  ),
                ],
              ),
            ),
          );
        },
      ),
    );
  }
}
