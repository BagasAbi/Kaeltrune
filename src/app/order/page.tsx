"use client";

import { Suspense, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import {
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Coffee,
  Loader2,
  Minus,
  Plus,
  ShoppingBag,
  Trash2,
} from "lucide-react";
import { KATEGORI_MENU } from "@/lib/constants";
import { formatRupiah } from "@/lib/format";
import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabase";
import type { KategoriMenu } from "@/types/database";

interface KatalogMenuItem {
  id: string;
  nama: string;
  kategori: KategoriMenu;
  harga: number;
  tersedia: boolean;
}

interface CartItem {
  menu: KatalogMenuItem;
  jumlah: number;
}

type FilterKategori = "Semua" | KategoriMenu;
const FILTER_TABS: FilterKategori[] = ["Semua", ...KATEGORI_MENU];
const TABLE_OPTIONS = Array.from({ length: 20 }, (_, i) =>
  String(i + 1).padStart(2, "0")
);

function OrderContent() {
  const searchParams = useSearchParams();
  const mejaParam = searchParams.get("meja")?.trim() ?? "";

  const [nomorMeja, setNomorMeja] = useState<string>(mejaParam);
  const [items, setItems] = useState<KatalogMenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedKategori, setSelectedKategori] = useState<FilterKategori>("Semua");

  const [cart, setCart] = useState<CartItem[]>([]);
  const [cartExpanded, setCartExpanded] = useState(false);
  const [namaPemesan, setNamaPemesan] = useState("");
  const [noTelepon, setNoTelepon] = useState("");
  const [catatan, setCatatan] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [orderSuccessMeja, setOrderSuccessMeja] = useState<string | null>(null);

  useEffect(() => {
    if (mejaParam) {
      setNomorMeja(mejaParam);
    }
  }, [mejaParam]);

  useEffect(() => {
    async function fetchMenu() {
      if (!isSupabaseConfigured()) {
        setError("Konfigurasi Supabase belum tersedia.");
        setLoading(false);
        return;
      }

      setLoading(true);
      setError(null);
      try {
        const supabase = getSupabaseClient();
        const { data, error: queryError } = await supabase
          .from("katalog_menu_publik")
          .select("*");

        if (queryError) {
          setError(queryError.message);
        } else {
          setItems((data ?? []) as KatalogMenuItem[]);
        }
      } catch (err) {
        setError(err instanceof Error ? err.message : "Gagal memuat menu.");
      } finally {
        setLoading(false);
      }
    }

    fetchMenu();
  }, []);

  const filteredItems = useMemo(() => {
    if (selectedKategori === "Semua") return items;
    return items.filter((item) => item.kategori === selectedKategori);
  }, [items, selectedKategori]);

  const totalItems = useMemo(
    () => cart.reduce((sum, item) => sum + item.jumlah, 0),
    [cart]
  );

  const totalHarga = useMemo(
    () => cart.reduce((sum, item) => sum + item.menu.harga * item.jumlah, 0),
    [cart]
  );

  const addToCart = (menu: KatalogMenuItem) => {
    if (!menu.tersedia) return;
    setCart((prev) => {
      const existing = prev.find((c) => c.menu.id === menu.id);
      if (existing) {
        return prev.map((c) =>
          c.menu.id === menu.id ? { ...c, jumlah: c.jumlah + 1 } : c
        );
      }
      return [...prev, { menu, jumlah: 1 }];
    });
  };

  const updateQty = (menuId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((c) =>
          c.menu.id === menuId ? { ...c, jumlah: c.jumlah + delta } : c
        )
        .filter((c) => c.jumlah > 0)
    );
  };

  const isCustomerInfoValid =
    namaPemesan.trim().length > 0 && noTelepon.replace(/\D/g, "").length >= 8;

  const handleSubmitOrder = async () => {
    const meja = nomorMeja.trim();
    if (!meja) {
      setSubmitError("Silakan pilih atau masukkan nomor meja terlebih dahulu.");
      return;
    }
    if (!isCustomerInfoValid) {
      setSubmitError("Nama pelanggan dan nomor WhatsApp (minimal 8 digit) wajib diisi.");
      return;
    }
    if (cart.length === 0) {
      setSubmitError("Keranjang masih kosong.");
      return;
    }

    setSubmitting(true);
    setSubmitError(null);

    try {
      const supabase = getSupabaseClient();
      const payload = {
        nomor_meja: meja,
        nama_pemesan: namaPemesan.trim(),
        no_telepon: noTelepon.trim(),
        catatan: catatan.trim() || null,
        status: "menunggu",
        total_harga: totalHarga,
        items: cart.map((c) => ({
          menu_id: c.menu.id,
          nama: c.menu.nama,
          harga: c.menu.harga,
          jumlah: c.jumlah,
        })),
      };

      const { error: insertError } = await supabase
        .from("pesanan_meja")
        .insert(payload);

      if (insertError) {
        setSubmitError("Gagal mengirim pesanan: " + insertError.message);
        return;
      }

      setOrderSuccessMeja(meja);
      setCart([]);
      setNamaPemesan("");
      setNoTelepon("");
      setCatatan("");
      setCartExpanded(false);
    } catch (err) {
      setSubmitError(
        err instanceof Error ? err.message : "Terjadi kesalahan saat mengirim pesanan."
      );
    } finally {
      setSubmitting(false);
    }
  };

  if (orderSuccessMeja) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-stone-50 px-4">
        <div className="w-full max-w-md rounded-3xl border border-stone-200 bg-white p-8 text-center shadow-sm">
          <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-emerald-100 text-emerald-600">
            <CheckCircle2 className="h-9 w-9" />
          </div>
          <h1 className="mt-5 text-xl font-bold text-stone-900">
            Pesanan Meja {orderSuccessMeja} berhasil dikirim!
          </h1>
          <p className="mt-2 text-sm text-stone-600">
            Silakan lakukan pembayaran di kasir.
          </p>
          <button
            type="button"
            onClick={() => setOrderSuccessMeja(null)}
            className="mt-6 w-full rounded-xl bg-amber-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-amber-700"
          >
            Pesan Lagi
          </button>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-stone-50 pb-36 text-stone-900">
      {/* Header */}
      <header className="sticky top-0 z-20 border-b border-stone-200 bg-white/95 backdrop-blur">
        <div className="mx-auto max-w-3xl px-4 py-3.5">
          <div className="flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-600 text-white">
                <Coffee className="h-5 w-5" />
              </div>
              <div>
                <h1 className="text-base font-bold leading-tight text-stone-900">
                  Pesan dari Meja
                </h1>
                <p className="text-xs text-stone-500">
                  {mejaParam ? `Meja ${mejaParam}` : "Pilih nomor meja Anda"}
                </p>
              </div>
            </div>

            {!mejaParam && (
              <div className="flex items-center gap-2">
                <select
                  value={nomorMeja}
                  onChange={(e) => setNomorMeja(e.target.value)}
                  aria-label="Pilih nomor meja"
                  className="rounded-xl border border-stone-300 bg-white px-3 py-1.5 text-xs font-medium text-stone-800 focus:border-amber-500 focus:outline-none"
                >
                  <option value="">Pilih Meja</option>
                  {TABLE_OPTIONS.map((t) => (
                    <option key={t} value={t}>
                      Meja {t}
                    </option>
                  ))}
                </select>
              </div>
            )}
          </div>

          {/* Category Filter Tabs */}
          <div className="mt-3 flex gap-2 overflow-x-auto pb-1 no-scrollbar">
            {FILTER_TABS.map((kategori) => {
              const active = selectedKategori === kategori;
              return (
                <button
                  key={kategori}
                  type="button"
                  onClick={() => setSelectedKategori(kategori)}
                  className={`shrink-0 rounded-full px-3.5 py-1.5 text-xs font-medium transition ${
                    active
                      ? "bg-amber-600 text-white shadow-sm"
                      : "bg-stone-100 text-stone-600 hover:bg-stone-200"
                  }`}
                >
                  {kategori}
                </button>
              );
            })}
          </div>
        </div>
      </header>

      {/* Menu List */}
      <main className="mx-auto max-w-3xl px-4 py-5">
        {loading ? (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {Array.from({ length: 6 }).map((_, idx) => (
              <div
                key={idx}
                className="h-24 animate-pulse rounded-2xl border border-stone-200 bg-white p-4"
              />
            ))}
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-red-200 bg-red-50 p-4 text-center text-sm text-red-700">
            <p className="font-medium">Gagal memuat daftar menu</p>
            <p className="mt-1 text-xs text-red-600">{error}</p>
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="rounded-2xl border border-stone-200 bg-white p-8 text-center text-sm text-stone-500">
            Belum ada menu pada kategori ini.
          </div>
        ) : (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            {filteredItems.map((item) => {
              const habis = item.tersedia === false;
              const inCart = cart.find((c) => c.menu.id === item.id);

              return (
                <div
                  key={item.id}
                  className={`flex items-center justify-between gap-3 rounded-2xl border p-4 transition ${
                    habis
                      ? "border-stone-200 bg-stone-100/80 opacity-60"
                      : "border-stone-200 bg-white shadow-sm"
                  }`}
                >
                  <div className="min-w-0 flex-1">
                    <div className="flex items-center gap-2">
                      <h2 className="truncate text-sm font-semibold text-stone-900">
                        {item.nama}
                      </h2>
                      {habis && (
                        <span className="shrink-0 rounded-full bg-red-100 px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide text-red-700">
                          Habis
                        </span>
                      )}
                    </div>
                    <p className="mt-0.5 text-xs text-stone-500">{item.kategori}</p>
                    <p
                      className={`mt-1.5 text-sm font-bold ${
                        habis ? "text-stone-500 line-through" : "text-amber-700"
                      }`}
                    >
                      {formatRupiah(item.harga)}
                    </p>
                  </div>

                  <div className="shrink-0">
                    {habis ? (
                      <button
                        type="button"
                        disabled
                        className="cursor-not-allowed rounded-xl bg-stone-200 px-3 py-2 text-xs font-medium text-stone-500"
                      >
                        Habis
                      </button>
                    ) : inCart ? (
                      <div className="flex items-center gap-1.5 rounded-xl border border-amber-200 bg-amber-50 p-1">
                        <button
                          type="button"
                          onClick={() => updateQty(item.id, -1)}
                          aria-label="Kurangi jumlah"
                          className="flex h-7 w-7 items-center justify-center rounded-lg bg-white text-amber-700 shadow-sm hover:bg-amber-100"
                        >
                          <Minus className="h-3.5 w-3.5" />
                        </button>
                        <span className="w-6 text-center text-xs font-bold text-stone-900">
                          {inCart.jumlah}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateQty(item.id, 1)}
                          aria-label="Tambah jumlah"
                          className="flex h-7 w-7 items-center justify-center rounded-lg bg-amber-600 text-white shadow-sm hover:bg-amber-700"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => addToCart(item)}
                        className="inline-flex items-center gap-1 rounded-xl bg-amber-600 px-3 py-2 text-xs font-semibold text-white transition hover:bg-amber-700"
                      >
                        <Plus className="h-3.5 w-3.5" />
                        <span>Tambah</span>
                      </button>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>

      {/* Bottom Cart Bar */}
      {cart.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-30 border-t border-stone-200 bg-white shadow-2xl">
          <div className="mx-auto max-w-3xl px-4 py-3">
            {/* Toggle Cart Details */}
            <button
              type="button"
              onClick={() => setCartExpanded((v) => !v)}
              className="flex w-full items-center justify-between text-left"
            >
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
                  <ShoppingBag className="h-4 w-4" />
                </div>
                <div>
                  <p className="text-xs font-medium text-stone-500">
                    {totalItems} item {nomorMeja ? `• Meja ${nomorMeja}` : ""}
                  </p>
                  <p className="text-sm font-bold text-stone-900">
                    {formatRupiah(totalHarga)}
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1 text-xs font-medium text-amber-700">
                <span>{cartExpanded ? "Tutup" : "Rincian"}</span>
                {cartExpanded ? (
                  <ChevronDown className="h-4 w-4" />
                ) : (
                  <ChevronUp className="h-4 w-4" />
                )}
              </div>
            </button>

            {/* Expanded Cart Details */}
            {cartExpanded && (
              <div className="mt-3 max-h-72 space-y-3 overflow-y-auto border-t border-stone-100 pt-3">
                <div className="space-y-2">
                  {cart.map((c) => (
                    <div
                      key={c.menu.id}
                      className="flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0 flex-1">
                        <p className="truncate font-medium text-stone-800">
                          {c.menu.nama}
                        </p>
                        <p className="text-stone-500">
                          {c.jumlah} × {formatRupiah(c.menu.harga)}
                        </p>
                      </div>
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-stone-900">
                          {formatRupiah(c.menu.harga * c.jumlah)}
                        </span>
                        <button
                          type="button"
                          onClick={() => updateQty(c.menu.id, -c.jumlah)}
                          aria-label="Hapus item"
                          className="text-stone-400 hover:text-red-600"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>

                <input
                  type="text"
                  placeholder="Catatan pesanan (opsional)"
                  value={catatan}
                  onChange={(e) => setCatatan(e.target.value)}
                  className="w-full rounded-xl border border-stone-200 px-3 py-2 text-xs focus:border-amber-500 focus:outline-none"
                />
              </div>
            )}

            <div className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <input
                type="text"
                required
                placeholder="Contoh: Budi"
                aria-label="Nama Pelanggan"
                value={namaPemesan}
                onChange={(e) => setNamaPemesan(e.target.value)}
                className="w-full rounded-xl border border-stone-200 px-3 py-2 text-xs focus:border-amber-500 focus:outline-none"
              />
              <input
                type="tel"
                required
                minLength={8}
                placeholder="Contoh: 08123456789"
                aria-label="Nomor WhatsApp / Telepon"
                value={noTelepon}
                onChange={(e) => setNoTelepon(e.target.value)}
                className="w-full rounded-xl border border-stone-200 px-3 py-2 text-xs focus:border-amber-500 focus:outline-none"
              />
            </div>

            {submitError && (
              <p className="mt-2 text-xs font-medium text-red-600">{submitError}</p>
            )}

            <button
              type="button"
              onClick={handleSubmitOrder}
              disabled={submitting || !isCustomerInfoValid}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-xl bg-amber-600 px-4 py-3 text-sm font-semibold text-white transition hover:bg-amber-700 disabled:cursor-not-allowed disabled:opacity-50"
            >
              {submitting && <Loader2 className="h-4 w-4 animate-spin" />}
              <span>Kirim Pesanan</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

export default function OrderPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-stone-50">
          <Loader2 className="h-6 w-6 animate-spin text-amber-600" />
        </div>
      }
    >
      <OrderContent />
    </Suspense>
  );
}
