"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Search,
  RefreshCw,
  CalendarDays,
  CheckCircle2,
  Clock,
  XCircle,
  Video,
  Send,
  X,
  Camera,
  Users,
} from "lucide-react";

import AppShell from "../component/layout/app-shell";
import { createClient } from "@/lib/supabase/client";
import { useWorkspace } from "../providers/workspace-provider";

type PublishingItem = {
  id: string;
  content_id: string;
  platform: string;
  scheduled_at: string | null;
  status: string;
  title: string;
  content_type: string;
};

type StatusFilter = "all" | "pending" | "published" | "failed";

export default function PublishingPage() {
  const supabase = useMemo(() => createClient(), []);
  const { activeWorkspace, loading: workspaceLoading } = useWorkspace();

  const [items, setItems] = useState<PublishingItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [updatingId, setUpdatingId] = useState<string | null>(null);

  const [search, setSearch] = useState("");
  const [platformFilter, setPlatformFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const fetchPublishing = useCallback(async () => {
    if (!activeWorkspace) {
      setItems([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");

    try {
      const { data: contents, error: contentError } = await supabase
        .from("contents")
        .select("id, title, content_type")
        .eq("workspace_id", activeWorkspace.id);

      if (contentError) throw contentError;

      const contentIds = (contents ?? []).map((item) => item.id);

      if (contentIds.length === 0) {
        setItems([]);
        setLoading(false);
        return;
      }

      const { data: platforms, error: platformError } = await supabase
        .from("content_platforms")
        .select("id, content_id, platform, scheduled_at, status")
        .in("content_id", contentIds)
        .order("scheduled_at", { ascending: true, nullsFirst: false });

      if (platformError) throw platformError;

      const contentMap = new Map(
        (contents ?? []).map((content) => [content.id, content]),
      );

      const result: PublishingItem[] = (platforms ?? []).map((item) => {
        const content = contentMap.get(item.content_id);

        return {
          id: item.id,
          content_id: item.content_id,
          platform: item.platform,
          scheduled_at: item.scheduled_at,
          status: item.status,
          title: content?.title ?? "Konten tanpa judul",
          content_type: content?.content_type ?? "-",
        };
      });

      setItems(result);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal memuat data publikasi.",
      );
    } finally {
      setLoading(false);
    }
  }, [activeWorkspace?.id, supabase]);

  useEffect(() => {
    if (workspaceLoading) return;

    fetchPublishing();
  }, [workspaceLoading, activeWorkspace?.id, fetchPublishing]);

  function getPlatformIcon(platform: string) {
    switch (platform.toLowerCase()) {
      case "instagram":
        return <Camera size={18} />;

      case "facebook":
        return <Users size={18} />;

      case "tiktok":
        return <Video size={18} />;

      default:
        return <Send size={18} />;
    }
  }

  function getPlatformColor(platform: string) {
    switch (platform.toLowerCase()) {
      case "instagram":
        return "bg-pink-500/10 text-pink-500";

      case "facebook":
        return "bg-blue-500/10 text-blue-500";

      case "tiktok":
        return "bg-foreground/10 text-foreground";

      default:
        return "bg-muted text-foreground";
    }
  }

  function getStatus(item: PublishingItem) {
    if (item.status === "published") {
      return {
        label: "Published",
        className: "bg-green-500/10 text-green-600",
        icon: <CheckCircle2 size={14} />,
      };
    }

    if (item.status === "failed") {
      return {
        label: "Failed",
        className: "bg-red-500/10 text-red-500",
        icon: <XCircle size={14} />,
      };
    }

    if (item.scheduled_at) {
      return {
        label: "Scheduled",
        className: "bg-blue-500/10 text-blue-500",
        icon: <CalendarDays size={14} />,
      };
    }

    return {
      label: "Pending",
      className: "bg-yellow-500/10 text-yellow-600",
      icon: <Clock size={14} />,
    };
  }

  function formatDate(value: string | null) {
    if (!value) return "Belum dijadwalkan";

    return new Date(value).toLocaleString("id-ID", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  }

  function toDateTimeLocal(value: string | null) {
    if (!value) return "";

    const date = new Date(value);
    const offset = date.getTimezoneOffset() * 60000;

    return new Date(date.getTime() - offset).toISOString().slice(0, 16);
  }

  async function updatePublishing(
    item: PublishingItem,
    changes: {
      status?: string;
      scheduled_at?: string | null;
    },
    successMessage: string,
  ) {
    setUpdatingId(item.id);
    setError("");
    setMessage("");

    try {
      const { error: updateError } = await supabase
        .from("content_platforms")
        .update(changes)
        .eq("id", item.id);

      if (updateError) throw updateError;

      setMessage(successMessage);
      await fetchPublishing();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal memperbarui publikasi.",
      );
    } finally {
      setUpdatingId(null);
    }
  }

  async function handleMarkPublished(item: PublishingItem) {
    const confirmed = window.confirm(
      `Tandai "${item.title}" di ${item.platform} sebagai sudah dipublikasikan?`,
    );

    if (!confirmed) return;

    await updatePublishing(
      item,
      {
        status: "published",
      },
      "Status publikasi berhasil diperbarui.",
    );
  }

  async function handleMarkFailed(item: PublishingItem) {
    const confirmed = window.confirm(
      `Tandai publikasi "${item.title}" di ${item.platform} sebagai gagal?`,
    );

    if (!confirmed) return;

    await updatePublishing(
      item,
      {
        status: "failed",
      },
      "Publikasi berhasil ditandai sebagai gagal.",
    );
  }

  async function handleCancelSchedule(item: PublishingItem) {
    const confirmed = window.confirm(
      `Batalkan jadwal publikasi "${item.title}" di ${item.platform}?`,
    );

    if (!confirmed) return;

    await updatePublishing(
      item,
      {
        status: "pending",
        scheduled_at: null,
      },
      "Jadwal publikasi berhasil dibatalkan.",
    );
  }

  async function handleSchedule(item: PublishingItem, value: string) {
    if (!value) return;

    const selectedDate = new Date(value);

    if (Number.isNaN(selectedDate.getTime())) {
      setError("Tanggal publikasi tidak valid.");
      return;
    }

    if (selectedDate.getTime() <= Date.now()) {
      setError("Jadwal publikasi harus berada di masa depan.");
      return;
    }

    await updatePublishing(
      item,
      {
        scheduled_at: selectedDate.toISOString(),
        status: "pending",
      },
      "Jadwal publikasi berhasil disimpan.",
    );
  }

  const filteredItems = items.filter((item) => {
    const matchesSearch = item.title
      .toLowerCase()
      .includes(search.toLowerCase());

    const matchesPlatform =
      platformFilter === "all" ||
      item.platform.toLowerCase() === platformFilter;

    const matchesStatus =
      statusFilter === "all" ||
      (statusFilter === "pending" && item.status === "pending") ||
      (statusFilter === "published" && item.status === "published") ||
      (statusFilter === "failed" && item.status === "failed");

    return matchesSearch && matchesPlatform && matchesStatus;
  });

  const stats = {
    total: items.length,
    pending: items.filter((item) => item.status === "pending").length,
    published: items.filter((item) => item.status === "published").length,
    failed: items.filter((item) => item.status === "failed").length,
  };

  return (
    <AppShell>
      <div className="mx-auto max-w-[1400px] space-y-6">
        {/* Header */}
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-2xl font-bold">Publishing Management</h1>

            <p className="mt-1 text-sm text-muted-foreground">
              Workspace: {activeWorkspace?.name ?? "Memuat..."}
            </p>

            <p className="mt-1 text-sm text-muted-foreground">
              Kelola jadwal dan status publikasi konten.
            </p>
          </div>

          <button
            type="button"
            onClick={fetchPublishing}
            disabled={loading}
            className="flex items-center justify-center gap-2 rounded-xl border border-border px-4 py-3 text-sm font-medium hover:bg-muted disabled:opacity-50"
          >
            <RefreshCw size={17} className={loading ? "animate-spin" : ""} />
            Refresh
          </button>
        </div>

        {/* Statistik */}
        <div className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <div className="rounded-2xl border border-border bg-card p-4">
            <p className="text-sm text-muted-foreground">Total Publikasi</p>
            <p className="mt-2 text-2xl font-bold">{stats.total}</p>
          </div>

          <div className="rounded-2xl border border-border bg-card p-4">
            <p className="text-sm text-muted-foreground">Pending</p>
            <p className="mt-2 text-2xl font-bold text-yellow-600">
              {stats.pending}
            </p>
          </div>

          <div className="rounded-2xl border border-border bg-card p-4">
            <p className="text-sm text-muted-foreground">Published</p>
            <p className="mt-2 text-2xl font-bold text-green-600">
              {stats.published}
            </p>
          </div>

          <div className="rounded-2xl border border-border bg-card p-4">
            <p className="text-sm text-muted-foreground">Failed</p>
            <p className="mt-2 text-2xl font-bold text-red-500">
              {stats.failed}
            </p>
          </div>
        </div>

        {/* Pesan */}
        {error && (
          <div className="rounded-xl bg-red-500/10 p-3 text-sm text-red-500">
            {error}
          </div>
        )}

        {message && (
          <div className="rounded-xl bg-green-500/10 p-3 text-sm text-green-600">
            {message}
          </div>
        )}

        {/* Filter */}
        <div className="space-y-4 rounded-2xl border border-border bg-card p-4">
          <div className="flex items-center gap-3 rounded-xl border border-border px-4 py-3">
            <Search size={18} className="text-muted-foreground" />

            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Cari judul konten..."
              className="w-full bg-transparent text-sm outline-none"
            />
          </div>

          <div className="flex flex-wrap gap-2">
            {[
              { value: "all", label: "Semua Platform" },
              { value: "instagram", label: "Instagram" },
              { value: "tiktok", label: "TikTok" },
              { value: "facebook", label: "Facebook" },
            ].map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setPlatformFilter(option.value)}
                className={`rounded-lg px-4 py-2 text-xs font-medium ${
                  platformFilter === option.value
                    ? "bg-primary text-white"
                    : "border border-border hover:bg-muted"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-2">
            {[
              { value: "all", label: "Semua Status" },
              { value: "pending", label: "Pending" },
              { value: "published", label: "Published" },
              { value: "failed", label: "Failed" },
            ].map((option) => (
              <button
                key={option.value}
                type="button"
                onClick={() => setStatusFilter(option.value as StatusFilter)}
                className={`rounded-lg px-4 py-2 text-xs font-medium ${
                  statusFilter === option.value
                    ? "bg-primary text-white"
                    : "border border-border hover:bg-muted"
                }`}
              >
                {option.label}
              </button>
            ))}
          </div>
        </div>

        {/* Daftar publikasi */}
        {loading || workspaceLoading ? (
          <div className="py-12 text-center text-sm text-muted-foreground">
            Memuat data publikasi...
          </div>
        ) : filteredItems.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border p-10 text-center">
            <CalendarDays size={34} className="mx-auto text-muted-foreground" />

            <h3 className="mt-3 font-semibold">Belum ada data publikasi</h3>

            <p className="mt-1 text-sm text-muted-foreground">
              Konten yang dibuat melalui Content Management akan muncul di sini.
            </p>
          </div>
        ) : (
          <div className="grid gap-4 lg:grid-cols-2">
            {filteredItems.map((item) => {
              const status = getStatus(item);
              const isUpdating = updatingId === item.id;

              return (
                <div
                  key={item.id}
                  className="space-y-4 rounded-2xl border border-border bg-card p-5"
                >
                  {/* Judul dan platform */}
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0">
                      <h3 className="font-semibold">{item.title}</h3>

                      <p className="mt-1 text-xs capitalize text-muted-foreground">
                        {item.content_type}
                      </p>
                    </div>

                    <span
                      className={`flex shrink-0 items-center gap-2 rounded-lg px-3 py-2 text-xs font-semibold capitalize ${getPlatformColor(item.platform)}`}
                    >
                      {getPlatformIcon(item.platform)}
                      {item.platform}
                    </span>
                  </div>

                  {/* Status */}
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <span
                      className={`flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-medium ${status.className}`}
                    >
                      {status.icon}
                      {status.label}
                    </span>

                    <span className="text-xs text-muted-foreground">
                      {formatDate(item.scheduled_at)}
                    </span>
                  </div>

                  {/* Jadwal */}
                  {item.status !== "published" && (
                    <div className="space-y-2 border-t border-border pt-4">
                      <label className="text-xs font-semibold">
                        Atur Jadwal Publikasi
                      </label>

                      <input
                        type="datetime-local"
                        value={toDateTimeLocal(item.scheduled_at)}
                        min={new Date().toISOString().slice(0, 16)}
                        disabled={isUpdating}
                        onChange={(event) =>
                          handleSchedule(item, event.target.value)
                        }
                        className="w-full rounded-xl border border-border bg-background p-3 text-sm disabled:opacity-50"
                      />
                    </div>
                  )}

                  {/* Aksi */}
                  {item.status !== "published" && (
                    <div className="flex flex-wrap gap-2 border-t border-border pt-4">
                      <button
                        type="button"
                        onClick={() => handleMarkPublished(item)}
                        disabled={isUpdating}
                        className="flex flex-1 items-center justify-center gap-2 rounded-xl bg-green-600 px-3 py-2.5 text-xs font-semibold text-white hover:bg-green-700 disabled:opacity-50"
                      >
                        <CheckCircle2 size={15} />
                        Tandai Published
                      </button>

                      <button
                        type="button"
                        onClick={() => handleMarkFailed(item)}
                        disabled={isUpdating}
                        className="flex items-center justify-center gap-2 rounded-xl border border-red-500/30 px-3 py-2.5 text-xs font-semibold text-red-500 hover:bg-red-500/10 disabled:opacity-50"
                      >
                        <XCircle size={15} />
                        Failed
                      </button>

                      {item.scheduled_at && (
                        <button
                          type="button"
                          onClick={() => handleCancelSchedule(item)}
                          disabled={isUpdating}
                          title="Batalkan jadwal"
                          className="flex items-center justify-center rounded-xl border border-border px-3 py-2.5 hover:bg-muted disabled:opacity-50"
                        >
                          <X size={15} />
                        </button>
                      )}
                    </div>
                  )}

                  {isUpdating && (
                    <p className="flex items-center gap-2 text-xs text-muted-foreground">
                      <RefreshCw size={13} className="animate-spin" />
                      Memperbarui publikasi...
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>
    </AppShell>
  );
}
