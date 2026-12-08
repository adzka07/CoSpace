import 'package:cospace_shared/cospace_shared.dart';
import 'package:flutter/material.dart';
import 'package:qr_flutter/qr_flutter.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import '../../core/format/app_format.dart';
import '../bookings/midtrans_webview_screen.dart';

/// Layar Membership & Kartu Digital QR Code Pengguna (Mockup 3.4).
class MembershipScreen extends StatefulWidget {
  const MembershipScreen({super.key, this.memberName});

  final String? memberName;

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
        ScaffoldMessenger.of(context)
            .showSnackBar(SnackBar(content: Text(msg)));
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

  void _showQrModal(String qrPayload, String pkgName) {
    showDialog<void>(
      context: context,
      builder: (ctx) => AlertDialog(
        shape: RoundedRectangleBorder(
          borderRadius: BorderRadius.circular(AppRadius.xl),
        ),
        title: Text(pkgName, textAlign: TextAlign.center),
        content: Column(
          mainAxisSize: MainAxisSize.min,
          children: [
            Container(
              padding: const EdgeInsets.all(AppSpacing.smMd),
              decoration: BoxDecoration(
                color: AppColors.surface,
                borderRadius: BorderRadius.circular(AppRadius.lg),
                border: Border.all(color: AppColors.border),
              ),
              child: QrImageView(
                data: qrPayload,
                version: QrVersions.auto,
                size: 200,
                backgroundColor: AppColors.surface,
              ),
            ),
            const SizedBox(height: AppSpacing.smMd),
            Text(
              'Tunjukkan QR ini ke Owner saat check-in',
              textAlign: TextAlign.center,
              style: Theme.of(ctx).textTheme.bodySmall,
            ),
          ],
        ),
        actions: [
          TextButton(
            onPressed: () => Navigator.of(ctx).pop(),
            child: const Text('Tutup'),
          ),
        ],
      ),
    );
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) {
      return const Center(
        child: CircularProgressIndicator(color: AppColors.terracotta),
      );
    }
    if (_errorMsg != null) {
      return Center(
        child: Padding(
          padding: const EdgeInsets.all(AppSpacing.lg),
          child: Column(
            mainAxisSize: MainAxisSize.min,
            children: [
              Text(_errorMsg!, style: const TextStyle(color: AppColors.dangerText)),
              const SizedBox(height: AppSpacing.md),
              ElevatedButton(onPressed: _loadData, child: const Text('Coba Lagi')),
            ],
          ),
        ),
      );
    }

    final activePackageIds = _memberships
        .where((m) => m['status'] == 'aktif')
        .map((m) => m['package_id'] as String?)
        .whereType<String>()
        .toSet();

