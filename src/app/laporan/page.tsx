"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  BarChart3,
  Download,
  Loader2,
  Receipt,
  ShoppingBag,
  TrendingUp,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { formatAngka, formatRupiah } from "@/lib/format";
import { getSupabaseClient } from "@/lib/supabase";

type PeriodeTab = "harian" | "bulanan" | "tahunan";

interface LaporanRow {
  periode: string;
  total_omzet: number;
  total_transaksi: number;
  total_item_terjual: number;
}

const VIEW_MAP: Record<PeriodeTab, string> = {
  harian: "laporan_penjualan_harian",
  bulanan: "laporan_penjualan_bulanan",
  tahunan: "laporan_penjualan_tahunan",
};

function normalizeRow(raw: Record<string, unknown>, tab: PeriodeTab): LaporanRow {
  const periodeRaw =
    raw.periode ??
    raw.tanggal ??
    raw.bulan ??
    raw.tahun ??
    raw.label ??
    "-";

  let periode = String(periodeRaw);
  if (tab === "harian" && /^\d{4}-\d{2}-\d{2}/.test(periode)) {
    periode = new Intl.DateTimeFormat("id-ID", {
      day: "2-digit",
      month: "short",
      year: "numeric",
    }).format(new Date(periode));
  }

  return {
    periode,
    total_omzet: Number(raw.total_omzet ?? raw.omzet ?? raw.total_pendapatan ?? 0),
    total_transaksi: Number(raw.total_transaksi ?? raw.jumlah_transaksi ?? 0),
    total_item_terjual: Number(
      raw.total_item_terjual ?? raw.total_item ?? raw.jumlah_item ?? 0
    ),
  };
}

