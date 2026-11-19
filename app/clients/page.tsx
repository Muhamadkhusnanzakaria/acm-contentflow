"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import AppShell from "../component/layout/app-shell";
import { createClient } from "@/lib/supabase/client";
import Link from "next/link";

import {
  Search,
  Plus,
  Building2,
  Users,
  X,
  BriefcaseBusiness,
  CheckCircle2,
  RefreshCw,
  Loader2,
  AlertCircle,
  Pencil,
  Power,
} from "lucide-react";

type Workspace = {
  id: string;
  name: string;
  slug: string;
  description: string | null;
  service_type: string | null;
  status: "active" | "inactive";
  is_internal: boolean;
  created_at: string;
  members: number;
};

const emptyForm = {
  name: "",
  description: "",
  service: "Social Media Management",
};

export default function ClientsPage() {
  const supabase = useMemo(() => createClient(), []);

  const [workspaces, setWorkspaces] = useState<Workspace[]>([]);
  const [search, setSearch] = useState("");
  const [showModal, setShowModal] = useState(false);
  const [editingWorkspace, setEditingWorkspace] = useState<Workspace | null>(
    null,
  );
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState("");
  const [form, setForm] = useState(emptyForm);

  const fetchWorkspaces = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const { data, error: queryError } = await supabase
        .from("workspaces")
        .select(
          "id, name, slug, description, service_type, status, is_internal, created_at",
        )
        .order("created_at", { ascending: true });

      if (queryError) throw queryError;

      const workspaceData = data ?? [];

      const workspaceWithMembers = await Promise.all(
        workspaceData.map(async (workspace) => {
          const { count, error: countError } = await supabase
            .from("workspace_members")
            .select("id", { count: "exact", head: true })
            .eq("workspace_id", workspace.id);

          if (countError) {
            console.error("Member count error:", countError.message);
          }

          return {
            ...workspace,
            members: count ?? 0,
          };
        }),
      );

      setWorkspaces(workspaceWithMembers);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load workspaces.",
      );
    } finally {
      setLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    fetchWorkspaces();
  }, [fetchWorkspaces]);

  const filteredWorkspaces = workspaces.filter((workspace) =>
    workspace.name.toLowerCase().includes(search.toLowerCase()),
  );

  const activeCount = workspaces.filter(
    (workspace) => workspace.status === "active",
  ).length;

  const totalMembers = workspaces.reduce(
    (total, workspace) => total + workspace.members,
    0,
  );

  async function handleAddWorkspace(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!form.name.trim()) return;

    setSaving(true);
    setError("");

    try {
      const {
        data: { user },
        error: userError,
      } = await supabase.auth.getUser();

      if (userError || !user) {
        throw new Error("Your login session is invalid. Please sign in again.");
      }

      const slugBase = form.name
        .trim()
        .toLowerCase()
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");

      const slug = `${slugBase}-${crypto.randomUUID().slice(0, 8)}`;

      const { error: insertError } = await supabase.from("workspaces").insert({
        name: form.name.trim(),
        slug,
        description: form.description.trim() || null,
        service_type: form.service,
        status: "active",
        is_internal: false,
        created_by: user.id,
      });

      if (insertError) throw insertError;

      setForm(emptyForm);
      setShowModal(false);

      await fetchWorkspaces();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to create workspace.",
      );
    } finally {
      setSaving(false);
    }
  }

  return (
    <AppShell>
      <div className="mx-auto max-w-[1600px] space-y-7">
        {/* Header */}
        <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <div className="mb-2 flex items-center gap-2 text-xs text-muted-foreground">
              <span>Workspace</span>
              <span>/</span>
              <span className="font-semibold text-foreground">Clients</span>
            </div>

            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Clients & Workspaces
            </h1>

            <p className="mt-2 text-sm text-muted-foreground">
              Manage your clients and organize their content operations.
            </p>
          </div>

          <button
            onClick={() => setShowModal(true)}
            className="flex items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-white transition hover:opacity-90"
          >
            <Plus size={18} />
            Add New Client
          </button>
        </section>

        {/* Statistics */}
        <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <div className="rounded-2xl border border-border bg-card p-5">
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">
                Total Workspaces
              </span>
              <Building2 size={21} className="text-primary" />
            </div>
            <h2 className="mt-4 text-3xl font-bold">
              {loading ? "—" : workspaces.length}
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Internal and client workspaces
            </p>
          </div>

          <div className="rounded-2xl border border-border bg-card p-5">
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">
                Active Workspaces
              </span>
              <CheckCircle2 size={21} className="text-green-500" />
            </div>
            <h2 className="mt-4 text-3xl font-bold">
              {loading ? "—" : activeCount}
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Currently operating
            </p>
          </div>

          <div className="rounded-2xl border border-border bg-card p-5">
            <div className="flex items-center justify-between">
              <span className="text-sm text-muted-foreground">
                Team Members
              </span>
              <Users size={21} className="text-blue-500" />
            </div>
            <h2 className="mt-4 text-3xl font-bold">
              {loading ? "—" : totalMembers}
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Across accessible workspaces
            </p>
          </div>
        </section>

        {/* Workspace List */}
        <section className="rounded-2xl border border-border bg-card">
          <div className="flex flex-col justify-between gap-4 border-b border-border p-5 sm:flex-row sm:items-center">
            <div>
              <h2 className="font-bold">All Workspaces</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Manage your internal and client projects.
              </p>
            </div>

            <div className="flex items-center gap-2 rounded-xl border border-border bg-background px-3 py-2.5">
              <Search size={17} className="text-muted-foreground" />
              <input
                type="text"
                placeholder="Search workspace..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="w-full bg-transparent text-sm outline-none sm:w-52"
              />
            </div>
          </div>

          <div className="p-5">
            {error && (
              <div className="mb-5 flex items-start gap-3 rounded-xl border border-red-500/20 bg-red-500/5 p-4 text-sm text-red-600">
                <AlertCircle size={19} className="mt-0.5 shrink-0" />
                <div className="min-w-0 flex-1">
                  <p className="font-semibold">Something went wrong</p>
                  <p className="mt-1 break-words">{error}</p>
                  <button
                    onClick={fetchWorkspaces}
                    className="mt-2 font-semibold underline"
                  >
                    Try again
                  </button>
                </div>
              </div>
            )}

            {loading ? (
              <div className="flex flex-col items-center justify-center py-16 text-muted-foreground">
                <Loader2 size={30} className="animate-spin" />
                <p className="mt-3 text-sm">Loading workspaces...</p>
              </div>
            ) : (
              <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
                {filteredWorkspaces.map((workspace) => (
                  <div
                    key={workspace.id}
                    className="rounded-xl border border-border p-5 transition hover:border-primary/40 hover:shadow-sm"
                  >
                    <div className="flex items-start justify-between">
                      <div className="flex items-center gap-3">
                        <div
                          className={`flex h-12 w-12 items-center justify-center rounded-xl ${
                            workspace.is_internal
                              ? "bg-primary text-white"
                              : "bg-muted text-foreground"
                          }`}
                        >
                          {workspace.is_internal ? (
                            <Building2 size={23} />
                          ) : (
                            <BriefcaseBusiness size={23} />
                          )}
                        </div>

                        <div>
                          <div className="flex flex-wrap items-center gap-2">
                            <h3 className="font-bold">{workspace.name}</h3>

                            {workspace.is_internal && (
                              <span className="rounded-full bg-primary/10 px-2 py-1 text-[10px] font-semibold text-primary">
                                PRIMARY
                              </span>
                            )}
                          </div>

                          <p className="mt-1 text-xs text-muted-foreground">
                            {workspace.service_type || "No service specified"}
                          </p>
                        </div>
                      </div>

                      {!workspace.is_internal && (
                        <div className="flex items-center gap-2">
                          <button
                            title="Edit workspace"
                            onClick={() => {
                              setEditingWorkspace(workspace);
                              setForm({
                                name: workspace.name,
                                description: workspace.description || "",
                                service: workspace.service_type || "Other",
                              });
                              setShowModal(true);
                            }}
                            className="rounded-lg p-2 text-muted-foreground hover:bg-primary/10 hover:text-primary"
                          >
                            <Pencil size={17} />
                          </button>

                          <button
                            title={
                              workspace.status === "active"
                                ? "Deactivate"
                                : "Activate"
                            }
                            onClick={() => handleToggleStatus(workspace)}
                            className="rounded-lg p-2 text-muted-foreground hover:bg-muted"
                          >
                            <Power size={17} />
                          </button>
                        </div>
                      )}
                    </div>

                    <p className="mt-5 text-sm text-muted-foreground">
                      {workspace.description || "No description provided."}
                    </p>
                    <Link
                      href={`/clients/${workspace.id}`}
                      className="mt-4 inline-flex items-center gap-2 text-sm font-semibold text-primary hover:underline"
                    >
                      View Details →
                    </Link>

                    <div className="mt-5 flex items-center justify-between border-t border-border pt-4">
                      <div className="flex items-center gap-2 text-xs text-muted-foreground">
                        <Users size={15} />
                        {workspace.members} Members
                      </div>

                      <span
                        className={`rounded-full px-3 py-1 text-[11px] font-semibold ${
                          workspace.status === "active"
                            ? "bg-green-500/10 text-green-600"
                            : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {workspace.status === "active" ? "Active" : "Inactive"}
                      </span>
                    </div>
                  </div>
                ))}

                {filteredWorkspaces.length === 0 && (
                  <div className="col-span-full py-12 text-center">
                    <Building2
                      size={32}
                      className="mx-auto text-muted-foreground"
                    />
                    <p className="mt-3 font-semibold">No workspace found</p>
                    <p className="mt-1 text-sm text-muted-foreground">
                      Try another search keyword or create a new client.
                    </p>
                  </div>
                )}
              </div>
            )}

            {!loading && (
              <div className="mt-5 flex justify-end">
                <button
                  onClick={fetchWorkspaces}
                  className="flex items-center gap-2 text-xs font-medium text-muted-foreground hover:text-primary"
                >
                  <RefreshCw size={14} />
                  Refresh data
                </button>
              </div>
            )}
          </div>
        </section>

        {/* Add Client Modal */}
        {showModal && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-sm"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget && !saving) {
                setShowModal(false);
              }
            }}
          >
            <div className="w-full max-w-lg rounded-2xl border border-border bg-card p-6 shadow-2xl">
              <div className="mb-6 flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-bold">
                    {editingWorkspace ? "Edit Client" : "Add New Client"}
                  </h2>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {editingWorkspace
                      ? "Update your client workspace information."
                      : "Create a new client workspace."}
                  </p>
                </div>

                <button
                  disabled={saving}
                  onClick={() => {
                    setEditingWorkspace(null);
                    setForm(emptyForm);
                    setShowModal(true);
                  }}
                  className="rounded-lg p-2 text-muted-foreground hover:bg-muted disabled:opacity-50"
                >
                  <X size={19} />
                </button>
              </div>

              <form
                onSubmit={
                  editingWorkspace ? handleUpdateWorkspace : handleAddWorkspace
                }
                className="space-y-5"
              >
                <div>
                  <label className="mb-2 block text-sm font-medium">
                    Client Name *
                  </label>
                  <input
                    required
                    maxLength={100}
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="Enter client name"
                    className="w-full rounded-xl border border-input bg-background px-4 py-3 text-sm outline-none focus:border-primary"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium">
                    Description
                  </label>
                  <textarea
                    rows={3}
                    maxLength={500}
                    value={form.description}
                    onChange={(e) =>
                      setForm({ ...form, description: e.target.value })
                    }
                    placeholder="Describe this client workspace..."
                    className="w-full resize-none rounded-xl border border-input bg-background px-4 py-3 text-sm outline-none focus:border-primary"
                  />
                </div>

                <div>
                  <label className="mb-2 block text-sm font-medium">
                    Service Type
                  </label>
                  <select
                    value={form.service}
                    onChange={(e) =>
                      setForm({ ...form, service: e.target.value })
                    }
                    className="w-full rounded-xl border border-input bg-background px-4 py-3 text-sm outline-none focus:border-primary"
                  >
                    <option>Social Media Management</option>
                    <option>Digital Marketing</option>
                    <option>Website Development</option>
                    <option>Video Production</option>
                    <option>Branding</option>
                    <option>Other</option>
                  </select>
                </div>

                <div className="flex justify-end gap-3 border-t border-border pt-5">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => setShowModal(false)}
                    className="rounded-xl border border-border px-4 py-2.5 text-sm font-medium hover:bg-muted"
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    disabled={saving || !form.name.trim()}
                    className="flex items-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {saving && <Loader2 size={16} className="animate-spin" />}
                    {saving
                      ? "Saving..."
                      : editingWorkspace
                        ? "Save Changes"
                        : "Create Workspace"}
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </AppShell>
  );

  async function handleUpdateWorkspace(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!editingWorkspace || !form.name.trim()) return;

    setSaving(true);
    setError("");

    try {
      const { error: updateError } = await supabase
        .from("workspaces")
        .update({
          name: form.name.trim(),
          description: form.description.trim() || null,
          service_type: form.service,
        })
        .eq("id", editingWorkspace.id)
        .eq("is_internal", false);

      if (updateError) throw updateError;

      setShowModal(false);
      setEditingWorkspace(null);
      setForm(emptyForm);

      await fetchWorkspaces();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to update workspace.",
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleStatus(workspace: Workspace) {
    const nextStatus = workspace.status === "active" ? "inactive" : "active";

    const confirmed = window.confirm(
      `Are you sure you want to ${nextStatus === "inactive" ? "deactivate" : "activate"} ${workspace.name}?`,
    );

    if (!confirmed) return;

    setError("");

    const { error: updateError } = await supabase
      .from("workspaces")
      .update({ status: nextStatus })
      .eq("id", workspace.id)
      .eq("is_internal", false);

    if (updateError) {
      setError(updateError.message);
      return;
    }

    await fetchWorkspaces();
  }
}
