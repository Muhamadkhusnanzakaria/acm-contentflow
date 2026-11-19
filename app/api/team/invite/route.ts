import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

const allowedRoles = ["admin", "editor", "creator", "reviewer"] as const;

type MemberRole = (typeof allowedRoles)[number];

export async function POST(request: Request) {
  try {
    const supabase = await createClient();

    // 1. Periksa sesi pengguna
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      return NextResponse.json(
        { error: "Kamu harus login terlebih dahulu." },
        { status: 401 },
      );
    }

    // 2. Ambil data undangan
    const body = await request.json();
    const email = String(body.email || "")
      .trim()
      .toLowerCase();
    const workspaceId = String(body.workspaceId || "").trim();
    const role = String(body.role || "").trim() as MemberRole;

    if (!email || !workspaceId || !allowedRoles.includes(role)) {
      return NextResponse.json(
        { error: "Email, workspace, atau role tidak valid." },
        { status: 400 },
      );
    }

    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
      return NextResponse.json(
        { error: "Format email tidak valid." },
        { status: 400 },
      );
    }

    // 3. Periksa role pengundang di workspace
    const { data: membership, error: membershipError } = await supabase
      .from("workspace_members")
      .select("role")
      .eq("workspace_id", workspaceId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (
      membershipError ||
      !membership ||
      !["owner", "admin"].includes(membership.role)
    ) {
      return NextResponse.json(
        { error: "Kamu tidak memiliki izin melihat daftar anggota." },
        { status: 403 },
      );
    }

    const requesterRole = membership.role;

    if (!["owner", "admin"].includes(requesterRole)) {
      return NextResponse.json(
        { error: "Hanya Owner dan Admin yang dapat mengundang anggota." },
        { status: 403 },
      );
    }

    if (requesterRole === "admin" && role === "admin") {
      return NextResponse.json(
        { error: "Admin tidak dapat mengundang Admin baru." },
        { status: 403 },
      );
    }

    // 4. Kirim undangan melalui Supabase Auth
    const adminClient = createAdminClient();

    const { data: inviteData, error: inviteError } =
      await adminClient.auth.admin.inviteUserByEmail(email);

    if (inviteError || !inviteData.user) {
      return NextResponse.json(
        {
          error: inviteError?.message || "Undangan gagal dikirim.",
        },
        { status: 400 },
      );
    }

    // 5. Tambahkan pengguna ke workspace
    const { error: insertError } = await adminClient
      .from("workspace_members")
      .insert({
        workspace_id: workspaceId,
        user_id: inviteData.user.id,
        role,
      });

    if (insertError) {
      return NextResponse.json(
        {
          error:
            "Undangan terkirim, tetapi penambahan anggota gagal. Periksa data anggota di Supabase.",
        },
        { status: 500 },
      );
    }
        // 6. Buat notifikasi untuk anggota yang diundang
    const { error: notificationError } = await adminClient
      .from("notifications")
      .insert({
        workspace_id: workspaceId,
        recipient_id: inviteData.user.id,
        actor_id: user.id,
        type: "member_invited",
        title: "Undangan Workspace",
        message: `Kamu telah diundang ke workspace dengan role ${role}.`,
        link: "/team",
      });

    if (notificationError) {
      console.error(
        "Member invitation notification error:",
        notificationError,
      );
    }

    return NextResponse.json(
      {
        message: "Undangan berhasil dikirim.",
        email,
        role,
      },
      { status: 201 },
    );
  } catch (error) {
    console.error("Team invitation error:", error);

    return NextResponse.json(
      { error: "Terjadi kesalahan pada server." },
      { status: 500 },
    );
  }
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
        { error: "Kamu harus login terlebih dahulu." },
        { status: 401 },
      );
    }

    const { searchParams } = new URL(request.url);
    const workspaceId = searchParams.get("workspaceId");

    if (!workspaceId) {
      return NextResponse.json(
        { error: "Workspace ID wajib diisi." },
        { status: 400 },
      );
    }

    // Pastikan pengguna adalah anggota workspace
    const { data: membership, error: membershipError } = await supabase
      .from("workspace_members")
      .select("role")
      .eq("workspace_id", workspaceId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (membershipError || !membership) {
      return NextResponse.json(
        { error: "Kamu tidak memiliki akses ke workspace ini." },
        { status: 403 },
      );
    }

    const adminClient = createAdminClient();

    const { data: members, error: membersError } = await adminClient
      .from("workspace_members")
      .select("user_id, role")
      .eq("workspace_id", workspaceId);

    if (membersError) {
      return NextResponse.json(
        { error: membersError.message },
        { status: 500 },
      );
    }

    const memberDetails = await Promise.all(
      (members ?? []).map(async (member) => {
        const { data } = await adminClient.auth.admin.getUserById(
          member.user_id,
        );

        return {
          id: member.user_id,
          email: data.user?.email ?? "Email tidak tersedia",
          role: member.role,
          isCurrentUser: member.user_id === user.id,
        };
      }),
    );

    return NextResponse.json({
      members: memberDetails,
      currentRole: membership.role,
    });
  } catch (error) {
    console.error("Fetch team error:", error);

    return NextResponse.json(
      { error: "Gagal mengambil data anggota." },
      { status: 500 },
    );
  }
}