export default function LaporanPage() {
  const [activeTab, setActiveTab] = useState<PeriodeTab>("harian");
  const [rows, setRows] = useState<LaporanRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const fetchLaporan = useCallback(async (tab: PeriodeTab) => {
    setLoading(true);
    setError(null);
    const supabase = getSupabaseClient();
    const { data, error: queryError } = await supabase
      .from(VIEW_MAP[tab])
      .select("*");

    if (queryError) {
      setError("Gagal memuat laporan: " + queryError.message);
      setRows([]);
    } else {
      const normalized = ((data ?? []) as Record<string, unknown>[]).map((r) =>
        normalizeRow(r, tab)
      );
      setRows(normalized);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchLaporan(activeTab);
  }, [activeTab, fetchLaporan]);

  const summary = useMemo(() => {
    return rows.reduce(
      (acc, r) => ({
        omzet: acc.omzet + r.total_omzet,
        transaksi: acc.transaksi + r.total_transaksi,
        item: acc.item + r.total_item_terjual,
      }),
      { omzet: 0, transaksi: 0, item: 0 }
    );
  }, [rows]);

  const maxOmzet = useMemo(
    () => Math.max(1, ...rows.map((r) => r.total_omzet)),
    [rows]
  );

  const handleExportCsv = () => {
    if (rows.length === 0) return;
    const header = ["Periode", "Total Omzet (Rp)", "Total Transaksi", "Total Item Terjual"];
    const lines = [
      header.join(","),
      ...rows.map((r) =>
        [
          `"${r.periode.replace(/"/g, '""')}"`,
          r.total_omzet,
          r.total_transaksi,
          r.total_item_terjual,
        ].join(",")
      ),
    ];
    const blob = new Blob([lines.join("\n")], { type: "text/csv;charset=utf-8;" });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = `laporan-penjualan-${activeTab}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  return (
    <AppShell title="Laporan Penjualan" allowedRoles={["owner"]}>
      {/* Period Tabs & Export */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          {(
            [
              { id: "harian", label: "Harian" },
              { id: "bulanan", label: "Bulanan" },
              { id: "tahunan", label: "Tahunan" },
            ] as const
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`px-4 py-2 rounded-xl text-sm font-semibold transition-colors ${
                activeTab === t.id
                  ? "bg-cafe-800 text-white shadow-sm"
                  : "bg-white text-stone-700 border border-stone-200 hover:bg-stone-50"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        <button
          type="button"
          disabled={rows.length === 0 || loading}
          onClick={handleExportCsv}
          className="inline-flex items-center gap-2 rounded-xl border border-stone-200 bg-white px-4 py-2 text-sm font-semibold text-stone-700 hover:bg-stone-50 disabled:opacity-50"
        >
          <Download className="h-4 w-4" />
          <span>Ekspor CSV</span>
        </button>
      </div>

      {/* Summary Cards */}
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-stone-500">Total Omzet</span>
            <TrendingUp className="h-4 w-4 text-emerald-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-stone-900">
            {formatRupiah(summary.omzet)}
          </p>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-stone-500">Total Transaksi</span>
            <Receipt className="h-4 w-4 text-amber-600" />
          </div>
          <p className="mt-2 text-2xl font-bold text-stone-900">
            {formatAngka(summary.transaksi)}
          </p>
        </div>

        <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-medium text-stone-500">Total Item Terjual</span>
            <ShoppingBag className="h-4 w-4 text-cafe-700" />
          </div>
          <p className="mt-2 text-2xl font-bold text-stone-900">
            {formatAngka(summary.item)}
          </p>
        </div>
      </div>

      {/* Bar Chart & Table */}
      {loading ? (
        <div className="flex items-center justify-center rounded-2xl border border-stone-200 bg-white py-16">
          <Loader2 className="h-6 w-6 animate-spin text-cafe-700" />
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-800">
          {error}
        </div>
      ) : rows.length === 0 ? (
        <div className="rounded-2xl border border-stone-200 bg-white p-10 text-center text-sm text-stone-500">
          Belum ada data penjualan untuk periode ini.
        </div>
      ) : (
        <div className="space-y-6">
          {/* Simple Bar Chart */}
          <div className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
            <div className="mb-4 flex items-center gap-2">
              <BarChart3 className="h-4 w-4 text-cafe-700" />
              <h2 className="text-sm font-bold text-stone-900">
                Grafik Omzet ({activeTab.charAt(0).toUpperCase() + activeTab.slice(1)})
              </h2>
            </div>

            <div className="space-y-3">
              {rows.slice(0, 14).map((r, idx) => {
                const pct = Math.max(4, Math.round((r.total_omzet / maxOmzet) * 100));
                return (
                  <div key={`${r.periode}-${idx}`} className="space-y-1">
                    <div className="flex items-center justify-between text-xs">
                      <span className="font-medium text-stone-700">{r.periode}</span>
                      <span className="font-semibold text-stone-900">
                        {formatRupiah(r.total_omzet)}
                      </span>
                    </div>
                    <div className="h-3 w-full overflow-hidden rounded-full bg-stone-100">
                      <div
                        className="h-full rounded-full bg-cafe-700 transition-all"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          {/* Detail Table */}
          <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white shadow-sm">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-stone-200 bg-stone-50 text-xs font-semibold text-stone-600">
                <tr>
                  <th className="px-4 py-3">Periode</th>
                  <th className="px-4 py-3 text-right">Transaksi</th>
                  <th className="px-4 py-3 text-right">Item Terjual</th>
                  <th className="px-4 py-3 text-right">Total Omzet</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {rows.map((r, idx) => (
                  <tr key={`${r.periode}-row-${idx}`} className="hover:bg-stone-50">
                    <td className="px-4 py-3 font-medium text-stone-900">{r.periode}</td>
                    <td className="px-4 py-3 text-right text-stone-700">
                      {formatAngka(r.total_transaksi)}
                    </td>
                    <td className="px-4 py-3 text-right text-stone-700">
                      {formatAngka(r.total_item_terjual)}
                    </td>
                    <td className="px-4 py-3 text-right font-semibold text-stone-900">
                      {formatRupiah(r.total_omzet)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}
    </AppShell>
  );
}
