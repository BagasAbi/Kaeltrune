-- ==========================================
-- 1. TABEL UTAMA
-- ==========================================

create table pengguna (
  id uuid primary key references auth.users on delete cascade,
  nama text not null,
  peran text not null check (peran in ('owner','staf')),
  telegram_chat_id bigint unique,
  aktif boolean not null default true
);

create table bahan (
  id bigint generated always as identity primary key,
  nama text not null unique,
  kategori text not null check (kategori in ('Kopi & Bubuk','Sirup & Saus','Susu & Cairan','Roti & Pastry','Bahan Makanan','Kemasan')),
  satuan text not null check (satuan in ('gram','ml','pcs')),
  stok numeric not null default 0,
  batas_minimum numeric not null default 0,
  sudah_diberitahu boolean not null default false,
  aktif boolean not null default true
);

create table menu (
  id bigint generated always as identity primary key,
  nama text not null unique,
  kategori text not null check (kategori in ('Kopi Kekinian','Non-Kopi','Roti & Kue','Makanan Berat')),
  harga numeric not null default 0,
  aktif boolean not null default true
);

create table resep (
  menu_id bigint references menu on delete cascade,
  bahan_id bigint references bahan on delete restrict,
  jumlah numeric not null check (jumlah > 0),
  catatan_takaran text, -- Contoh: '2 pump (20ml)', '1 shot (18gr)'
  primary key (menu_id, bahan_id)
);

create table penjualan (
  id uuid primary key default gen_random_uuid(),
  menu_id bigint not null references menu,
  jumlah int not null check (jumlah > 0),
  dibuat_oleh uuid not null default auth.uid() references pengguna,
  dibuat_pada timestamptz not null default now()
);

create table transaksi_stok (
  id bigint generated always as identity primary key,
  bahan_id bigint not null references bahan,
  jenis text not null check (jenis in ('masuk','keluar','penjualan','koreksi')),
  perubahan numeric not null,
  penjualan_id uuid references penjualan,
  catatan text,
  dibuat_oleh uuid default auth.uid() references pengguna,
  dibuat_pada timestamptz not null default now()
);

create table notifikasi (
  id bigint generated always as identity primary key,
  bahan_id bigint not null references bahan,
  pesan text not null,
  terkirim_pada timestamptz,
  dibuat_pada timestamptz not null default now()
);

create table pesan_diproses (
  update_id bigint primary key,
  dibuat_pada timestamptz not null default now()
);

-- ==========================================
-- 2. TRIGGER OTOMATIS (DENGAN ROW-LEVEL LOCK)
-- ==========================================

create function terapkan_transaksi() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  b public.bahan%rowtype;
begin
  -- Kunci baris bahan untuk mencegah race condition saat transaksi bersamaan
  perform 1 from public.bahan where id = new.bahan_id for update;

  update public.bahan
  set stok = stok + new.perubahan
  where id = new.bahan_id
  returning * into b;

  if b.stok <= b.batas_minimum and not b.sudah_diberitahu then
    insert into public.notifikasi (bahan_id, pesan)
    values (b.id, format('⚠️ Stok *%s* menipis: sisa *%s %s* (batas min: %s %s)', b.nama, b.stok, b.satuan, b.batas_minimum, b.satuan));
    
    update public.bahan set sudah_diberitahu = true where id = b.id;
  elsif b.stok > b.batas_minimum and b.sudah_diberitahu then
    update public.bahan set sudah_diberitahu = false where id = b.id;
  end if;

  return new;
end $$;

create trigger trg_transaksi after insert on transaksi_stok
for each row execute function terapkan_transaksi();

create function potong_stok_penjualan() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into public.transaksi_stok (bahan_id, jenis, perubahan, penjualan_id, dibuat_oleh)
  select r.bahan_id, 'penjualan', -(r.jumlah * new.jumlah), new.id, new.dibuat_oleh
  from public.resep r where r.menu_id = new.menu_id;
  return new;
end $$;

create trigger trg_penjualan after insert on penjualan
for each row execute function potong_stok_penjualan();

