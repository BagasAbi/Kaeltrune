"use client";

import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Droplets,
  Loader2,
  Package,
  Plus,
  Search,
  SlidersHorizontal,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/components/AuthProvider";
import { KATEGORI_BAHAN, KONVERSI_BOTOL_SIRUP } from "@/lib/constants";
import { formatAngka } from "@/lib/format";
import { getSupabaseClient } from "@/lib/supabase";
import type { Bahan, JenisTransaksiStok, KategoriBahan } from "@/types/database";

type JenisInputManual = Exclude<JenisTransaksiStok, "penjualan">;

export default function StokPage() {
  const { pengguna } = useAuth();
  const canEditStok = pengguna?.peran === "owner" || pengguna?.peran === "manager";

  const [bahanList, setBahanList] = useState<Bahan[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedKategori, setSelectedKategori] = useState<"Semua" | KategoriBahan>("Semua");
  const [search, setSearch] = useState("");
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );

  // Modal state
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedBahanId, setSelectedBahanId] = useState("");
  const [jenis, setJenis] = useState<JenisInputManual>("masuk");
  const [jumlahInput, setJumlahInput] = useState("");
  const [catatan, setCatatan] = useState("");
  const [submitting, setSubmitting] = useState(false);

  const fetchBahan = useCallback(async () => {
    setLoading(true);
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from("bahan")
      .select("*")
      .eq("aktif", true)
      .order("kategori", { ascending: true })
      .order("nama", { ascending: true });

    if (error) {
      setFeedback({ type: "error", text: "Gagal memuat stok bahan: " + error.message });
    } else {
      setBahanList((data as Bahan[]) ?? []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    fetchBahan();
  }, [fetchBahan]);

  const filteredBahan = useMemo(() => {
    const q = search.trim().toLowerCase();
    return bahanList.filter((b) => {
      const matchKat = selectedKategori === "Semua" || b.kategori === selectedKategori;
      const matchSearch = !q || b.nama.toLowerCase().includes(q);
      return matchKat && matchSearch;
    });
  }, [bahanList, selectedKategori, search]);

  const selectedBahan = useMemo(
    () => bahanList.find((b) => b.id === selectedBahanId) ?? null,
    [bahanList, selectedBahanId]
  );

  const openModal = (bahan?: Bahan, defaultJenis: JenisInputManual = "masuk") => {
    const target = bahan ?? bahanList[0];
    setSelectedBahanId(target?.id ?? "");
    setJenis(defaultJenis);
    setJumlahInput(defaultJenis === "koreksi" && target ? String(target.stok) : "");
    setCatatan("");
    setModalOpen(true);
  };

  const handleAddBotol = () => {
    const current = Number(jumlahInput) || 0;
    setJumlahInput(String(current + KONVERSI_BOTOL_SIRUP.mlPerBotol));
  };

  const handleAddPump = () => {
    const current = Number(jumlahInput) || 0;
    setJumlahInput(String(current + KONVERSI_BOTOL_SIRUP.mlPerPump));
  };

  const computedPerubahan = useMemo(() => {
    if (!selectedBahan) return 0;
    const nilai = Number(jumlahInput);
    if (Number.isNaN(nilai)) return 0;
    if (jenis === "masuk") return nilai;
    if (jenis === "keluar") return -nilai;
    return nilai - Number(selectedBahan.stok);
  }, [jumlahInput, jenis, selectedBahan]);

  const handleSubmitStok = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedBahan || !pengguna || !canEditStok) return;

    const nilai = Number(jumlahInput);
    if (Number.isNaN(nilai) || (jenis !== "koreksi" && nilai <= 0) || (jenis === "koreksi" && nilai < 0)) {
      setFeedback({ type: "error", text: "Masukkan jumlah yang valid." });
      return;
    }

    if (jenis === "koreksi" && computedPerubahan === 0) {
      setFeedback({ type: "error", text: "Stok fisik sama dengan stok sistem (selisih 0)." });
      return;
    }

    if (!catatan.trim()) {
      setFeedback({ type: "error", text: "Catatan wajib diisi untuk setiap mutasi stok." });
      return;
    }

    setSubmitting(true);
    const supabase = getSupabaseClient();
    const { error } = await supabase.from("transaksi_stok").insert({
      bahan_id: selectedBahan.id,
      jenis,
      perubahan: computedPerubahan,
      catatan: catatan.trim(),
      dibuat_oleh: pengguna.id,
    });

    if (error) {
      setFeedback({ type: "error", text: "Gagal mencatat stok: " + error.message });
    } else {
      setFeedback({
        type: "success",
        text: `Stok ${selectedBahan.nama} berhasil diperbarui (${computedPerubahan >= 0 ? "+" : ""}${formatAngka(computedPerubahan)} ${selectedBahan.satuan}).`,
      });
      setModalOpen(false);
      await fetchBahan();
    }
    setSubmitting(false);
  };

  return (
    <AppShell title="Manajemen Stok Bahan">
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
          <button onClick={() => setFeedback(null)} className="opacity-60 hover:opacity-100">
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Top Controls */}
      <div className="flex flex-col sm:flex-row gap-3 justify-between mb-4">
        <div className="relative flex-1 max-w-md">
          <Search className="w-4 h-4 text-stone-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari nama bahan baku..."
            className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-white border border-stone-200 text-sm focus:border-cafe-600 focus:ring-2 focus:ring-cafe-200 outline-none"
          />
        </div>

        {canEditStok && (
          <button
            type="button"
            disabled={bahanList.length === 0}
            onClick={() => openModal(undefined, "masuk")}
            className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-cafe-700 hover:bg-cafe-800 disabled:opacity-50 text-white text-sm font-semibold shadow-sm"
          >
            <Plus className="w-4 h-4" />
            <span>Catat Stok</span>
          </button>
        )}
      </div>

      {/* Category Pills */}
      <div className="flex items-center gap-2 overflow-x-auto pb-2 mb-4">
        {(["Semua", ...KATEGORI_BAHAN] as const).map((kat) => {
          const active = selectedKategori === kat;
          return (
            <button
              key={kat}
              type="button"
              onClick={() => setSelectedKategori(kat)}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-colors ${active
                  ? "bg-cafe-800 text-white"
                  : "bg-white border border-stone-200 text-stone-700 hover:bg-stone-50"
                }`}
            >
              {kat}
            </button>
          );
        })}
      </div>

      {/* Bahan List */}
      {loading ? (
        <div className="bg-white rounded-2xl border border-stone-200 p-10 text-center text-stone-500">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-cafe-600" />
          <p className="text-sm">Memuat daftar stok...</p>
        </div>
      ) : filteredBahan.length === 0 ? (
        <div className="bg-white rounded-2xl border border-stone-200 p-10 text-center text-stone-500">
          <Package className="w-8 h-8 mx-auto mb-2 opacity-40" />
          <p className="text-sm">Tidak ada bahan baku yang sesuai filter.</p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {filteredBahan.map((b) => {
            const menipis = Number(b.stok) <= Number(b.batas_minimum);
            return (
              <div
                key={b.id}
                className={`bg-white rounded-2xl border p-4 flex flex-col justify-between shadow-sm ${menipis ? "border-rose-300 bg-rose-50/30" : "border-stone-200"
                  }`}
              >
                <div>
                  <div className="flex items-start justify-between gap-2">
                    <div>
                      <span className="text-[11px] font-medium text-stone-500">{b.kategori}</span>
                      <h3 className="font-bold text-stone-900 text-base leading-snug">{b.nama}</h3>
                    </div>
                    <span
                      className={`shrink-0 text-[11px] font-bold px-2.5 py-1 rounded-full ${menipis
                          ? "bg-rose-100 text-rose-700"
                          : "bg-emerald-100 text-emerald-700"
                        }`}
                    >
                      {menipis ? "Menipis" : "Aman"}
                    </span>
                  </div>

                  <div className="mt-3 flex items-baseline justify-between">
                    <div>
                      <span className="text-2xl font-extrabold text-stone-900">
                        {formatAngka(Number(b.stok))}
                      </span>
                      <span className="text-xs font-semibold text-stone-500 ml-1">
                        {b.satuan}
                      </span>
                    </div>
                    <span className="text-xs text-stone-500">
                      Min: {formatAngka(Number(b.batas_minimum))} {b.satuan}
                    </span>
                  </div>
                </div>

                {canEditStok && (
                  <div className="mt-4 pt-3 border-t border-stone-100 flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => openModal(b, "masuk")}
                      className="flex-1 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-800 text-xs font-semibold transition-colors"
                    >
                      + Masuk
                    </button>
                    <button
                      type="button"
                      onClick={() => openModal(b, "keluar")}
                      className="flex-1 py-1.5 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-800 text-xs font-semibold transition-colors"
                    >
                      - Keluar
                    </button>
                    <button
                      type="button"
                      onClick={() => openModal(b, "koreksi")}
                      className="py-1.5 px-2.5 rounded-lg bg-stone-100 hover:bg-stone-200 text-stone-700 text-xs font-semibold flex items-center gap-1 transition-colors"
                      title="Koreksi / Opname"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5" />
                      <span>Opname</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Modal Catat Stok */}
      {modalOpen && canEditStok && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 max-h-[90vh] overflow-y-auto shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-stone-900">Catat Mutasi Stok</h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-full bg-stone-100 text-stone-600 hover:bg-stone-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSubmitStok} className="space-y-4">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Bahan Baku
                </label>
                <select
                  value={selectedBahanId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setSelectedBahanId(nextId);
                    if (jenis === "koreksi") {
                      const nextBahan = bahanList.find((b) => b.id === nextId);
                      setJumlahInput(nextBahan ? String(nextBahan.stok) : "");
                    }
                  }}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm bg-white focus:border-cafe-600 outline-none"
                >
                  {bahanList.map((b) => (
                    <option key={b.id} value={b.id}>
                      {b.nama} ({formatAngka(Number(b.stok))} {b.satuan})
                    </option>
                  ))}
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Jenis Transaksi
                </label>
                <div className="grid grid-cols-3 gap-2">
                  {(
                    [
                      { id: "masuk", label: "Stok Masuk" },
                      { id: "keluar", label: "Stok Keluar" },
                      { id: "koreksi", label: "Opname" },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => {
                        setJenis(opt.id);
                        if (opt.id === "koreksi" && selectedBahan) {
                          setJumlahInput(String(selectedBahan.stok));
                        } else if (jenis === "koreksi") {
                          setJumlahInput("");
                        }
                      }}
                      className={`py-2 px-2 rounded-xl text-xs font-semibold border transition-colors ${jenis === opt.id
                          ? "bg-cafe-800 text-white border-cafe-800"
                          : "bg-white text-stone-700 border-stone-200 hover:bg-stone-50"
                        }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Helper Konversi Botol Pump untuk Sirup & Saus */}
              {selectedBahan?.kategori === "Sirup & Saus" && (
                <div className="p-3.5 rounded-2xl bg-amber-50 border border-amber-200 space-y-2.5">
                  <div className="flex items-start gap-2 text-xs text-amber-900">
                    <Droplets className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <div>
                      <p className="font-bold">Helper Konversi Botol Pump</p>
                      <p className="mt-0.5">
                        1 botol = {KONVERSI_BOTOL_SIRUP.mlPerBotol} ml (
                        {KONVERSI_BOTOL_SIRUP.pumpPerBotol} pump @ {KONVERSI_BOTOL_SIRUP.mlPerPump}{" "}
                        ml)
                      </p>
                    </div>
                  </div>
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={handleAddBotol}
                      className="px-3 py-1.5 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold shadow-sm"
                    >
                      +1 Botol (750 ml)
                    </button>
                    <button
                      type="button"
                      onClick={handleAddPump}
                      className="px-3 py-1.5 rounded-xl bg-white border border-amber-300 hover:bg-amber-100 text-amber-900 text-xs font-semibold"
                    >
                      +1 Pump (10 ml)
                    </button>
                  </div>
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  {jenis === "koreksi"
                    ? `Stok Fisik Aktual (${selectedBahan?.satuan ?? ""})`
                    : `Jumlah (${selectedBahan?.satuan ?? ""})`}
                </label>
                <input
                  type="number"
                  step="any"
                  min={jenis === "koreksi" ? "0" : "0.01"}
                  required
                  value={jumlahInput}
                  onChange={(e) => setJumlahInput(e.target.value)}
                  placeholder="0"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm focus:border-cafe-600 outline-none"
                />
                {selectedBahan && jumlahInput !== "" && (
                  <p className="mt-1.5 text-xs text-stone-600">
                    Stok saat ini:{" "}
                    <strong>
                      {formatAngka(Number(selectedBahan.stok))} {selectedBahan.satuan}
                    </strong>{" "}
                    → Setelah simpan:{" "}
                    <strong className="text-cafe-800">
                      {formatAngka(Number(selectedBahan.stok) + computedPerubahan)}{" "}
                      {selectedBahan.satuan}
                    </strong>{" "}
                    ({computedPerubahan >= 0 ? "+" : ""}
                    {formatAngka(computedPerubahan)})
                  </p>
                )}
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Catatan <span className="text-rose-500">*</span>
                </label>
                <textarea
                  rows={2}
                  required
                  value={catatan}
                  onChange={(e) => setCatatan(e.target.value)}
                  placeholder={
                    jenis === "masuk"
                      ? "Contoh: Belanja supplier mingguan nota #12"
                      : jenis === "keluar"
                        ? "Contoh: Susu basi / botol pecah"
                        : "Contoh: Stok opname mingguan"
                  }
                  className="w-full px-3.5 py-2 rounded-xl border border-stone-300 text-sm focus:border-cafe-600 outline-none"
                />
              </div>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="flex-1 py-2.5 rounded-xl border border-stone-300 text-stone-700 text-sm font-semibold hover:bg-stone-50"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="flex-1 py-2.5 rounded-xl bg-cafe-700 hover:bg-cafe-800 disabled:opacity-50 text-white text-sm font-semibold flex items-center justify-center gap-2"
                >
                  {submitting && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Simpan Mutasi</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
