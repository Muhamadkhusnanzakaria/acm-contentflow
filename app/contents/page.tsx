"use client";

import { useEffect, useMemo, useState } from "react";
import { Plus, Search, FileText } from "lucide-react";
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

export default function ContentsPage() {
  const supabase = useMemo(() => createClient(), []);
  const { activeWorkspace, loading: workspaceLoading } = useWorkspace();

  const [contents, setContents] = useState<Content[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [showForm, setShowForm] = useState(false);
  const [title, setTitle] = useState("");
  const [contentType, setContentType] = useState("post");
  const [selectedPlatforms, setSelectedPlatforms] = useState<string[]>([]);
  const [platformSchedules, setPlatformSchedules] = useState<
    Record<string, string>
  >({});
  const [error, setError] = useState("");

  async function fetchContents() {
    if (!activeWorkspace) return;

    setLoading(true);

    const { data, error } = await supabase
      .from("contents")
      .select("id, title, content_type, status, created_at")
      .eq("workspace_id", activeWorkspace.id)
      .order("created_at", { ascending: false });

    if (error) {
      setError(error.message);
    } else {
      setContents(data ?? []);
      setError("");
    }

    setLoading(false);
  }

  useEffect(() => {
    if (workspaceLoading) return;

    if (!activeWorkspace) {
      setContents([]);
      setLoading(false);
      return;
    }

    fetchContents();
  }, [activeWorkspace?.id, workspaceLoading]);

  async function handleCreateContent(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();

    if (!activeWorkspace || !title.trim()) return;

    if (selectedPlatforms.length === 0) {
      setError("Pilih minimal satu platform publikasi.");
      return;
    }

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setError("Sesi pengguna tidak ditemukan.");
      return;
    }

    const { data: newContent, error: contentError } = await supabase
      .from("contents")
      .insert({
        workspace_id: activeWorkspace.id,
        title: title.trim(),
        content_type: contentType,
        status: "draft",
        created_by: user.id,
      })
      .select("id")
      .single();

    if (contentError || !newContent) {
      setError(contentError?.message ?? "Gagal membuat konten.");
      return;
    }

    const platformRecords = selectedPlatforms.map((platform) => ({
      content_id: newContent.id,
      platform,
      scheduled_at: platformSchedules[platform]
        ? new Date(platformSchedules[platform]).toISOString()
        : null,
      status: "pending",
    }));

    const { error: platformError } = await supabase
      .from("content_platforms")
      .insert(platformRecords);

    if (platformError) {
      setError(
        `Konten tersimpan, tetapi platform gagal disimpan: ${platformError.message}`,
      );
      return;
    }

    setTitle("");
    setContentType("post");
    setSelectedPlatforms([]);
    setPlatformSchedules({});
    setShowForm(false);
    setError("");

    await fetchContents();
  }

  return (
    <AppShell>
      <div className="mx-auto max-w-[1400px] space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row">
          <div>
            <h1 className="text-2xl font-bold">Content Management</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Workspace: {activeWorkspace?.name ?? "Memuat..."}
            </p>
          </div>

          <button
            onClick={() => setShowForm(!showForm)}
            className="flex items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-white"
          >
            <Plus size={18} />
            Create Content
          </button>
        </div>

        {showForm && (
          <form
            onSubmit={handleCreateContent}
            className="space-y-4 rounded-2xl border border-border bg-card p-5"
          >
            <h2 className="font-bold">Buat Konten Baru</h2>

            <input
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Judul konten"
              className="w-full rounded-xl border border-border bg-background p-3 text-sm"
            />

            <select
              value={contentType}
              onChange={(e) => setContentType(e.target.value)}
              className="w-full rounded-xl border border-border bg-background p-3 text-sm"
            >
              <option value="post">Post</option>
              <option value="carousel">Carousel</option>
              <option value="reels">Reels</option>
              <option value="video">Video</option>
              <option value="story">Story</option>
            </select>
            {selectedPlatforms.length > 0 && (
              <div className="space-y-3">
                <label className="text-sm font-semibold">
                  Jadwal Publikasi per Platform
                </label>

                {selectedPlatforms.map((platform) => (
                  <div
                    key={platform}
                    className="rounded-xl border border-border p-4"
                  >
                    <label className="mb-2 block text-sm font-medium capitalize">
                      {platform}
                    </label>

                    <input
                      type="datetime-local"
                      value={platformSchedules[platform] ?? ""}
                      min={new Date().toISOString().slice(0, 16)}
                      onChange={(e) =>
                        setPlatformSchedules((current) => ({
                          ...current,
                          [platform]: e.target.value,
                        }))
                      }
                      className="w-full rounded-xl border border-border bg-background p-3 text-sm"
                    />
                  </div>
                ))}
                <p className="text-xs text-muted-foreground">
                  Jadwal bersifat opsional. Konten tetap berstatus draft sampai
                  disetujui.
                </p>
              </div>
            )}

            <div className="space-y-3">
              <label className="text-sm font-semibold">
                Platform Publikasi
              </label>

              <div className="grid gap-3 sm:grid-cols-3">
                {[
                  { id: "instagram", name: "Instagram" },
                  { id: "tiktok", name: "TikTok" },
                  { id: "facebook", name: "Facebook" },
                ].map((platform) => (
                  <label
                    key={platform.id}
                    className="flex cursor-pointer items-center gap-3 rounded-xl border border-border p-4"
                  >
                    <input
                      type="checkbox"
                      checked={selectedPlatforms.includes(platform.id)}
                      onChange={(e) => {
                        setSelectedPlatforms((current) =>
                          e.target.checked
                            ? [...current, platform.id]
                            : current.filter((item) => item !== platform.id),
                        );
                      }}
                    />
                    <span className="text-sm font-medium">{platform.name}</span>
                  </label>
                ))}
              </div>
            </div>

            <button
              type="submit"
              className="rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-white"
            >
              Simpan Draft
            </button>
          </form>
        )}

        {error && (
          <p className="rounded-xl bg-red-500/10 p-3 text-sm text-red-500">
            {error}
          </p>
        )}

        <div className="flex items-center gap-3 rounded-xl border border-border bg-card px-4 py-3">
          <Search size={18} className="text-muted-foreground" />
          <input
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Cari konten..."
            className="w-full bg-transparent text-sm outline-none"
          />
        </div>

        {loading || workspaceLoading ? (
          <p className="text-sm text-muted-foreground">Memuat konten...</p>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
            {contents
              .filter((content) =>
                content.title.toLowerCase().includes(search.toLowerCase()),
              )
              .map((content) => (
                <div
                  key={content.id}
                  className="rounded-2xl border border-border bg-card p-5"
                >
                  <h3 className="font-semibold">{content.title}</h3>
                  <div className="mt-5 flex justify-between">
                    <span className="rounded-full bg-primary/10 px-3 py-1 text-xs text-primary">
                      {content.status}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {new Date(content.created_at).toLocaleDateString("id-ID")}
                    </span>
                  </div>
                </div>
              ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
