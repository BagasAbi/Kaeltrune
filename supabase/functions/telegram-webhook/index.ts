import { createClient } from "npm:@supabase/supabase-js@2";

const SUPABASE_URL = Deno.env.get("SUPABASE_URL") ?? "";
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get("SUPABASE_SERVICE_ROLE_KEY") ?? "";
const TELEGRAM_BOT_TOKEN = Deno.env.get("TELEGRAM_BOT_TOKEN") ?? "";
const TELEGRAM_WEBHOOK_SECRET = Deno.env.get("TELEGRAM_WEBHOOK_SECRET") ?? "";
const GEMINI_API_KEY = Deno.env.get("GEMINI_API_KEY") ?? "";

const KATEGORI_BAHAN = [
  "Kopi & Bubuk",
  "Sirup & Saus",
  "Susu & Cairan",
  "Roti & Pastry",
  "Bahan Makanan",
  "Kemasan",
] as const;

interface TelegramUser {
  id: number;
  first_name?: string;
}

interface TelegramMessage {
  message_id: number;
  chat: { id: number };
  from?: TelegramUser;
  text?: string;
}

interface TelegramCallbackQuery {
  id: string;
  from: TelegramUser;
  message?: TelegramMessage;
  data?: string;
}

interface TelegramUpdate {
  update_id: number;
  message?: TelegramMessage;
  callback_query?: TelegramCallbackQuery;
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;");
}

function formatNum(val: number | string): string {
  const num = Number(val);
  return new Intl.NumberFormat("id-ID", { maximumFractionDigits: 2 }).format(num);
}

function getJakartaStartOfDayIso(): string {
  const now = new Date();
  const jakartaOffsetMs = 7 * 60 * 60 * 1000;
  const jakartaNow = new Date(now.getTime() + jakartaOffsetMs);
  const startUtcMs =
    Date.UTC(
      jakartaNow.getUTCFullYear(),
      jakartaNow.getUTCMonth(),
      jakartaNow.getUTCDate(),
      0,
      0,
      0,
      0
    ) - jakartaOffsetMs;
  return new Date(startUtcMs).toISOString();
}

async function telegramCall(method: string, body: Record<string, unknown>) {
  const res = await fetch(
    `https://api.telegram.org/bot${TELEGRAM_BOT_TOKEN}/${method}`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body),
    }
  );
  if (!res.ok) {
    const errText = await res.text();
    console.error(`Telegram ${method} error:`, res.status, errText);
  }
  return res;
}

async function sendMessage(
  chatId: number,
  htmlText: string,
  replyMarkup?: Record<string, unknown>
) {
  // Telegram limit 4096 karakter per pesan
  const maxLen = 3900;
  if (htmlText.length <= maxLen) {
    await telegramCall("sendMessage", {
      chat_id: chatId,
      text: htmlText,
      parse_mode: "HTML",
      ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
    });
    return;
  }

  const lines = htmlText.split("\n");
  let chunk = "";
  for (let i = 0; i < lines.length; i++) {
    const candidate = chunk ? `${chunk}\n${lines[i]}` : lines[i];
    if (candidate.length > maxLen && chunk) {
      await telegramCall("sendMessage", {
        chat_id: chatId,
        text: chunk,
        parse_mode: "HTML",
      });
      chunk = lines[i];
    } else {
      chunk = candidate;
    }
  }
  if (chunk) {
    await telegramCall("sendMessage", {
      chat_id: chatId,
      text: chunk,
      parse_mode: "HTML",
      ...(replyMarkup ? { reply_markup: replyMarkup } : {}),
    });
  }
}

function getMainMenuKeyboard() {
  const rows: Array<Array<{ text: string; callback_data: string }>> = [
    [{ text: "⚠️ Cek Stok Menipis", callback_data: "stok_menipis" }],
    [{ text: "📦 Cek Semua Stok", callback_data: "semua_stok" }],
    [{ text: "🔍 Cek Per Kategori", callback_data: "pilih_kategori" }],
    [{ text: "📊 Ringkasan Hari Ini", callback_data: "ringkasan_hari_ini" }],
  ];

  if (GEMINI_API_KEY) {
    rows.push([{ text: "🤖 Analisis AI", callback_data: "analisis_ai" }]);
  }

  return { inline_keyboard: rows };
}

function getBackToMenuKeyboard() {
  return {
    inline_keyboard: [[{ text: "⬅️ Kembali ke Menu Utama", callback_data: "menu_utama" }]],
  };
}

