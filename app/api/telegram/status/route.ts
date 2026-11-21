
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

async function verifyWorkspaceAccess(
  workspaceId: string,
  userId: string,
) {
  const supabase = await createClient();

  const { data: membership, error } = await supabase
    .from("workspace_members")
    .select("user_id")
    .eq("workspace_id", workspaceId)
    .eq("user_id", userId)
    .maybeSingle();

  if (error) {
    console.error("Workspace membership error:", error);
    return { allowed: false, error: true };
  }

  return {
    allowed: Boolean(membership),
    error: false,
  };
}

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
        { status: 401 },
      );
    }

    const { searchParams } = new URL(request.url);
    const workspaceId = searchParams.get("workspaceId")?.trim();

    if (!workspaceId) {
      return NextResponse.json(
        { error: "Workspace ID wajib diisi." },
        { status: 400 },
      );
    }

    const access = await verifyWorkspaceAccess(workspaceId, user.id);

    if (access.error) {
      return NextResponse.json(
        { error: "Gagal memverifikasi workspace." },
        { status: 500 },
      );
    }

    if (!access.allowed) {
      return NextResponse.json(
        { error: "Kamu bukan anggota workspace ini." },
        { status: 403 },
      );
    }

    const adminClient = createAdminClient();

    const { data: connection, error } = await adminClient
      .from("telegram_connections")
      .select("id, telegram_username, connected_at")
      .eq("workspace_id", workspaceId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (error) {
      console.error("Telegram connection query error:", error);

      return NextResponse.json(
        { error: "Gagal mengambil status Telegram." },
        { status: 500 },
      );
    }

    return NextResponse.json({
      connected: Boolean(connection),
      connection: connection ?? null,
    });
  } catch (error) {
    console.error("Telegram status GET error:", error);

    return NextResponse.json(
      { error: "Terjadi kesalahan pada server." },
      { status: 500 },
    );
  }
}

export async function DELETE(request: Request) {
  try {
    const supabase = await createClient();

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Sesi pengguna tidak ditemukan." },
        { status: 401 },
      );
    }

    const body = await request.json();
    const workspaceId = String(body.workspaceId || "").trim();

    if (!workspaceId) {
      return NextResponse.json(
        { error: "Workspace ID wajib diisi." },
        { status: 400 },
      );
    }

    const access = await verifyWorkspaceAccess(workspaceId, user.id);

    if (access.error) {
      return NextResponse.json(
        { error: "Gagal memverifikasi workspace." },
        { status: 500 },
      );
    }

    if (!access.allowed) {
      return NextResponse.json(
        { error: "Kamu bukan anggota workspace ini." },
        { status: 403 },
      );
    }

    const adminClient = createAdminClient();

    const { error: deleteConnectionError } = await adminClient
      .from("telegram_connections")
      .delete()
      .eq("workspace_id", workspaceId)
      .eq("user_id", user.id);

    if (deleteConnectionError) {
      console.error(
        "Telegram connection delete error:",
        deleteConnectionError,
      );

      return NextResponse.json(
        { error: "Gagal memutuskan koneksi Telegram." },
        { status: 500 },
      );
    }

    // Hapus juga token penghubung yang belum digunakan.
    const { error: deleteTokenError } = await adminClient
      .from("telegram_link_tokens")
      .delete()
      .eq("workspace_id", workspaceId)
      .eq("user_id", user.id)
      .is("used_at", null);

    if (deleteTokenError) {
      console.error(
        "Telegram token cleanup error:",
        deleteTokenError,
      );
    }

    return NextResponse.json({
      message: "Koneksi Telegram berhasil diputuskan.",
    });
  } catch (error) {
    console.error("Telegram status DELETE error:", error);

    return NextResponse.json(
      { error: "Terjadi kesalahan pada server." },
      { status: 500 },
    );
  }
}
