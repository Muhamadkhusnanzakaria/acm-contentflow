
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
  ChevronRight,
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
  const [editingWorkspace, setEditingWorkspace] =
    useState<Workspace | null>(null);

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
          "id, name, slug, description, service_type, status, is_internal, created_at"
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
        })
      );

      setWorkspaces(workspaceWithMembers as Workspace[]);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load workspaces."
      );
    } finally {
      setLoading(false);
    }
  }, [supabase]);

  useEffect(() => {
    fetchWorkspaces();
  }, [fetchWorkspaces]);

  const filteredWorkspaces = workspaces.filter((workspace) =>
    workspace.name.toLowerCase().includes(search.toLowerCase())
  );

  const activeCount = workspaces.filter(
    (workspace) => workspace.status === "active"
  ).length;

  const totalMembers = workspaces.reduce(
    (total, workspace) => total + workspace.members,
    0
  );

  function openAddModal() {
    setEditingWorkspace(null);
    setForm(emptyForm);
    setError("");
    setShowModal(true);
  }

  function openEditModal(workspace: Workspace) {
    setEditingWorkspace(workspace);
    setForm({
      name: workspace.name,
      description: workspace.description || "",
      service: workspace.service_type || "Other",
    });
    setError("");
    setShowModal(true);
  }

  function closeModal() {
    if (saving) return;

    setShowModal(false);
    setEditingWorkspace(null);
    setForm(emptyForm);
  }

  async function handleAddWorkspace(
    e: React.FormEvent<HTMLFormElement>
  ) {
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
        throw new Error(
          "Your login session is invalid. Please sign in again."
        );
      }

      const slugBase = form.name
        .trim()
        .toLowerCase()
        .normalize("NFKD")
        .replace(/[\u0300-\u036f]/g, "")
        .replace(/[^a-z0-9]+/g, "-")
        .replace(/^-|-$/g, "");

      const slug = `${slugBase}-${crypto.randomUUID().slice(0, 8)}`;

      const { error: insertError } = await supabase
        .from("workspaces")
        .insert({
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
        err instanceof Error ? err.message : "Failed to create workspace."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleUpdateWorkspace(
    e: React.FormEvent<HTMLFormElement>
  ) {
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
        err instanceof Error ? err.message : "Failed to update workspace."
      );
    } finally {
      setSaving(false);
    }
  }

  async function handleToggleStatus(workspace: Workspace) {
    const nextStatus =
      workspace.status === "active" ? "inactive" : "active";

    const confirmed = window.confirm(
      `Are you sure you want to ${
        nextStatus === "inactive" ? "deactivate" : "activate"
      } ${workspace.name}?`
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

  const statistics = [
    {
      title: "Total Workspaces",
      value: workspaces.length,
      description: "Internal and client workspaces",
      icon: Building2,
      color: "text-primary",
      bg: "bg-primary/10",
    },
    {
      title: "Active Workspaces",
      value: activeCount,
      description: "Currently operating",
      icon: CheckCircle2,
      color: "text-success",
      bg: "bg-success/10",
    },
    {
      title: "Team Members",
      value: totalMembers,
      description: "Across accessible workspaces",
      icon: Users,
      color: "text-blue-500",
      bg: "bg-blue-500/10",
    },
  ];

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-[1600px] space-y-6 sm:space-y-7">
        {/* Page header */}
        <section className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <div className="mb-2 flex items-center gap-2 text-xs text-muted-foreground">
              <span>Workspace</span>
              <ChevronRight size={13} />
              <span className="font-semibold text-foreground">Clients</span>
            </div>

            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Clients & Workspaces
            </h1>

            <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
              Manage your clients and organize their content operations.
            </p>
          </div>

          <button
            type="button"
            onClick={openAddModal}
            className="flex min-h-12 w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-white transition hover:opacity-90 sm:w-auto"
          >
            <Plus size={18} />
            Add New Client
          </button>
        </section>

        {/* Statistics */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
          {statistics.map((item, index) => (
            <div
              key={item.title}
              className={`min-w-0 rounded-2xl border border-border bg-card p-3.5 shadow-sm sm:p-5 ${
                index === 2 ? "col-span-2 sm:col-span-1" : ""
              }`}
            >
              <div className="flex items-start justify-between gap-2">
                <span className="text-xs font-medium leading-snug text-muted-foreground sm:text-sm">
                  {item.title}
                </span>

                <div
                  className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl sm:h-10 sm:w-10 ${item.bg} ${item.color}`}
                >
                  <item.icon size={18} />
                </div>
              </div>

              <h2 className="mt-3 text-2xl font-bold tabular-nums sm:mt-5 sm:text-3xl">
                {loading ? "—" : item.value}
              </h2>

              <p className="mt-1 text-[10px] leading-relaxed text-muted-foreground sm:text-xs">
                {item.description}
              </p>
            </div>
          ))}
        </section>

        {/* Workspace list */}
        <section className="overflow-hidden rounded-2xl border border-border bg-card shadow-sm">
          <div className="flex flex-col gap-4 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <div>
              <h2 className="font-bold sm:text-lg">All Workspaces</h2>
              <p className="mt-1 text-xs text-muted-foreground">
                Manage your internal and client projects.
              </p>
            </div>

            <div className="flex min-h-11 w-full items-center gap-2 rounded-xl border border-border bg-background px-3 sm:w-64">
              <Search
                size={17}
                className="shrink-0 text-muted-foreground"
              />

              <input
                type="search"
                placeholder="Search workspace..."
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                className="min-w-0 flex-1 bg-transparent py-2 text-sm outline-none placeholder:text-muted-foreground"
              />

              {search && (
                <button
                  type="button"
                  onClick={() => setSearch("")}
                  aria-label="Clear search"
                  className="flex h-8 w-8 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted"
                >
                  <X size={15} />
                </button>
              )}
            </div>
          </div>

          <div className="p-4 sm:p-5">
            {error && !showModal && (
              <div
                role="alert"
                className="mb-5 flex items-start gap-3 rounded-xl border border-red-500/20 bg-red-500/5 p-4 text-sm text-red-600"
              >
                <AlertCircle
                  size={19}
                  className="mt-0.5 shrink-0"
                />

                <div className="min-w-0 flex-1">
                  <p className="font-semibold">Something went wrong</p>
                  <p className="mt-1 break-words">{error}</p>

                  <button
                    type="button"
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
              <div className="grid min-w-0 grid-cols-1 gap-3 lg:grid-cols-2 lg:gap-4">
                {filteredWorkspaces.map((workspace) => (
                  <div
                    key={workspace.id}
                    className="min-w-0 rounded-2xl border border-border bg-card p-4 transition hover:border-primary/40 hover:shadow-sm sm:p-5"
                  >
                    {/* Workspace heading */}
                    <div className="flex min-w-0 items-start gap-3">
                      <div
                        className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl sm:h-12 sm:w-12 ${
                          workspace.is_internal
                            ? "bg-primary text-white"
                            : "bg-muted text-foreground"
                        }`}
                      >
                        {workspace.is_internal ? (
                          <Building2 size={22} />
                        ) : (
                          <BriefcaseBusiness size={22} />
                        )}
                      </div>

                      <div className="min-w-0 flex-1 pt-0.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <h3 className="break-words font-bold">
                            {workspace.name}
                          </h3>

                          {workspace.is_internal && (
                            <span className="rounded-full bg-primary/10 px-2 py-1 text-[10px] font-semibold text-primary">
                              PRIMARY
                            </span>
                          )}
                        </div>

                        <p className="mt-1 break-words text-xs text-muted-foreground">
                          {workspace.service_type ||
                            "No service specified"}
                        </p>
                      </div>

                      {!workspace.is_internal && (
                        <div className="flex shrink-0 items-center gap-1">
                          <button
                            type="button"
                            title="Edit workspace"
                            aria-label={`Edit ${workspace.name}`}
                            onClick={() => openEditModal(workspace)}
                            className="flex h-10 w-10 items-center justify-center rounded-xl text-muted-foreground transition hover:bg-primary/10 hover:text-primary"
                          >
                            <Pencil size={17} />
                          </button>

                          <button
                            type="button"
                            title={
                              workspace.status === "active"
                                ? "Deactivate"
                                : "Activate"
                            }
                            aria-label={
                              workspace.status === "active"
                                ? `Deactivate ${workspace.name}`
                                : `Activate ${workspace.name}`
                            }
                            onClick={() =>
                              handleToggleStatus(workspace)
                            }
                            className="flex h-10 w-10 items-center justify-center rounded-xl text-muted-foreground transition hover:bg-muted"
                          >
                            <Power size={17} />
                          </button>
                        </div>
                      )}
                    </div>

                    {/* Description */}
                    <p className="mt-4 line-clamp-3 min-h-0 break-words text-sm leading-relaxed text-muted-foreground">
                      {workspace.description ||
                        "No description provided."}
                    </p>

                    {/* Detail link */}
                    <Link
                      href={`/clients/${workspace.id}`}
                      className="mt-4 inline-flex min-h-10 items-center gap-2 text-sm font-semibold text-primary hover:underline"
                    >
                      View Details
                      <ChevronRight size={16} />
                    </Link>

                    {/* Workspace footer */}
                    <div className="mt-4 flex items-center justify-between gap-3 border-t border-border pt-4">
                      <div className="flex min-w-0 items-center gap-2 text-xs text-muted-foreground">
                        <Users size={15} className="shrink-0" />
                        <span>{workspace.members} Members</span>
                      </div>

                      <span
                        className={`shrink-0 rounded-full px-3 py-1.5 text-[10px] font-semibold sm:text-[11px] ${
                          workspace.status === "active"
                            ? "bg-green-500/10 text-green-600"
                            : "bg-muted text-muted-foreground"
                        }`}
                      >
                        {workspace.status === "active"
                          ? "Active"
                          : "Inactive"}
                      </span>
                    </div>
                  </div>
                ))}

                {filteredWorkspaces.length === 0 && (
                  <div className="col-span-full flex flex-col items-center justify-center py-12 text-center">
                    <div className="flex h-14 w-14 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
                      <Building2 size={27} />
                    </div>

                    <p className="mt-4 font-semibold">
                      No workspace found
                    </p>

                    <p className="mt-1 max-w-xs text-sm text-muted-foreground">
                      Try another search keyword or create a new client.
                    </p>

                    {search && (
                      <button
                        type="button"
                        onClick={() => setSearch("")}
                        className="mt-3 text-sm font-semibold text-primary"
                      >
                        Clear search
                      </button>
                    )}
                  </div>
                )}
              </div>
            )}

            {!loading && (
              <div className="mt-5 flex justify-end border-t border-border pt-4">
                <button
                  type="button"
                  onClick={fetchWorkspaces}
                  className="flex min-h-10 items-center gap-2 text-xs font-medium text-muted-foreground transition hover:text-primary"
                >
                  <RefreshCw size={14} />
                  Refresh data
                </button>
              </div>
            )}
          </div>
        </section>

        {/* Add / Edit Client Modal */}
        {showModal && (
          <div
            className="fixed inset-0 z-[60] flex items-end justify-center overflow-y-auto bg-black/50 p-0 backdrop-blur-sm sm:items-center sm:p-4"
            onMouseDown={(e) => {
              if (e.target === e.currentTarget && !saving) {
                closeModal();
              }
            }}
          >
            <div className="my-auto flex max-h-[95dvh] w-full flex-col overflow-hidden rounded-t-3xl border border-border bg-card shadow-2xl sm:max-w-lg sm:rounded-2xl">
              {/* Modal header */}
              <div className="flex shrink-0 items-center justify-between border-b border-border p-4 sm:p-6">
                <div className="min-w-0">
                  <h2 className="text-lg font-bold">
                    {editingWorkspace
                      ? "Edit Client"
                      : "Add New Client"}
                  </h2>

                  <p className="mt-1 text-xs text-muted-foreground">
                    {editingWorkspace
                      ? "Update your client workspace information."
                      : "Create a new client workspace."}
                  </p>
                </div>

                <button
                  type="button"
                  disabled={saving}
                  onClick={closeModal}
                  aria-label="Close modal"
                  className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl text-muted-foreground transition hover:bg-muted disabled:opacity-50"
                >
                  <X size={19} />
                </button>
              </div>

              {/* Modal form */}
              <form
                onSubmit={
                  editingWorkspace
                    ? handleUpdateWorkspace
                    : handleAddWorkspace
                }
                className="min-h-0 flex-1 space-y-5 overflow-y-auto p-4 sm:p-6"
              >
                {error && (
                  <div
                    role="alert"
                    className="flex items-start gap-2 rounded-xl border border-red-500/20 bg-red-500/5 p-3 text-sm text-red-600"
                  >
                    <AlertCircle size={17} className="mt-0.5 shrink-0" />
                    <span className="break-words">{error}</span>
                  </div>
                )}

                <div>
                  <label
                    htmlFor="client-name"
                    className="mb-2 block text-sm font-medium"
                  >
                    Client Name *
                  </label>

                  <input
                    id="client-name"
                    required
                    maxLength={100}
                    value={form.name}
                    onChange={(e) =>
                      setForm({ ...form, name: e.target.value })
                    }
                    placeholder="Enter client name"
                    className="min-h-12 w-full rounded-xl border border-input bg-background px-4 py-3 text-base outline-none transition focus:border-primary"
                  />
                </div>

                <div>
                  <label
                    htmlFor="client-description"
                    className="mb-2 block text-sm font-medium"
                  >
                    Description
                  </label>

                  <textarea
                    id="client-description"
                    rows={4}
                    maxLength={500}
                    value={form.description}
                    onChange={(e) =>
                      setForm({
                        ...form,
                        description: e.target.value,
                      })
                    }
                    placeholder="Describe this client workspace..."
                    className="w-full resize-none rounded-xl border border-input bg-background px-4 py-3 text-base outline-none transition focus:border-primary"
                  />

                  <p className="mt-1 text-right text-[11px] text-muted-foreground">
                    {form.description.length}/500
                  </p>
                </div>

                <div>
                  <label
                    htmlFor="client-service"
                    className="mb-2 block text-sm font-medium"
                  >
                    Service Type
                  </label>

                  <select
                    id="client-service"
                    value={form.service}
                    onChange={(e) =>
                      setForm({ ...form, service: e.target.value })
                    }
                    className="min-h-12 w-full rounded-xl border border-input bg-background px-4 py-3 text-base outline-none transition focus:border-primary"
                  >
                    <option>Social Media Management</option>
                    <option>Digital Marketing</option>
                    <option>Website Development</option>
                    <option>Video Production</option>
                    <option>Branding</option>
                    <option>Other</option>
                  </select>
                </div>

                {/* Modal actions */}
                <div className="flex flex-col-reverse gap-2 border-t border-border pt-5 sm:flex-row sm:justify-end">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={closeModal}
                    className="min-h-11 rounded-xl border border-border px-5 py-2.5 text-sm font-medium transition hover:bg-muted disabled:opacity-50"
                  >
                    Cancel
                  </button>

                  <button
                    type="submit"
                    disabled={saving || !form.name.trim()}
                    className="flex min-h-11 items-center justify-center gap-2 rounded-xl bg-primary px-5 py-2.5 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                  >
                    {saving && (
                      <Loader2 size={16} className="animate-spin" />
                    )}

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
}