    return RefreshIndicator(
      color: AppColors.terracotta,
      onRefresh: _loadData,
      child: ListView(
        padding: EdgeInsets.fromLTRB(
          AppSpacing.md,
          MediaQuery.of(context).padding.top + AppSpacing.md,
          AppSpacing.md,
          AppSpacing.lg,
        ),
        children: [
          Text(
            'Membership Saya',
            style: Theme.of(context).textTheme.headlineMedium,
          ),
          const SizedBox(height: AppSpacing.md),

          // Kartu Digital Premium Bergaya Kartu Fisik (Mockup 3.4)
          if (_memberships.isEmpty)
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
                    'Belum ada membership aktif',
                    style: Theme.of(context).textTheme.titleMedium,
                  ),
                  const SizedBox(height: AppSpacing.xs),
                  Text(
                    'Pilih paket di bawah untuk mendapatkan kartu member digital dengan akses QR Code.',
                    style: Theme.of(context).textTheme.bodySmall,
                  ),
                ],
              ),
            )
          else
            ..._memberships.map((m) {
              final pkg = m['membership_packages'] as Map<String, dynamic>?;
              final owner = m['profiles'] as Map<String, dynamic>?;
              final isActive = m['status'] == 'aktif';
              final pkgName = (pkg?['name'] as String?) ?? 'Paket Membership';
              final qrPayload =
                  'cospace:membership:v1:${m['id']}:${m['user_id']}';

              return Container(
                margin: const EdgeInsets.only(bottom: AppSpacing.md),
                decoration: BoxDecoration(
                  gradient: isActive
                      ? const LinearGradient(
                          begin: Alignment.topLeft,
                          end: Alignment.bottomRight,
                          colors: [AppColors.navy, AppColors.teal],
                        )
                      : null,
                  color: isActive ? null : AppColors.surface,
                  borderRadius: BorderRadius.circular(AppRadius.xxl),
                  border: isActive
                      ? null
                      : Border.all(color: AppColors.border, width: 1.2),
                ),
                clipBehavior: Clip.antiAlias,
                child: Stack(
                  children: [
                    if (isActive)
                      Positioned(
                        right: -36,
                        top: -36,
                        child: Container(
                          width: 150,
                          height: 150,
                          decoration: BoxDecoration(
                            shape: BoxShape.circle,
                            color: AppColors.primaryForeground
                                .withValues(alpha: 0.08),
                          ),
                        ),
                      ),
                    Padding(
                      padding: const EdgeInsets.all(AppSpacing.mdLg),
                      child: Column(
                        crossAxisAlignment: CrossAxisAlignment.start,
                        children: [
                          Row(
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              Text(
                                'COSPACE MEMBER',
                                style: Theme.of(context)
                                    .textTheme
                                    .labelSmall
                                    ?.copyWith(
                                      color: isActive
                                          ? AppColors.primaryForeground
                                              .withValues(alpha: 0.8)
                                          : AppColors.slate,
                                      letterSpacing: 1.1,
                                      fontWeight: FontWeight.w600,
                                    ),
                              ),
                              Container(
                                padding: const EdgeInsets.symmetric(
                                  horizontal: AppSpacing.smMd,
                                  vertical: AppSpacing.xs,
                                ),
                                decoration: BoxDecoration(
                                  color: isActive
                                      ? AppColors.primaryForeground
                                          .withValues(alpha: 0.2)
                                      : AppColors.disabledSurface,
                                  borderRadius:
                                      BorderRadius.circular(AppRadius.full),
                                ),
                                child: Text(
                                  isActive ? 'Aktif' : 'Kedaluwarsa',
                                  style: Theme.of(context)
                                      .textTheme
                                      .labelSmall
                                      ?.copyWith(
                                        color: isActive
                                            ? AppColors.primaryForeground
                                            : AppColors.disabledText,
                                        fontWeight: FontWeight.w600,
                                      ),
                                ),
                              ),
                            ],
                          ),
                          const SizedBox(height: AppSpacing.md),
                          Text(
                            pkgName,
                            style: Theme.of(context)
                                .textTheme
                                .headlineMedium
                                ?.copyWith(
                                  color: isActive
                                      ? AppColors.primaryForeground
                                      : AppColors.ink,
                                ),
                          ),
                          const SizedBox(height: 2),
                          Text(
                            widget.memberName ??
                                (owner?['business_name'] as String?) ??
                                'Member CoSpace',
                            style: Theme.of(context)
                                .textTheme
                                .bodySmall
                                ?.copyWith(
                                  color: isActive
                                      ? AppColors.primaryForeground
                                          .withValues(alpha: 0.85)
                                      : AppColors.slate,
                                ),
                          ),
                          const SizedBox(height: AppSpacing.mdLg),
                          Row(
                            crossAxisAlignment: CrossAxisAlignment.end,
                            mainAxisAlignment: MainAxisAlignment.spaceBetween,
                            children: [
                              Column(
                                crossAxisAlignment: CrossAxisAlignment.start,
                                children: [
                                  Text(
                                    'Berlaku sampai',
                                    style: Theme.of(context)
                                        .textTheme
                                        .labelSmall
                                        ?.copyWith(
                                          color: isActive
                                              ? AppColors.primaryForeground
                                                  .withValues(alpha: 0.75)
                                              : AppColors.slate,
                                        ),
                                  ),
                                  const SizedBox(height: 2),
                                  Text(
                                    '${m['end_date']}',
                                    style: Theme.of(context)
                                        .textTheme
                                        .titleSmall
                                        ?.copyWith(
                                          color: isActive
                                              ? AppColors.primaryForeground
                                              : AppColors.ink,
                                        ),
                                  ),
                                  if (owner?['business_name'] != null)
                                    Text(
                                      owner!['business_name'] as String,
                                      style: Theme.of(context)
                                          .textTheme
                                          .labelSmall
                                          ?.copyWith(
                                            color: isActive
                                                ? AppColors.primaryForeground
                                                    .withValues(alpha: 0.75)
                                                : AppColors.slate,
                                          ),
                                    ),
                                ],
                              ),
                              if (isActive)
                                GestureDetector(
                                  onTap: () => _showQrModal(qrPayload, pkgName),
                                  child: Container(
                                    padding: const EdgeInsets.all(6),
                                    decoration: BoxDecoration(
                                      color: AppColors.surface,
                                      borderRadius: BorderRadius.circular(
                                        AppRadius.md,
                                      ),
                                    ),
                                    child: QrImageView(
                                      data: qrPayload,
                                      version: QrVersions.auto,
                                      size: 64,
                                      padding: EdgeInsets.zero,
                                      backgroundColor: AppColors.surface,
                                    ),
                                  ),
                                ),
                            ],
                          ),
                        ],
                      ),
                    ),
                  ],
                ),
              );
            }),

          const SizedBox(height: AppSpacing.md),
          Text(
            'Paket Tersedia',
            style: Theme.of(context).textTheme.titleMedium?.copyWith(
                  fontSize: 17,
                  fontWeight: FontWeight.w700,
                ),
          ),
          const SizedBox(height: AppSpacing.smMd),

          // Daftar Paket (Mockup 3.4: paket aktif ditandai border teal + badge Aktif)
          ..._packages.map((pkg) {
            final pkgId = pkg['id'] as String;
            final owner = pkg['profiles'] as Map<String, dynamic>?;
            final benefits = (pkg['benefits'] as List<dynamic>?) ?? const [];
            final isOwnedActive = activePackageIds.contains(pkgId);
            final durationDays = pkg['duration_days'] ?? 30;
            final subtitle = benefits.isNotEmpty
                ? '$durationDays hari · ${benefits.first}'
                : '$durationDays hari akses · ${(owner?['business_name'] as String?) ?? 'CoSpace'}';

            return Container(
              margin: const EdgeInsets.only(bottom: AppSpacing.smMd),
              padding: const EdgeInsets.all(AppSpacing.md),
              decoration: BoxDecoration(
                color: isOwnedActive
                    ? AppColors.teal.withValues(alpha: 0.06)
                    : AppColors.surface,
                borderRadius: BorderRadius.circular(AppRadius.xl),
                border: Border.all(
                  color: isOwnedActive ? AppColors.teal : AppColors.border,
                  width: isOwnedActive ? 1.5 : 1.2,
                ),
              ),
              child: Row(
                crossAxisAlignment: CrossAxisAlignment.center,
                children: [
                  Expanded(
                    child: Column(
                      crossAxisAlignment: CrossAxisAlignment.start,
                      children: [
                        Text(
                          (pkg['name'] as String?) ?? 'Paket',
                          style: Theme.of(context).textTheme.titleMedium,
                        ),
                        const SizedBox(height: AppSpacing.xs),
                        Text(
                          subtitle,
                          maxLines: 2,
                          overflow: TextOverflow.ellipsis,
                          style: Theme.of(context).textTheme.bodySmall,
                        ),
                      ],
                    ),
                  ),
                  const SizedBox(width: AppSpacing.smMd),
                  Column(
                    crossAxisAlignment: CrossAxisAlignment.end,
                    children: [
                      Text(
                        AppFormat.rupiah((pkg['price'] as num).toDouble()),
                        style: Theme.of(context).textTheme.titleSmall?.copyWith(
                              color: AppColors.ink,
                              fontWeight: FontWeight.w700,
                            ),
                      ),
                      const SizedBox(height: AppSpacing.sm),
                      if (isOwnedActive)
                        Row(
                          mainAxisSize: MainAxisSize.min,
                          children: [
                            const Icon(
                              Icons.check_circle_outline,
                              size: 15,
                              color: AppColors.success,
                            ),
                            const SizedBox(width: 4),
                            Text(
                              'Aktif',
                              style: Theme.of(context)
                                  .textTheme
                                  .labelMedium
                                  ?.copyWith(color: AppColors.successText),
                            ),
                          ],
                        )
                      else
                        OutlinedButton(
                          onPressed: _purchasing
                              ? null
                              : () => _buyPackage(pkgId),
                          style: OutlinedButton.styleFrom(
                            foregroundColor: AppColors.terracotta,
                            side: const BorderSide(
                              color: AppColors.terracotta,
                              width: 1.2,
                            ),
                            minimumSize: const Size(76, 34),
                            padding: const EdgeInsets.symmetric(
                              horizontal: AppSpacing.md,
                              vertical: AppSpacing.xs,
                            ),
                            shape: RoundedRectangleBorder(
                              borderRadius:
                                  BorderRadius.circular(AppRadius.full),
                            ),
                          ),
                          child: Text(_purchasing ? '...' : 'Pilih'),
                        ),
                    ],
                  ),
                ],
              ),
            );
          }),
        ],
      ),
    );
  }
}
