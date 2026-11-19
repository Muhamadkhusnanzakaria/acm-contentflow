
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";


export async function GET(request: Request) {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Sesi pengguna tidak ditemukan." },
        { status: 401 }
      );
    }

    const { searchParams } = new URL(request.url);
    const workspaceId = searchParams.get("workspaceId");
    const page = Math.max(1, Number(searchParams.get("page")) || 1);
    const limit = 20;
    const filter = searchParams.get("filter") || "all";

    if (!workspaceId) {
      return NextResponse.json(
        { error: "Workspace ID wajib diisi." },
        { status: 400 }
      );
    }

    if (!["all", "unread", "read"].includes(filter)) {
      return NextResponse.json(
        { error: "Filter tidak valid." },
        { status: 400 }
      );
    }

    const from = (page - 1) * limit;
    const to = from + limit - 1;

    let query = supabase
      .from("notifications")
      .select(
        "id, workspace_id, actor_id, content_id, type, title, message, link, read_at, created_at",
        { count: "exact" }
      )
      .eq("workspace_id", workspaceId)
      .eq("recipient_id", user.id)
      .order("created_at", { ascending: false });

    if (filter === "unread") {
      query = query.is("read_at", null);
    } else if (filter === "read") {
      query = query.not("read_at", "is", null);
    }

    const { data, error, count } = await query.range(from, to);

    if (error) {
      console.error("Fetch notifications error:", error);

      return NextResponse.json(
        { error: "Gagal mengambil notifikasi." },
        { status: 500 }
      );
    }

    const { count: unreadCount, error: unreadError } = await supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .eq("workspace_id", workspaceId)
      .eq("recipient_id", user.id)
      .is("read_at", null);

    if (unreadError) {
      return NextResponse.json(
        { error: "Gagal menghitung notifikasi belum dibaca." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      notifications: data ?? [],
      unreadCount: unreadCount ?? 0,
      total: count ?? 0,
      page,
      limit,
      totalPages: Math.ceil((count ?? 0) / limit),
    });
  } catch (error) {
    console.error("Notifications GET error:", error);

    return NextResponse.json(
      { error: "Terjadi kesalahan pada server." },
      { status: 500 }
    );
  }
}


export async function PATCH(request: Request) {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Sesi pengguna tidak ditemukan." },
        { status: 401 }
      );
    }

    const body = await request.json();
    const workspaceId = String(body.workspaceId || "").trim();
    const notificationId = body.notificationId
      ? String(body.notificationId).trim()
      : null;
    const markAll = body.markAll === true;

    if (!workspaceId || (!notificationId && !markAll)) {
      return NextResponse.json(
        { error: "Data notifikasi tidak valid." },
        { status: 400 }
      );
    }

    let query = supabase
      .from("notifications")
      .update({ read_at: new Date().toISOString() })
      .eq("workspace_id", workspaceId)
      .eq("recipient_id", user.id)
      .is("read_at", null);

    if (!markAll) {
      query = query.eq("id", notificationId!);
    }

    const { error } = await query;

    if (error) {
      console.error("Update notification error:", error);

      return NextResponse.json(
        { error: "Gagal memperbarui status notifikasi." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      message: markAll
        ? "Semua notifikasi sudah dibaca."
        : "Notifikasi sudah dibaca.",
    });
  } catch (error) {
    console.error("Notifications PATCH error:", error);

    return NextResponse.json(
      { error: "Terjadi kesalahan pada server." },
      { status: 500 }
    );
  }
}
