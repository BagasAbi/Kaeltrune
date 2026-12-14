export type Peran = "owner" | "manager" | "kasir";

export type KategoriBahan =
  | "Kopi & Bubuk"
  | "Sirup & Saus"
  | "Susu & Cairan"
  | "Roti & Pastry"
  | "Bahan Makanan"
  | "Kemasan";

export type SatuanBahan = "gram" | "ml" | "pcs";

export type KategoriMenu =
  | "Kopi Kekinian"
  | "Non-Kopi"
  | "Roti & Kue"
  | "Makanan Berat";

export type JenisTransaksiStok = "masuk" | "keluar" | "penjualan" | "koreksi";

export interface Pengguna {
  id: string;
  nama: string;
  peran: Peran;
  telegram_chat_id: number | null;
  aktif: boolean;
  dibuat_pada: string;
}

export interface Bahan {
  id: string;
  nama: string;
  kategori: KategoriBahan;
  satuan: SatuanBahan;
  stok: number;
  batas_minimum: number;
  sudah_diberitahu: boolean;
  aktif: boolean;
  dibuat_pada: string;
}

export interface Menu {
  id: string;
  nama: string;
  kategori: KategoriMenu;
  harga: number;
  aktif: boolean;
  dibuat_pada: string;
}

export interface Resep {
  id: string;
  menu_id: string;
  bahan_id: string;
  jumlah: number;
  catatan_takaran: string | null;
  bahan?: Pick<Bahan, "id" | "nama" | "satuan" | "kategori" | "stok">;
}

export interface MenuDenganResep extends Menu {
  resep: Resep[];
}

export interface Penjualan {
  id: string;
  menu_id: string;
  jumlah: number;
  dibuat_oleh: string;
  dibuat_pada: string;
  menu?: Pick<Menu, "id" | "nama" | "kategori" | "harga">;
  pengguna?: Pick<Pengguna, "id" | "nama">;
}

export interface TransaksiStok {
  id: string;
  bahan_id: string;
  jenis: JenisTransaksiStok;
  perubahan: number;
  penjualan_id: string | null;
  catatan: string | null;
  dibuat_oleh: string;
  dibuat_pada: string;
  bahan?: Pick<Bahan, "id" | "nama" | "satuan" | "kategori">;
  pengguna?: Pick<Pengguna, "id" | "nama">;
}
