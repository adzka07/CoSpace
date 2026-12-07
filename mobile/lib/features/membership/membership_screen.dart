import 'package:cospace_shared/cospace_shared.dart';
import 'package:flutter/material.dart';
import 'package:qr_flutter/qr_flutter.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../../core/format/app_format.dart';
import '../bookings/midtrans_webview_screen.dart';

/// Layar Membership & Kartu Digital QR Code Pengguna (F-09, F-10).
class MembershipScreen extends StatefulWidget {
  const MembershipScreen({super.key});

  @override
  State<MembershipScreen> createState() => _MembershipScreenState();
}

class _MembershipScreenState extends State<MembershipScreen> {
  bool _loading = true;
  bool _purchasing = false;
  String? _errorMsg;
  List<Map<String, dynamic>> _memberships = const [];
  List<Map<String, dynamic>> _packages = const [];

  @override
  void initState() {
    super.initState();
    _loadData();
  }

  Future<void> _loadData() async {
    final user = Supabase.instance.client.auth.currentUser;
    if (user == null) return;

    setState(() {
      _loading = true;
      _errorMsg = null;
    });

    try {
      final client = Supabase.instance.client;
      final memRows = await client
          .from('memberships')
          .select(
            '*, membership_packages(name, benefits), profiles!memberships_owner_id_fkey(business_name)',
          )
          .eq('user_id', user.id)
          .isFilter('deleted_at', null)
          .order('end_date', ascending: false);

      final pkgRows = await client
          .from('membership_packages')
          .select('*, profiles!membership_packages_owner_id_fkey(business_name)')
          .eq('is_active', true)
          .isFilter('deleted_at', null)
          .order('price', ascending: true);

      if (!mounted) return;
      setState(() {
        _memberships = (memRows as List<dynamic>)
            .map((e) => e as Map<String, dynamic>)
            .toList();
        _packages = (pkgRows as List<dynamic>)
            .map((e) => e as Map<String, dynamic>)
            .toList();
      });
    } catch (_) {
      if (!mounted) return;
      setState(() => _errorMsg = 'Gagal memuat data membership.');
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  Future<void> _buyPackage(String packageId) async {
    setState(() => _purchasing = true);
    try {
      final res = await Supabase.instance.client.functions.invoke(
        ApiConstants.fnCreateMembershipAndPayment,
        body: {'package_id': packageId, 'auto_renewal': false},
      );
      final data = res.data as Map<String, dynamic>?;
      final redirectUrl = data?['midtrans_redirect_url'] as String?;
      final invoiceNo = (data?['invoice_no'] as String?) ?? 'Membership';

      if (redirectUrl != null && mounted) {
        await Navigator.of(context).push(
          MaterialPageRoute(
            builder: (_) => MidtransWebViewScreen(
              redirectUrl: redirectUrl,
              invoiceNo: invoiceNo,
            ),
          ),
        );
        await _loadData();
      }
    } on FunctionException catch (e) {
      final details = e.details;
      final msg = details is Map && details['error'] is String
          ? details['error'] as String
          : 'Gagal membeli paket membership.';
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(SnackBar(content: Text(msg)));
      }
    } catch (_) {
      if (mounted) {
        ScaffoldMessenger.of(context).showSnackBar(
          const SnackBar(content: Text('Gagal terhubung ke server.')),
        );
      }
    } finally {
      if (mounted) setState(() => _purchasing = false);
    }
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) {
      return const Center(child: CircularProgressIndicator());
    }
    if (_errorMsg != null) {
      return Center(
        child: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Text(_errorMsg!),
            const SizedBox(height: AppSpacing.sm),
            ElevatedButton(onPressed: _loadData, child: const Text('Coba Lagi')),
          ],
        ),
      );
    }

    return RefreshIndicator(
      onRefresh: _loadData,
      child: ListView(
        padding: const EdgeInsets.all(AppSpacing.md),
        children: [
          const Text(
            'Kartu Membership Digital',
            style: TextStyle(
              fontSize: 18,
              fontWeight: FontWeight.bold,
              color: AppColors.primary,
            ),
          ),
          const SizedBox(height: AppSpacing.sm),
          if (_memberships.isEmpty)
            const Card(
              child: Padding(
                padding: EdgeInsets.all(AppSpacing.md),
                child: Text(
                  'Anda belum memiliki membership. Pilih paket di bawah.',
                  style: TextStyle(color: AppColors.textSecondary),
                ),
              ),
            )
          else
            ..._memberships.map((m) {
              final pkg = m['membership_packages'] as Map<String, dynamic>?;
              final owner = m['profiles'] as Map<String, dynamic>?;
              final isActive = m['status'] == 'aktif';
              final qrPayload =
                  'cospace:membership:v1:${m['id']}:${m['user_id']}';

              return Card(
                margin: const EdgeInsets.only(bottom: AppSpacing.md),
                child: Padding(
                  padding: const EdgeInsets.all(AppSpacing.md),
                  child: Column(
                    children: [
                      Row(
                        mainAxisAlignment: MainAxisAlignment.spaceBetween,
                        children: [
                          Container(
                            padding: const EdgeInsets.symmetric(
                              horizontal: 8,
                              vertical: 3,
                            ),
                            decoration: BoxDecoration(
                              color: isActive
                                  ? AppColors.successSurface
                                  : AppColors.disabledSurface,
                              borderRadius: BorderRadius.circular(AppRadius.sm),
                            ),
                            child: Text(
                              isActive ? '✓ Aktif' : '○ Kedaluwarsa',
                              style: TextStyle(
                                fontSize: 12,
                                fontWeight: FontWeight.w600,
                                color: isActive
                                    ? AppColors.successText
                                    : AppColors.disabledText,
                              ),
                            ),
                          ),
                          Text(
                            (owner?['business_name'] as String?) ?? 'CoSpace',
                            style: const TextStyle(
                              fontSize: 12,
                              fontWeight: FontWeight.w600,
                              color: AppColors.secondary,
                            ),
                          ),
                        ],
                      ),
                      const SizedBox(height: AppSpacing.sm),
                      Text(
                        (pkg?['name'] as String?) ?? 'Paket Membership',
                        style: const TextStyle(
                          fontSize: 16,
                          fontWeight: FontWeight.bold,
                          color: AppColors.primary,
                        ),
                      ),
                      Text(
                        'Berlaku s/d ${m['end_date']}',
                        style: const TextStyle(
                          fontSize: 12,
                          color: AppColors.textSecondary,
                        ),
                      ),
                      if (isActive) ...[
                        const SizedBox(height: AppSpacing.md),
                        QrImageView(
                          data: qrPayload,
                          version: QrVersions.auto,
                          size: 160,
                          backgroundColor: AppColors.surface,
                        ),
                        const SizedBox(height: AppSpacing.xs),
                        const Text(
                          'Tunjukkan QR ini ke Owner saat check-in',
                          style: TextStyle(
                            fontSize: 11,
                            color: AppColors.textSecondary,
                          ),
                        ),
                      ],
                    ],
                  ),
                ),
              );
            }),
          const SizedBox(height: AppSpacing.md),
          const Text(
            'Paket Membership Tersedia',
            style: TextStyle(
              fontSize: 18,
              fontWeight: FontWeight.bold,
              color: AppColors.primary,
            ),
          ),
          const SizedBox(height: AppSpacing.sm),
          ..._packages.map((pkg) {
            final owner = pkg['profiles'] as Map<String, dynamic>?;
            final benefits = (pkg['benefits'] as List<dynamic>?) ?? const [];

            return Card(
              margin: const EdgeInsets.only(bottom: AppSpacing.md),
              child: Padding(
                padding: const EdgeInsets.all(AppSpacing.md),
                child: Column(
                  crossAxisAlignment: CrossAxisAlignment.start,
                  children: [
                    Text(
                      (owner?['business_name'] as String?) ?? 'Coworking Space',
                      style: const TextStyle(
                        fontSize: 12,
                        fontWeight: FontWeight.w600,
                        color: AppColors.secondary,
                      ),
                    ),
                    Text(
                      pkg['name'] as String,
                      style: const TextStyle(
                        fontSize: 16,
                        fontWeight: FontWeight.bold,
                        color: AppColors.primary,
                      ),
                    ),
                    const SizedBox(height: 4),
                    Text(
                      '${AppFormat.rupiah((pkg['price'] as num).toDouble())} / ${pkg['duration_days']} hari',
                      style: const TextStyle(
                        fontWeight: FontWeight.bold,
                        color: AppColors.accent,
                      ),
                    ),
                    if (benefits.isNotEmpty) ...[
                      const SizedBox(height: AppSpacing.xs),
                      ...benefits.map(
                        (b) => Text(
                          '✓ $b',
                          style: const TextStyle(
                            fontSize: 12,
                            color: AppColors.textSecondary,
                          ),
                        ),
                      ),
                    ],
                    const SizedBox(height: AppSpacing.md),
                    ElevatedButton(
                      onPressed: _purchasing
                          ? null
                          : () => _buyPackage(pkg['id'] as String),
                      child: Text(
                        _purchasing ? 'Memproses...' : 'Beli / Perpanjang',
                      ),
                    ),
                  ],
                ),
              ),
            );
          }),
        ],
      ),
    );
  }
}
