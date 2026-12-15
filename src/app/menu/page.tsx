"use client";

import { useEffect, useMemo, useState } from "react";
import { Coffee, RefreshCw } from "lucide-react";
import { getSupabaseClient, isSupabaseConfigured } from "@/lib/supabase";
import { KATEGORI_MENU } from "@/lib/constants";
import { formatRupiah } from "@/lib/format";
import type { KategoriMenu } from "@/types/database";

interface KatalogMenuItem {
  id: string;
  nama: string;
  kategori: KategoriMenu;
  harga: number;
  tersedia: boolean;
}

type FilterKategori = "Semua" | KategoriMenu;

const FILTER_TABS: FilterKategori[] = ["Semua", ...KATEGORI_MENU];

export default function PublicMenuPage() {
  const [items, setItems] = useState<KatalogMenuItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedKategori, setSelectedKategori] = useState<FilterKategori>("Semua");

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
        setItems([]);
      } else {
        setItems((data ?? []) as KatalogMenuItem[]);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal memuat menu.");
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    fetchMenu();
  }, []);

  const filteredItems = useMemo(() => {
    if (selectedKategori === "Semua") return items;
    return items.filter((item) => item.kategori === selectedKategori);
  }, [items, selectedKategori]);

  return (
    <div className="min-h-screen bg-stone-50 text-stone-900">
      {/* Header */}
      <header className="sticky top-0 z-10 border-b border-stone-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-4 py-3.5">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-600 text-white">
              <Coffee className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-base font-bold leading-tight text-stone-900">
                Daftar Menu
              </h1>
              <p className="text-xs text-stone-500">Katalog menu tersedia</p>
            </div>
          </div>

          <button
            type="button"
            onClick={fetchMenu}
            disabled={loading}
            aria-label="Muat ulang menu"
            className="inline-flex items-center gap-1.5 rounded-lg border border-stone-200 bg-white px-3 py-1.5 text-xs font-medium text-stone-700 transition hover:bg-stone-100 disabled:opacity-50"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} />
            <span>Refresh</span>
          </button>
        </div>

        {/* Category Filter Tabs (Mobile-First Horizontal Scroll) */}
        <div className="mx-auto max-w-3xl px-4 pb-3">
          <div className="flex gap-2 overflow-x-auto pb-1 no-scrollbar">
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

      {/* Main Content */}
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
                  </div>

                  <div className="shrink-0 text-right">
                    <span
                      className={`text-sm font-bold ${
                        habis ? "text-stone-500 line-through" : "text-amber-700"
                      }`}
                    >
                      {formatRupiah(item.harga)}
                    </span>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </main>
    </div>
  );
}
