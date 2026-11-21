
import { NextResponse } from "next/server";
import { createHash } from "crypto";
import { createAdminClient } from "@/lib/supabase/admin";


type TelegramUpdate = {
  message?: {
    text?: string;
    chat?: {
      id: number;
    };
    from?: {
      id: number;
      username?: string;
    };
  };
};

async function sendTelegramMessage(
  chatId: number,
  message: string,
) {
  const botToken = process.env.TELEGRAM_BOT_TOKEN;

  if (!botToken) {
    throw new Error("TELEGRAM_BOT_TOKEN belum dikonfigurasi.");
  }

  const response = await fetch(
    `https://api.telegram.org/bot${botToken}/sendMessage`,
    {
      method: "POST",
      headers: {
        "Content-Type": "application/json",
      },
      body: JSON.stringify({
        chat_id: chatId,
        text: message,
      }),
      cache: "no-store",
    },
  );

  if (!response.ok) {
    const result = await response.text();
    console.error("Telegram sendMessage error:", result);
  }
}

export async function POST(request: Request) {
  try {
    // 1. Validasi secret webhook Telegram
    const webhookSecret = process.env.TELEGRAM_WEBHOOK_SECRET;
    const receivedSecret = request.headers.get(
      "x-telegram-bot-api-secret-token",
    );

    if (
      !webhookSecret ||
      receivedSecret !== webhookSecret
    ) {
      return NextResponse.json(
        { error: "Unauthorized." },
        { status: 401 },
      );
    }

    const botToken = process.env.TELEGRAM_BOT_TOKEN;

    if (!botToken) {
      return NextResponse.json(
        { error: "Telegram bot belum dikonfigurasi." },
        { status: 500 },
      );
    }

    const update = (await request.json()) as TelegramUpdate;
    const message = update.message;

    if (!message?.text || !message.chat?.id || !message.from?.id) {
      return NextResponse.json({ ok: true });
    }

    const chatId = message.chat.id;
    const telegramUserId = message.from.id;
    const telegramUsername = message.from.username ?? null;

    const text = message.text.trim();
    const match = text.match(/^\/start(?:@\w+)?\s+([a-f0-9]{48})$/i);

    if (!match) {
      if (/^\/start(?:@\w+)?$/i.test(text)) {
        await sendTelegramMessage(
          chatId,
          "Halo! Untuk menghubungkan akun, buka ACM ContentFlow, pilih Hubungkan Telegram, lalu gunakan tautan yang diberikan.",
        );
      }

      return NextResponse.json({ ok: true });
    }

    // 2. Hash token dari Telegram
    const token = match[1];

    const tokenHash = createHash("sha256")
      .update(token)
      .digest("hex");

    const adminClient = createAdminClient();

    // 3. Cari token yang masih berlaku dan belum digunakan
    const { data: linkToken, error: tokenError } =
      await adminClient
        .from("telegram_link_tokens")
        .select("id, workspace_id, user_id, expires_at, used_at")
        .eq("token_hash", tokenHash)
        .is("used_at", null)
        .gt("expires_at", new Date().toISOString())
        .maybeSingle();

    if (tokenError) {
      console.error("Telegram token lookup error:", tokenError);

      return NextResponse.json(
        { error: "Gagal memverifikasi kode." },
        { status: 500 },
      );
    }

    if (!linkToken) {
      await sendTelegramMessage(
        chatId,
        "Kode penghubung tidak valid atau sudah kedaluwarsa. Silakan buat kode baru melalui ACM ContentFlow.",
      );

      return NextResponse.json({ ok: true });
    }

    // 4. Tandai token sebagai terpakai secara atomik
    const { data: consumedToken, error: consumeError } =
      await adminClient
        .from("telegram_link_tokens")
        .update({
          used_at: new Date().toISOString(),
        })
        .eq("id", linkToken.id)
        .is("used_at", null)
        .gt("expires_at", new Date().toISOString())
        .select("id")
        .maybeSingle();

    if (consumeError) {
      console.error("Telegram token consume error:", consumeError);

      return NextResponse.json(
        { error: "Gagal menggunakan kode penghubung." },
        { status: 500 },
      );
    }

    if (!consumedToken) {
      await sendTelegramMessage(
        chatId,
        "Kode penghubung sudah digunakan atau kedaluwarsa. Silakan buat kode baru.",
      );

      return NextResponse.json({ ok: true });
    }

    // 5. Simpan koneksi akun Telegram
    const { error: connectionError } = await adminClient
      .from("telegram_connections")
      .upsert(
        {
          workspace_id: linkToken.workspace_id,
          user_id: linkToken.user_id,
          telegram_user_id: telegramUserId,
          telegram_chat_id: chatId,
          telegram_username: telegramUsername,
          connected_at: new Date().toISOString(),
        },
        {
          onConflict: "workspace_id,user_id",
        },
      );

    if (connectionError) {
      console.error(
        "Telegram connection save error:",
        connectionError,
      );

      await sendTelegramMessage(
        chatId,
        "Kode berhasil diverifikasi, tetapi koneksi belum dapat disimpan. Silakan buat kode penghubung baru dan coba lagi.",
      );

      return NextResponse.json(
        { error: "Gagal menyimpan koneksi Telegram." },
        { status: 500 },
      );
    }

    // 6. Kirim konfirmasi ke pengguna
    await sendTelegramMessage(
      chatId,
      "Berhasil! Akun Telegram kamu sudah terhubung dengan ACM ContentFlow. Kamu akan menerima pengingat jadwal publikasi melalui bot ini.",
    );

    return NextResponse.json({
      ok: true,
      message: "Telegram account connected successfully.",
    });
  } catch (error) {
    console.error("Telegram webhook error:", error);

    return NextResponse.json(
      { error: "Terjadi kesalahan pada server." },
      { status: 500 },
    );
  }
}
