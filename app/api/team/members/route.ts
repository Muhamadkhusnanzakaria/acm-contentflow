
import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";
import { createAdminClient } from "@/lib/supabase/admin";

const editableRoles = ["admin", "editor", "creator", "reviewer"] as const;
const adminEditableRoles = ["editor", "creator", "reviewer"] as const;

type EditableRole = (typeof editableRoles)[number];

async function authorizeWorkspace(workspaceId: string) {
  const supabase = await createClient();

  const {
    data: { user },
    error: authError,
  } = await supabase.auth.getUser();

  if (authError || !user) {
    return {
      error: NextResponse.json(
        { error: "Kamu harus login terlebih dahulu." },
        { status: 401 }
      ),
    };
  }

  const { data: membership, error } = await supabase
    .from("workspace_members")
    .select("role")
    .eq("workspace_id", workspaceId)
    .eq("user_id", user.id)
    .maybeSingle();

  if (error || !membership) {
    return {
      error: NextResponse.json(
        { error: "Kamu tidak memiliki akses ke workspace ini." },
        { status: 403 }
      ),
    };
  }

  if (!["owner", "admin"].includes(membership.role)) {
    return {
      error: NextResponse.json(
        { error: "Hanya Owner dan Admin yang dapat mengelola anggota." },
        { status: 403 }
      ),
    };
  }

  return {
    user,
    requesterRole: membership.role as "owner" | "admin",
  };
}

// PATCH: Mengubah role anggota
export async function PATCH(request: Request) {
  try {
    const body = await request.json();

    const workspaceId = String(body.workspaceId || "").trim();
    const memberId = String(body.memberId || "").trim();
    const newRole = String(body.role || "").trim() as EditableRole;

    if (!workspaceId || !memberId || !editableRoles.includes(newRole)) {
      return NextResponse.json(
        { error: "Data perubahan role tidak valid." },
        { status: 400 }
      );
    }

    const authorization = await authorizeWorkspace(workspaceId);

    if (authorization.error) return authorization.error;

    const { user, requesterRole } = authorization;

    // Admin hanya boleh memberikan role Editor, Creator, Reviewer
    if (
      requesterRole === "admin" &&
      !adminEditableRoles.includes(
        newRole as (typeof adminEditableRoles)[number]
      )
    ) {
      return NextResponse.json(
        { error: "Admin tidak dapat memberikan role Admin atau Owner." },
        { status: 403 }
      );
    }

    if (memberId === user.id) {
      return NextResponse.json(
        { error: "Kamu tidak dapat mengubah role sendiri." },
        { status: 403 }
      );
    }

    const adminClient = createAdminClient();

    const { data: targetMember, error: targetError } = await adminClient
      .from("workspace_members")
      .select("user_id, role")
      .eq("workspace_id", workspaceId)
      .eq("user_id", memberId)
      .maybeSingle();

    if (targetError || !targetMember) {
      return NextResponse.json(
        { error: "Anggota tidak ditemukan." },
        { status: 404 }
      );
    }

    if (targetMember.role === "owner") {
      return NextResponse.json(
        { error: "Role Owner tidak dapat diubah melalui fitur ini." },
        { status: 403 }
      );
    }

    // Admin tidak boleh mengubah role Admin lain
    if (requesterRole === "admin" && targetMember.role === "admin") {
      return NextResponse.json(
        { error: "Admin tidak dapat mengubah role Admin lain." },
        { status: 403 }
      );
    }

    const { error: updateError } = await adminClient
      .from("workspace_members")
      .update({ role: newRole })
      .eq("workspace_id", workspaceId)
      .eq("user_id", memberId);

    if (updateError) {
      console.error("Update member role error:", updateError);

      return NextResponse.json(
        { error: "Gagal mengubah role anggota." },
        { status: 500 }
      );
    }
        // Buat notifikasi untuk anggota yang role-nya diubah
    const { error: notificationError } = await adminClient
      .from("notifications")
      .insert({
        workspace_id: workspaceId,
        recipient_id: memberId,
        actor_id: user.id,
        type: "role_changed",
        title: "Perubahan Role Anggota",
        message: `Role kamu telah diubah dari ${targetMember.role} menjadi ${newRole}.`,
        link: "/team",
      });

    if (notificationError) {
      console.error(
        "Role change notification error:",
        notificationError,
      );
    }

    return NextResponse.json({
      message: "Role anggota berhasil diperbarui.",
    });
  } catch (error) {
    console.error("Update member error:", error);

    return NextResponse.json(
      { error: "Terjadi kesalahan pada server." },
      { status: 500 }
    );
  }
}

// DELETE: Menghapus anggota dari workspace
export async function DELETE(request: Request) {
  try {
    const body = await request.json();

    const workspaceId = String(body.workspaceId || "").trim();
    const memberId = String(body.memberId || "").trim();

    if (!workspaceId || !memberId) {
      return NextResponse.json(
        { error: "Workspace dan anggota wajib ditentukan." },
        { status: 400 }
      );
    }

    const authorization = await authorizeWorkspace(workspaceId);

    if (authorization.error) return authorization.error;

    const { user, requesterRole } = authorization;

    if (memberId === user.id) {
      return NextResponse.json(
        { error: "Kamu tidak dapat menghapus akses dirimu sendiri." },
        { status: 403 }
      );
    }

    const adminClient = createAdminClient();

    const { data: targetMember, error: targetError } = await adminClient
      .from("workspace_members")
      .select("user_id, role")
      .eq("workspace_id", workspaceId)
      .eq("user_id", memberId)
      .maybeSingle();

    if (targetError || !targetMember) {
      return NextResponse.json(
        { error: "Anggota tidak ditemukan." },
        { status: 404 }
      );
    }

    if (requesterRole === "admin" && targetMember.role === "owner") {
      return NextResponse.json(
        { error: "Admin tidak dapat menghapus Owner." },
        { status: 403 }
      );
    }

    if (requesterRole === "admin" && targetMember.role === "admin") {
      return NextResponse.json(
        { error: "Admin tidak dapat menghapus Admin lain." },
        { status: 403 }
      );
    }

    if (targetMember.role === "owner") {
      const { count, error: countError } = await adminClient
        .from("workspace_members")
        .select("user_id", { count: "exact", head: true })
        .eq("workspace_id", workspaceId)
        .eq("role", "owner");

      if (countError) {
        return NextResponse.json(
          { error: "Gagal memeriksa jumlah Owner." },
          { status: 500 }
        );
      }

      if ((count ?? 0) <= 1) {
        return NextResponse.json(
          { error: "Owner terakhir tidak dapat dihapus." },
          { status: 403 }
        );
      }
    }

    const { error: deleteError } = await adminClient
      .from("workspace_members")
      .delete()
      .eq("workspace_id", workspaceId)
      .eq("user_id", memberId);

    if (deleteError) {
      console.error("Delete member error:", deleteError);

      return NextResponse.json(
        { error: "Gagal menghapus anggota." },
        { status: 500 }
      );
    }

    return NextResponse.json({
      message: "Anggota berhasil dihapus dari workspace.",
    });
  } catch (error) {
    console.error("Delete member error:", error);

    return NextResponse.json(
      { error: "Terjadi kesalahan pada server." },
      { status: 500 }
    );
  }
}
