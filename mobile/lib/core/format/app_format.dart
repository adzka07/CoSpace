/// Helper format lokal Indonesia untuk aplikasi mobile CoSpace (Bagian 10).
class AppFormat {
  AppFormat._();

  static String rupiah(num amount) {
    final intVal = amount.round();
    final str = intVal.abs().toString();
    final buffer = StringBuffer();
    for (var i = 0; i < str.length; i++) {
      final posFromEnd = str.length - i;
      buffer.write(str[i]);
      if (posFromEnd > 1 && posFromEnd % 3 == 1) {
        buffer.write('.');
      }
    }
    final prefix = intVal < 0 ? '-Rp ' : 'Rp ';
    return '$prefix$buffer';
  }

  static String roomTypeLabel(String type) {
    switch (type) {
      case 'hot_desk':
        return 'Hot Desk';
      case 'meeting_room':
        return 'Meeting Room';
      case 'private_office':
        return 'Private Office';
      default:
        return type;
    }
  }
}
