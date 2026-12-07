-- Seed Data Demo CoSpace (Bagian 9: ±5 ruangan dummy, beberapa booking & member)
-- Dijalankan otomatis oleh `supabase db reset` di environment lokal.

-- 1. Dummy Auth Users (trigger handle_new_user otomatis mengisi public.profiles)
INSERT INTO auth.users (
  id, instance_id, aud, role, email, encrypted_password, email_confirmed_at,
  confirmation_token, recovery_token, email_change_token_new, email_change,
  raw_app_meta_data, raw_user_meta_data, created_at, updated_at
)
VALUES
  (
    '11111111-1111-1111-1111-111111111111',
    '00000000-0000-0000-0000-000000000000',
    'authenticated',
    'authenticated',
    'owner.jogja@cospace.test',
    '',
    now(),
    '', '', '', '',
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"full_name":"Budi Santoso","phone":"081234567801","login_type":"owner","business_name":"Jogja Creative Hub"}'::jsonb,
    now(),
    now()
  ),
  (
    '22222222-2222-2222-2222-222222222222',
    '00000000-0000-0000-0000-000000000000',
    'authenticated',
    'authenticated',
    'owner.bandung@cospace.test',
    '',
    now(),
    '', '', '', '',
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"full_name":"Siti Rahma","phone":"081234567802","login_type":"owner","business_name":"Dago WorkSpace"}'::jsonb,
    now(),
    now()
  ),
  (
    '33333333-3333-3333-3333-333333333333',
    '00000000-0000-0000-0000-000000000000',
    'authenticated',
    'authenticated',
    'andi.freelancer@cospace.test',
    '',
    now(),
    '', '', '', '',
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"full_name":"Andi Pratama","phone":"081234567803","login_type":"pengguna"}'::jsonb,
    now(),
    now()
  ),
  (
    '44444444-4444-4444-4444-444444444444',
    '00000000-0000-0000-0000-000000000000',
    'authenticated',
    'authenticated',
    'dewi.remote@cospace.test',
    '',
    now(),
    '', '', '', '',
    '{"provider":"email","providers":["email"]}'::jsonb,
    '{"full_name":"Dewi Lestari","phone":"081234567804","login_type":"pengguna"}'::jsonb,
    now(),
    now()
  )
ON CONFLICT (id) DO NOTHING;

-- Set kedua Owner demo sebagai 'terverifikasi' agar ruangannya langsung tampil di katalog
UPDATE public.profiles
SET verification_status = 'terverifikasi'
WHERE id IN (
  '11111111-1111-1111-1111-111111111111',
  '22222222-2222-2222-2222-222222222222'
);

-- 2. 5 Ruangan Dummy (Jogja & Bandung)
INSERT INTO public.rooms (id, owner_id, name, type, capacity, price, facilities, city, address)
VALUES
  (
    'aaaa1111-1111-1111-1111-111111111111',
    '11111111-1111-1111-1111-111111111111',
    'Merapi Hot Desk',
    'hot_desk',
    12,
    25000,
    '["WiFi 100Mbps", "Stop Kontak", "Kopi Gratis", "AC"]'::jsonb,
    'Yogyakarta',
    'Jl. Kaliurang KM 5 No. 18, Sleman, Yogyakarta'
  ),
  (
    'aaaa2222-2222-2222-2222-222222222222',
    '11111111-1111-1111-1111-111111111111',
    'Malioboro Meeting Room',
    'meeting_room',
    8,
    120000,
    '["WiFi 100Mbps", "Smart TV 55\"", "Whiteboard", "AC"]'::jsonb,
    'Yogyakarta',
    'Jl. Kaliurang KM 5 No. 18, Sleman, Yogyakarta'
  ),
  (
    'aaaa3333-3333-3333-3333-333333333333',
    '11111111-1111-1111-1111-111111111111',
    'Tugu Private Office',
    'private_office',
    4,
    200000,
    '["WiFi Dedicated", "Meja Kerja 4 Kursi", "Loker", "AC"]'::jsonb,
    'Yogyakarta',
    'Jl. Kaliurang KM 5 No. 18, Sleman, Yogyakarta'
  ),
  (
    'bbbb1111-1111-1111-1111-111111111111',
    '22222222-2222-2222-2222-222222222222',
    'Dago Focus Desk',
    'hot_desk',
    15,
    30000,
    '["WiFi 150Mbps", "Monitor Eksternal", "Pantry", "AC"]'::jsonb,
    'Bandung',
    'Jl. Ir. H. Juanda No. 88, Dago, Bandung'
  ),
  (
    'bbbb2222-2222-2222-2222-222222222222',
    '22222222-2222-2222-2222-222222222222',
    'Cikapundung Boardroom',
    'meeting_room',
    10,
    150000,
    '["WiFi 150Mbps", "Proyektor", "Video Conference", "AC"]'::jsonb,
    'Bandung',
    'Jl. Ir. H. Juanda No. 88, Dago, Bandung'
  )
