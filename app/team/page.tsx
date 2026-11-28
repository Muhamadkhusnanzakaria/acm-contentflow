"use client";

import { useCallback, useEffect, useState } from "react";
import { useWorkspace } from "@/app/providers/workspace-provider";
import {
  Users,
  UserPlus,
  RefreshCw,
  Mail,
  Shield,
  Trash2,
  Loader2,
  ArrowLeft,
} from "lucide-react";

import { useRouter } from "next/navigation";

type MemberRole = "owner" | "admin" | "editor" | "creator" | "reviewer";

type TeamMember = {
  id: string;
  email: string;
  role: MemberRole;
  isCurrentUser: boolean;
};

const roleLabels: Record<MemberRole, string> = {
  owner: "Owner",
  admin: "Admin",
  editor: "Editor",
  creator: "Creator",
  reviewer: "Reviewer",
};

export default function TeamPage() {
  const router = useRouter();
  const { activeWorkspace, loading: workspaceLoading } = useWorkspace();

  const [members, setMembers] = useState<TeamMember[]>([]);
  const [currentRole, setCurrentRole] = useState<MemberRole | null>(null);
  const [loading, setLoading] = useState(false);
  const [sending, setSending] = useState(false);

  const [email, setEmail] = useState("");
  const [role, setRole] = useState<MemberRole>("creator");

  const [error, setError] = useState("");
  const [success, setSuccess] = useState("");

  const [editingMember, setEditingMember] = useState<TeamMember | null>(null);
  const [newRole, setNewRole] = useState<MemberRole>("creator");
  const [actionLoading, setActionLoading] = useState(false);

  const canManageTeam = currentRole === "owner" || currentRole === "admin";

  const fetchMembers = useCallback(async () => {
    if (!activeWorkspace?.id) return;

    setLoading(true);
    setError("");

    try {
      const response = await fetch(
        `/api/team/invite?workspaceId=${encodeURIComponent(activeWorkspace.id)}`,
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Gagal mengambil anggota tim.");
      }

      setMembers(result.members ?? []);
      setCurrentRole(result.currentRole ?? null);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Terjadi kesalahan.");
      setMembers([]);
      setCurrentRole(null);
    } finally {
      setLoading(false);
    }
  }, [activeWorkspace?.id]);

  useEffect(() => {
    if (!workspaceLoading && activeWorkspace?.id) {
      fetchMembers();
    }
  }, [workspaceLoading, activeWorkspace?.id, fetchMembers]);

  async function handleInvite(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();

    if (!activeWorkspace?.id) return;

    setSending(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch("/api/team/invite", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({
          email,
          role,
          workspaceId: activeWorkspace.id,
        }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Undangan gagal dikirim.");
      }

      setSuccess(`Undangan berhasil dikirim ke ${email}.`);
      setEmail("");
      await fetchMembers();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Terjadi kesalahan.");
    } finally {
      setSending(false);
    }
  }

  async function handleUpdateRole() {
    if (!editingMember || !activeWorkspace) return;

    setActionLoading(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch("/api/team/members", {
        method: "PATCH",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspaceId: activeWorkspace.id,
          memberId: editingMember.id,
          role: newRole,
        }),
      });

      const result = await response.json();

      if (!response.ok) throw new Error(result.error);

      setSuccess("Role anggota berhasil diperbarui.");
      setEditingMember(null);
      await fetchMembers();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal mengubah role.");
    } finally {
      setActionLoading(false);
    }
  }

  async function handleRemoveMember(member: TeamMember) {
    if (!activeWorkspace) return;

    const confirmed = window.confirm(
      `Hapus ${member.email} dari workspace ${activeWorkspace.name}?`,
    );

    if (!confirmed) return;

    setActionLoading(true);
    setError("");
    setSuccess("");

    try {
      const response = await fetch("/api/team/members", {
        method: "DELETE",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          workspaceId: activeWorkspace.id,
          memberId: member.id,
        }),
      });

      const result = await response.json();

      if (!response.ok) throw new Error(result.error);

      setSuccess("Anggota berhasil dihapus dari workspace.");
      await fetchMembers();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Gagal menghapus anggota.");
    } finally {
      setActionLoading(false);
    }
  }

  if (workspaceLoading) {
    return (
      <div className="flex min-h-[300px] items-center justify-center">
        <Loader2 className="animate-spin" size={28} />
      </div>
    );
  }

  if (!activeWorkspace) {
    return (
      <div className="p-6">
        <h1 className="text-xl font-semibold">Team Management</h1>
        <p className="mt-2 text-sm text-gray-500">
          Belum ada workspace yang dipilih.
        </p>
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6">
      {/* Header */}
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2 text-sm text-gray-500">
            <Users size={16} />
            Team Management
          </div>

          <button
            type="button"
            onClick={() => router.push("/")}
            className="inline-flex min-h-10 items-center gap-2 rounded-xl text-sm font-medium text-muted-foreground transition hover:text-primary"
          >
            <ArrowLeft size={18} />
            <span>Kembali ke Dashboard</span>
          </button>

          <h1 className="mt-2 text-2xl font-bold">Anggota Tim</h1>

          <p className="mt-1 text-sm text-gray-500">
            Kelola anggota dan akses workspace {activeWorkspace.name}.
          </p>
        </div>

        <button
          onClick={fetchMembers}
          disabled={loading}
          className="flex items-center justify-center gap-2 rounded-lg border px-4 py-2 text-sm font-medium hover:bg-gray-50 disabled:opacity-50"
        >
          <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
          Refresh
        </button>
      </div>

      {/* Statistics */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-500">Total Anggota</p>
            <Users size={20} className="text-gray-400" />
          </div>
          <p className="mt-3 text-3xl font-bold">{members.length}</p>
        </div>

        <div className="rounded-xl border bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-500">Administrator</p>
            <Shield size={20} className="text-gray-400" />
          </div>
          <p className="mt-3 text-3xl font-bold">
            {members.filter((m) => ["owner", "admin"].includes(m.role)).length}
          </p>
        </div>

        <div className="rounded-xl border bg-white p-5">
          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-500">Tim Produksi</p>
            <UserPlus size={20} className="text-gray-400" />
          </div>
          <p className="mt-3 text-3xl font-bold">
            {
              members.filter((m) =>
                ["editor", "creator", "reviewer"].includes(m.role),
              ).length
            }
          </p>
        </div>
      </div>

      {/* Notifications */}
      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {success && (
        <div className="rounded-lg border border-green-200 bg-green-50 p-4 text-sm text-green-700">
          {success}
        </div>
      )}

      {/* Invitation Form */}
      {canManageTeam && (
        <div className="rounded-xl border bg-white p-5">
          <div className="mb-5 flex items-center gap-2">
            <UserPlus size={20} />
            <h2 className="font-semibold">Undang Anggota Baru</h2>
          </div>

          <form
            onSubmit={handleInvite}
            className="grid grid-cols-1 gap-4 md:grid-cols-3"
          >
            <div>
              <label className="mb-2 block text-sm font-medium">
                Email Anggota
              </label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="nama@email.com"
                className="w-full rounded-lg border px-3 py-2.5 text-sm outline-none focus:border-blue-500"
              />
            </div>

            <div>
              <label className="mb-2 block text-sm font-medium">
                Role Anggota
              </label>

              <select
                value={role}
                onChange={(e) => setRole(e.target.value as MemberRole)}
                className="w-full rounded-lg border px-3 py-2.5 text-sm outline-none focus:border-blue-500"
              >
                <option value="creator">Creator</option>
                <option value="editor">Editor</option>
                <option value="reviewer">Reviewer</option>
                {currentRole === "owner" && (
                  <option value="admin">Admin</option>
                )}
              </select>
            </div>

            <div className="flex items-end">
              <button
                type="submit"
                disabled={sending || !email.trim()}
                className="flex w-full items-center justify-center gap-2 rounded-lg bg-black px-4 py-2.5 text-sm font-medium text-white hover:bg-gray-800 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {sending ? (
                  <Loader2 size={17} className="animate-spin" />
                ) : (
                  <Mail size={17} />
                )}
                {sending ? "Mengirim..." : "Kirim Undangan"}
              </button>
            </div>
          </form>

          <p className="mt-3 text-xs text-gray-500">
            Undangan akan dikirim melalui email. Anggota memperoleh akses sesuai
            role yang diberikan.
          </p>
        </div>
      )}

      {/* Member List */}
      <div className="overflow-hidden rounded-xl border bg-white">
        <div className="flex items-center justify-between border-b p-5">
          <div>
            <h2 className="font-semibold">Daftar Anggota</h2>
            <p className="mt-1 text-xs text-gray-500">
              Anggota workspace {activeWorkspace.name}
            </p>
          </div>

          <span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-medium">
            {members.length} Anggota
          </span>
        </div>

        {loading ? (
          <div className="flex items-center justify-center gap-2 p-12 text-sm text-gray-500">
            <Loader2 className="animate-spin" size={18} />
            Memuat anggota...
          </div>
        ) : members.length === 0 ? (
          <div className="p-12 text-center">
            <Users size={35} className="mx-auto text-gray-300" />
            <p className="mt-3 font-medium">Belum ada anggota</p>
            <p className="mt-1 text-sm text-gray-500">
              Anggota workspace akan muncul di sini.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="bg-gray-50 text-gray-500">
                <tr>
                  <th className="px-5 py-3 font-medium">Anggota</th>
                  <th className="px-5 py-3 font-medium">Role</th>
                  <th className="px-5 py-3 font-medium">Status</th>
                  <th className="px-5 py-3 font-medium">Aksi</th>
                </tr>
              </thead>

              <tbody className="divide-y">
                {members.map((member) => (
                  <tr key={member.id} className="hover:bg-gray-50">
                    <td className="px-5 py-4">
                      <div className="flex items-center gap-3">
                        <div className="flex h-9 w-9 items-center justify-center rounded-full bg-gray-100 font-semibold uppercase">
                          {member.email.charAt(0)}
                        </div>

                        <div>
                          <p className="font-medium">
                            {member.email}
                            {member.isCurrentUser && (
                              <span className="ml-2 text-xs text-gray-400">
                                (Kamu)
                              </span>
                            )}
                          </p>
                          <p className="text-xs text-gray-500">{member.id}</p>
                        </div>
                      </div>
                    </td>

                    <td className="px-5 py-4">
                      <span className="rounded-full bg-gray-100 px-3 py-1 text-xs font-medium">
                        {roleLabels[member.role] ?? member.role}
                      </span>
                    </td>

                    <td className="px-5 py-4">
                      <span className="rounded-full bg-green-50 px-3 py-1 text-xs font-medium text-green-700">
                        Aktif
                      </span>
                    </td>
                    <td className="px-5 py-4">
                      {canManageTeam &&
                        !member.isCurrentUser &&
                        member.role !== "owner" && (
                          <div className="flex items-center gap-2">
                            <button
                              onClick={() => {
                                setEditingMember(member);
                                setNewRole(member.role);
                              }}
                              className="rounded-lg border px-3 py-1.5 text-xs hover:bg-gray-50"
                            >
                              Edit Role
                            </button>

                            <button
                              onClick={() => handleRemoveMember(member)}
                              disabled={actionLoading}
                              className="rounded-lg border border-red-200 px-3 py-1.5 text-xs text-red-600 hover:bg-red-50"
                            >
                              Hapus
                            </button>
                          </div>
                        )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {editingMember && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4">
          <div className="w-full max-w-md rounded-xl bg-white p-6 shadow-xl">
            <h2 className="text-lg font-semibold">Ubah Role Anggota</h2>

            <p className="mt-2 text-sm text-gray-500">{editingMember.email}</p>

            <select
              value={newRole}
              onChange={(e) => setNewRole(e.target.value as MemberRole)}
              className="mt-5 w-full rounded-lg border p-3 text-sm"
            >
              <option value="creator">Creator</option>
              <option value="editor">Editor</option>
              <option value="reviewer">Reviewer</option>

              {currentRole === "owner" && <option value="admin">Admin</option>}
            </select>

            <div className="mt-6 flex justify-end gap-2">
              <button
                onClick={() => setEditingMember(null)}
                disabled={actionLoading}
                className="rounded-lg border px-4 py-2 text-sm"
              >
                Batal
              </button>

              <button
                onClick={handleUpdateRole}
                disabled={actionLoading}
                className="rounded-lg bg-black px-4 py-2 text-sm text-white disabled:opacity-50"
              >
                {actionLoading ? "Menyimpan..." : "Simpan Perubahan"}
              </button>
            </div>
          </div>
        </div>
      )}

      {!canManageTeam && currentRole && (
        <p className="text-sm text-gray-500">
          Kamu memiliki akses sebagai {roleLabels[currentRole]}. Pengelolaan
          anggota hanya tersedia untuk Owner dan Admin.
        </p>
      )}
    </div>
  );
}
