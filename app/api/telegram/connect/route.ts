
import { NextResponse } from "next/server";
import { createHash, randomBytes } from "crypto";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";


export async function POST(request: Request) {
  try {
    // 1. Verifikasi sesi pengguna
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

    // 2. Ambil workspace yang dipilih
    const body = await request.json();
    const workspaceId = String(body.workspaceId || "").trim();

    if (!workspaceId) {
      return NextResponse.json(
        { error: "Workspace ID wajib diisi." },
        { status: 400 },
      );
    }

    // 3. Pastikan pengguna merupakan anggota workspace
    const { data: membership, error: membershipError } = await supabase
      .from("workspace_members")
      .select("user_id")
      .eq("workspace_id", workspaceId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (membershipError) {
      console.error("Workspace membership error:", membershipError);

      return NextResponse.json(
        { error: "Gagal memverifikasi workspace." },
        { status: 500 },
      );
    }

    if (!membership) {
      return NextResponse.json(
        { error: "Kamu bukan anggota workspace ini." },
        { status: 403 },
      );
    }

    // 4. Pastikan konfigurasi bot tersedia
    const botUsername = process.env.TELEGRAM_BOT_USERNAME;

    if (!botUsername) {
      return NextResponse.json(
        { error: "Username Telegram Bot belum dikonfigurasi." },
        { status: 500 },
      );
    }

    // 5. Buat kode penghubung acak
    const token = randomBytes(24).toString("hex");

    const tokenHash = createHash("sha256")
      .update(token)
      .digest("hex");

    const expiresAt = new Date(
      Date.now() + 10 * 60 * 1000,
    ).toISOString();

    const adminClient = createAdminClient();

    // 6. Hapus token lama yang belum digunakan
    const { error: deleteError } = await adminClient
      .from("telegram_link_tokens")
      .delete()
      .eq("user_id", user.id)
      .eq("workspace_id", workspaceId)
      .is("used_at", null);

    if (deleteError) {
      console.error("Delete old Telegram token error:", deleteError);

      return NextResponse.json(
        { error: "Gagal memperbarui kode penghubung." },
        { status: 500 },
      );
    }

    // 7. Simpan hash token
    const { error: insertError } = await adminClient
      .from("telegram_link_tokens")
      .insert({
        workspace_id: workspaceId,
        user_id: user.id,
        token_hash: tokenHash,
        expires_at: expiresAt,
      });

    if (insertError) {
      console.error("Insert Telegram token error:", insertError);

      return NextResponse.json(
        { error: "Gagal membuat kode penghubung Telegram." },
        { status: 500 },
      );
    }

    // 8. Buat tautan untuk membuka bot
    const startUrl =
      `https://t.me/${botUsername}?start=${token}`;

    return NextResponse.json({
      message: "Kode penghubung berhasil dibuat.",
      startUrl,
      expiresAt,
    });
  } catch (error) {
    console.error("Telegram connect error:", error);

    return NextResponse.json(
      { error: "Terjadi kesalahan pada server." },
      { status: 500 },
    );
  }
}
