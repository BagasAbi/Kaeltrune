"use client";

import React, { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import {
  AlertTriangle,
  ArrowDownRight,
  ArrowUpRight,
  CheckCircle2,
  Loader2,
  Package,
  RefreshCw,
  ShoppingBag,
  SlidersHorizontal,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/components/AuthProvider";
import { formatAngka, formatRupiah, formatWaktuSingkat, getStartOfTodayIso } from "@/lib/format";
import { getSupabaseClient } from "@/lib/supabase";
import type { Bahan, TransaksiStok } from "@/types/database";

interface RingkasanHariIni {
  jumlahTransaksi: number;
  totalPorsi: number;
  estimasiOmzet: number;
}

export default function DashboardPage() {
  const { pengguna } = useAuth();
  const [stokMenipis, setStokMenipis] = useState<Bahan[]>([]);
  const [totalBahanAktif, setTotalBahanAktif] = useState(0);
  const [ringkasan, setRingkasan] = useState<RingkasanHariIni>({
    jumlahTransaksi: 0,
    totalPorsi: 0,
    estimasiOmzet: 0,
  });
  const [aktivitas, setAktivitas] = useState<TransaksiStok[]>([]);
  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    const supabase = getSupabaseClient();
    const todayStart = getStartOfTodayIso();

    const [bahanRes, penjualanRes, transaksiRes] = await Promise.all([
      supabase
        .from("bahan")
        .select("*")
        .eq("aktif", true)
        .order("stok", { ascending: true }),
      supabase
        .from("penjualan")
        .select("id, jumlah, menu(harga)")
        .gte("dibuat_pada", todayStart),
      supabase
        .from("transaksi_stok")
        .select("*, bahan(id, nama, satuan, kategori), pengguna(id, nama)")
        .order("dibuat_pada", { ascending: false })
        .limit(10),
    ]);

    if (bahanRes.error || penjualanRes.error || transaksiRes.error) {
      setErrorMsg(
        bahanRes.error?.message ??
          penjualanRes.error?.message ??
          transaksiRes.error?.message ??
          "Gagal memuat data dashboard"
      );
      setLoading(false);
      return;
    }

    const allBahan = (bahanRes.data as Bahan[]) ?? [];
    setTotalBahanAktif(allBahan.length);
    setStokMenipis(allBahan.filter((b) => Number(b.stok) <= Number(b.batas_minimum)));

    const salesRows = (penjualanRes.data ?? []) as Array<{
      id: string;
      jumlah: number;
      menu: { harga: number } | { harga: number }[] | null;
    }>;

    let totalPorsi = 0;
    let estimasiOmzet = 0;
    for (const row of salesRows) {
      totalPorsi += row.jumlah;
      const menuObj = Array.isArray(row.menu) ? row.menu[0] : row.menu;
      estimasiOmzet += row.jumlah * Number(menuObj?.harga ?? 0);
    }

    setRingkasan({
      jumlahTransaksi: salesRows.length,
      totalPorsi,
      estimasiOmzet,
    });

    setAktivitas((transaksiRes.data as TransaksiStok[]) ?? []);
    setLoading(false);
  }, []);

  useEffect(() => {
    if (pengguna) {
      loadDashboard();
    }
  }, [pengguna, loadDashboard]);

  return (
    <AppShell title="Dashboard Operasional">
      <div className="flex items-center justify-between mb-5">
        <div>
          <p className="text-sm text-stone-500">
            Halo, <span className="font-semibold text-stone-800">{pengguna?.nama}</span>
          </p>
        </div>
        <button
          type="button"
          onClick={loadDashboard}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white border border-stone-200 hover:bg-stone-50 text-xs font-semibold text-stone-700"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          <span>Muat Ulang</span>
        </button>
      </div>

      {errorMsg && (
        <div className="mb-4 p-3.5 rounded-2xl bg-rose-50 border border-rose-200 text-rose-800 text-sm">
          {errorMsg}
        </div>
      )}

      {loading ? (
        <div className="bg-white rounded-2xl border border-stone-200 p-12 text-center text-stone-500">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-cafe-600" />
          <p className="text-sm">Memuat ringkasan operasional...</p>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            <div className="bg-white rounded-2xl border border-stone-200 p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-stone-500">Penjualan Hari Ini</span>
                <ShoppingBag className="w-4 h-4 text-cafe-600" />
              </div>
              <p className="text-2xl font-extrabold text-stone-900 mt-2">
                {ringkasan.totalPorsi}{" "}
                <span className="text-sm font-medium text-stone-500">porsi</span>
              </p>
              <p className="text-xs text-stone-500 mt-1">
                {ringkasan.jumlahTransaksi} baris transaksi • {formatRupiah(ringkasan.estimasiOmzet)}
              </p>
            </div>

            <div className="bg-white rounded-2xl border border-stone-200 p-4 shadow-sm">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-stone-500">Bahan Aktif</span>
                <Package className="w-4 h-4 text-emerald-600" />
              </div>
              <p className="text-2xl font-extrabold text-stone-900 mt-2">
                {totalBahanAktif}{" "}
                <span className="text-sm font-medium text-stone-500">item</span>
              </p>
              <p className="text-xs text-stone-500 mt-1">
                {totalBahanAktif - stokMenipis.length} stok aman
              </p>
            </div>

            <div
              className={`rounded-2xl border p-4 shadow-sm ${
                stokMenipis.length > 0
                  ? "bg-rose-50 border-rose-200"
                  : "bg-emerald-50 border-emerald-200"
              }`}
            >
              <div className="flex items-center justify-between">
                <span
                  className={`text-xs font-semibold ${
                    stokMenipis.length > 0 ? "text-rose-700" : "text-emerald-700"
                  }`}
                >
                  Peringatan Stok Menipis
                </span>
                {stokMenipis.length > 0 ? (
                  <AlertTriangle className="w-4 h-4 text-rose-600" />
                ) : (
                  <CheckCircle2 className="w-4 h-4 text-emerald-600" />
                )}
              </div>
              <p
                className={`text-2xl font-extrabold mt-2 ${
                  stokMenipis.length > 0 ? "text-rose-900" : "text-emerald-900"
                }`}
              >
                {stokMenipis.length}{" "}
                <span className="text-sm font-medium opacity-75">bahan</span>
              </p>
              <p
                className={`text-xs mt-1 ${
                  stokMenipis.length > 0 ? "text-rose-700" : "text-emerald-700"
                }`}
              >
                {stokMenipis.length > 0
                  ? "Perlu segera restock"
                  : "Semua stok di atas batas minimum"}
              </p>
            </div>
          </div>

          {/* Kartu Peringatan Stok Menipis */}
          <section className="bg-white rounded-2xl border border-stone-200 p-4 sm:p-5 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <div className="flex items-center gap-2">
                <AlertTriangle
                  className={`w-4 h-4 ${
                    stokMenipis.length > 0 ? "text-rose-600" : "text-emerald-600"
                  }`}
                />
                <h3 className="font-bold text-stone-900 text-sm sm:text-base">
                  Bahan dengan Status Stok Menipis
                </h3>
              </div>
              <Link
                href="/stok"
                className="text-xs font-semibold text-cafe-700 hover:underline"
              >
                Lihat Semua Stok →
              </Link>
            </div>

            {stokMenipis.length === 0 ? (
              <p className="text-sm text-stone-500 py-3">
                Tidak ada bahan baku yang menyentuh batas minimum saat ini.
              </p>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {stokMenipis.map((b) => (
                  <div
                    key={b.id}
                    className="p-3.5 rounded-xl bg-rose-50/70 border border-rose-200 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="font-semibold text-sm text-stone-900 truncate">{b.nama}</p>
                      <p className="text-xs text-stone-500">{b.kategori}</p>
                    </div>
                    <div className="text-right shrink-0">
                      <p className="text-sm font-extrabold text-rose-700">
                        {formatAngka(Number(b.stok))} {b.satuan}
                      </p>
                      <p className="text-[11px] text-rose-600">
                        Min {formatAngka(Number(b.batas_minimum))} {b.satuan}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* 10 Aktivitas Transaksi Stok Terakhir */}
          <section className="bg-white rounded-2xl border border-stone-200 p-4 sm:p-5 shadow-sm">
            <div className="flex items-center justify-between mb-3">
              <h3 className="font-bold text-stone-900 text-sm sm:text-base">
                10 Aktivitas Transaksi Stok Terakhir
              </h3>
              <Link
                href="/riwayat"
                className="text-xs font-semibold text-cafe-700 hover:underline"
              >
                Riwayat Lengkap →
              </Link>
            </div>

            {aktivitas.length === 0 ? (
              <p className="text-sm text-stone-500 py-4 text-center">
                Belum ada aktivitas transaksi stok tercatat.
              </p>
            ) : (
              <div className="divide-y divide-stone-100">
                {aktivitas.map((trx) => {
                  const pos = Number(trx.perubahan) >= 0;
                  return (
                    <div
                      key={trx.id}
                      className="py-3 flex items-center justify-between gap-3"
                    >
                      <div className="flex items-start gap-3 min-w-0">
                        <div
                          className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 mt-0.5 ${
                            trx.jenis === "masuk"
                              ? "bg-emerald-100 text-emerald-700"
                              : trx.jenis === "koreksi"
                              ? "bg-sky-100 text-sky-700"
                              : "bg-amber-100 text-amber-700"
                          }`}
                        >
                          {trx.jenis === "koreksi" ? (
                            <SlidersHorizontal className="w-4 h-4" />
                          ) : pos ? (
                            <ArrowUpRight className="w-4 h-4" />
                          ) : (
                            <ArrowDownRight className="w-4 h-4" />
                          )}
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-semibold text-stone-900 truncate">
                            {trx.bahan?.nama ?? "Bahan"}
                          </p>
                          <p className="text-xs text-stone-500 truncate">
                            <span className="uppercase font-semibold">{trx.jenis}</span>
                            {trx.catatan ? ` • ${trx.catatan}` : ""}
                          </p>
                          <p className="text-[11px] text-stone-400 mt-0.5">
                            {trx.pengguna?.nama ?? "Sistem"} • {formatWaktuSingkat(trx.dibuat_pada)}
                          </p>
                        </div>
                      </div>
                      <span
                        className={`text-sm font-bold shrink-0 ${
                          pos ? "text-emerald-700" : "text-rose-700"
                        }`}
                      >
                        {pos ? "+" : ""}
                        {formatAngka(Number(trx.perubahan))} {trx.bahan?.satuan ?? ""}
                      </span>
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        </div>
      )}
    </AppShell>
  );
}
