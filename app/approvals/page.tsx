
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2, XCircle, Clock } from "lucide-react";
import AppShell from "../component/layout/app-shell";
import { createClient } from "@/lib/supabase/client";
import { useWorkspace } from "../providers/workspace-provider";

type Content = {
  id: string;
  title: string;
  content_type: string;
  status: string;
  created_at: string;
};

export default function ApprovalsPage() {
  const supabase = useMemo(() => createClient(), []);
  const { activeWorkspace, loading: workspaceLoading } = useWorkspace();

  const [contents, setContents] = useState<Content[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [processing, setProcessing] = useState<string | null>(null);

  const fetchContents = useCallback(async () => {
    if (!activeWorkspace) return;

    setLoading(true);

    const { data, error } = await supabase
      .from("contents")
      .select("id, title, content_type, status, created_at")
      .eq("workspace_id", activeWorkspace.id)
      .eq("status", "in_review")
      .order("created_at", { ascending: true });

    if (error) {
      setError(error.message);
    } else {
      setContents(data ?? []);
      setError("");
    }

    setLoading(false);
  }, [activeWorkspace?.id, supabase]);

  useEffect(() => {
    if (workspaceLoading) return;

    if (!activeWorkspace) {
      setContents([]);
      setLoading(false);
      return;
    }

    fetchContents();
  }, [workspaceLoading, activeWorkspace?.id, fetchContents]);

  async function handleDecision(id: string, status: "approved" | "rejected") {
    const confirmed = window.confirm(
      status === "approved"
        ? "Setujui konten ini?"
        : "Tolak konten ini?"
    );

    if (!confirmed) return;

    setProcessing(id);
    setError("");

    const { data: userData } = await supabase.auth.getUser();

    if (!userData.user) {
      setError("Sesi pengguna tidak ditemukan.");
      setProcessing(null);
      return;
    }

    const { error: updateError } = await supabase
      .from("contents")
      .update({ status })
      .eq("id", id)
      .eq("workspace_id", activeWorkspace?.id)
      .eq("status", "in_review");

    if (updateError) {
      setError(updateError.message);
      setProcessing(null);
      return;
    }

    const { error: activityError } = await supabase
      .from("content_activities")
      .insert({
        workspace_id: activeWorkspace!.id,
        content_id: id,
        actor_id: userData.user.id,
        action: status,
        details: {
          description:
            status === "approved"
              ? "Konten disetujui."
              : "Konten ditolak.",
        },
      });

    if (activityError) {
      setError(
        `Status berubah, tetapi riwayat aktivitas gagal disimpan: ${activityError.message}`
      );
    }

    setProcessing(null);
    await fetchContents();
  }

  return (
    <AppShell>
      <div className="mx-auto max-w-[1400px] space-y-6">
        <div>
          <h1 className="text-2xl font-bold">Approval Center</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Workspace: {activeWorkspace?.name ?? "Memuat..."}
          </p>
          <p className="mt-1 text-sm text-muted-foreground">
            Periksa dan berikan keputusan terhadap konten yang diajukan.
          </p>
        </div>

        {error && (
          <p className="rounded-xl bg-red-500/10 p-3 text-sm text-red-500">
            {error}
          </p>
        )}

        {loading || workspaceLoading ? (
          <p className="text-sm text-muted-foreground">
            Memuat pengajuan...
          </p>
        ) : contents.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border p-12 text-center">
            <Clock size={32} className="mx-auto text-muted-foreground" />
            <h2 className="mt-3 font-semibold">
              Belum ada pengajuan
            </h2>
            <p className="mt-1 text-sm text-muted-foreground">
              Konten berstatus In Review akan muncul di sini.
            </p>
          </div>
        ) : (
          <div className="space-y-4">
            {contents.map((content) => (
              <div
                key={content.id}
                className="flex flex-col justify-between gap-4 rounded-2xl border border-border bg-card p-5 sm:flex-row sm:items-center"
              >
                <div>
                  <h2 className="font-semibold">{content.title}</h2>
                  <p className="mt-1 text-xs text-muted-foreground">
                    {content.content_type} · Diajukan{" "}
                    {new Date(content.created_at).toLocaleDateString("id-ID")}
                  </p>
                  <span className="mt-3 inline-block rounded-full bg-blue-500/10 px-3 py-1 text-xs text-blue-500">
                    Menunggu persetujuan
                  </span>
                </div>

                <div className="flex gap-2">
                  <button
                    disabled={processing === content.id}
                    onClick={() => handleDecision(content.id, "approved")}
                    className="flex items-center gap-2 rounded-xl bg-green-600 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
                  >
                    <CheckCircle2 size={16} />
                    Setujui
                  </button>

                  <button
                    disabled={processing === content.id}
                    onClick={() => handleDecision(content.id, "rejected")}
                    className="flex items-center gap-2 rounded-xl bg-red-500 px-4 py-2.5 text-sm font-semibold text-white disabled:opacity-50"
                  >
                    <XCircle size={16} />
                    Tolak
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