-- ==========================================
-- 3. DATA AWAL BAHAN BAKU (SEED DATA)
-- Asumsi: 1 botol sirup = 750 ml, 1 pump = 10 ml
-- ==========================================

insert into bahan (nama, kategori, satuan, stok, batas_minimum) values
-- Kopi & Bubuk
('Biji Kopi House Blend', 'Kopi & Bubuk', 'gram', 3000, 500),
('Bubuk Matcha Ceremonial', 'Kopi & Bubuk', 'gram', 500, 100),
('Bubuk Cokelat Dark', 'Kopi & Bubuk', 'gram', 1000, 200),
('Bubuk Red Velvet', 'Kopi & Bubuk', 'gram', 500, 100),

-- Sirup & Saus (Botol Pump 750ml, 1 pump = 10ml)
('Sirup Gula Aren', 'Sirup & Saus', 'ml', 1500, 300),      -- 2 botol
('Sirup Caramel', 'Sirup & Saus', 'ml', 750, 150),         -- 1 botol
('Sirup Vanilla', 'Sirup & Saus', 'ml', 750, 150),         -- 1 botol
('Sirup Hazelnut', 'Sirup & Saus', 'ml', 750, 150),        -- 1 botol
('Sirup Pandan', 'Sirup & Saus', 'ml', 750, 150),          -- 1 botol
('Saus Karamel (Drizzle)', 'Sirup & Saus', 'ml', 500, 100),

-- Susu & Cairan
('Susu Full Cream UHT', 'Susu & Cairan', 'ml', 12000, 2000), -- 1 dus (12L)
('Susu Oat (Oat Milk)', 'Susu & Cairan', 'ml', 3000, 1000),  -- 3 kotak
('Air Mineral Galon', 'Susu & Cairan', 'ml', 19000, 3000),

-- Roti & Kue (Siap Panggang / Frozen)
('Croissant Butter Plain', 'Roti & Pastry', 'pcs', 20, 5),
('Roti Tawar Tebal (Toast)', 'Roti & Pastry', 'pcs', 24, 6),
('Burnt Cheesecake Slice', 'Roti & Pastry', 'pcs', 12, 3),
('Fudgy Brownies Potong', 'Roti & Pastry', 'pcs', 15, 4),

-- Bahan Makanan Berat Simpel
('Beras Putih Matang', 'Bahan Makanan', 'gram', 5000, 1000),
('Ayam Popcorn Frozen', 'Bahan Makanan', 'gram', 3000, 600),
('Saus Salted Egg', 'Bahan Makanan', 'ml', 1000, 200),
('Saus Mentai', 'Bahan Makanan', 'ml', 1000, 200),
('Telur Ayam', 'Bahan Makanan', 'pcs', 30, 8),
('Kentang Goreng (Shoestring)', 'Bahan Makanan', 'gram', 4000, 800),

-- Kemasan
('Cup Plastik 16oz + Tutup', 'Kemasan', 'pcs', 100, 25),
('Paper Bowl + Tutup', 'Kemasan', 'pcs', 50, 15);

-- ==========================================
-- 4. DATA MENU & KOMBINASI RESEP (PUMP SIRUP)
-- ==========================================

insert into menu (nama, kategori, harga) values
-- Kopi Kekinian
('Es Kopi Susu Gula Aren', 'Kopi Kekinian', 20000),
('Es Kopi Susu Klepon (Pandan + Aren)', 'Kopi Kekinian', 23000),
('Caramel Macchiato Iced', 'Kopi Kekinian', 25000),
('Hazelnut Vanilla Latte', 'Kopi Kekinian', 25000),
('Oat Latte Gula Aren', 'Kopi Kekinian', 27000),
('Iced Americano', 'Kopi Kekinian', 18000),

-- Non-Kopi
('Iced Matcha Latte', 'Non-Kopi', 24000),
('Iced Chocolate Hazelnut', 'Non-Kopi', 24000),
('Red Velvet Cream Latte', 'Non-Kopi', 23000),

