import 'package:flutter/material.dart';
import 'package:supabase_flutter/supabase_flutter.dart';

import 'app_shells.dart';
import 'core/supabase/supabase_config.dart';
import 'core/theme/app_theme.dart';
import 'features/auth/auth_controller.dart';
import 'features/auth/login_screen.dart';

Future<void> main() async {
  WidgetsFlutterBinding.ensureInitialized();

  await Supabase.initialize(
    url: SupabaseConfig.url,
    publishableKey: SupabaseConfig.anonKey,
    authOptions: FlutterAuthClientOptions(
      localStorage: SecureLocalStorage(),
    ),
  );

  final authController = AuthController();
  await authController.bootstrap();

  runApp(CoSpaceApp(authController: authController));
}

class CoSpaceApp extends StatelessWidget {
  const CoSpaceApp({super.key, this.authController});

  final AuthController? authController;

  @override
  Widget build(BuildContext context) {
    return MaterialApp(
      title: 'CoSpace',
      debugShowCheckedModeBanner: false,
      theme: AppTheme.lightTheme,
      home: authController == null
          ? const Scaffold(body: Center(child: Text('CoSpace')))
          : _AuthGate(authController: authController!),
    );
  }
}

class _AuthGate extends StatelessWidget {
  const _AuthGate({required this.authController});

  final AuthController authController;

  @override
  Widget build(BuildContext context) {
    return ListenableBuilder(
      listenable: authController,
      builder: (context, _) {
        if (!authController.isAuthenticated) {
          return LoginScreen(authController: authController);
        }
        final profile = authController.profile;
        if (profile != null && profile.isOwner) {
          return OwnerMobileShell(authController: authController);
        }
        return PenggunaShell(authController: authController);
      },
    );
  }
}
