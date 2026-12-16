"use client";

import React from "react";
import { MessageCircle, Printer, X } from "lucide-react";
import { formatRupiah } from "@/lib/format";

export interface StrukItem {
  nama: string;
  jumlah: number;
  harga: number;
}

export interface StrukData {
  kode_struk: string;
  tanggal_wib: string;
  nama_kasir: string;
  nomor_meja?: string | null;
  nama_pemesan?: string | null;
  no_telepon?: string | null;
  items: StrukItem[];
  total_bayar: number;
}

export function generateKodeStruk(date = new Date()): string {
  const wib = new Date(
    date.toLocaleString("en-US", { timeZone: "Asia/Jakarta" })
  );
  const yyyy = wib.getFullYear();
  const mm = String(wib.getMonth() + 1).padStart(2, "0");
  const dd = String(wib.getDate()).padStart(2, "0");
  const hh = String(wib.getHours()).padStart(2, "0");
  const min = String(wib.getMinutes()).padStart(2, "0");
  const rand = Math.random().toString(36).substring(2, 6).toUpperCase();
  return `INV-${yyyy}${mm}${dd}-${hh}${min}-${rand}`;
}

export function formatTanggalWib(date = new Date()): string {
  return (
    new Intl.DateTimeFormat("id-ID", {
      timeZone: "Asia/Jakarta",
      day: "2-digit",
      month: "2-digit",
      year: "numeric",
      hour: "2-digit",
      minute: "2-digit",
    }).format(date) + " WIB"
  );
}

function buildWaReceiptUrl(struk: StrukData): string {
  const digits = (struk.no_telepon ?? "").replace(/\D/g, "");
  const normalized = digits.startsWith("0") ? `62${digits.slice(1)}` : digits;
  const lines = [
    `*STRUK PEMBAYARAN - CafeOps*`,
    `No: ${struk.kode_struk}`,
    `Waktu: ${struk.tanggal_wib}`,
    `Kasir: ${struk.nama_kasir}`,
    ...(struk.nomor_meja ? [`Meja: ${struk.nomor_meja}`] : []),
    ...(struk.nama_pemesan ? [`Pelanggan: ${struk.nama_pemesan}`] : []),
    `--------------------------------`,
    ...struk.items.map(
      (i) => `${i.nama} x${i.jumlah} = ${formatRupiah(i.harga * i.jumlah)}`
    ),
    `--------------------------------`,
    `*Total Bayar: ${formatRupiah(struk.total_bayar)}*`,
    `Terima kasih atas kunjungan Anda!`,
  ];
  return `https://wa.me/${normalized}?text=${encodeURIComponent(lines.join("\n"))}`;
}

export function StrukThermalModal({
  struk,
  onClose,
}: {
  struk: StrukData;
  onClose: () => void;
}) {
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4">
      <div className="w-full max-w-sm rounded-3xl bg-white p-5 shadow-xl">
        <div className="mb-3 flex items-center justify-between">
          <h3 className="text-base font-bold text-stone-900">Preview Struk 58mm</h3>
          <button
            type="button"
            onClick={onClose}
            className="rounded-full p-1.5 text-stone-500 hover:bg-stone-100"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Thermal 58mm Receipt Area */}
        <div className="flex justify-center rounded-2xl border border-stone-200 bg-stone-50 p-4">
          <div
            id="thermal-receipt-print"
            className="w-[58mm] bg-white p-3 font-mono text-[11px] leading-snug text-black shadow-sm"
          >
            <div className="text-center">
              <p className="text-xs font-bold uppercase">CafeOps</p>
              <p className="text-[10px]">Jl. Kopi No. 1, Jakarta</p>
            </div>

            <div className="my-2 border-t border-dashed border-black" />

            <div className="space-y-0.5 text-[10px]">
              <p>No: {struk.kode_struk}</p>
              <p>Tgl: {struk.tanggal_wib}</p>
              <p>Kasir: {struk.nama_kasir}</p>
              {struk.nomor_meja && <p>Meja: {struk.nomor_meja}</p>}
              {struk.nama_pemesan && <p>Pelanggan: {struk.nama_pemesan}</p>}
            </div>

            <div className="my-2 border-t border-dashed border-black" />

            <div className="space-y-1.5">
              {struk.items.map((item, idx) => (
                <div key={idx}>
                  <p className="font-semibold">{item.nama}</p>
                  <div className="flex justify-between text-[10px]">
                    <span>
                      {item.jumlah} x {formatRupiah(item.harga)}
                    </span>
                    <span>{formatRupiah(item.harga * item.jumlah)}</span>
                  </div>
                </div>
              ))}
            </div>

            <div className="my-2 border-t border-dashed border-black" />

            <div className="flex justify-between text-xs font-bold">
              <span>TOTAL</span>
              <span>{formatRupiah(struk.total_bayar)}</span>
            </div>

            <div className="my-2 border-t border-dashed border-black" />

            <p className="text-center text-[10px]">
              Terima kasih atas kunjungan Anda!
            </p>
          </div>
        </div>

        {/* Action Buttons */}
        <div className="mt-4 flex flex-col gap-2">
          <button
            type="button"
            onClick={() => window.print()}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-cafe-700 px-4 py-2.5 text-sm font-semibold text-white hover:bg-cafe-800"
          >
            <Printer className="h-4 w-4" />
            <span>Cetak Struk</span>
          </button>

          {struk.no_telepon && (
            <a
              href={buildWaReceiptUrl(struk)}
              target="_blank"
              rel="noopener noreferrer"
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-emerald-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-emerald-700"
            >
              <MessageCircle className="h-4 w-4" />
              <span>Kirim Struk ke WhatsApp</span>
            </a>
          )}
        </div>
      </div>
    </div>
  );
}
