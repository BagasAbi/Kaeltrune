"use client";

import React, { useCallback, useEffect, useState } from "react";
import QRCode from "qrcode";
import {
  AlertTriangle,
  Bot,
  CheckCircle2,
  Download,
  Edit3,
  Info,
  Loader2,
  Plus,
  Printer,
  QrCode,
  X,
} from "lucide-react";
import { AppShell } from "@/components/AppShell";
import { LABEL_PERAN } from "@/lib/constants";
import { getSupabaseClient } from "@/lib/supabase";
import type { Pengguna, Peran } from "@/types/database";

export default function PenggunaPage() {
  const [users, setUsers] = useState<Pengguna[]>([]);
  const [loading, setLoading] = useState(true);
  const [feedback, setFeedback] = useState<{ type: "success" | "error"; text: string } | null>(
    null
  );

  // Modal State
  const [modalOpen, setModalOpen] = useState(false);
  const [editing, setEditing] = useState<Pengguna | null>(null);
  const [authId, setAuthId] = useState("");
  const [nama, setNama] = useState("");
  const [peran, setPeran] = useState<Peran>("kasir");
  const [telegramId, setTelegramId] = useState("");
  const [aktif, setAktif] = useState(true);
  const [saving, setSaving] = useState(false);

  // QR Code Meja Generator State
  const [jumlahMeja, setJumlahMeja] = useState(15);
  const [baseUrl, setBaseUrl] = useState("");
  const [qrList, setQrList] = useState<{ nomor: string; url: string; dataUrl: string }[]>([]);
  const [generatingQr, setGeneratingQr] = useState(false);

  useEffect(() => {
    if (typeof window !== "undefined") {
      setBaseUrl(window.location.origin);
    }
  }, []);

  const handleGenerateQr = async () => {
    const count = Math.max(1, Math.min(100, Number(jumlahMeja) || 1));
    const cleanBase = (baseUrl || window.location.origin).replace(/\/+$/, "");
    setGeneratingQr(true);
    try {
      const results: { nomor: string; url: string; dataUrl: string }[] = [];
      for (let i = 1; i <= count; i++) {
        const nomor = String(i).padStart(2, "0");
        const url = `${cleanBase}/order?meja=${nomor}`;
        const dataUrl = await QRCode.toDataURL(url, {
          width: 320,
          margin: 2,
          color: { dark: "#1c1917", light: "#ffffff" },
        });
        results.push({ nomor, url, dataUrl });
      }
      setQrList(results);
    } finally {
      setGeneratingQr(false);
    }
  };

  const loadUsers = useCallback(async () => {
    setLoading(true);
    const supabase = getSupabaseClient();
    const { data, error } = await supabase
      .from("pengguna")
      .select("*")
      .order("peran", { ascending: true })
      .order("nama", { ascending: true });

    if (error) {
      setFeedback({ type: "error", text: "Gagal memuat daftar pengguna: " + error.message });
    } else {
      setUsers((data as Pengguna[]) ?? []);
    }
    setLoading(false);
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const openModal = (p?: Pengguna) => {
    setEditing(p ?? null);
    setAuthId(p?.id ?? "");
    setNama(p?.nama ?? "");
    setPeran(p?.peran ?? "kasir");
    setTelegramId(p?.telegram_chat_id ? String(p.telegram_chat_id) : "");
    setAktif(p?.aktif ?? true);
    setModalOpen(true);
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    const supabase = getSupabaseClient();

    const parsedChatId = telegramId.trim() ? Number(telegramId.trim()) : null;
    if (telegramId.trim() && Number.isNaN(parsedChatId)) {
      setFeedback({ type: "error", text: "Telegram Chat ID harus berupa angka." });
      setSaving(false);
      return;
    }

    if (editing) {
      const { error } = await supabase
        .from("pengguna")
        .update({
          nama: nama.trim(),
          peran,
          telegram_chat_id: parsedChatId,
          aktif,
        })
        .eq("id", editing.id);

      if (error) {
        setFeedback({ type: "error", text: "Gagal memperbarui pengguna: " + error.message });
      } else {
        setFeedback({ type: "success", text: `Profil "${nama}" berhasil diperbarui.` });
        setModalOpen(false);
        await loadUsers();
      }
    } else {
      const { error } = await supabase.from("pengguna").insert({
        id: authId.trim(),
        nama: nama.trim(),
        peran,
        telegram_chat_id: parsedChatId,
        aktif,
      });

      if (error) {
        setFeedback({ type: "error", text: "Gagal mendaftarkan pengguna: " + error.message });
      } else {
        setFeedback({ type: "success", text: `Pengguna "${nama}" berhasil didaftarkan.` });
        setModalOpen(false);
        await loadUsers();
      }
    }

    setSaving(false);
  };

  return (
    <AppShell title="Manajemen Pengguna & Bot" allowedRoles={["owner"]}>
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

      <div className="mb-5 p-4 rounded-2xl bg-sky-50 border border-sky-200 text-sky-900 text-xs flex items-start gap-2.5">
        <Info className="w-4 h-4 text-sky-600 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <p className="font-bold">Cara Menambah Akun &amp; Menghubungkan Bot Telegram:</p>
          <p>
            1. Buat akun email/password di <strong>Supabase Dashboard → Authentication → Users</strong>,
            lalu salin <strong>User UID</strong> untuk didaftarkan di tombol{" "}
            <strong>Daftarkan Pengguna</strong>.
          </p>
          <p>
            2. Untuk akses Bot Telegram (Owner / Manager), minta pengguna mengirim{" "}
            <code className="bg-sky-100 px-1 rounded">/start</code> ke bot; bot akan membalas ID
            Telegram-nya untuk dimasukkan ke kolom <strong>Telegram Chat ID</strong>.
          </p>
        </div>
      </div>

      <div className="flex justify-end mb-4">
        <button
          type="button"
          onClick={() => openModal()}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-cafe-700 hover:bg-cafe-800 text-white text-xs font-semibold shadow-sm"
        >
          <Plus className="w-4 h-4" />
          <span>Daftarkan Pengguna</span>
        </button>
      </div>

      {loading ? (
        <div className="bg-white rounded-2xl border border-stone-200 p-10 text-center text-stone-500">
          <Loader2 className="w-6 h-6 animate-spin mx-auto mb-2 text-cafe-600" />
          <p className="text-sm">Memuat daftar pengguna...</p>
        </div>
      ) : (
        <div className="bg-white rounded-2xl border border-stone-200 divide-y divide-stone-100 shadow-sm">
          {users.map((u) => (
            <div key={u.id} className="p-4 flex items-center justify-between gap-3">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <p className="font-bold text-sm text-stone-900">{u.nama}</p>
                  <span
                    className={`text-[11px] font-semibold px-2 py-0.5 rounded-full ${
                      u.peran === "owner"
                        ? "bg-cafe-100 text-cafe-800"
                        : u.peran === "manager"
                        ? "bg-amber-100 text-amber-800"
                        : "bg-stone-100 text-stone-700"
                    }`}
                  >
                    {LABEL_PERAN[u.peran]}
                  </span>
                  {!u.aktif && (
                    <span className="text-[10px] font-semibold bg-rose-100 text-rose-700 px-2 py-0.5 rounded-full">
                      Nonaktif
                    </span>
                  )}
                </div>
                <div className="flex items-center gap-3 mt-1 text-xs text-stone-500 flex-wrap">
                  <span className="inline-flex items-center gap-1">
                    <Bot className="w-3.5 h-3.5 text-stone-400" />
                    Telegram ID:{" "}
                    <strong className="text-stone-700">
                      {u.telegram_chat_id ?? "Belum terdaftar"}
                    </strong>
                  </span>
                </div>
              </div>

              <button
                type="button"
                onClick={() => openModal(u)}
                className="px-3 py-2 rounded-xl border border-stone-200 hover:bg-stone-50 text-stone-700 text-xs font-semibold flex items-center gap-1.5 shrink-0"
              >
                <Edit3 className="w-3.5 h-3.5" />
                <span>Edit</span>
              </button>
            </div>
          ))}
        </div>
      )}

      {/* Generator QR Code Meja */}
      <div className="mt-8 rounded-2xl border border-stone-200 bg-white p-5 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-amber-100 text-amber-700">
              <QrCode className="h-5 w-5" />
            </div>
            <div>
              <h2 className="text-base font-bold text-stone-900">Generator QR Code Meja</h2>
              <p className="text-xs text-stone-500">
                Buat QR Code untuk pemesanan mandiri pelanggan di setiap meja
              </p>
            </div>
          </div>

          {qrList.length > 0 && (
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 rounded-xl border border-stone-200 bg-stone-50 px-3.5 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-100"
            >
              <Printer className="h-4 w-4" />
              <span>Cetak Semua QR</span>
            </button>
          )}
        </div>

        <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div>
            <label className="mb-1 block text-xs font-medium text-stone-600">
              Jumlah Meja (1–100)
            </label>
            <input
              type="number"
              min={1}
              max={100}
              value={jumlahMeja}
              onChange={(e) => setJumlahMeja(Number(e.target.value))}
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2 text-sm"
            />
          </div>
          <div className="sm:col-span-2">
            <label className="mb-1 block text-xs font-medium text-stone-600">
              Domain Aplikasi (Vercel / Lokal)
            </label>
            <div className="flex gap-2">
              <input
                type="url"
                value={baseUrl}
                onChange={(e) => setBaseUrl(e.target.value)}
                placeholder="https://cafe-ops.vercel.app"
                className="flex-1 rounded-xl border border-stone-300 px-3.5 py-2 text-sm"
              />
              <button
                type="button"
                disabled={generatingQr}
                onClick={handleGenerateQr}
                className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-cafe-700 px-4 py-2 text-sm font-semibold text-white hover:bg-cafe-800 disabled:opacity-50"
              >
                {generatingQr && <Loader2 className="h-4 w-4 animate-spin" />}
                <span>Buat QR</span>
              </button>
            </div>
          </div>
        </div>

        {qrList.length > 0 && (
          <div className="mt-5 grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-5">
            {qrList.map((qr) => (
              <div
                key={qr.nomor}
                className="flex flex-col items-center rounded-2xl border border-stone-200 bg-stone-50 p-3 text-center"
              >
                <span className="text-xs font-bold text-stone-900">Meja {qr.nomor}</span>
                <img
                  src={qr.dataUrl}
                  alt={`QR Meja ${qr.nomor}`}
                  className="mt-2 h-32 w-32 rounded-lg bg-white p-1"
                />
                <a
                  href={qr.dataUrl}
                  download={`qr-meja-${qr.nomor}.png`}
                  className="mt-2 inline-flex items-center gap-1 text-xs font-semibold text-amber-700 hover:underline print:hidden"
                >
                  <Download className="h-3.5 w-3.5" />
                  <span>Unduh PNG</span>
                </a>
              </div>
            ))}
          </div>
        )}
      </div>

      {modalOpen && (
        <div className="fixed inset-0 z-50 bg-black/50 flex items-end sm:items-center justify-center p-0 sm:p-4">
          <div className="w-full sm:max-w-md bg-white rounded-t-3xl sm:rounded-3xl p-5 sm:p-6 shadow-xl">
            <div className="flex items-center justify-between mb-4">
              <h3 className="text-lg font-bold text-stone-900">
                {editing ? "Edit Profil Pengguna" : "Daftarkan Profil Pengguna"}
              </h3>
              <button
                type="button"
                onClick={() => setModalOpen(false)}
                className="p-1.5 rounded-full bg-stone-100 text-stone-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSave} className="space-y-3.5">
              {!editing && (
                <div>
                  <label className="block text-xs font-semibold text-stone-700 mb-1">
                    Auth User UUID (dari Supabase Auth)
                  </label>
                  <input
                    type="text"
                    required
                    value={authId}
                    onChange={(e) => setAuthId(e.target.value)}
                    placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                    className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-xs font-mono"
                  />
                </div>
              )}

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Nama Lengkap
                </label>
                <input
                  type="text"
                  required
                  value={nama}
                  onChange={(e) => setNama(e.target.value)}
                  placeholder="Contoh: Budi (Kasir Shift Pagi)"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm"
                />
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">Peran</label>
                <select
                  value={peran}
                  onChange={(e) => setPeran(e.target.value as Peran)}
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm bg-white"
                >
                  <option value="owner">Owner</option>
                  <option value="manager">Manager</option>
                  <option value="kasir">Kasir</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold text-stone-700 mb-1">
                  Telegram Chat ID (Opsional, khusus Owner/Manager)
                </label>
                <input
                  type="text"
                  inputMode="numeric"
                  value={telegramId}
                  onChange={(e) => setTelegramId(e.target.value)}
                  placeholder="Contoh: 123456789"
                  className="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 text-sm"
                />
              </div>

              <label className="flex items-center gap-2 text-sm text-stone-700 pt-1">
                <input
                  type="checkbox"
                  checked={aktif}
                  onChange={(e) => setAktif(e.target.checked)}
                  className="rounded border-stone-300 text-cafe-700"
                />
                <span>Akun Aktif</span>
              </label>

              <div className="flex gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setModalOpen(false)}
                  className="flex-1 py-2.5 rounded-xl border border-stone-300 text-stone-700 text-sm font-semibold"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="flex-1 py-2.5 rounded-xl bg-cafe-700 text-white text-sm font-semibold flex items-center justify-center gap-2"
                >
                  {saving && <Loader2 className="w-4 h-4 animate-spin" />}
                  <span>Simpan</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </AppShell>
  );
}
