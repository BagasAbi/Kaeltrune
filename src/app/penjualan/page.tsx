"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  Bell,
  CheckCircle2,
  Loader2,
  Minus,
  Plus,
  ShoppingBag,
  ShoppingCart,
  Trash2,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/components/AuthProvider";
import {
  formatTanggalWib,
  generateKodeStruk,
  StrukThermalModal,
  type StrukData,
} from "@/components/StrukThermalModal";
import { KATEGORI_MENU } from "@/lib/constants";
import { formatRupiah } from "@/lib/format";
import { getSupabaseClient } from "@/lib/supabase";
import type { KategoriMenu, MenuDenganResep } from "@/types/database";

interface CartItem {
  menu: MenuDenganResep;
  jumlah: number;
}

interface PesananMejaItem {
  menu_id: string;
  nama: string;
  harga: number;
  jumlah: number;
}

interface PesananMeja {
  id: string;
  nomor_meja: string;
  nama_pemesan: string | null;
  no_telepon: string | null;
  catatan: string | null;
  status: string;
  total_harga: number;
  items: PesananMejaItem[];
  created_at: string;
}

function formatWaUrl(phone: string): string {
  const digits = phone.replace(/\D/g, "");
  const normalized = digits.startsWith("0") ? `62${digits.slice(1)}` : digits;
  return `https://wa.me/${normalized}`;
}

