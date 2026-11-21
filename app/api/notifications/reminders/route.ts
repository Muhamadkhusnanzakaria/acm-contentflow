
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

type ScheduleContent = {
  id: string;
  title: string;
  workspace_id: string;
};

type TelegramConnection = {
  user_id: string;
  telegram_chat_id: number;
  telegram_username: string | null;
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
        disable_web_page_preview: true,
      }),
      cache: "no-store",
    },
  );

  const result = await response.json();

  if (!response.ok || !result.ok) {
    throw new Error(
      result.description || "Telegram gagal mengirim pesan.",
    );
  }

  return result;
}

export async function POST(request: Request) {
  try {
    // 1. Validasi secret Cron
    const secret = process.env.CRON_SECRET;

    if (
      !secret ||
      request.headers.get("authorization") !== `Bearer ${secret}`
    ) {
      return NextResponse.json(
        { error: "Unauthorized." },
        { status: 401 },
      );
    }

    const adminClient = createAdminClient();

    // 2. Ambil jadwal 60 menit ke depan
    const now = new Date();
    const oneHourLater = new Date(
      now.getTime() + 60 * 60 * 1000,
    );

    const { data: schedules, error: scheduleError } =
      await adminClient
        .from("content_platforms")
        .select(`
          id,
          platform,
          scheduled_at,
          content_id,
          contents!inner (
            id,
            title,
            workspace_id
          )
        `)
        .in("status", ["pending", "scheduled"])
        .not("scheduled_at", "is", null)
        .gte("scheduled_at", now.toISOString())
        .lte("scheduled_at", oneHourLater.toISOString());

    if (scheduleError) {
      console.error("Schedule query error:", scheduleError);

      return NextResponse.json(
        { error: "Gagal mengambil jadwal publikasi." },
        { status: 500 },
      );
    }

    let internalCreated = 0;
    let telegramSent = 0;
    let telegramFailed = 0;
    let telegramSkipped = 0;

    // 3. Proses setiap jadwal
    for (const schedule of schedules ?? []) {
      const content = schedule.contents as unknown as ScheduleContent;

      if (!content?.workspace_id || !schedule.scheduled_at) {
        continue;
      }

      const scheduledAt = new Date(schedule.scheduled_at).toISOString();

      // 4. Ambil anggota workspace
      const { data: members, error: memberError } =
        await adminClient
          .from("workspace_members")
          .select("user_id")
          .eq("workspace_id", content.workspace_id);

      if (memberError) {
        console.error("Workspace members error:", memberError);
        continue;
      }

      const memberIds = [
        ...new Set((members ?? []).map((member) => member.user_id)),
      ];

      if (memberIds.length === 0) continue;

      // 5. Buat notifikasi internal ACM
      const notificationRows = memberIds.map((userId) => ({
        workspace_id: content.workspace_id,
        recipient_id: userId,
        actor_id: null,
        content_id: content.id,
        type: "schedule_reminder" as const,
        title: "Pengingat Jadwal Publikasi",
        message: `Konten "${content.title}" dijadwalkan untuk dipublikasikan di ${schedule.platform} dalam waktu 60 menit.`,
        link: "/calendar",
        dedupe_key: `schedule:${schedule.id}:${scheduledAt}:${userId}`,
      }));

      const notificationKeys = notificationRows.map(
        (row) => row.dedupe_key,
      );

      const { data: existingNotifications, error: notificationError } =
        await adminClient
          .from("notifications")
          .select("dedupe_key")
          .in("dedupe_key", notificationKeys);

      if (notificationError) {
        console.error("Notification lookup error:", notificationError);
      } else {
        const existingKeys = new Set(
          (existingNotifications ?? []).map(
            (item) => item.dedupe_key,
          ),
        );

        const newNotifications = notificationRows.filter(
          (row) => !existingKeys.has(row.dedupe_key),
        );

        if (newNotifications.length > 0) {
          const { error: insertNotificationError } =
            await adminClient
              .from("notifications")
              .insert(newNotifications);

          if (insertNotificationError) {
            console.error(
              "Notification insert error:",
              insertNotificationError,
            );
          } else {
            internalCreated += newNotifications.length;
          }
        }
      }

      // 6. Ambil koneksi Telegram anggota workspace
      const { data: connections, error: connectionError } =
        await adminClient
          .from("telegram_connections")
          .select("user_id, telegram_chat_id, telegram_username")
          .eq("workspace_id", content.workspace_id)
          .in("user_id", memberIds);

      if (connectionError) {
        console.error("Telegram connections error:", connectionError);
        continue;
      }

      const telegramConnections =
        (connections ?? []) as TelegramConnection[];

      // 7. Kirim pesan ke setiap anggota yang terhubung
      for (const connection of telegramConnections) {
        const { data: existingDelivery, error: deliveryLookupError } =
          await adminClient
            .from("telegram_reminder_deliveries")
            .select("id, status, attempts")
            .eq("schedule_id", schedule.id)
            .eq("scheduled_at", scheduledAt)
            .eq("user_id", connection.user_id)
            .maybeSingle();

        if (deliveryLookupError) {
          console.error("Delivery lookup error:", deliveryLookupError);
          telegramFailed++;
          continue;
        }

        // Pengingat yang sudah berhasil tidak dikirim ulang
        if (existingDelivery?.status === "sent") {
          telegramSkipped++;
          continue;
        }

        const currentAttempts = existingDelivery?.attempts ?? 0;

        // Siapkan catatan pengiriman
        let deliveryId = existingDelivery?.id;

        if (existingDelivery) {
          const { error: updateError } = await adminClient
            .from("telegram_reminder_deliveries")
            .update({
              status: "pending",
              attempts: currentAttempts + 1,
              last_error: null,
              updated_at: new Date().toISOString(),
            })
            .eq("id", existingDelivery.id);

          if (updateError) {
            console.error("Delivery update error:", updateError);
            telegramFailed++;
            continue;
          }
        } else {
          const { data: newDelivery, error: insertDeliveryError } =
            await adminClient
              .from("telegram_reminder_deliveries")
              .insert({
                workspace_id: content.workspace_id,
                schedule_id: schedule.id,
                user_id: connection.user_id,
                scheduled_at: scheduledAt,
                status: "pending",
                attempts: 1,
              })
              .select("id")
              .single();

          if (insertDeliveryError || !newDelivery) {
            console.error(
              "Delivery insert error:",
              insertDeliveryError,
            );
            telegramFailed++;
            continue;
          }

          deliveryId = newDelivery.id;
        }

        const reminderMessage = [
          "🔔 PENGINGAT PUBLIKASI ACM CONTENTFLOW",
          "",
          `Konten: ${content.title}`,
          `Platform: ${schedule.platform}`,
          `Jadwal: ${new Date(scheduledAt).toLocaleString("id-ID", {
            dateStyle: "full",
            timeStyle: "short",
            timeZone: "Asia/Jakarta",
          })}`,
          "",
          "Konten dijadwalkan untuk dipublikasikan dalam waktu 60 menit.",
          "",
          "Silakan periksa kembali kesiapan konten di ACM ContentFlow.",
        ].join("\n");

        try {
          await sendTelegramMessage(
            connection.telegram_chat_id,
            reminderMessage,
          );

          const { error: successUpdateError } = await adminClient
            .from("telegram_reminder_deliveries")
            .update({
              status: "sent",
              sent_at: new Date().toISOString(),
              last_error: null,
              updated_at: new Date().toISOString(),
            })
            .eq("id", deliveryId);

          if (successUpdateError) {
            console.error(
              "Delivery success update error:",
              successUpdateError,
            );
            telegramFailed++;
          } else {
            telegramSent++;
          }
        } catch (sendError) {
          const errorMessage =
            sendError instanceof Error
              ? sendError.message
              : "Telegram send failed.";

          await adminClient
            .from("telegram_reminder_deliveries")
            .update({
              status: "failed",
              last_error: errorMessage.slice(0, 1000),
              updated_at: new Date().toISOString(),
            })
            .eq("id", deliveryId);

          console.error("Telegram delivery failed:", errorMessage);
          telegramFailed++;
        }
      }
    }

    return NextResponse.json({
      message: "Pemeriksaan jadwal selesai.",
      schedulesFound: schedules?.length ?? 0,
      internalNotificationsCreated: internalCreated,
      telegramMessagesSent: telegramSent,
      telegramMessagesFailed: telegramFailed,
      telegramMessagesSkipped: telegramSkipped,
    });
  } catch (error) {
    console.error("Schedule reminder error:", error);

    return NextResponse.json(
      { error: "Terjadi kesalahan pada server." },
      { status: 500 },
    );
  }
}
