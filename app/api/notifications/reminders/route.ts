
import { NextResponse } from "next/server";
import { createAdminClient } from "@/lib/supabase/admin";

export async function POST(request: Request) {
  try {
    // 1. Proteksi endpoint menggunakan secret
    const secret = process.env.CRON_SECRET;

    if (!secret || request.headers.get("authorization") !== `Bearer ${secret}`) {
      return NextResponse.json(
        { error: "Unauthorized." },
        { status: 401 },
      );
    }

    const adminClient = createAdminClient();

    // 2. Ambil jadwal dalam 60 menit ke depan
    const now = new Date();
    const oneHourLater = new Date(now.getTime() + 60 * 60 * 1000);

    const { data: schedules, error: scheduleError } = await adminClient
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
      .eq("status", "scheduled")
      .gte("scheduled_at", now.toISOString())
      .lte("scheduled_at", oneHourLater.toISOString());

    if (scheduleError) {
      console.error("Schedule query error:", scheduleError);

      return NextResponse.json(
        { error: "Gagal mengambil jadwal publikasi." },
        { status: 500 },
      );
    }

    let created = 0;

    // 3. Proses setiap jadwal
    for (const schedule of schedules ?? []) {
      const content = schedule.contents as unknown as {
        id: string;
        title: string;
        workspace_id: string;
      };

      if (!content?.workspace_id) continue;

      // 4. Ambil seluruh anggota workspace
      const { data: members, error: memberError } = await adminClient
        .from("workspace_members")
        .select("user_id")
        .eq("workspace_id", content.workspace_id);

      if (memberError) {
        console.error("Workspace members query error:", memberError);
        continue;
      }

      const notificationRows = (members ?? []).map((member) => ({
        workspace_id: content.workspace_id,
        recipient_id: member.user_id,
        actor_id: null,
        content_id: content.id,
        type: "schedule_reminder" as const,
        title: "Pengingat Jadwal Publikasi",
        message: `Konten "${content.title}" dijadwalkan untuk dipublikasikan di ${schedule.platform} dalam waktu 60 menit.`,
        link: "/calendar",
        dedupe_key: `schedule:${schedule.id}:${member.user_id}`,
      }));

      if (notificationRows.length === 0) continue;

      // 5. Periksa notifikasi yang sudah pernah dibuat
      const keys = notificationRows.map((row) => row.dedupe_key);

      const { data: existing, error: existingError } = await adminClient
        .from("notifications")
        .select("dedupe_key")
        .in("dedupe_key", keys);

      if (existingError) {
        console.error("Existing notification query error:", existingError);
        continue;
      }

      const existingKeys = new Set(
        (existing ?? []).map((item) => item.dedupe_key),
      );

      const newRows = notificationRows.filter(
        (row) => !existingKeys.has(row.dedupe_key),
      );

      if (newRows.length === 0) continue;

      // 6. Simpan notifikasi baru
      const { error: insertError } = await adminClient
        .from("notifications")
        .insert(newRows);

      if (insertError) {
        console.error("Schedule reminder insert error:", insertError);
        continue;
      }

      created += newRows.length;
    }

    return NextResponse.json({
      message: "Pemeriksaan jadwal selesai.",
      schedulesFound: schedules?.length ?? 0,
      notificationsCreated: created,
    });
  } catch (error) {
    console.error("Schedule reminder error:", error);

    return NextResponse.json(
      { error: "Terjadi kesalahan pada server." },
      { status: 500 },
    );
  }
}