export default function PenjualanPage() {
  const { pengguna } = useAuth();
  const [menus, setMenus] = useState<MenuDenganResep[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedKategori, setSelectedKategori] = useState<"Semua" | KategoriMenu>("Semua");
  const [cart, setCart] = useState<CartItem[]>([]);
  const [mobileCartOpen, setMobileCartOpen] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );
  const [activeTab, setActiveTab] = useState<"pos" | "pesanan_meja">("pos");
  const [pesananMejaList, setPesananMejaList] = useState<PesananMeja[]>([]);
  const [processingPesananId, setProcessingPesananId] = useState<string | null>(null);
  const [strukPreview, setStrukPreview] = useState<StrukData | null>(null);

  const fetchMenus = useCallback(async () => {
    setLoading(true);
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from("menu")
      .select("*, resep(menu_id, bahan_id, jumlah, catatan_takaran, bahan(*))")
      .eq("aktif", true)
      .order("nama", { ascending: true });

    if (error) {
      setFeedback({ type: "error", text: "Gagal memuat daftar menu: " + error.message });
    } else {
      setMenus((data as MenuDenganResep[]) ?? []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchMenus();
  }, [fetchMenus]);

  const fetchPesananMeja = useCallback(async () => {
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from("pesanan_meja")
      .select("*")
      .eq("status", "menunggu")
      .order("created_at", { ascending: true });

    if (error) {
      setFeedback({
        type: "error",
        text: "Gagal memuat pesanan meja: " + error.message,
      });
    } else if (data) {
      setPesananMejaList(data as PesananMeja[]);
    }
  }, []);

  useEffect(() => {
    fetchPesananMeja();

    const supabase = getSupabaseClient();
    const channel = supabase
      .channel("pesanan_meja_realtime")
      .on(
        "postgres_changes",
        {
          event: "INSERT",
          schema: "public",
          table: "pesanan_meja",
          filter: "status=eq.menunggu",
        },
        (payload) => {
          const newOrder = payload.new as PesananMeja;
          setPesananMejaList((prev) => {
            if (prev.some((p) => p.id === newOrder.id)) return prev;
            return [...prev, newOrder];
          });
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, [fetchPesananMeja]);

  const handleKonfirmasiPesanan = async (id: string) => {
    const pesanan = pesananMejaList.find((p) => p.id === id);
    setProcessingPesananId(id);
    setFeedback(null);
    const supabase = getSupabaseClient();
    const { error } = await supabase.rpc("konfirmasi_pesanan_meja", {
      p_pesanan_id: id,
    });

    if (error) {
      setFeedback({
        type: "error",
        text: "Gagal mengonfirmasi pesanan meja: " + error.message,
      });
    } else {
      setPesananMejaList((prev) => prev.filter((p) => p.id !== id));
      setFeedback({
        type: "success",
        text: "Pesanan meja diterima dan stok berhasil dipotong.",
      });
      if (pesanan) {
        setStrukPreview({
          kode_struk: generateKodeStruk(),
          tanggal_wib: formatTanggalWib(),
          nama_kasir: pengguna?.nama ?? "Kasir",
          nomor_meja: pesanan.nomor_meja,
          nama_pemesan: pesanan.nama_pemesan,
          no_telepon: pesanan.no_telepon,
          items: (pesanan.items ?? []).map((i) => ({
            nama: i.nama,
            jumlah: i.jumlah,
            harga: i.harga,
          })),
          total_bayar: pesanan.total_harga,
        });
      }
    }
    setProcessingPesananId(null);
  };

  const handleTolakPesanan = async (id: string) => {
    setProcessingPesananId(id);
    setFeedback(null);
    const supabase = getSupabaseClient();
    const { error } = await supabase
      .from("pesanan_meja")
      .update({ status: "dibatalkan" })
      .eq("id", id);

    if (error) {
      setFeedback({
        type: "error",
        text: "Gagal membatalkan pesanan meja: " + error.message,
      });
    } else {
      setPesananMejaList((prev) => prev.filter((p) => p.id !== id));
      setFeedback({
        type: "success",
        text: "Pesanan meja dibatalkan tanpa memotong stok.",
      });
    }
    setProcessingPesananId(null);
  };

  const addToCart = (menu: MenuDenganResep) => {
    if (!menu.resep || menu.resep.length === 0) return;
    setFeedback(null);
    setCart((prev) => {
      const existing = prev.find((item) => item.menu.id === menu.id);
      if (existing) {
        return prev.map((item) =>
          item.menu.id === menu.id ? { ...item, jumlah: item.jumlah + 1 } : item
        );
      }
      return [...prev, { menu, jumlah: 1 }];
    });
  };

  const updateQty = (menuId: string, delta: number) => {
    setCart((prev) =>
      prev
        .map((item) =>
          item.menu.id === menuId ? { ...item, jumlah: item.jumlah + delta } : item
        )
        .filter((item) => item.jumlah > 0)
    );
  };

  const removeFromCart = (menuId: string) => {
    setCart((prev) => prev.filter((item) => item.menu.id !== menuId));
  };

  const totalPorsi = useMemo(() => cart.reduce((sum, item) => sum + item.jumlah, 0), [cart]);
  const totalHarga = useMemo(
    () => cart.reduce((sum, item) => sum + item.menu.harga * item.jumlah, 0),
    [cart]
  );

  const groupedMenus = useMemo(() => {
    const categories =
      selectedKategori === "Semua" ? KATEGORI_MENU : [selectedKategori];
    return categories
      .map((kat) => ({
        kategori: kat,
        items: menus.filter((m) => m.kategori === kat),
      }))
      .filter((group) => group.items.length > 0);
  }, [menus, selectedKategori]);

  const handleSimpanPenjualan = async () => {
    if (cart.length === 0 || !pengguna) return;
    setSubmitting(true);
    setFeedback(null);

    const kodeStruk = generateKodeStruk();
    const supabase = getSupabaseClient();
    const payload = cart.map((item) => ({
      menu_id: item.menu.id,
      jumlah: item.jumlah,
      dibuat_oleh: pengguna.id,
      kode_struk: kodeStruk,
    }));

    const { error } = await supabase.from("penjualan").insert(payload);

    if (error) {
      setFeedback({
        type: "error",
        text: "Gagal menyimpan penjualan: " + error.message,
      });
    } else {
      setFeedback({
        type: "success",
        text: `Penjualan ${totalPorsi} porsi (${formatRupiah(totalHarga)}) berhasil disimpan & stok bahan otomatis terpotong.`,
      });
      setStrukPreview({
        kode_struk: kodeStruk,
        tanggal_wib: formatTanggalWib(),
        nama_kasir: pengguna.nama,
        items: cart.map((c) => ({
          nama: c.menu.nama,
          jumlah: c.jumlah,
          harga: c.menu.harga,
        })),
        total_bayar: totalHarga,
      });
      setCart([]);
      setMobileCartOpen(false);
    }
    setSubmitting(false);
  };

  const cartContent = (
    <div className="flex flex-col h-full">
      <div className="flex items-center justify-between pb-3 border-b border-stone-200">
        <div className="flex items-center gap-2">
          <ShoppingCart className="w-5 h-5 text-cafe-700" />
          <h3 className="font-bold text-stone-900">Keranjang Pesanan</h3>
        </div>
        <span className="text-xs font-semibold px-2.5 py-1 rounded-full bg-cafe-100 text-cafe-800">
          {totalPorsi} item
        </span>
      </div>

      {cart.length === 0 ? (
        <div className="flex-1 flex flex-col items-center justify-center py-10 text-center text-stone-400">
          <ShoppingBag className="w-10 h-10 mb-2 opacity-50" />
          <p className="text-sm font-medium text-stone-500">Keranjang masih kosong</p>
          <p className="text-xs mt-1">Ketuk menu di sebelah kiri untuk menambahkan pesanan</p>
        </div>
      ) : (
        <div className="flex-1 overflow-y-auto divide-y divide-stone-100 my-2">
          {cart.map(({ menu, jumlah }) => (
            <div key={menu.id} className="py-3 flex items-center justify-between gap-2">
              <div className="min-w-0 flex-1">
                <p className="text-sm font-semibold text-stone-900 truncate">{menu.nama}</p>
                <p className="text-xs text-stone-500">
                  {formatRupiah(menu.harga)} × {jumlah} ={" "}
                  <span className="font-semibold text-stone-700">
                    {formatRupiah(menu.harga * jumlah)}
                  </span>
                </p>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <button
                  type="button"
                  onClick={() => updateQty(menu.id, -1)}
                  className="w-7 h-7 rounded-lg border border-stone-200 flex items-center justify-center hover:bg-stone-100 text-stone-700"
                >
                  <Minus className="w-3.5 h-3.5" />
                </button>
                <span className="w-6 text-center text-sm font-bold">{jumlah}</span>
                <button
                  type="button"
                  onClick={() => updateQty(menu.id, 1)}
                  className="w-7 h-7 rounded-lg border border-stone-200 flex items-center justify-center hover:bg-stone-100 text-stone-700"
                >
                  <Plus className="w-3.5 h-3.5" />
                </button>
                <button
                  type="button"
                  onClick={() => removeFromCart(menu.id)}
                  className="w-7 h-7 rounded-lg text-rose-500 hover:bg-rose-50 flex items-center justify-center ml-0.5"
                  title="Hapus"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="pt-3 border-t border-stone-200 space-y-3">
        <div className="flex items-center justify-between">
          <span className="text-sm text-stone-600">Total Pembayaran</span>
          <span className="text-lg font-bold text-stone-900">{formatRupiah(totalHarga)}</span>
        </div>
        <button
          type="button"
          disabled={cart.length === 0 || submitting}
          onClick={handleSimpanPenjualan}
          className="w-full py-3 rounded-xl bg-cafe-700 hover:bg-cafe-800 disabled:opacity-50 text-white font-semibold text-sm flex items-center justify-center gap-2 transition-colors shadow-sm"
        >
          {submitting ? (
            <>
              <Loader2 className="w-4 h-4 animate-spin" />
              <span>Menyimpan...</span>
            </>
          ) : (
            <span>Simpan Penjualan</span>
          )}
        </button>
      </div>
    </div>
  );

  return (
    <AppShell title="Kasir (Penjualan)">
      {feedback && (
        <div
          className={`mb-4 p-3.5 rounded-2xl border text-sm flex items-start gap-2.5 ${feedback.type === "success"
              ? "bg-emerald-50 border-emerald-200 text-emerald-900"
              : "bg-rose-50 border-rose-200 text-rose-900"
            }`}
        >
          {feedback.type === "success" ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 mt-0.5 text-emerald-600" />
          ) : (
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5 text-rose-600" />
          )}
          <span className="flex-1">{feedback.text}</span>
          <button onClick={() => setFeedback(null)} className="text-current opacity-60 hover:opacity-100">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Tab Switcher: Kasir (POS) vs Pesanan Meja */}
      <div className="mb-5 flex items-center gap-2 border-b border-stone-200 pb-3">
        <button
          type="button"
          onClick={() => setActiveTab("pos")}
          className={`px-4 py-2 rounded-xl text-sm font-semibold transition-colors ${
            activeTab === "pos"
              ? "bg-cafe-800 text-white shadow-sm"
              : "bg-white text-stone-700 border border-stone-200 hover:bg-stone-50"
          }`}
        >
          Kasir (POS)
        </button>
        <button
          type="button"
          onClick={() => setActiveTab("pesanan_meja")}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-sm font-semibold transition-colors ${
            activeTab === "pesanan_meja"
              ? "bg-cafe-800 text-white shadow-sm"
              : "bg-white text-stone-700 border border-stone-200 hover:bg-stone-50"
          }`}
        >
          <Bell className="w-4 h-4" />
          <span>Pesanan Meja</span>
          {pesananMejaList.length > 0 && (
            <span className="inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full bg-rose-600 text-white text-xs font-bold">
              {pesananMejaList.length}
            </span>
          )}
        </button>
      </div>

      {activeTab === "pesanan_meja" ? (
        <div className="space-y-4">
          {pesananMejaList.length === 0 ? (
            <div className="rounded-2xl border border-stone-200 bg-white p-10 text-center text-sm text-stone-500">
              Belum ada pesanan meja yang menunggu konfirmasi.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {pesananMejaList.map((pesanan) => {
                const isProcessing = processingPesananId === pesanan.id;
                return (
                  <div
                    key={pesanan.id}
                    className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm flex flex-col justify-between gap-4"
                  >
                    <div>
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <span className="inline-block rounded-lg bg-amber-100 px-2.5 py-1 text-xs font-bold text-amber-800">
                            Meja {pesanan.nomor_meja}
                          </span>
                          {pesanan.nama_pemesan && (
                            <p className="mt-1.5 text-sm font-semibold text-stone-900">
                              {pesanan.nama_pemesan}
                            </p>
                          )}
                          {pesanan.no_telepon && (
                            <div className="mt-1 flex flex-wrap items-center gap-2">
                              <span className="text-xs text-stone-600">
                                {pesanan.no_telepon}
                              </span>
                              <a
                                href={formatWaUrl(pesanan.no_telepon)}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center rounded-lg bg-emerald-50 px-2 py-0.5 text-xs font-semibold text-emerald-700 hover:bg-emerald-100"
                              >
                                Hubungi WA
                              </a>
                            </div>
                          )}
                        </div>
                        <span className="text-base font-bold text-stone-900">
                          {formatRupiah(pesanan.total_harga)}
                        </span>
                      </div>

                      <div className="mt-3 space-y-1.5 border-t border-stone-100 pt-3">
                        {(pesanan.items ?? []).map((item, idx) => (
                          <div
                            key={`${pesanan.id}-${idx}`}
                            className="flex items-center justify-between text-xs text-stone-700"
                          >
                            <span>
                              {item.jumlah}× {item.nama}
                            </span>
                            <span className="font-medium">
                              {formatRupiah(item.harga * item.jumlah)}
                            </span>
                          </div>
                        ))}
                      </div>

                      {pesanan.catatan && (
                        <p className="mt-3 rounded-xl bg-stone-50 px-3 py-2 text-xs text-stone-600">
                          Catatan: {pesanan.catatan}
                        </p>
                      )}
                    </div>

                    <div className="flex items-center gap-2 pt-2 border-t border-stone-100">
                      <button
                        type="button"
                        disabled={isProcessing}
                        onClick={() => handleKonfirmasiPesanan(pesanan.id)}
                        className="flex-1 py-2.5 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors"
                      >
                        {isProcessing && <Loader2 className="w-3.5 h-3.5 animate-spin" />}
                        <span>Terima & Potong Stok</span>
                      </button>
                      <button
                        type="button"
                        disabled={isProcessing}
                        onClick={() => handleTolakPesanan(pesanan.id)}
                        className="py-2.5 px-3 rounded-xl border border-rose-200 bg-rose-50 hover:bg-rose-100 disabled:opacity-50 text-rose-700 text-xs font-semibold transition-colors"
                      >
                        Tolak / Batal
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      ) : (
      <>
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Menu Selection */}
        <div className="lg:col-span-8 space-y-5">
          {/* Category Filter */}
          <div className="flex items-center gap-2 overflow-x-auto pb-1">
            {(["Semua", ...KATEGORI_MENU] as const).map((kat) => {
              const active = selectedKategori === kat;
              return (
                <button
                  key={kat}
                  type="button"
                  onClick={() => setSelectedKategori(kat)}
                  className={`px-3.5 py-2 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${active
                      ? "bg-cafe-800 text-white shadow-sm"
                      : "bg-white text-stone-700 border border-stone-200 hover:bg-stone-50"
                    }`}
                >
                  {kat}
                </button>
              );
            })}
          </div>

          {loading ? (
            <div className="bg-white rounded-2xl border border-stone-200 p-10 text-center text-stone-500">
              <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-cafe-600" />
              <p className="text-sm">Memuat daftar menu...</p>
            </div>
          ) : groupedMenus.length === 0 ? (
            <div className="bg-white rounded-2xl border border-stone-200 p-10 text-center text-stone-500">
              <p className="text-sm font-medium">Belum ada menu aktif pada kategori ini.</p>
            </div>
          ) : (
            <div className="space-y-6">
              {groupedMenus.map((group) => (
                <section key={group.kategori}>
                  <h3 className="text-sm font-bold text-stone-700 uppercase tracking-wider mb-3">
                    {group.kategori}
                  </h3>
                  <div className="grid grid-cols-2 sm:grid-cols-3 gap-3">
                    {group.items.map((menu) => {
                      const hasResep = Boolean(menu.resep && menu.resep.length > 0);
                      const inCart = cart.find((c) => c.menu.id === menu.id)?.jumlah ?? 0;
                      return (
                        <button
                          key={menu.id}
                          type="button"
                          disabled={!hasResep}
                          onClick={() => addToCart(menu)}
                          className={`text-left p-3.5 rounded-2xl border transition-all relative flex flex-col justify-between min-h-[112px] ${!hasResep
                              ? "bg-stone-100 border-stone-200 opacity-70 cursor-not-allowed"
                              : inCart > 0
                                ? "bg-cafe-50 border-cafe-500 ring-2 ring-cafe-200 shadow-sm"
                                : "bg-white border-stone-200 hover:border-cafe-400 hover:shadow-sm active:scale-[0.98]"
                            }`}
                        >
                          <div>
                            <div className="flex items-start justify-between gap-1">
                              <p className="font-semibold text-sm text-stone-900 leading-snug">
                                {menu.nama}
                              </p>
                              {inCart > 0 && (
                                <span className="shrink-0 w-6 h-6 rounded-full bg-cafe-700 text-white text-xs font-bold flex items-center justify-center">
                                  {inCart}
                                </span>
                              )}
                            </div>
                          </div>

                          <div className="mt-3">
                            {hasResep ? (
                              <p className="text-sm font-bold text-cafe-800">
                                {formatRupiah(menu.harga)}
                              </p>
                            ) : (
                              <span className="inline-flex items-center gap-1 text-[11px] font-semibold px-2 py-0.5 rounded-lg bg-amber-100 text-amber-800">
                                <AlertTriangle className="w-3 h-3" />
                                Belum ada resep
                              </span>
                            )}
                          </div>
                        </button>
                      );
                    })}
                  </div>
                </section>
              ))}
            </div>
          )}
        </div>

        {/* Desktop Cart Sidebar */}
        <div className="hidden lg:block lg:col-span-4 sticky top-20 bg-white rounded-2xl border border-stone-200 p-4 shadow-sm max-h-[calc(100vh-7rem)]">
          {cartContent}
        </div>
      </div>

      {/* Mobile Sticky Cart Bar */}
      {cart.length > 0 && (
        <div className="lg:hidden fixed bottom-[4.5rem] inset-x-3 z-20">
          <button
            type="button"
            onClick={() => setMobileCartOpen(true)}
            className="w-full bg-cafe-900 text-white rounded-2xl px-4 py-3 shadow-lg flex items-center justify-between"
          >
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-cafe-700 flex items-center justify-center font-bold text-sm">
                {totalPorsi}
              </div>
              <div className="text-left">
                <p className="text-xs text-cafe-200">Keranjang Pesanan</p>
                <p className="text-sm font-bold">{formatRupiah(totalHarga)}</p>
              </div>
            </div>
            <span className="text-xs font-semibold bg-cafe-600 px-3 py-1.5 rounded-xl">
              Lihat &amp; Bayar
            </span>
          </button>
        </div>
      )}

      {/* Mobile Cart Drawer */}
      {mobileCartOpen && (
        <div className="lg:hidden fixed inset-0 z-50 bg-black/50 flex items-end">
          <div className="w-full bg-white rounded-t-3xl p-5 max-h-[82vh] flex flex-col">
            <div className="flex justify-end mb-2">
              <button
                type="button"
                onClick={() => setMobileCartOpen(false)}
                className="p-1.5 rounded-full bg-stone-100 text-stone-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            {cartContent}
          </div>
        </div>
      )}
      </>
      )}
      {strukPreview && (
        <StrukThermalModal
          struk={strukPreview}
          onClose={() => setStrukPreview(null)}
        />
      )}
    </AppShell>
  );
}
