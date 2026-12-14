-- Blueprint & Spesifikasi Teknis: Aplikasi Monitoring Operasional Cafe v2.0
-- Migration: 0001_initial_schema.sql

-- 1. Extensions
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 2. Tables
CREATE TABLE IF NOT EXISTS public.pengguna (
  id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
  nama text NOT NULL,
  peran text NOT NULL CHECK (peran IN ('owner', 'manager', 'kasir')),
  telegram_chat_id bigint UNIQUE,
  aktif boolean NOT NULL DEFAULT true,
  dibuat_pada timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.bahan (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nama text NOT NULL UNIQUE,
  kategori text NOT NULL CHECK (
    kategori IN (
      'Kopi & Bubuk',
      'Sirup & Saus',
      'Susu & Cairan',
      'Roti & Pastry',
      'Bahan Makanan',
      'Kemasan'
    )
  ),
  satuan text NOT NULL CHECK (satuan IN ('gram', 'ml', 'pcs')),
  stok numeric NOT NULL DEFAULT 0,
  batas_minimum numeric NOT NULL DEFAULT 0 CHECK (batas_minimum >= 0),
  sudah_diberitahu boolean NOT NULL DEFAULT false,
  aktif boolean NOT NULL DEFAULT true,
  dibuat_pada timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.menu (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  nama text NOT NULL UNIQUE,
  kategori text NOT NULL CHECK (
    kategori IN (
      'Kopi Kekinian',
      'Non-Kopi',
      'Roti & Kue',
      'Makanan Berat'
    )
  ),
  harga numeric NOT NULL DEFAULT 0 CHECK (harga >= 0),
  aktif boolean NOT NULL DEFAULT true,
  dibuat_pada timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.resep (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  menu_id uuid NOT NULL REFERENCES public.menu(id) ON DELETE CASCADE,
  bahan_id uuid NOT NULL REFERENCES public.bahan(id) ON DELETE RESTRICT,
  jumlah numeric NOT NULL CHECK (jumlah > 0),
  catatan_takaran text,
  UNIQUE (menu_id, bahan_id)
);

CREATE TABLE IF NOT EXISTS public.penjualan (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  menu_id uuid NOT NULL REFERENCES public.menu(id) ON DELETE RESTRICT,
  jumlah int NOT NULL CHECK (jumlah > 0),
  dibuat_oleh uuid NOT NULL DEFAULT auth.uid() REFERENCES public.pengguna(id),
  dibuat_pada timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.transaksi_stok (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bahan_id uuid NOT NULL REFERENCES public.bahan(id) ON DELETE RESTRICT,
  jenis text NOT NULL CHECK (jenis IN ('masuk', 'keluar', 'penjualan', 'koreksi')),
  perubahan numeric NOT NULL,
  penjualan_id uuid NULL REFERENCES public.penjualan(id) ON DELETE SET NULL,
  catatan text,
  dibuat_oleh uuid NOT NULL DEFAULT auth.uid() REFERENCES public.pengguna(id),
  dibuat_pada timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.notifikasi (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bahan_id uuid NOT NULL REFERENCES public.bahan(id) ON DELETE CASCADE,
  pesan text NOT NULL,
  terkirim_pada timestamptz NULL,
  dibuat_pada timestamptz NOT NULL DEFAULT now()
);

CREATE TABLE IF NOT EXISTS public.pesan_diproses (
  update_id bigint PRIMARY KEY,
  diproses_pada timestamptz NOT NULL DEFAULT now()
);

-- Indexes for query performance
CREATE INDEX IF NOT EXISTS idx_bahan_kategori ON public.bahan(kategori);
CREATE INDEX IF NOT EXISTS idx_resep_menu_id ON public.resep(menu_id);
CREATE INDEX IF NOT EXISTS idx_penjualan_dibuat_pada ON public.penjualan(dibuat_pada DESC);
CREATE INDEX IF NOT EXISTS idx_transaksi_stok_bahan_pada ON public.transaksi_stok(bahan_id, dibuat_pada DESC);
CREATE INDEX IF NOT EXISTS idx_transaksi_stok_dibuat_pada ON public.transaksi_stok(dibuat_pada DESC);
CREATE INDEX IF NOT EXISTS idx_notifikasi_belum_terkirim ON public.notifikasi(terkirim_pada) WHERE terkirim_pada IS NULL;

-- 3. Helper Functions for RLS
CREATE OR REPLACE FUNCTION public.get_my_role()
RETURNS text
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT peran FROM public.pengguna
  WHERE id = auth.uid() AND aktif = true
  LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_active_user()
RETURNS boolean
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.pengguna
    WHERE id = auth.uid() AND aktif = true
  );
$$;

-- 4. Triggers & Locks
-- trg_penjualan: AFTER INSERT ON penjualan
CREATE OR REPLACE FUNCTION public.fn_trg_penjualan()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_resep_count int;
  v_menu_nama text;
BEGIN
  SELECT nama INTO v_menu_nama FROM public.menu WHERE id = new.menu_id;

  SELECT COUNT(*) INTO v_resep_count FROM public.resep WHERE menu_id = new.menu_id;
  IF v_resep_count = 0 THEN
    RAISE EXCEPTION 'Menu "%" belum memiliki resep. Penjualan dibatalkan agar stok tetap akurat.', COALESCE(v_menu_nama, new.menu_id::text);
  END IF;

  INSERT INTO public.transaksi_stok (
    bahan_id,
    jenis,
    perubahan,
    penjualan_id,
    catatan,
    dibuat_oleh,
    dibuat_pada
  )
  SELECT
    r.bahan_id,
    'penjualan',
    -(r.jumlah * new.jumlah),
    new.id,
    format('Penjualan %s (%sx)', COALESCE(v_menu_nama, 'Menu'), new.jumlah),
    new.dibuat_oleh,
    new.dibuat_pada
  FROM public.resep r
  WHERE r.menu_id = new.menu_id;

  RETURN new;
END;
$$;

DROP TRIGGER IF EXISTS trg_penjualan ON public.penjualan;
CREATE TRIGGER trg_penjualan
AFTER INSERT ON public.penjualan
FOR EACH ROW
EXECUTE FUNCTION public.fn_trg_penjualan();

-- trg_transaksi: AFTER INSERT ON transaksi_stok
CREATE OR REPLACE FUNCTION public.fn_trg_transaksi()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_nama text;
  v_satuan text;
  v_stok numeric;
  v_batas numeric;
  v_sudah boolean;
BEGIN
  -- Lock baris bahan untuk mencegah race condition saat input bersamaan
  PERFORM 1 FROM public.bahan WHERE id = new.bahan_id FOR UPDATE;

  UPDATE public.bahan
  SET stok = stok + new.perubahan
  WHERE id = new.bahan_id
  RETURNING nama, satuan, stok, batas_minimum, sudah_diberitahu
  INTO v_nama, v_satuan, v_stok, v_batas, v_sudah;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Bahan baku tidak ditemukan (id: %)', new.bahan_id;
  END IF;

  IF v_stok <= v_batas AND v_sudah = false THEN
    INSERT INTO public.notifikasi (bahan_id, pesan)
    VALUES (
      new.bahan_id,
      format(
        'Stok %s menipis: sisa %s %s (batas minimum %s %s)',
        v_nama,
        trim(to_char(v_stok, 'FM999999990.##')),
        v_satuan,
        trim(to_char(v_batas, 'FM999999990.##')),
        v_satuan
      )
    );

    UPDATE public.bahan
    SET sudah_diberitahu = true
    WHERE id = new.bahan_id;
  ELSIF v_stok > v_batas AND v_sudah = true THEN
    UPDATE public.bahan
    SET sudah_diberitahu = false
    WHERE id = new.bahan_id;
  END IF;

  RETURN new;
END;
$$;

DROP TRIGGER IF EXISTS trg_transaksi ON public.transaksi_stok;
CREATE TRIGGER trg_transaksi
AFTER INSERT ON public.transaksi_stok
FOR EACH ROW
EXECUTE FUNCTION public.fn_trg_transaksi();

-- 5. Security: Block direct updates to stok & sudah_diberitahu from client roles
REVOKE UPDATE ON public.bahan FROM PUBLIC, anon, authenticated;
GRANT UPDATE (nama, kategori, satuan, batas_minimum, aktif) ON public.bahan TO authenticated;

-- 6. Row Level Security (RLS)
ALTER TABLE public.pengguna ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.bahan ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.menu ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.resep ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.penjualan ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.transaksi_stok ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.notifikasi ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.pesan_diproses ENABLE ROW LEVEL SECURITY;

-- pengguna policies
CREATE POLICY "Pengguna aktif baca profil sendiri atau owner baca semua"
ON public.pengguna FOR SELECT TO authenticated
USING (
  id = auth.uid()
  OR public.get_my_role() = 'owner'
  OR public.is_active_user()
);

CREATE POLICY "Owner kelola pengguna insert"
ON public.pengguna FOR INSERT TO authenticated
WITH CHECK (public.get_my_role() = 'owner');

CREATE POLICY "Owner kelola pengguna update"
ON public.pengguna FOR UPDATE TO authenticated
USING (public.get_my_role() = 'owner')
WITH CHECK (public.get_my_role() = 'owner');

-- bahan policies
CREATE POLICY "User aktif baca bahan"
ON public.bahan FOR SELECT TO authenticated
USING (public.is_active_user());

CREATE POLICY "Owner tambah bahan"
ON public.bahan FOR INSERT TO authenticated
WITH CHECK (public.get_my_role() = 'owner');

CREATE POLICY "Owner ubah master bahan"
ON public.bahan FOR UPDATE TO authenticated
USING (public.get_my_role() = 'owner')
WITH CHECK (public.get_my_role() = 'owner');

-- menu policies
CREATE POLICY "User aktif baca menu"
ON public.menu FOR SELECT TO authenticated
USING (public.is_active_user());

CREATE POLICY "Owner tambah menu"
ON public.menu FOR INSERT TO authenticated
WITH CHECK (public.get_my_role() = 'owner');

CREATE POLICY "Owner ubah menu"
ON public.menu FOR UPDATE TO authenticated
USING (public.get_my_role() = 'owner')
WITH CHECK (public.get_my_role() = 'owner');

CREATE POLICY "Owner hapus menu"
ON public.menu FOR DELETE TO authenticated
USING (public.get_my_role() = 'owner');

-- resep policies
CREATE POLICY "User aktif baca resep"
ON public.resep FOR SELECT TO authenticated
USING (public.is_active_user());

CREATE POLICY "Owner tambah resep"
ON public.resep FOR INSERT TO authenticated
WITH CHECK (public.get_my_role() = 'owner');

CREATE POLICY "Owner ubah resep"
ON public.resep FOR UPDATE TO authenticated
USING (public.get_my_role() = 'owner')
WITH CHECK (public.get_my_role() = 'owner');

CREATE POLICY "Owner hapus resep"
ON public.resep FOR DELETE TO authenticated
USING (public.get_my_role() = 'owner');

-- penjualan policies (Owner, Manager, Kasir)
CREATE POLICY "User aktif baca penjualan"
ON public.penjualan FOR SELECT TO authenticated
USING (public.is_active_user());

CREATE POLICY "User aktif catat penjualan"
ON public.penjualan FOR INSERT TO authenticated
WITH CHECK (
  public.is_active_user()
  AND dibuat_oleh = auth.uid()
);

-- transaksi_stok policies
CREATE POLICY "User aktif baca transaksi stok"
ON public.transaksi_stok FOR SELECT TO authenticated
USING (public.is_active_user());

CREATE POLICY "Owner dan Manager catat transaksi stok manual"
ON public.transaksi_stok FOR INSERT TO authenticated
WITH CHECK (
  public.get_my_role() IN ('owner', 'manager')
  AND jenis IN ('masuk', 'keluar', 'koreksi')
  AND dibuat_oleh = auth.uid()
);

-- 7. Jadwal pg_cron untuk kirim-notifikasi setiap 5 menit
-- Jalankan perintah berikut di SQL Editor Supabase setelah deploy Edge Function `kirim-notifikasi`
-- dan mengganti <PROJECT_REF> serta <CRON_SECRET>:
--
-- CREATE EXTENSION IF NOT EXISTS pg_cron;
-- CREATE EXTENSION IF NOT EXISTS pg_net;
--
-- SELECT cron.schedule(
--   'kirim-notifikasi-stok-menipis',
--   '*/5 * * * *',
--   $$
--   SELECT net.http_post(
--     url := 'https://<PROJECT_REF>.supabase.co/functions/v1/kirim-notifikasi',
--     headers := jsonb_build_object(
--       'Content-Type', 'application/json',
--       'Authorization', 'Bearer <CRON_SECRET>'
--     ),
--     body := '{}'::jsonb
--   );
--   $$
-- );