-- Roti & Kue
('Butter Croissant', 'Roti & Kue', 18000),
('Kaya & Butter Toast', 'Roti & Kue', 16000),
('Basque Burnt Cheesecake', 'Roti & Kue', 28000),
('Fudgy Brownies', 'Roti & Kue', 20000),

-- Makanan Berat & Snack Laris
('Chicken Salted Egg Rice Bowl', 'Makanan Berat', 32000),
('Chicken Mentai Rice Bowl', 'Makanan Berat', 32000),
('French Fries Platter', 'Makanan Berat', 20000);

-- Masukkan Resep per Menu (1 pump sirup = 10 ml)
-- 1. Es Kopi Susu Gula Aren (18gr kopi + 2.5 pump gula aren + 120ml susu + 1 cup)
insert into resep (menu_id, bahan_id, jumlah, catatan_takaran)
select m.id, b.id, v.jumlah, v.catatan
from (values
  ('Es Kopi Susu Gula Aren', 'Biji Kopi House Blend', 18, '1 shot espresso (18gr)'),
  ('Es Kopi Susu Gula Aren', 'Sirup Gula Aren', 25, '2.5 pump (25ml)'),
  ('Es Kopi Susu Gula Aren', 'Susu Full Cream UHT', 120, '120ml susu UHT'),
  ('Es Kopi Susu Gula Aren', 'Cup Plastik 16oz + Tutup', 1, '1 cup'),

  -- 2. Es Kopi Susu Klepon (Kombinasi 1.5 pump Pandan + 1.5 pump Gula Aren)
  ('Es Kopi Susu Klepon (Pandan + Aren)', 'Biji Kopi House Blend', 18, '1 shot espresso'),
  ('Es Kopi Susu Klepon (Pandan + Aren)', 'Sirup Pandan', 15, '1.5 pump sirup pandan'),
  ('Es Kopi Susu Klepon (Pandan + Aren)', 'Sirup Gula Aren', 15, '1.5 pump gula aren'),
  ('Es Kopi Susu Klepon (Pandan + Aren)', 'Susu Full Cream UHT', 120, '120ml susu UHT'),
  ('Es Kopi Susu Klepon (Pandan + Aren)', 'Cup Plastik 16oz + Tutup', 1, '1 cup'),

  -- 3. Caramel Macchiato (Kombinasi 2 pump Vanilla + 1.5 pump Caramel + Drizzle)
  ('Caramel Macchiato Iced', 'Biji Kopi House Blend', 18, '1 shot espresso'),
  ('Caramel Macchiato Iced', 'Sirup Vanilla', 20, '2 pump vanilla'),
  ('Caramel Macchiato Iced', 'Sirup Caramel', 15, '1.5 pump caramel'),
  ('Caramel Macchiato Iced', 'Saus Karamel (Drizzle)', 10, 'Topping drizzle'),
  ('Caramel Macchiato Iced', 'Susu Full Cream UHT', 130, '130ml susu UHT'),
  ('Caramel Macchiato Iced', 'Cup Plastik 16oz + Tutup', 1, '1 cup'),

  -- 4. Hazelnut Vanilla Latte (Kombinasi 1.5 pump Hazelnut + 1 pump Vanilla)
  ('Hazelnut Vanilla Latte', 'Biji Kopi House Blend', 18, '1 shot espresso'),
  ('Hazelnut Vanilla Latte', 'Sirup Hazelnut', 15, '1.5 pump hazelnut'),
  ('Hazelnut Vanilla Latte', 'Sirup Vanilla', 10, '1 pump vanilla'),
  ('Hazelnut Vanilla Latte', 'Susu Full Cream UHT', 130, '130ml susu UHT'),
  ('Hazelnut Vanilla Latte', 'Cup Plastik 16oz + Tutup', 1, '1 cup'),

  -- 5. Oat Latte Gula Aren
  ('Oat Latte Gula Aren', 'Biji Kopi House Blend', 18, '1 shot espresso'),
  ('Oat Latte Gula Aren', 'Sirup Gula Aren', 20, '2 pump gula aren'),
  ('Oat Latte Gula Aren', 'Susu Oat (Oat Milk)', 130, '130ml oat milk'),
  ('Oat Latte Gula Aren', 'Cup Plastik 16oz + Tutup', 1, '1 cup'),

  -- 6. Iced Americano
  ('Iced Americano', 'Biji Kopi House Blend', 18, '1 shot espresso'),
  ('Iced Americano', 'Air Mineral Galon', 150, '150ml air'),
  ('Iced Americano', 'Cup Plastik 16oz + Tutup', 1, '1 cup'),

  -- 7. Iced Matcha Latte (Matcha + 1.5 pump Vanilla)
  ('Iced Matcha Latte', 'Bubuk Matcha Ceremonial', 10, '10gr bubuk matcha'),
  ('Iced Matcha Latte', 'Sirup Vanilla', 15, '1.5 pump vanilla'),
  ('Iced Matcha Latte', 'Susu Full Cream UHT', 140, '140ml susu UHT'),
  ('Iced Matcha Latte', 'Cup Plastik 16oz + Tutup', 1, '1 cup'),

  -- 8. Iced Chocolate Hazelnut (Cokelat + 1.5 pump Hazelnut)
  ('Iced Chocolate Hazelnut', 'Bubuk Cokelat Dark', 20, '20gr bubuk cokelat'),
  ('Iced Chocolate Hazelnut', 'Sirup Hazelnut', 15, '1.5 pump hazelnut'),
  ('Iced Chocolate Hazelnut', 'Susu Full Cream UHT', 140, '140ml susu UHT'),
  ('Iced Chocolate Hazelnut', 'Cup Plastik 16oz + Tutup', 1, '1 cup'),

  -- 9. Red Velvet Cream Latte (Red Velvet + 1 pump Vanilla)
  ('Red Velvet Cream Latte', 'Bubuk Red Velvet', 20, '20gr bubuk red velvet'),
  ('Red Velvet Cream Latte', 'Sirup Vanilla', 10, '1 pump vanilla'),
  ('Red Velvet Cream Latte', 'Susu Full Cream UHT', 140, '140ml susu UHT'),
  ('Red Velvet Cream Latte', 'Cup Plastik 16oz + Tutup', 1, '1 cup'),

  -- 10. Roti & Kue
  ('Butter Croissant', 'Croissant Butter Plain', 1, '1 pcs dipanggang'),
  ('Kaya & Butter Toast', 'Roti Tawar Tebal (Toast)', 2, '2 lembar roti'),
  ('Basque Burnt Cheesecake', 'Burnt Cheesecake Slice', 1, '1 slice'),
  ('Fudgy Brownies', 'Fudgy Brownies Potong', 1, '1 potong'),

  -- 11. Makanan Berat & Snack
  ('Chicken Salted Egg Rice Bowl', 'Beras Putih Matang', 200, '1 porsi nasi'),
  ('Chicken Salted Egg Rice Bowl', 'Ayam Popcorn Frozen', 120, '120gr ayam'),
  ('Chicken Salted Egg Rice Bowl', 'Saus Salted Egg', 40, '40ml saus'),
  ('Chicken Salted Egg Rice Bowl', 'Telur Ayam', 1, '1 telur mata sapi'),
  ('Chicken Salted Egg Rice Bowl', 'Paper Bowl + Tutup', 1, '1 bowl'),

  ('Chicken Mentai Rice Bowl', 'Beras Putih Matang', 200, '1 porsi nasi'),
  ('Chicken Mentai Rice Bowl', 'Ayam Popcorn Frozen', 120, '120gr ayam'),
  ('Chicken Mentai Rice Bowl', 'Saus Mentai', 40, '40ml saus mentai torch'),
  ('Chicken Mentai Rice Bowl', 'Paper Bowl + Tutup', 1, '1 bowl'),

  ('French Fries Platter', 'Kentang Goreng (Shoestring)', 200, '200gr kentang')
) as v(nama_menu, nama_bahan, jumlah, catatan)
join menu m on m.nama = v.nama_menu
join bahan b on b.nama = v.nama_bahan;