ON CONFLICT (id) DO NOTHING;

-- 3. Paket Membership Dummy
INSERT INTO public.membership_packages (id, owner_id, name, price, duration_days, benefits, is_active)
VALUES
  (
    'cccc1111-1111-1111-1111-111111111111',
    '11111111-1111-1111-1111-111111111111',
    'Jogja Bulanan Pro',
    450000,
    30,
    '["Akses Hot Desk sepuasnya", "Diskon 15% Meeting Room", "Kopi & Teh gratis"]'::jsonb,
    true
  ),
  (
    'cccc2222-2222-2222-2222-222222222222',
    '22222222-2222-2222-2222-222222222222',
    'Dago Monthly Pass',
    550000,
    30,
    '["Akses Dago Focus Desk", "Gratis 2 jam Meeting Room/bulan"]'::jsonb,
    true
  )
ON CONFLICT (id) DO NOTHING;

-- 4. Membership Aktif Dummy
INSERT INTO public.memberships (id, user_id, package_id, owner_id, start_date, end_date, status, auto_renewal)
VALUES
  (
    'dddd1111-1111-1111-1111-111111111111',
    '33333333-3333-3333-3333-333333333333',
    'cccc1111-1111-1111-1111-111111111111',
    '11111111-1111-1111-1111-111111111111',
    CURRENT_DATE - INTERVAL '10 days',
    CURRENT_DATE + INTERVAL '20 days',
    'aktif',
    false
  )
ON CONFLICT (id) DO NOTHING;

-- 5. Booking & Payment Dummy
INSERT INTO public.bookings (id, user_id, room_id, date, start_time, end_time, status, created_by)
VALUES
  (
    'eeee1111-1111-1111-1111-111111111111',
    '33333333-3333-3333-3333-333333333333',
    'aaaa2222-2222-2222-2222-222222222222',
    CURRENT_DATE + INTERVAL '1 day',
    '09:00',
    '11:00',
    'terkonfirmasi',
    'pengguna'
  ),
  (
    'eeee2222-2222-2222-2222-222222222222',
    '44444444-4444-4444-4444-444444444444',
    'bbbb1111-1111-1111-1111-111111111111',
    CURRENT_DATE + INTERVAL '2 days',
    '13:00',
    '16:00',
    'menunggu_bayar',
    'pengguna'
  )
ON CONFLICT (id) DO NOTHING;

INSERT INTO public.payments (
  id, reference_type, reference_id, method, amount, platform_fee, owner_payout_amount, status, invoice_no
)
VALUES
  (
    'ffff1111-1111-1111-1111-111111111111',
    'booking',
    'eeee1111-1111-1111-1111-111111111111',
    'qris',
    240000,
    7200,
    232800,
    'berhasil',
    'INV-20261206-0001'
  ),
  (
    'ffff2222-2222-2222-2222-222222222222',
    'booking',
    'eeee2222-2222-2222-2222-222222222222',
    'va',
    90000,
    0,
    0,
    'pending',
    'INV-20261206-0002'
  )
ON CONFLICT (id) DO NOTHING;

-- 6. Notifikasi Dummy
INSERT INTO public.notifications (id, user_id, type, message, is_read)
VALUES
  (
    '99991111-1111-1111-1111-111111111111',
    '33333333-3333-3333-3333-333333333333',
    'booking_confirmed',
    'Booking Malioboro Meeting Room Anda telah terkonfirmasi.',
    false
  )
ON CONFLICT (id) DO NOTHING;
