
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useWorkspace } from "../providers/workspace-provider";
import AppShell from "../component/layout/app-shell";

const columns = [
  { id: "draft", title: "Draft" },
  { id: "in_production", title: "In Production" },
  { id: "in_review", title: "In Review" },
  { id: "approved", title: "Approved" },
  { id: "published", title: "Published" },
];

type Content = {
  id: string;
  title: string;
  content_type: string;
  status: string;
  content_platforms: { platform: string }[];
};

export default function BoardPage() {
  const supabase = useMemo(() => createClient(), []);
  const { activeWorkspace, loading: workspaceLoading } = useWorkspace();

  const [contents, setContents] = useState<Content[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const fetchContents = useCallback(async () => {
    if (!activeWorkspace) return;

    setLoading(true);

    const { data, error } = await supabase
      .from("contents")
      .select(`
        id,
        title,
        content_type,
        status,
        content_platforms (
          platform
        )
      `)
      .eq("workspace_id", activeWorkspace.id)
      .order("created_at", { ascending: false });

    if (error) {
      setError(error.message);
    } else {
      setContents((data ?? []) as Content[]);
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

  async function updateStatus(id: string, status: string) {
    const { error } = await supabase
      .from("contents")
      .update({ status })
      .eq("id", id)
      .eq("workspace_id", activeWorkspace?.id);

    if (error) {
      setError(error.message);
      return;
    }

    await fetchContents();
  }

  return (
    <AppShell>
      <div className="mx-auto max-w-[1600px] space-y-6">
        <div>
          <h1 className="text-2xl font-bold">Content Board</h1>
          <p className="mt-1 text-sm text-muted-foreground">
            Workspace: {activeWorkspace?.name ?? "Memuat..."}
          </p>
        </div>

        {error && (
          <p className="rounded-xl bg-red-500/10 p-3 text-sm text-red-500">
            {error}
          </p>
        )}

        {loading || workspaceLoading ? (
          <p className="text-sm text-muted-foreground">
            Memuat Content Board...
          </p>
        ) : (
          <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-5">
            {columns.map((column) => {
              const items = contents.filter(
                (content) => content.status === column.id
              );

              return (
                <div
                  key={column.id}
                  className="min-h-[350px] rounded-2xl border border-border bg-muted/30 p-3"
                >
                  <div className="mb-4 flex items-center justify-between">
                    <h2 className="text-sm font-bold">
                      {column.title}
                    </h2>
                    <span className="rounded-full bg-background px-2.5 py-1 text-xs">
                      {items.length}
                    </span>
                  </div>

                  <div className="space-y-3">
                    {items.map((content) => (
                      <div
                        key={content.id}
                        className="rounded-xl border border-border bg-card p-4"
                      >
                        <h3 className="text-sm font-semibold">
                          {content.title}
                        </h3>

                        <p className="mt-2 text-xs text-muted-foreground capitalize">
                          {content.content_type}
                        </p>

                        <div className="mt-3 flex flex-wrap gap-1">
                          {content.content_platforms?.map((item) => (
                            <span
                              key={item.platform}
                              className="rounded-full bg-primary/10 px-2 py-1 text-[10px] text-primary"
                            >
                              {item.platform}
                            </span>
                          ))}
                        </div>

                        <select
                          value={content.status}
                          onChange={(e) =>
                            updateStatus(content.id, e.target.value)
                          }
                          className="mt-4 w-full rounded-lg border border-border bg-background p-2 text-xs"
                        >
                          {columns.map((option) => (
                            <option key={option.id} value={option.id}>
                              Pindahkan ke {option.title}
                            </option>
                          ))}
                          <option value="rejected">Rejected</option>
                        </select>
                      </div>
                    ))}

                    {items.length === 0 && (
                      <p className="py-8 text-center text-xs text-muted-foreground">
                        Belum ada konten
                      </p>
                    )}
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}
