class RoomModel {
  const RoomModel({
    required this.id,
    required this.ownerId,
    required this.name,
    required this.type,
    required this.capacity,
    required this.price,
    required this.facilities,
    required this.city,
    required this.address,
    this.photoUrl,
    this.businessName,
  });

  final String id;
  final String ownerId;
  final String name;
  final String type;
  final int capacity;
  final double price;
  final List<String> facilities;
  final String city;
  final String address;
  final String? photoUrl;
  final String? businessName;

  factory RoomModel.fromJson(Map<String, dynamic> json) {
    final rawFacilities = json['facilities'];
    final facilities = rawFacilities is List
        ? rawFacilities.map((e) => e.toString()).toList()
        : <String>[];
    final profiles = json['profiles'];
    String? businessName;
    if (profiles is Map<String, dynamic>) {
      businessName = profiles['business_name'] as String?;
    }

    return RoomModel(
      id: json['id'] as String,
      ownerId: json['owner_id'] as String,
      name: json['name'] as String,
      type: json['type'] as String,
      capacity: (json['capacity'] as num).toInt(),
      price: (json['price'] as num).toDouble(),
      facilities: facilities,
      city: json['city'] as String,
      address: json['address'] as String,
      photoUrl: json['photo_url'] as String?,
      businessName: businessName,
    );
  }
}

class RoomBookedSlotModel {
  const RoomBookedSlotModel({
    required this.bookingId,
    required this.roomId,
    required this.date,
    required this.startTime,
    required this.endTime,
    required this.status,
  });

  final String bookingId;
  final String roomId;
  final String date;
  final String startTime;
  final String endTime;
  final String status;

  factory RoomBookedSlotModel.fromJson(Map<String, dynamic> json) {
    return RoomBookedSlotModel(
      bookingId: json['booking_id'] as String,
      roomId: json['room_id'] as String,
      date: json['date'] as String,
      startTime: json['start_time'] as String,
      endTime: json['end_time'] as String,
      status: json['status'] as String,
    );
  }
}
