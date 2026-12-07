import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

/// Layanan Firebase Cloud Messaging (FCM) dengan fallback aman jika
/// `google-services.json` belum terpasang di lingkungan demo lokal.
class PushNotificationService {
  PushNotificationService._();

  static bool _firebaseReady = false;

  static Future<void> initializeAndSyncToken() async {
    try {
      if (Firebase.apps.isEmpty) {
        await Firebase.initializeApp();
      }
      _firebaseReady = true;

      final messaging = FirebaseMessaging.instance;
      final settings = await messaging.requestPermission();
      if (settings.authorizationStatus == AuthorizationStatus.denied) {
        return;
      }

      messaging.onRegistered.listen((newToken) {
        _saveTokenToProfile(newToken);
      });
      await messaging.register();
    } catch (_) {
      // Aman jika google-services.json belum dikonfigurasi pada build demo.
      _firebaseReady = false;
    }
  }

  static bool get isFirebaseReady => _firebaseReady;

  static Future<void> _saveTokenToProfile(String token) async {
    final user = Supabase.instance.client.auth.currentUser;
    if (user == null) return;
    try {
      await Supabase.instance.client
          .from('profiles')
          .update({'fcm_token': token})
          .eq('id', user.id);
    } catch (_) {
      // Abaikan jika offline saat sync token.
    }
  }

  static Future<void> setPushEnabled(bool enabled) async {
    final user = Supabase.instance.client.auth.currentUser;
    if (user == null) return;
    await Supabase.instance.client
        .from('profiles')
        .update({'push_notifications_enabled': enabled})
        .eq('id', user.id);
    if (enabled) {
      await initializeAndSyncToken();
    }
  }
}
