"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import { Loader2, Search } from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { formatAngka, formatRupiah, formatWaktuSingkat } from "@/lib/format";
import { getSupabaseClient } from "@/lib/supabase";
import type { JenisTransaksiStok, Penjualan, TransaksiStok } from "@/types/database";

export default function RiwayatPage() {
  const [tab, setTab] = useState<"stok" | "penjualan">("stok");
  const [stokRows, setStokRows] = useState<TransaksiStok[]>([]);
  const [salesRows, setSalesRows] = useState<Penjualan[]>([]);
  const [loading, setLoading] = useState(true);
  const [filterJenis, setFilterJenis] = useState<"semua" | JenisTransaksiStok>("semua");
  const [search, setSearch] = useState("");
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    const supabase = getSupabaseClient();

    const [trxRes, salesRes] = await Promise.all([
      supabase
        .from("transaksi_stok")
        .select("*, bahan(id, nama, satuan, kategori), pengguna(id, nama)")
        .order("dibuat_pada", { ascending: false })
        .limit(100),
      supabase
        .from("penjualan")
        .select("*, menu(id, nama, kategori, harga), pengguna(id, nama)")
        .order("dibuat_pada", { ascending: false })
        .limit(100),
    ]);

    if (trxRes.error || salesRes.error) {
      setErrorMsg(trxRes.error?.message ?? salesRes.error?.message ?? "Gagal memuat riwayat");
    } else {
      setStokRows((trxRes.data as TransaksiStok[]) ?? []);
      setSalesRows((salesRes.data as Penjualan[]) ?? []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadData();
  }, [loadData]);

  const filteredStok = useMemo(() => {
    const q = search.trim().toLowerCase();
    return stokRows.filter((row) => {
      const matchJenis = filterJenis === "semua" || row.jenis === filterJenis;
      const matchSearch =
        !q ||
        (row.bahan?.nama ?? "").toLowerCase().includes(q) ||
        (row.catatan ?? "").toLowerCase().includes(q);
      return matchJenis && matchSearch;
    });
  }, [stokRows, filterJenis, search]);

  const filteredSales = useMemo(() => {
    const q = search.trim().toLowerCase();
    return salesRows.filter((row) => {
      return !q || (row.menu?.nama ?? "").toLowerCase().includes(q);
    });
  }, [salesRows, search]);

  return (
    <AppShell title="Riwayat Transaksi & Stok">
      {/* Tab Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
        <div className="inline-flex bg-white p-1 rounded-xl border border-stone-200 self-start">
          <button
            type="button"
            onClick={() => setTab("stok")}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
              tab === "stok" ? "bg-cafe-800 text-white" : "text-stone-600 hover:text-stone-900"
            }`}
          >
            Mutasi Stok
          </button>
          <button
            type="button"
            onClick={() => setTab("penjualan")}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
              tab === "penjualan" ? "bg-cafe-800 text-white" : "text-stone-600 hover:text-stone-900"
            }`}
          >
            Penjualan POS
          </button>
        </div>

        <div className="relative flex-1 max-w-sm">
          <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder={tab === "stok" ? "Cari bahan atau catatan..." : "Cari nama menu..."}
            className="w-full pl-10 pr-4 py-2 rounded-xl bg-white border border-stone-200 text-sm focus:border-cafe-600 outline-none"
          />
        </div>
      </div>

      {tab === "stok" && (
        <div className="flex items-center gap-2 overflow-x-auto pb-2 mb-4">
          {(["semua", "masuk", "keluar", "penjualan", "koreksi"] as const).map((jenis) => (
            <button
              key={jenis}
              type="button"
              onClick={() => setFilterJenis(jenis)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold capitalize whitespace-nowrap ${
                filterJenis === jenis
                  ? "bg-cafe-700 text-white"
                  : "bg-white border border-stone-200 text-stone-700"
              }`}
            >
              {jenis}
            </button>
          ))}
        </div>
      )}

      {errorMsg && (
        <div className="mb-4 p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-sm">
          {errorMsg}
        </div>
      )}

      {loading ? (
        <div className="bg-white rounded-2xl border border-stone-200 p-10 text-center text-stone-500">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-cafe-600" />
          <p className="text-sm">Memuat riwayat...</p>
        </div>
      ) : tab === "stok" ? (
        <div className="bg-white rounded-2xl border border-stone-200 divide-y divide-stone-100 shadow-sm">
          {filteredStok.length === 0 ? (
            <p className="p-8 text-center text-sm text-stone-500">Tidak ada data mutasi stok.</p>
          ) : (
            filteredStok.map((row) => {
              const pos = Number(row.perubahan) >= 0;
              return (
                <div key={row.id} className="p-4 flex items-center justify-between gap-3">
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-semibold text-sm text-stone-900">
                        {row.bahan?.nama ?? "Bahan"}
                      </span>
                      <span
                        className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full ${
                          row.jenis === "masuk"
                            ? "bg-emerald-100 text-emerald-700"
                            : row.jenis === "keluar"
                            ? "bg-rose-100 text-rose-700"
                            : row.jenis === "koreksi"
                            ? "bg-sky-100 text-sky-700"
                            : "bg-amber-100 text-amber-800"
                        }`}
                      >
                        {row.jenis}
                      </span>
                    </div>
                    {row.catatan && (
                      <p className="text-xs text-stone-600 mt-0.5">{row.catatan}</p>
                    )}
                    <p className="text-[11px] text-stone-400 mt-1">
                      {row.pengguna?.nama ?? "Sistem"} • {formatWaktuSingkat(row.dibuat_pada)}
                    </p>
                  </div>
                  <span
                    className={`text-sm font-bold shrink-0 ${
                      pos ? "text-emerald-700" : "text-rose-700"
                    }`}
                  >
                    {pos ? "+" : ""}
                    {formatAngka(Number(row.perubahan))} {row.bahan?.satuan ?? ""}
                  </span>
                </div>
              );
            })
          )}
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-stone-200 divide-y divide-stone-100 shadow-sm">
          {filteredSales.length === 0 ? (
            <p className="p-8 text-center text-sm text-stone-500">Tidak ada data penjualan.</p>
          ) : (
            filteredSales.map((row) => (
              <div key={row.id} className="p-4 flex items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="font-semibold text-sm text-stone-900">
                    {row.menu?.nama ?? "Menu"} × {row.jumlah}
                  </p>
                  <p className="text-xs text-stone-500 mt-0.5">
                    {row.menu?.kategori} • Kasir: {row.pengguna?.nama ?? "-"}
                  </p>
                  <p className="text-[11px] text-stone-400 mt-0.5">
                    {formatWaktuSingkat(row.dibuat_pada)}
                  </p>
                </div>
                <span className="text-sm font-bold text-cafe-800 shrink-0">
                  {formatRupiah(Number(row.menu?.harga ?? 0) * row.jumlah)}
                </span>
              </div>
            ))
          )}
        </div>
      )}
    </AppShell>
  );
}
