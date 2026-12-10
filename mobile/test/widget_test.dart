import 'package:flutter/material.dart';
import 'package:flutter_test/flutter_test.dart';

import 'package:cospace_mobile/core/format/app_format.dart';
import 'package:cospace_mobile/core/theme/app_theme.dart';
import 'package:cospace_mobile/features/auth/auth_controller.dart';
import 'package:cospace_mobile/features/auth/login_screen.dart';
import 'package:cospace_mobile/features/rooms/room_models.dart';

void main() {
  test('UserProfile.fromJson parses owner verification status', () {
    final profile = UserProfile.fromJson({
      'id': '11111111-1111-1111-1111-111111111111',
      'full_name': 'Budi Santoso',
      'login_type': 'owner',
      'business_name': 'Jogja Creative Hub',
      'verification_status': 'terverifikasi',
    });

    expect(profile.isOwner, isTrue);
    expect(profile.isVerifiedOwner, isTrue);
    expect(profile.businessName, 'Jogja Creative Hub');
  });

  test('AppFormat.rupiah & RoomModel.fromJson format correctly', () {
    expect(AppFormat.rupiah(1500000), 'Rp 1.500.000');
    expect(AppFormat.roomTypeLabel('meeting_room'), 'Meeting Room');

    final room = RoomModel.fromJson({
      'id': 'aaaa2222-2222-2222-2222-222222222222',
      'owner_id': '11111111-1111-1111-1111-111111111111',
      'name': 'Malioboro Meeting Room',
      'type': 'meeting_room',
      'capacity': 8,
      'price': 120000,
      'facilities': ['WiFi', 'Smart TV'],
      'city': 'Yogyakarta',
      'address': 'Jl. Kaliurang KM 5',
      'profiles': {'business_name': 'Jogja Creative Hub'},
    });

    expect(room.name, 'Malioboro Meeting Room');
    expect(room.businessName, 'Jogja Creative Hub');
    expect(room.facilities.length, 2);
  });

  testWidgets('LoginScreen renders email/password, Google, and register flow', (
    WidgetTester tester,
  ) async {
    final controller = AuthController();
    await tester.pumpWidget(
      MaterialApp(
        theme: AppTheme.lightTheme,
        home: LoginScreen(authController: controller),
      ),
    );

    expect(find.text('CoSpace'), findsOneWidget);
    expect(find.text('Pengguna'), findsOneWidget);
    expect(find.text('Owner Ruang'), findsOneWidget);
    expect(find.text('Kata Sandi'), findsOneWidget);
    expect(find.text('Lanjutkan & Kirim OTP'), findsOneWidget);
    expect(find.text('Masuk dengan Google'), findsOneWidget);
    expect(find.text('Belum punya akun?'), findsOneWidget);

    // Pindah ke tab Owner Ruang dan pastikan tautan Buat akun Owner muncul
    await tester.tap(find.text('Owner Ruang'));
    await tester.pumpAndSettle();
    expect(find.text('Buat akun Owner'), findsOneWidget);
  });
}
