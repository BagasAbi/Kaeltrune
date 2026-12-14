import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const TELEGRAM_BOT_TOKEN = Deno.env.get("TELEGRAM_BOT_TOKEN") ?? "";
const CRON_SECRET = Deno.env.get("CRON_SECRET") ?? "";

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function formatNum(val: number | string): string {
  return new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 }).format(Number(val));
}

Deno.serve(async (req) => {
  if (req.method !== "POST") {
    return new Response("Method Not Allowed", { status: 405 });
  }

  const authHeader = req.headers.get("Authorization") ?? "";
  if (!CRON_SECRET || authHeader !== `Bearer ${CRON_SECRET}`) {
    return new Response("Unauthorized", { status: 401 });
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  // Ambil antrean notifikasi yang belum terkirim
  const { data: pendingRows, error: fetchErr } = await supabase
    .from("notifikasi")
    .select("id, bahan_id, pesan, dibuat_pada, bahan(nama, kategori, satuan, stok, batas_minimum)")
    .is("terkirim_pada", null)
    .order("dibuat_pada", { ascending: true });

  if (fetchErr) {
    return new Response(JSON.stringify({ ok: false, error: fetchErr.message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }

  const rows = pendingRows ?? [];
  if (rows.length === 0) {
    return new Response(JSON.stringify({ ok: true, sent: 0, message: "Tidak ada antrean" }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }

  // Gabungkan / deduplikasi berdasarkan bahan_id agar tidak spam ganda
  const uniqueByBahan = new Map<
    string,
    {
      nama: string;
      kategori: string;
      satuan: string;
      stok: number;
      batas_minimum: number;
      fallbackPesan: string;
    }
  >();

  for (const row of rows) {
    if (uniqueByBahan.has(row.bahan_id)) continue;
    const bObj = Array.isArray(row.bahan) ? row.bahan[0] : row.bahan;
    uniqueByBahan.set(row.bahan_id, {
      nama: bObj?.nama ?? "Bahan",
      kategori: bObj?.kategori ?? "-",
      satuan: bObj?.satuan ?? "",
      stok: Number(bObj?.stok ?? 0),
      batas_minimum: Number(bObj?.batas_minimum ?? 0),
      fallbackPesan: row.pesan,
    });
  }

  // Ambil semua user dengan peran 'owner' yang aktif dan memiliki telegram_chat_id
  const { data: owners, error: ownerErr } = await supabase
    .from("pengguna")
    .select("id, nama, telegram_chat_id")
    .eq("peran", "owner")
    .eq("aktif", true)
    .not("telegram_chat_id", "is", null);

  if (ownerErr) {
    return new Response(JSON.stringify({ ok: false, error: ownerErr.message }), {
      status: 500,
      headers: { "Content-Type": "application/json" },
    });
  }

  const ownerList = owners ?? [];
  if (ownerList.length === 0) {
    return new Response(
      JSON.stringify({
        ok: false,
        error: "Tidak ada Owner aktif dengan telegram_chat_id terdaftar",
      }),
      { status: 200, headers: { "Content-Type": "application/json" } }
    );
  }

  const alertLines = Array.from(uniqueByBahan.values()).map(
    (b) =>
      `• <b>${escapeHtml(b.nama)}</b> (${escapeHtml(b.kategori)})\n` +
      `  Sisa: <b>${formatNum(b.stok)} ${escapeHtml(b.satuan)}</b> | Batas Min: ${formatNum(
        b.batas_minimum
      )} ${escapeHtml(b.satuan)}`
  );

  const messageText =
    `🚨 <b>PERINGATAN STOK MENIPIS (${uniqueByBahan.size} bahan)</b>\n\n` +
    `${alertLines.join("\n")}\n\n` +
    `Segera lakukan restock dan catat di menu Stok Masuk.`;

  let deliveredCount = 0;
  for (const owner of ownerList) {
    const res = await fetch(
      `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/sendMessage`,
      {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          chat_id: owner.telegram_chat_id,
          text: messageText,
          parse_mode: "HTML",
        }),
      }
    );
    if (res.ok) {
      deliveredCount++;
    } else {
      console.error("Gagal kirim notifikasi ke owner:", owner.id, await res.text());
    }
  }

  if (deliveredCount > 0) {
    const allIds = rows.map((r) => r.id);
    const { error: updErr } = await supabase
      .from("notifikasi")
      .update({ terkirim_pada: new Date().toISOString() })
      .in("id", allIds);

    if (updErr) {
      return new Response(JSON.stringify({ ok: false, error: updErr.message }), {
        status: 500,
        headers: { "Content-Type": "application/json" },
      });
    }
  }

  return new Response(
    JSON.stringify({
      ok: true,
      unique_materials: uniqueByBahan.size,
      notifications_marked_sent: deliveredCount > 0 ? rows.length : 0,
      owners_notified: deliveredCount,
    }),
    { status: 200, headers: { "Content-Type": "application/json" } }
  );
});
