"use client";

import { Suspense, useCallback, useEffect, useMemo, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import AppShell from "../../component/layout/app-shell";
import { createClient } from "@/lib/supabase/client";

import {
  ArrowLeft,
  Building2,
  CalendarDays,
  Users,
  BriefcaseBusiness,
  Loader2,
  AlertCircle,
  RefreshCw,
  ShieldCheck,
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
};

function ClientDetailContent() {
  const params = useParams<{ id: string }>();
  const router = useRouter();

  const supabase = useMemo(() => createClient(), []);

  const [workspace, setWorkspace] = useState<Workspace | null>(null);
  const [memberCount, setMemberCount] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchWorkspace = useCallback(async () => {
    setLoading(true);
    setError("");

    try {
      const { data, error: workspaceError } = await supabase
        .from("workspaces")
        .select(
          "id, name, slug, description, service_type, status, is_internal, created_at",
        )
        .eq("id", params.id)
        .single();

      if (workspaceError) throw workspaceError;

      setWorkspace(data);

      const { count, error: memberError } = await supabase
        .from("workspace_members")
        .select("id", { count: "exact", head: true })
        .eq("workspace_id", params.id);

      if (memberError) throw memberError;

      setMemberCount(count ?? 0);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Failed to load client workspace.",
      );
    } finally {
      setLoading(false);
    }
  }, [supabase, params.id]);

  useEffect(() => {
    fetchWorkspace();
  }, [fetchWorkspace]);

  const formattedDate = workspace
    ? new Date(workspace.created_at).toLocaleDateString("id-ID", {
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : "";

  return (
    <AppShell>
      <div className="mx-auto max-w-[1400px] space-y-7">
        {/* Navigation */}
        <button
          onClick={() => router.push("/clients")}
          className="flex items-center gap-2 text-sm text-muted-foreground transition hover:text-primary"
        >
          <ArrowLeft size={17} />
          Back to Clients
        </button>

        {loading ? (
          <div className="flex flex-col items-center justify-center py-24 text-muted-foreground">
            <Loader2 size={32} className="animate-spin" />
            <p className="mt-3 text-sm">Loading client details...</p>
          </div>
        ) : error ? (
          <div className="rounded-2xl border border-red-500/20 bg-red-500/5 p-6">
            <div className="flex items-center gap-3 text-red-600">
              <AlertCircle size={22} />
              <h2 className="font-semibold">Unable to load workspace</h2>
            </div>
            <p className="mt-2 text-sm text-red-600 break-words">{error}</p>
            <button
              onClick={fetchWorkspace}
              className="mt-4 flex items-center gap-2 rounded-lg border border-border px-4 py-2 text-sm"
            >
              <RefreshCw size={15} />
              Try Again
            </button>
          </div>
        ) : workspace ? (
          <>
            {/* Header */}
            <section className="flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
              <div className="flex items-center gap-4">
                <div
                  className={`flex h-16 w-16 items-center justify-center rounded-2xl ${
                    workspace.is_internal
                      ? "bg-primary text-white"
                      : "bg-muted text-foreground"
                  }`}
                >
                  {workspace.is_internal ? (
                    <Building2 size={30} />
                  ) : (
                    <BriefcaseBusiness size={30} />
                  )}
                </div>

                <div>
                  <div className="flex flex-wrap items-center gap-2">
                    <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
                      {workspace.name}
                    </h1>

                    {workspace.is_internal && (
                      <span className="rounded-full bg-primary/10 px-2.5 py-1 text-[10px] font-bold text-primary">
                        PRIMARY
                      </span>
                    )}
                  </div>

                  <p className="mt-1 text-sm text-muted-foreground">
                    {workspace.service_type || "Workspace"}
                  </p>
                </div>
              </div>

              <span
                className={`w-fit rounded-full px-4 py-2 text-xs font-semibold ${
                  workspace.status === "active"
                    ? "bg-green-500/10 text-green-600"
                    : "bg-muted text-muted-foreground"
                }`}
              >
                {workspace.status === "active" ? "Active" : "Inactive"}
              </span>
            </section>

            {/* Statistics */}
            <section className="grid grid-cols-1 gap-4 sm:grid-cols-3">
              <div className="rounded-2xl border border-border bg-card p-5">
                <Building2 size={21} className="text-primary" />
                <h2 className="mt-4 text-2xl font-bold">1</h2>
                <p className="mt-1 text-xs text-muted-foreground">Workspace</p>
              </div>

              <div className="rounded-2xl border border-border bg-card p-5">
                <Users size={21} className="text-blue-500" />
                <h2 className="mt-4 text-2xl font-bold">{memberCount}</h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  Team Members
                </p>
              </div>

              <div className="rounded-2xl border border-border bg-card p-5">
                <CalendarDays size={21} className="text-orange-500" />
                <h2 className="mt-4 text-base font-bold">{formattedDate}</h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  Workspace Created
                </p>
              </div>
            </section>

            {/* Workspace Information */}
            <section className="rounded-2xl border border-border bg-card p-6">
              <div className="mb-6 flex items-center gap-3">
                <div className="rounded-xl bg-primary/10 p-2.5 text-primary">
                  <ShieldCheck size={21} />
                </div>
                <div>
                  <h2 className="font-bold">Workspace Information</h2>
                  <p className="mt-1 text-xs text-muted-foreground">
                    General information about this workspace.
                  </p>
                </div>
              </div>

              <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
                <div>
                  <p className="text-xs text-muted-foreground">
                    Workspace Name
                  </p>
                  <p className="mt-2 text-sm font-semibold">{workspace.name}</p>
                </div>

                <div>
                  <p className="text-xs text-muted-foreground">Service Type</p>
                  <p className="mt-2 text-sm font-semibold">
                    {workspace.service_type || "Not specified"}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-muted-foreground">
                    Workspace Slug
                  </p>
                  <p className="mt-2 break-all text-sm font-semibold">
                    {workspace.slug}
                  </p>
                </div>

                <div>
                  <p className="text-xs text-muted-foreground">Status</p>
                  <p className="mt-2 text-sm font-semibold capitalize">
                    {workspace.status}
                  </p>
                </div>
              </div>

              <div className="mt-6 border-t border-border pt-6">
                <p className="text-xs text-muted-foreground">Description</p>
                <p className="mt-2 text-sm leading-7">
                  {workspace.description || "No description provided."}
                </p>
              </div>
            </section>

            {/* Upcoming Features */}
            <section className="rounded-2xl border border-dashed border-border p-6">
              <h2 className="font-bold">Workspace Operations</h2>
              <p className="mt-2 text-sm text-muted-foreground">
                Content planning, publishing schedules, media library, approval
                workflow, and analytics will be managed here.
              </p>
              <p className="mt-4 text-xs font-medium text-primary">
                More workspace features are coming soon.
              </p>
            </section>
          </>
        ) : null}
      </div>
    </AppShell>
  );
}

  export default function ClientDetailPage() {
    return (
      <Suspense
        fallback={
          <AppShell>
            <div className="flex min-h-[60vh] flex-col items-center justify-center">
              <Loader2 size={32} className="animate-spin text-primary" />
              <p className="mt-3 text-sm text-muted-foreground">
                Preparing client details...
              </p>
            </div>
          </AppShell>
        }
      >
        <ClientDetailContent />
      </Suspense>
    );
  };

