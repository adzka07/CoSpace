import 'package:cospace_shared/design_tokens.dart';
import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

/// Layar daftar Notifikasi In-App dengan pembaruan Realtime (Bagian 6: list item ala 3.3 + dot unread).
class NotificationsScreen extends StatefulWidget {
  const NotificationsScreen({super.key});

  @override
  State<NotificationsScreen> createState() => _NotificationsScreenState();
}

class _NotificationsScreenState extends State<NotificationsScreen> {
  bool _loading = true;
  List<Map<String, dynamic>> _items = const [];
  RealtimeChannel? _channel;

  @override
  void initState() {
    super.initState();
    _loadNotifications();
    _subscribeRealtime();
  }

  @override
  void dispose() {
    if (_channel != null) {
      Supabase.instance.client.removeChannel(_channel!);
    }
    super.dispose();
  }

  Future<void> _loadNotifications() async {
    final user = Supabase.instance.client.auth.currentUser;
    if (user == null) return;

    setState(() => _loading = true);
    try {
      final rows = await Supabase.instance.client
          .from('notifications')
          .select()
          .eq('user_id', user.id)
          .isFilter('deleted_at', null)
          .order('created_at', ascending: false)
          .limit(50);

      if (!mounted) return;
      setState(() {
        _items = (rows as List<dynamic>)
            .map((e) => e as Map<String, dynamic>)
            .toList();
      });
    } finally {
      if (mounted) setState(() => _loading = false);
    }
  }

  void _subscribeRealtime() {
    final user = Supabase.instance.client.auth.currentUser;
    if (user == null) return;

    _channel = Supabase.instance.client
        .channel('mobile-notifications-${user.id}')
        .onPostgresChanges(
          event: PostgresChangeEvent.all,
          schema: 'public',
          table: 'notifications',
          filter: PostgresChangeFilter(
            type: PostgresChangeFilterType.eq,
            column: 'user_id',
            value: user.id,
          ),
          callback: (_) => _loadNotifications(),
        )
        .subscribe();
  }

  Future<void> _markAsRead(String id) async {
    await Supabase.instance.client
        .from('notifications')
        .update({'is_read': true})
        .eq('id', id);
    setState(() {
      _items = _items
          .map((item) => item['id'] == id ? {...item, 'is_read': true} : item)
          .toList();
    });
  }

  Future<void> _markAllAsRead() async {
    final user = Supabase.instance.client.auth.currentUser;
    if (user == null) return;
    await Supabase.instance.client
        .from('notifications')
        .update({'is_read': true})
        .eq('user_id', user.id)
        .eq('is_read', false);
    setState(() {
      _items = _items.map((item) => {...item, 'is_read': true}).toList();
    });
  }

  (IconData, Color) _iconForType(String type) {
    final lower = type.toLowerCase();
    if (lower.contains('payment') || lower.contains('bayar')) {
      return (Icons.payments_outlined, AppColors.success);
    }
    if (lower.contains('member')) {
      return (Icons.card_membership_outlined, AppColors.teal);
    }
    if (lower.contains('cancel') || lower.contains('batal')) {
      return (Icons.cancel_outlined, AppColors.danger);
    }
    return (Icons.event_available_outlined, AppColors.navy);
  }

  @override
  Widget build(BuildContext context) {
    if (_loading) {
      return const Center(
        child: CircularProgressIndicator(color: AppColors.terracotta),
      );
    }

    final unreadCount = _items.where((i) => i['is_read'] != true).length;

    return Column(
      crossAxisAlignment: CrossAxisAlignment.start,
      children: [
        Padding(
          padding: EdgeInsets.fromLTRB(
            AppSpacing.md,
            MediaQuery.of(context).padding.top + AppSpacing.md,
            AppSpacing.md,
            AppSpacing.sm,
          ),
          child: Row(
            mainAxisAlignment: MainAxisAlignment.spaceBetween,
            children: [
              Text(
                'Notifikasi',
                style: Theme.of(context).textTheme.headlineMedium,
              ),
              if (unreadCount > 0)
                TextButton(
                  onPressed: _markAllAsRead,
                  child: Text(
                    'Tandai dibaca ($unreadCount)',
                    style: Theme.of(context)
                        .textTheme
                        .labelMedium
                        ?.copyWith(color: AppColors.teal),
                  ),
                ),
            ],
          ),
        ),
        Expanded(
          child: _items.isEmpty
              ? Center(
                  child: Text(
                    'Belum ada notifikasi.',
                    style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                          color: AppColors.slate,
                        ),
                  ),
                )
              : RefreshIndicator(
                  color: AppColors.terracotta,
                  onRefresh: _loadNotifications,
                  child: ListView(
                    padding: const EdgeInsets.all(AppSpacing.md),
                    children: [
                      Container(
                        decoration: BoxDecoration(
                          color: AppColors.surface,
                          borderRadius: BorderRadius.circular(AppRadius.xl),
                          border:
                              Border.all(color: AppColors.border, width: 1.2),
                        ),
                        clipBehavior: Clip.antiAlias,
                        child: Column(
                          children: [
                            for (var i = 0; i < _items.length; i++) ...[
                              _buildNotificationTile(context, _items[i]),
                              if (i < _items.length - 1) const Divider(),
                            ],
                          ],
                        ),
                      ),
                    ],
                  ),
                ),
        ),
      ],
    );
  }

  Widget _buildNotificationTile(BuildContext context, Map<String, dynamic> n) {
    final isRead = n['is_read'] == true;
    final typeStr = (n['type'] as String?) ?? 'info';
    final (iconData, iconColor) = _iconForType(typeStr);

    return InkWell(
      onTap: isRead ? null : () => _markAsRead(n['id'] as String),
      child: Container(
        color: isRead
            ? AppColors.surface
            : AppColors.infoSurface.withValues(alpha: 0.45),
        padding: const EdgeInsets.all(AppSpacing.md),
        child: Row(
          crossAxisAlignment: CrossAxisAlignment.start,
          children: [
            Container(
              width: 40,
              height: 40,
              decoration: BoxDecoration(
                color: iconColor.withValues(alpha: 0.1),
                borderRadius: BorderRadius.circular(AppRadius.md),
              ),
              child: Icon(iconData, size: 20, color: iconColor),
            ),
            const SizedBox(width: AppSpacing.smMd),
            Expanded(
              child: Column(
                crossAxisAlignment: CrossAxisAlignment.start,
                children: [
                  Text(
                    (n['message'] as String?) ?? '',
                    style: Theme.of(context).textTheme.bodyMedium?.copyWith(
                          fontWeight:
                              isRead ? FontWeight.w400 : FontWeight.w600,
                        ),
                  ),
                  const SizedBox(height: AppSpacing.xs),
                  Text(
                    typeStr.replaceAll('_', ' '),
                    style: Theme.of(context).textTheme.labelSmall,
                  ),
                ],
              ),
            ),
            if (!isRead) ...[
              const SizedBox(width: AppSpacing.sm),
              Container(
                margin: const EdgeInsets.only(top: 6),
                width: 8,
                height: 8,
                decoration: const BoxDecoration(
                  color: AppColors.terracotta,
                  shape: BoxShape.circle,
                ),
              ),
            ],
          ],
        ),
      ),
    );
  }
}