Deno.serve(async (req) => {
  if (req.method !== "POST") {
    return new Response("Method Not Allowed", { status: 405 });
  }

  if (TELEGRAM_WEBHOOK_SECRET) {
    const headerSecret = req.headers.get("X-Telegram-Bot-Api-Secret-Token") ?? "";
    if (headerSecret !== TELEGRAM_WEBHOOK_SECRET) {
      return new Response("Unauthorized", { status: 401 });
    }
  }

  let update: TelegramUpdate;
  try {
    update = await req.json();
  } catch {
    return new Response("Bad Request", { status: 400 });
  }

  const supabase = createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY);

  // Idempotency guard untuk mencegah duplicate webhook retry dari Telegram
  if (typeof update.update_id === "number") {
    const { error: dupError } = await supabase
      .from("pesan_diproses")
      .insert({ update_id: update.update_id });

    if (dupError) {
      if (dupError.code === "23505") {
        return new Response(JSON.stringify({ ok: true, duplicate: true }), {
          status: 200,
          headers: { "Content-Type": "application/json" },
        });
      }
      console.error("pesan_diproses insert error:", dupError);
    }
  }

  const callback = update.callback_query;
  const message = update.message;
  const chatId = callback?.message?.chat.id ?? message?.chat.id;

  if (!chatId) {
    return new Response(JSON.stringify({ ok: true }), { status: 200 });
  }

  if (callback) {
    await telegramCall("answerCallbackQuery", { callback_query_id: callback.id });
  }

  // Validasi akses berdasarkan telegram_chat_id di tabel pengguna
  const { data: userRow, error: userErr } = await supabase
    .from("pengguna")
    .select("id, nama, peran, aktif")
    .eq("telegram_chat_id", chatId)
    .maybeSingle();

  if (userErr) {
    console.error("Error checking pengguna:", userErr);
  }

  const authorized =
    userRow &&
    userRow.aktif === true &&
    (userRow.peran === "owner" || userRow.peran === "manager");

  if (!authorized) {
    await sendMessage(
      chatId,
      `Akses ditolak. Berikan ID Telegram Anda ke Owner: <code>${chatId}</code>`
    );
    return new Response(JSON.stringify({ ok: true, authorized: false }), {
      status: 200,
      headers: { "Content-Type": "application/json" },
    });
  }

  const text = message?.text?.trim() ?? "";
  const action = callback?.data ?? "";

  try {
    if (text.startsWith("/start") || text.startsWith("/menu") || action === "menu_utama") {
      await sendMessage(
        chatId,
        `☕ <b>CafeOps Monitor</b>\nHalo, <b>${escapeHtml(
          userRow.nama
        )}</b> (${escapeHtml(userRow.peran)}).\nSilakan pilih menu pemantauan di bawah:`,
        getMainMenuKeyboard()
      );
    } else if (action === "stok_menipis") {
      const { data: bahanRows } = await supabase
        .from("bahan")
        .select("nama, kategori, satuan, stok, batas_minimum")
        .eq("aktif", true)
        .order("kategori")
        .order("nama");

      const lowItems = (bahanRows ?? []).filter(
        (b) => Number(b.stok) <= Number(b.batas_minimum)
      );

      if (lowItems.length === 0) {
        await sendMessage(
          chatId,
          "✅ <b>Semua stok bahan baku aman!</b>\nTidak ada bahan yang menyentuh batas minimum.",
          getBackToMenuKeyboard()
        );
      } else {
        const lines = lowItems.map(
          (b) =>
            `• <b>${escapeHtml(b.nama)}</b> (${escapeHtml(b.kategori)})\n  Sisa: <b>${formatNum(
              b.stok
            )} ${escapeHtml(b.satuan)}</b> (Min: ${formatNum(b.batas_minimum)} ${escapeHtml(
              b.satuan
            )})`
        );
        await sendMessage(
          chatId,
          `⚠️ <b>Daftar Stok Menipis (${lowItems.length} item)</b>\n\n${lines.join("\n")}`,
          getBackToMenuKeyboard()
        );
      }
    } else if (action === "semua_stok") {
      const { data: bahanRows } = await supabase
        .from("bahan")
        .select("nama, kategori, satuan, stok, batas_minimum")
        .eq("aktif", true)
        .order("kategori")
        .order("nama");

      const rows = bahanRows ?? [];
      if (rows.length === 0) {
        await sendMessage(
          chatId,
          "📦 Belum ada data bahan aktif.",
          getBackToMenuKeyboard()
        );
      } else {
        const grouped = new Map<string, typeof rows>();
        for (const r of rows) {
          const list = grouped.get(r.kategori) ?? [];
          list.push(r);
          grouped.set(r.kategori, list);
        }

        const sections: string[] = ["📦 <b>Daftar Semua Stok Aktif</b>"];
        for (const [kat, items] of grouped.entries()) {
          const itemLines = items.map((b) => {
            const warn = Number(b.stok) <= Number(b.batas_minimum) ? "⚠️" : "✅";
            return `${warn} ${escapeHtml(b.nama)}: <b>${formatNum(b.stok)} ${escapeHtml(
              b.satuan
            )}</b>`;
          });
          sections.push(`\n<b>[${escapeHtml(kat)}]</b>\n${itemLines.join("\n")}`);
        }

        await sendMessage(chatId, sections.join("\n"), getBackToMenuKeyboard());
      }
    } else if (action === "pilih_kategori") {
      const katButtons = KATEGORI_BAHAN.map((kat) => [
        { text: `📁 ${kat}`, callback_data: `kat:${kat}` },
      ]);
      katButtons.push([{ text: "⬅️ Kembali ke Menu Utama", callback_data: "menu_utama" }]);

      await sendMessage(
        chatId,
        "🔍 <b>Pilih Kategori Bahan Baku</b>\nMenampilkan sisa stok &amp; total pemakaian 7 hari terakhir:",
        { inline_keyboard: katButtons }
      );
    } else if (action.startsWith("kat:")) {
      const kategori = action.slice(4);
      const sevenDaysAgoIso = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();

      const { data: bahanKat } = await supabase
        .from("bahan")
        .select("id, nama, satuan, stok, batas_minimum")
        .eq("aktif", true)
        .eq("kategori", kategori)
        .order("nama");

      const items = bahanKat ?? [];
      if (items.length === 0) {
        await sendMessage(
          chatId,
          `📁 Kategori <b>${escapeHtml(kategori)}</b> belum memiliki bahan aktif.`,
          {
            inline_keyboard: [
              [{ text: "🔍 Pilih Kategori Lain", callback_data: "pilih_kategori" }],
              [{ text: "⬅️ Menu Utama", callback_data: "menu_utama" }],
            ],
          }
        );
      } else {
        const ids = items.map((i) => i.id);
        const { data: usageRows } = await supabase
          .from("transaksi_stok")
          .select("bahan_id, perubahan")
          .in("bahan_id", ids)
          .eq("jenis", "penjualan")
          .gte("dibuat_pada", sevenDaysAgoIso);

        const usageMap = new Map<string, number>();
        for (const u of usageRows ?? []) {
          usageMap.set(u.bahan_id, (usageMap.get(u.bahan_id) ?? 0) + Math.abs(Number(u.perubahan)));
        }

        const lines = items.map((b) => {
          const warn = Number(b.stok) <= Number(b.batas_minimum) ? "⚠️" : "✅";
          const used7d = usageMap.get(b.id) ?? 0;
          return (
            `${warn} <b>${escapeHtml(b.nama)}</b>\n` +
            `   Sisa: <b>${formatNum(b.stok)} ${escapeHtml(b.satuan)}</b> | Pakai 7h: ${formatNum(
              used7d
            )} ${escapeHtml(b.satuan)}`
          );
        });

        await sendMessage(
          chatId,
          `📁 <b>Kategori: ${escapeHtml(kategori)}</b>\n\n${lines.join("\n")}`,
          {
            inline_keyboard: [
              [{ text: "🔍 Pilih Kategori Lain", callback_data: "pilih_kategori" }],
              [{ text: "⬅️ Menu Utama", callback_data: "menu_utama" }],
            ],
          }
        );
      }
    } else if (action === "ringkasan_hari_ini") {
      const todayStartIso = getJakartaStartOfDayIso();

      const [{ data: salesToday }, { data: usageToday }] = await Promise.all([
        supabase
          .from("penjualan")
          .select("jumlah")
          .gte("dibuat_pada", todayStartIso),
        supabase
          .from("transaksi_stok")
          .select("bahan_id, perubahan, bahan(nama, satuan)")
          .eq("jenis", "penjualan")
          .gte("dibuat_pada", todayStartIso),
      ]);

      const totalPorsi = (salesToday ?? []).reduce((s, r) => s + Number(r.jumlah), 0);

      const usageMap = new Map<string, { nama: string; satuan: string; total: number }>();
      for (const row of usageToday ?? []) {
        const bObj = Array.isArray(row.bahan) ? row.bahan[0] : row.bahan;
        const prev = usageMap.get(row.bahan_id) ?? {
          nama: bObj?.nama ?? "Bahan",
          satuan: bObj?.satuan ?? "",
          total: 0,
        };
        prev.total += Math.abs(Number(row.perubahan));
        usageMap.set(row.bahan_id, prev);
      }

      const top5 = Array.from(usageMap.values())
        .sort((a, b) => b.total - a.total)
        .slice(0, 5);

      const top5Text =
        top5.length === 0
          ? "Belum ada pemakaian bahan dari penjualan hari ini."
          : top5
              .map(
                (item, idx) =>
                  `${idx + 1}. <b>${escapeHtml(item.nama)}</b>: ${formatNum(
                    item.total
                  )} ${escapeHtml(item.satuan)}`
              )
              .join("\n");

      await sendMessage(
        chatId,
        `📊 <b>Ringkasan Operasional Hari Ini (WIB)</b>\n\n` +
          `🧾 Total porsi terjual: <b>${totalPorsi} porsi</b>\n\n` +
          `🔥 <b>Top 5 Bahan Terpakai Hari Ini:</b>\n${top5Text}`,
        getBackToMenuKeyboard()
      );
    } else if (action === "analisis_ai") {
      if (!GEMINI_API_KEY) {
        await sendMessage(
          chatId,
          "🤖 Fitur Analisis AI belum diaktifkan (GEMINI_API_KEY belum disetel).",
          getBackToMenuKeyboard()
        );
      } else {
        const sevenDaysAgoIso = new Date(Date.now() - 7 * 24 * 60 * 60 * 1000).toISOString();
        const [{ data: bahanRows }, { data: trxRows }] = await Promise.all([
          supabase
            .from("bahan")
            .select("id, nama, kategori, satuan, stok, batas_minimum")
            .eq("aktif", true),
          supabase
            .from("transaksi_stok")
            .select("bahan_id, perubahan")
            .eq("jenis", "penjualan")
            .gte("dibuat_pada", sevenDaysAgoIso),
        ]);

        const usageMap = new Map<string, number>();
        for (const r of trxRows ?? []) {
          usageMap.set(r.bahan_id, (usageMap.get(r.bahan_id) ?? 0) + Math.abs(Number(r.perubahan)));
        }

        const summaryData = (bahanRows ?? []).map((b) => ({
          nama: b.nama,
          kategori: b.kategori,
          stok_saat_ini: Number(b.stok),
          batas_minimum: Number(b.batas_minimum),
          satuan: b.satuan,
          pemakaian_7_hari: usageMap.get(b.id) ?? 0,
        }));

        const prompt =
          "Kamu adalah asisten operasional kafe. Berdasarkan data stok dan pemakaian penjualan 7 hari terakhir berikut (JSON), berikan saran restock singkat, prioritas belanja paling mendesak, dan estimasi berapa hari lagi stok aman bertahan. Gunakan bahasa Indonesia yang ringkas dan poin-poin rapi.\n\nData:\n" +
          JSON.stringify(summaryData);

        const geminiRes = await fetch(
          `https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key=${GEMINI_API_KEY}`,
          {
            method: "POST",
            headers: { "Content-Type": "application/json" },
            body: JSON.stringify({
              contents: [{ parts: [{ text: prompt }] }],
            }),
          }
        );

        if (!geminiRes.ok) {
          await sendMessage(
            chatId,
            "⚠️ Gagal menghubungi layanan Gemini AI saat ini.",
            getBackToMenuKeyboard()
          );
        } else {
          const geminiJson = await geminiRes.json();
          const aiText =
            geminiJson?.candidates?.[0]?.content?.parts?.[0]?.text ??
            "Tidak ada hasil analisis.";
          await sendMessage(
            chatId,
            `🤖 <b>Analisis &amp; Saran Restock AI (7 Hari)</b>\n\n${escapeHtml(aiText)}`,
            getBackToMenuKeyboard()
          );
        }
      }
    } else if (message) {
      // Bot 100% berbasis tombol interaktif, arahkan user menggunakan /menu
      await sendMessage(
        chatId,
        "Gunakan tombol menu interaktif di bawah ini:",
        getMainMenuKeyboard()
      );
    }
  } catch (err) {
    console.error("Handler error:", err);
    await sendMessage(
      chatId,
      "⚠️ Terjadi kesalahan internal saat memproses permintaan.",
      getBackToMenuKeyboard()
    );
  }

  return new Response(JSON.stringify({ ok: true }), {
    status: 200,
    headers: { "Content-Type": "application/json" },
  });
});
