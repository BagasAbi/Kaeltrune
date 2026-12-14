"use client";

import React, { useCallback, useEffect, useState } from "react";
import {
  AlertTriangle,
  CheckCircle2,
  Edit3,
  Loader2,
  Plus,
  Trash2,
  UtensilsCrossed,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { useAuth } from "@/components/AuthProvider";
import { KATEGORI_BAHAN, KATEGORI_MENU, SATUAN_BAHAN } from "@/lib/constants";
import { formatAngka, formatRupiah } from "@/lib/format";
import { getSupabaseClient } from "@/lib/supabase";
import type {
  Bahan,
  KategoriBahan,
  KategoriMenu,
  MenuDenganResep,
  Resep,
  SatuanBahan,
} from "@/types/database";

export default function MenuResepPage() {
  const { pengguna } = useAuth();
  const [tab, setTab] = useState<"menu" | "bahan">("menu");
  const [menus, setMenus] = useState<MenuDenganResep[]>([]);
  const [bahanList, setBahanList] = useState<Bahan[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );

  // Modal Bahan
  const [bahanModalOpen, setBahanModalOpen] = useState(false);
  const [editingBahan, setEditingBahan] = useState<Bahan | null>(null);
  const [bNama, setBNama] = useState("");
  const [bKategori, setBKategori] = useState<KategoriBahan>("Kopi & Bubuk");
  const [bSatuan, setBSatuan] = useState<SatuanBahan>("gram");
  const [bMin, setBMin] = useState("0");
  const [bStokAwal, setBStokAwal] = useState("0");
  const [bAktif, setBAktif] = useState(true);
  const [savingBahan, setSavingBahan] = useState(false);

  // Modal Menu
  const [menuModalOpen, setMenuModalOpen] = useState(false);
  const [editingMenu, setEditingMenu] = useState<MenuDenganResep | null>(null);
  const [mNama, setMNama] = useState("");
  const [mKategori, setMKategori] = useState<KategoriMenu>("Kopi Kekinian");
  const [mHarga, setMHarga] = useState("0");
  const [mAktif, setMAktif] = useState(true);
  const [savingMenu, setSavingMenu] = useState(false);

  // Modal Resep
  const [resepMenu, setResepMenu] = useState<MenuDenganResep | null>(null);
  const [rBahanId, setRBahanId] = useState("");
  const [rJumlah, setRJumlah] = useState("");
  const [rCatatan, setRCatatan] = useState("");
  const [savingResep, setSavingResep] = useState(false);

  const loadAll = useCallback(async () => {
    setLoading(true);
    const supabase = getSupabaseClient();

    const [menuRes, bahanRes] = await Promise.all([
      supabase
        .from("menu")
        .select("*, resep(id, menu_id, bahan_id, jumlah, catatan_takaran, bahan(id, nama, satuan, kategori, stok))")
        .order("kategori", { ascending: true })
        .order("nama", { ascending: true }),
      supabase
        .from("bahan")
        .select("*")
        .order("kategori", { ascending: true })
        .order("nama", { ascending: true }),
    ]);

    if (menuRes.error || bahanRes.error) {
      setFeedback({
        type: "error",
        text: menuRes.error?.message ?? bahanRes.error?.message ?? "Gagal memuat master data",
      });
    } else {
      const nextMenus = (menuRes.data as MenuDenganResep[]) ?? [];
      setMenus(nextMenus);
      setBahanList((bahanRes.data as Bahan[]) ?? []);
      setResepMenu((prev) =>
        prev ? nextMenus.find((m) => m.id === prev.id) ?? null : null
      );
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  // --- CRUD Bahan ---
  const openBahanModal = (b?: Bahan) => {
    setEditingBahan(b ?? null);
    setBNama(b?.nama ?? "");
    setBKategori(b?.kategori ?? "Kopi & Bubuk");
    setBSatuan(b?.satuan ?? "gram");
    setBMin(String(b?.batas_minimum ?? 0));
    setBStokAwal("0");
    setBAktif(b?.aktif ?? true);
    setBahanModalOpen(true);
  };

  const handleSaveBahan = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pengguna) return;
    setSavingBahan(true);
    const supabase = getSupabaseClient();

    if (editingBahan) {
      // Hanya update kolom non-stok (stok dilindungi REVOKE UPDATE)
      const { error } = await supabase
        .from("bahan")
        .update({
          nama: bNama.trim(),
          kategori: bKategori,
          satuan: bSatuan,
          batas_minimum: Number(bMin) || 0,
          aktif: bAktif,
        })
        .eq("id", editingBahan.id);

      if (error) {
        setFeedback({ type: "error", text: "Gagal mengubah bahan: " + error.message });
      } else {
        setFeedback({ type: "success", text: `Bahan "${bNama}" berhasil diperbarui.` });
        setBahanModalOpen(false);
        await loadAll();
      }
    } else {
      const { data: inserted, error } = await supabase
        .from("bahan")
        .insert({
          nama: bNama.trim(),
          kategori: bKategori,
          satuan: bSatuan,
          batas_minimum: Number(bMin) || 0,
          aktif: bAktif,
        })
        .select()
        .single();

      if (error || !inserted) {
        setFeedback({
          type: "error",
          text: "Gagal menambah bahan: " + (error?.message ?? "Unknown error"),
        });
      } else {
        const stokAwal = Number(bStokAwal) || 0;
        if (stokAwal > 0) {
          await supabase.from("transaksi_stok").insert({
            bahan_id: inserted.id,
            jenis: "masuk",
            perubahan: stokAwal,
            catatan: "Stok awal saat tambah master bahan",
            dibuat_oleh: pengguna.id,
          });
        }
        setFeedback({ type: "success", text: `Bahan "${bNama}" berhasil ditambahkan.` });
        setBahanModalOpen(false);
        await loadAll();
      }
    }
    setSavingBahan(false);
  };

  // --- CRUD Menu ---
  const openMenuModal = (m?: MenuDenganResep) => {
    setEditingMenu(m ?? null);
    setMNama(m?.nama ?? "");
    setMKategori(m?.kategori ?? "Kopi Kekinian");
    setMHarga(String(m?.harga ?? 0));
    setMAktif(m?.aktif ?? true);
    setMenuModalOpen(true);
  };

  const handleSaveMenu = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingMenu(true);
    const supabase = getSupabaseClient();

    const payload = {
      nama: mNama.trim(),
      kategori: mKategori,
      harga: Number(mHarga) || 0,
      aktif: mAktif,
    };

    const { error } = editingMenu
      ? await supabase.from("menu").update(payload).eq("id", editingMenu.id)
      : await supabase.from("menu").insert(payload);

    if (error) {
      setFeedback({ type: "error", text: "Gagal menyimpan menu: " + error.message });
    } else {
      setFeedback({ type: "success", text: `Menu "${mNama}" berhasil disimpan.` });
      setMenuModalOpen(false);
      await loadAll();
    }
    setSavingMenu(false);
  };

  // --- CRUD Resep ---
  const openResepModal = (m: MenuDenganResep) => {
    setResepMenu(m);
    setRBahanId(bahanList.find((b) => b.aktif)?.id ?? "");
    setRJumlah("");
    setRCatatan("");
  };

  const handleAddResepItem = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resepMenu || !rBahanId) return;
    const jumlahNum = Number(rJumlah);
    if (Number.isNaN(jumlahNum) || jumlahNum <= 0) {
      setFeedback({ type: "error", text: "Jumlah takaran resep harus > 0." });
      return;
    }

    setSavingResep(true);
    const supabase = getSupabaseClient();
    const { error } = await supabase.from("resep").upsert(
      {
        menu_id: resepMenu.id,
        bahan_id: rBahanId,
        jumlah: jumlahNum,
        catatan_takaran: rCatatan.trim() || null,
      },
      { onConflict: "menu_id,bahan_id" }
    );

    if (error) {
      setFeedback({ type: "error", text: "Gagal menyimpan bahan resep: " + error.message });
    } else {
      setRJumlah("");
      setRCatatan("");
      await loadAll();
    }
    setSavingResep(false);
  };

  const handleDeleteResepItem = async (resepItem: Resep) => {
    const supabase = getSupabaseClient();
    const { error } = await supabase.from("resep").delete().eq("id", resepItem.id);
    if (error) {
      setFeedback({ type: "error", text: "Gagal menghapus bahan dari resep: " + error.message });
    } else {
      await loadAll();
    }
  };

  const selectedResepBahan = bahanList.find((b) => b.id === rBahanId);

  return (
    <AppShell title="Master Menu, Resep & Bahan" allowedRoles={["owner"]}>
      {feedback && (
        <div
          className={`mb-4 p-3.5 rounded-2xl border text-sm flex items-start gap-2.5 ${
            feedback.type === "success"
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

      {/* Header & Tabs */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-5">
        <div className="inline-flex bg-white p-1 rounded-xl border border-stone-200 self-start">
          <button
            type="button"
            onClick={() => setTab("menu")}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
              tab === "menu" ? "bg-cafe-800 text-white" : "text-stone-600 hover:text-stone-900"
            }`}
          >
            Menu &amp; Resep ({menus.length})
          </button>
          <button
            type="button"
            onClick={() => setTab("bahan")}
            className={`px-4 py-2 rounded-lg text-xs font-semibold transition-colors ${
              tab === "bahan" ? "bg-cafe-800 text-white" : "text-stone-600 hover:text-stone-900"
            }`}
          >
            Master Bahan ({bahanList.length})
          </button>
        </div>

        <button
          type="button"
          onClick={() => (tab === "menu" ? openMenuModal() : openBahanModal())}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 rounded-xl bg-cafe-700 hover:bg-cafe-800 text-white text-xs font-semibold shadow-sm"
        >
          <Plus className="w-4 h-4" />
          <span>{tab === "menu" ? "Tambah Menu" : "Tambah Bahan Baku"}</span>
        </button>
      </div>

      {loading ? (
        <div className="bg-white rounded-2xl border border-stone-200 p-10 text-center text-stone-500">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-cafe-600" />
          <p className="text-sm">Memuat master data...</p>
        </div>
      ) : tab === "menu" ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {menus.map((m) => (
            <div
              key={m.id}
              className={`bg-white rounded-2xl border p-4 shadow-sm flex flex-col justify-between ${
                !m.aktif ? "opacity-60 border-stone-200" : "border-stone-200"
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <span className="text-[11px] font-medium text-stone-500">{m.kategori}</span>
                    <h3 className="font-bold text-stone-900 text-base">
                      {m.nama}{" "}
                      {!m.aktif && (
                        <span className="text-[10px] font-semibold bg-stone-200 text-stone-700 px-2 py-0.5 rounded-full ml-1">
                          Nonaktif
                        </span>
                      )}
                    </h3>
                  </div>
                  <span className="font-bold text-cafe-800 text-sm">
                    {formatRupiah(Number(m.harga))}
                  </span>
                </div>

                <div className="mt-3">
                  {m.resep.length === 0 ? (
                    <div className="p-2.5 rounded-xl bg-amber-50 border border-amber-200 text-amber-800 text-xs flex items-center gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0" />
                      <span>Belum ada resep. Menu ini dinonaktifkan di layar kasir.</span>
                    </div>
                  ) : (
                    <div className="space-y-1">
                      <p className="text-[11px] font-semibold text-stone-500 uppercase">
                        Komposisi Resep:
                      </p>
                      <ul className="text-xs text-stone-700 space-y-0.5">
                        {m.resep.map((r) => (
                          <li key={r.id} className="flex items-center justify-between">
                            <span>• {r.bahan?.nama ?? "Bahan"}</span>
                            <span className="font-semibold text-stone-900">
                              {formatAngka(Number(r.jumlah))} {r.bahan?.satuan ?? ""}
                              {r.catatan_takaran ? ` (${r.catatan_takaran})` : ""}
                            </span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </div>

              <div className="mt-4 pt-3 border-t border-stone-100 flex gap-2">
                <button
                  type="button"
                  onClick={() => openResepModal(m)}
                  className="flex-1 py-2 rounded-xl bg-cafe-50 hover:bg-cafe-100 text-cafe-800 text-xs font-semibold flex items-center justify-center gap-1.5"
                >
                  <UtensilsCrossed className="w-3.5 h-3.5" />
                  <span>Atur Resep ({m.resep.length})</span>
                </button>
                <button
                  type="button"
                  onClick={() => openMenuModal(m)}
                  className="px-3 py-2 rounded-xl border border-stone-200 hover:bg-stone-50 text-stone-700 text-xs font-semibold flex items-center gap-1"
                >
                  <Edit3 className="w-3.5 h-3.5" />
                  <span>Edit</span>
                </button>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-stone-200 divide-y divide-stone-100 shadow-sm">
          {bahanList.map((b) => (
            <div key={b.id} className="p-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2">
                  <p className="font-semibold text-sm text-stone-900">{b.nama}</p>
                  {!b.aktif && (
                    <span className="text-[10px] font-semibold bg-stone-200 text-stone-700 px-2 py-0.5 rounded-full">
                      Nonaktif
                    </span>
                  )}
                </div>
                <p className="text-xs text-stone-500 mt-0.5">
                  {b.kategori} • Satuan: {b.satuan} • Batas Min:{" "}
                  {formatAngka(Number(b.batas_minimum))} {b.satuan}
                </p>
              </div>
              <div className="flex items-center gap-3 shrink-0">
                <div className="text-right">
                  <p className="text-sm font-bold text-stone-900">
                    {formatAngka(Number(b.stok))} {b.satuan}
                  </p>
                  <p className="text-[10px] text-stone-400">Stok saat ini</p>
                </div>
                <button
                  type="button"
                  onClick={() => openBahanModal(b)}
                  className="p-2 rounded-xl border border-stone-200 hover:bg-stone-50 text-stone-700"
                  title="Edit Bahan"
                >
                  <Edit3 className="w-4 h-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}

      {/* Modal Bahan */}
      {bahanModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-stone-900">
                {editingBahan ? "Edit Master Bahan" : "Tambah Bahan Baku"}
              </h3>
              <button
                type="button"
                onClick={() => setBahanModalOpen(false)}
                className="p-1.5 rounded-full bg-stone-100 text-stone-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveBahan} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Nama Bahan
                </label>
                <input
                  type="text"
                  required
                  value={bNama}
                  onChange={(e) => setBNama(e.target.value)}
                  placeholder="Contoh: Sirup Pandan"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm outline-none focus:border-cafe-600"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Kategori
                  </label>
                  <select
                    value={bKategori}
                    onChange={(e) => setBKategori(e.target.value as KategoriBahan)}
                    className="w-full px-3 py-2.5 rounded-xl border border-stone-300 text-sm bg-white"
                  >
                    {KATEGORI_BAHAN.map((k) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Satuan
                  </label>
                  <select
                    value={bSatuan}
                    onChange={(e) => setBSatuan(e.target.value as SatuanBahan)}
                    className="w-full px-3 py-2.5 rounded-xl border border-stone-300 text-sm bg-white"
                  >
                    {SATUAN_BAHAN.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Batas Minimum ({bSatuan})
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0"
                    required
                    value={bMin}
                    onChange={(e) => setBMin(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm"
                  />
                </div>
                {!editingBahan && (
                  <div>
                    <label className="block text-xs font-semibold text-stone-700 mb-1">
                      Stok Awal ({bSatuan})
                    </label>
                    <input
                      type="number"
                      step="any"
                      min="0"
                      value={bStokAwal}
                      onChange={(e) => setBStokAwal(e.target.value)}
                      className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm"
                    />
                  </div>
                )}
              </div>

              <label className="flex items-center gap-2 text-sm text-stone-700 pt-1">
                <input
                  type="checkbox"
                  checked={bAktif}
                  onChange={(e) => setBAktif(e.target.checked)}
                  className="rounded border-stone-300 text-cafe-700"
                />
                <span>Bahan aktif digunakan</span>
              </label>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setBahanModalOpen(false)}
                  className="flex-1 py-2.5 rounded-xl border border-stone-300 text-stone-700 text-sm font-semibold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingBahan}
                  className="flex-1 py-2.5 rounded-xl bg-cafe-700 text-white text-sm font-semibold flex items-center justify-center gap-2"
                >
                  {savingBahan && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Simpan</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Menu */}
      {menuModalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-stone-900">
                {editingMenu ? "Edit Menu" : "Tambah Menu Baru"}
              </h3>
              <button
                type="button"
                onClick={() => setMenuModalOpen(false)}
                className="p-1.5 rounded-full bg-stone-100 text-stone-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSaveMenu} className="space-y-3.5">
              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Nama Menu
                </label>
                <input
                  type="text"
                  required
                  value={mNama}
                  onChange={(e) => setMNama(e.target.value)}
                  placeholder="Contoh: Es Kopi Susu Klepon"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Kategori
                  </label>
                  <select
                    value={mKategori}
                    onChange={(e) => setMKategori(e.target.value as KategoriMenu)}
                    className="w-full px-3 py-2.5 rounded-xl border border-stone-300 text-sm bg-white"
                  >
                    {KATEGORI_MENU.map((k) => (
                      <option key={k} value={k}>
                        {k}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Harga (Rp)
                  </label>
                  <input
                    type="number"
                    min="0"
                    required
                    value={mHarga}
                    onChange={(e) => setMHarga(e.target.value)}
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm"
                  />
                </div>
              </div>

              <label className="flex items-center gap-2 text-sm text-stone-700 pt-1">
                <input
                  type="checkbox"
                  checked={mAktif}
                  onChange={(e) => setMAktif(e.target.checked)}
                  className="rounded border-stone-300 text-cafe-700"
                />
                <span>Tampilkan menu di Kasir (Aktif)</span>
              </label>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setMenuModalOpen(false)}
                  className="flex-1 py-2.5 rounded-xl border border-stone-300 text-stone-700 text-sm font-semibold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={savingMenu}
                  className="flex-1 py-2.5 rounded-xl bg-cafe-700 text-white text-sm font-semibold flex items-center justify-center gap-2"
                >
                  {savingMenu && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Simpan</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Atur Resep */}
      {resepMenu && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full sm:max-w-lg bg-white rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 max-h-[90vh] overflow-y-auto shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-lg font-bold text-stone-900">Resep: {resepMenu.nama}</h3>
                <p className="text-xs text-stone-500">
                  Setiap penjualan 1 porsi akan memotong seluruh bahan di bawah ini.
                </p>
              </div>
              <button
                type="button"
                onClick={() => setResepMenu(null)}
                className="p-1.5 rounded-full bg-stone-100 text-stone-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Daftar bahan saat ini */}
            <div className="mb-5">
              {resepMenu.resep.length === 0 ? (
                <div className="p-3 rounded-xl bg-amber-50 border border-amber-200 text-xs text-amber-800">
                  Belum ada bahan pada resep ini. Tambahkan minimal 1 bahan di bawah.
                </div>
              ) : (
                <div className="border border-stone-200 rounded-2xl divide-y divide-stone-100">
                  {resepMenu.resep.map((r) => (
                    <div key={r.id} className="p-3 flex items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-semibold text-stone-900">
                          {r.bahan?.nama ?? "Bahan"}
                        </p>
                        <p className="text-xs text-stone-500">
                          Takaran: {formatAngka(Number(r.jumlah))} {r.bahan?.satuan ?? ""}
                          {r.catatan_takaran ? ` (${r.catatan_takaran})` : ""}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleDeleteResepItem(r)}
                        className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-50"
                        title="Hapus bahan dari resep"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            {/* Form Tambah / Update Bahan Resep */}
            <form
              onSubmit={handleAddResepItem}
              className="p-4 rounded-2xl bg-stone-50 border border-stone-200 space-y-3"
            >
              <p className="text-xs font-bold text-stone-800 uppercase">
                Tambah / Perbarui Komposisi Bahan
              </p>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Pilih Bahan
                </label>
                <select
                  value={rBahanId}
                  onChange={(e) => setRBahanId(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm bg-white"
                >
                  {bahanList
                    .filter((b) => b.aktif)
                    .map((b) => (
                      <option key={b.id} value={b.id}>
                        {b.nama} ({b.satuan})
                      </option>
                    ))}
                </select>
              </div>

              {selectedResepBahan?.kategori === "Sirup & Saus" && (
                <p className="text-[11px] text-amber-800 bg-amber-50 border border-amber-200 rounded-lg px-2.5 py-1.5">
                  Info Sirup: 1 pump = 10 ml, 1.5 pump = 15 ml (1 botol = 750 ml).
                </p>
              )}

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Jumlah ({selectedResepBahan?.satuan ?? ""})
                  </label>
                  <input
                    type="number"
                    step="any"
                    min="0.01"
                    required
                    value={rJumlah}
                    onChange={(e) => setRJumlah(e.target.value)}
                    placeholder="Contoh: 15"
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm bg-white"
                  />
                </div>
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Catatan Takaran
                  </label>
                  <input
                    type="text"
                    value={rCatatan}
                    onChange={(e) => setRCatatan(e.target.value)}
                    placeholder="Contoh: 1.5 pump"
                    className="w-full px-3 py-2 rounded-xl border border-stone-300 text-sm bg-white"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={savingResep}
                className="w-full py-2.5 rounded-xl bg-cafe-700 hover:bg-cafe-800 text-white text-xs font-semibold flex items-center justify-center gap-2"
              >
                {savingResep ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Plus className="w-4 h-4" />
                )}
                <span>Simpan ke Resep</span>
              </button>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
