import type { KategoriBahan, KategoriMenu, Peran, SatuanBahan } from "@/types/database";

export const KATEGORI_BAHAN: KategoriBahan[] = [
  "Kopi & Bubuk",
  "Sirup & Saus",
  "Susu & Cairan",
  "Roti & Pastry",
  "Bahan Makanan",
  "Kemasan",
];

export const SATUAN_BAHAN: SatuanBahan[] = ["gram", "ml", "pcs"];

export const KATEGORI_MENU: KategoriMenu[] = [
  "Kopi Kekinian",
  "Non-Kopi",
  "Roti & Kue",
  "Makanan Berat",
];

export const LABEL_PERAN: Record<Peran, string> = {
  owner: "Owner",
  manager: "Manager",
  kasir: "Kasir",
};

export const KONVERSI_BOTOL_SIRUP = {
  mlPerBotol: 750,
  pumpPerBotol: 75,
  mlPerPump: 10,
} as const;
