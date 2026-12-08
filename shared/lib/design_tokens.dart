library cospace_shared;

import 'package:flutter/material.dart';

/// Design tokens palet "Warm Slate & Terracotta" untuk CoSpace.
/// Sumber kebenaran tunggal bersama `shared/design-tokens/tokens.json`.
class AppColors {
  AppColors._();

  // Brand palette
  static const Color primary = Color(0xFF1E3A5F);
  static const Color primaryHover = Color(0xFF162D4B);
  static const Color primaryForeground = Color(0xFFFFFFFF);

  static const Color secondary = Color(0xFF2E6F7E);
  static const Color secondaryHover = Color(0xFF245864);
  static const Color secondaryForeground = Color(0xFFFFFFFF);

  static const Color accent = Color(0xFFC2571A);
  static const Color accentHover = Color(0xFFA64814);
  static const Color accentForeground = Color(0xFFFFFFFF);

  // Named aliases (Panduan UI/UX Bagian 2.1)
  static const Color navy = primary;
  static const Color teal = secondary;
  static const Color terracotta = accent;
  static const Color terracottaHover = accentHover;
  static const Color cream = background;
  static const Color ink = textPrimary;
  static const Color slate = textSecondary;

  // Surfaces & borders
  static const Color background = Color(0xFFF8F9FA);
  static const Color surface = Color(0xFFFFFFFF);
  static const Color border = Color(0xFFE6E9ED);

  // Typography colors
  static const Color textPrimary = Color(0xFF1A202C);
  static const Color textSecondary = Color(0xFF4A5568);

  // Semantic colors (Panduan UI/UX Bagian 2.1)
  static const Color success = Color(0xFF16A34A);
  static const Color successSurface = Color(0xFFECFDF5);
  static const Color successText = Color(0xFF15803D);

  static const Color warning = Color(0xFFD97706);
  static const Color warningSurface = Color(0xFFFFFBEB);
  static const Color warningText = Color(0xFFB45309);

  static const Color danger = Color(0xFFDC2626);
  static const Color dangerSurface = Color(0xFFFEF2F2);
  static const Color dangerText = Color(0xFFB91C1C);

  static const Color info = Color(0xFF0284C7);
  static const Color infoSurface = Color(0xFFF0F9FF);
  static const Color infoText = Color(0xFF0369A1);

  static const Color disabled = Color(0xFF64748B);
  static const Color disabledSurface = Color(0xFFF1F5F9);
  static const Color disabledText = Color(0xFF64748B);

  // Gradient stops for placeholder room headers & cards
  static const Color tealDark = Color(0xFF1B4F5C);
  static const Color navyDark = Color(0xFF12263F);
  static const Color terracottaDark = Color(0xFF9A3E0F);
}

class AppRadius {
  AppRadius._();

  static const double sm = 8;
  static const double md = 12;
  static const double lg = 14;
  static const double xl = 18;
  static const double xxl = 22;
  static const double full = 999;
}

class AppSpacing {
  AppSpacing._();

  static const double xs = 4;
  static const double sm = 8;
  static const double smMd = 12;
  static const double md = 16;
  static const double mdLg = 20;
  static const double lg = 24;
  static const double xl = 32;
}
