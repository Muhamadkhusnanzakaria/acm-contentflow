"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowLeft, CalendarDays, CheckCircle2, Clock3, Search,
  RefreshCw, FileText, History, X,
} from "lucide-react";
import { SiFacebook, SiInstagram, SiTiktok } from "react-icons/si";
import { useRouter } from "next/navigation";

import AppShell from "../component/layout/app-shell";
import { createClient } from "@/lib/supabase/client";
import { useWorkspace } from "../providers/workspace-provider";

type HistoryItem = {
  id: string;
  content_id: string;
  platform: string;
  scheduled_at: string | null;
  status: string;
  title: string;
  content_type: string;
};

type StatusFilter = "all" | "published" | "failed";

export default function PublishingHistoryPage() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const { activeWorkspace, loading: workspaceLoading } = useWorkspace();

  const [items, setItems] = useState<HistoryItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [search, setSearch] = useState("");
  const [platformFilter, setPlatformFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState<StatusFilter>("all");

  const fetchHistory = useCallback(async () => {
    if (!activeWorkspace?.id) {
      setItems([]);
      setLoading(false);
      setError("");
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
        return;
      }

      const { data: platforms, error: platformError } = await supabase
        .from("content_platforms")
        .select("id, content_id, platform, scheduled_at, status")
        .in("content_id", contentIds)
        .in("status", ["published", "failed"])
        .order("scheduled_at", { ascending: false, nullsFirst: false });

      if (platformError) throw platformError;

      const contentMap = new Map(
        (contents ?? []).map((content) => [content.id, content])
      );

      setItems(
        (platforms ?? []).map((item) => {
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
        })
      );
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal memuat riwayat publikasi."
      );
    } finally {
      setLoading(false);
    }
  }, [activeWorkspace?.id, supabase]);

  useEffect(() => {
    if (!workspaceLoading) fetchHistory();
  }, [workspaceLoading, activeWorkspace?.id, fetchHistory]);

  function PlatformLogo({ platform }: { platform: string }) {
    switch (platform.toLowerCase()) {
      case "instagram": return <SiInstagram size={17} />;
      case "facebook": return <SiFacebook size={17} />;
      case "tiktok": return <SiTiktok size={17} />;
      default: return <FileText size={17} />;
    }
  }

  function platformColor(platform: string) {
    switch (platform.toLowerCase()) {
      case "instagram": return "bg-pink-500/10 text-pink-600 dark:text-pink-400";
      case "facebook": return "bg-blue-500/10 text-blue-600 dark:text-blue-400";
      case "tiktok": return "bg-slate-900/10 text-slate-800 dark:bg-white/10 dark:text-white";
      default: return "bg-muted text-foreground";
    }
  }

  function formatDate(value: string | null) {
    if (!value) return "Waktu publikasi tidak tersedia";
    return new Date(value).toLocaleString("id-ID", {
      weekday: "short", day: "numeric", month: "short", year: "numeric",
      hour: "2-digit", minute: "2-digit",
    });
  }

  const filteredItems = items.filter((item) => {
    const matchesSearch = item.title.toLowerCase().includes(search.trim().toLowerCase());
    const matchesPlatform = platformFilter === "all" || item.platform.toLowerCase() === platformFilter;
    const matchesStatus = statusFilter === "all" || item.status === statusFilter;
    return matchesSearch && matchesPlatform && matchesStatus;
  });

  const stats = {
    total: items.length,
    published: items.filter((item) => item.status === "published").length,
    failed: items.filter((item) => item.status === "failed").length,
    platforms: new Set(items.map((item) => item.platform.toLowerCase())).size,
  };

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-[1500px] space-y-5 sm:space-y-7">
        <button
          type="button"
          onClick={() => router.push("/")}
          className="inline-flex min-h-10 items-center gap-2 text-sm font-medium text-muted-foreground transition hover:text-primary"
        >
          <ArrowLeft size={18} /> Kembali ke Dashboard
        </button>

        <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-primary">
              <History size={15} /> Publishing
            </div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">Publishing History</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Riwayat hasil publikasi untuk{" "}
              <span className="font-semibold text-foreground">{activeWorkspace?.name ?? "workspace"}</span>
            </p>
          </div>
          <button
            type="button"
            onClick={fetchHistory}
            disabled={loading || workspaceLoading}
            className="inline-flex min-h-11 w-full items-center justify-center gap-2 rounded-xl border border-border bg-card px-4 py-2.5 text-sm font-semibold transition hover:bg-muted disabled:opacity-50 sm:w-auto"
          >
            <RefreshCw size={16} className={loading ? "animate-spin" : ""} /> Refresh
          </button>
        </section>

        {error && (
          <div role="alert" className="flex flex-col gap-3 rounded-xl border border-red-500/20 bg-red-500/5 p-4 text-sm text-red-600 sm:flex-row sm:items-center sm:justify-between">
            <span className="break-words">{error}</span>
            <button type="button" onClick={fetchHistory} className="inline-flex min-h-9 shrink-0 items-center gap-2 font-semibold underline">
              <RefreshCw size={14} /> Coba lagi
            </button>
          </div>
        )}

        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
          <StatCard label="Total riwayat" value={loading ? "—" : stats.total} icon={<History size={18} />} tone="primary" />
          <StatCard label="Berhasil" value={loading ? "—" : stats.published} icon={<CheckCircle2 size={18} />} tone="green" />
          <StatCard label="Gagal" value={loading ? "—" : stats.failed} icon={<X size={18} />} tone="red" />
          <StatCard label="Platform aktif" value={loading ? "—" : stats.platforms} icon={<CalendarDays size={18} />} tone="blue" />
        </section>

        <section className="space-y-4 rounded-2xl border border-border bg-card p-3 sm:p-5">
          <div className="flex min-h-11 min-w-0 items-center gap-2 rounded-xl border border-border px-3">
            <Search size={17} className="shrink-0 text-muted-foreground" />
            <input
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder="Cari judul konten..."
              className="w-full min-w-0 bg-transparent py-2 text-sm outline-none"
            />
            {search && (
              <button type="button" onClick={() => setSearch("")} aria-label="Hapus pencarian" className="text-muted-foreground hover:text-foreground">
                <X size={15} />
              </button>
            )}
          </div>

          <div className="space-y-3">
            <FilterRow
              value={platformFilter}
              onChange={setPlatformFilter}
              options={[
                { value: "all", label: "Semua Platform" },
                { value: "instagram", label: "Instagram" },
                { value: "facebook", label: "Facebook" },
                { value: "tiktok", label: "TikTok" },
              ]}
            />
            <FilterRow
              value={statusFilter}
              onChange={(value) => setStatusFilter(value as StatusFilter)}
              options={[
                { value: "all", label: "Semua Status" },
                { value: "published", label: "Berhasil" },
                { value: "failed", label: "Gagal" },
              ]}
            />
          </div>
        </section>

        <section className="space-y-3">
          <div>
            <h2 className="font-bold sm:text-lg">Riwayat publikasi</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              {loading ? "Memuat data..." : `${filteredItems.length} catatan ditampilkan`}
            </p>
          </div>

          {loading || workspaceLoading ? (
            <div className="grid gap-3 lg:grid-cols-2">
              {[1, 2, 3, 4].map((item) => <div key={item} className="h-32 animate-pulse rounded-2xl border border-border bg-card" />)}
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-border bg-card px-5 py-12 text-center">
              <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground"><History size={23} /></div>
              <h3 className="mt-4 font-semibold">{items.length === 0 ? "Belum ada riwayat publikasi" : "Tidak ada hasil yang cocok"}</h3>
              <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">
                {items.length === 0
                  ? "Konten dengan status Published atau Failed akan tercatat di halaman ini."
                  : "Coba ubah kata kunci pencarian atau filter platform dan status."}
              </p>
              {(search || platformFilter !== "all" || statusFilter !== "all") && (
                <button
                  type="button"
                  onClick={() => { setSearch(""); setPlatformFilter("all"); setStatusFilter("all"); }}
                  className="mt-4 text-sm font-semibold text-primary hover:underline"
                >
                  Reset filter
                </button>
              )}
            </div>
          ) : (
            <div className="grid gap-3 lg:grid-cols-2">
              {filteredItems.map((item) => {
                const published = item.status === "published";
                return (
                  <article key={item.id} className="min-w-0 rounded-2xl border border-border bg-card p-4 shadow-sm transition hover:border-primary/30 sm:p-5">
                    <div className="flex items-start gap-3">
                      <div className={`flex h-11 w-11 shrink-0 items-center justify-center rounded-xl ${platformColor(item.platform)}`}>
                        <PlatformLogo platform={item.platform} />
                      </div>
                      <div className="min-w-0 flex-1">
                        <h3 className="break-words font-semibold leading-snug">{item.title}</h3>
                        <p className="mt-1 text-xs capitalize text-muted-foreground">{item.content_type} · {item.platform}</p>
                      </div>
                      <span className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-2.5 py-1.5 text-[10px] font-semibold ${published ? "bg-green-500/10 text-green-600" : "bg-red-500/10 text-red-500"}`}>
                        {published ? <CheckCircle2 size={12} /> : <X size={12} />}
                        {published ? "Published" : "Failed"}
                      </span>
                    </div>
                    <div className="mt-4 flex items-center gap-2 border-t border-border pt-3 text-xs text-muted-foreground">
                      <Clock3 size={14} className="shrink-0" />
                      <span>{formatDate(item.scheduled_at)}</span>
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}

function StatCard({
  label, value, icon, tone,
}: {
  label: string;
  value: number | string;
  icon: React.ReactNode;
  tone: "primary" | "green" | "red" | "blue";
}) {
  const tones = {
    primary: "bg-primary/10 text-primary",
    green: "bg-green-500/10 text-green-600",
    red: "bg-red-500/10 text-red-500",
    blue: "bg-blue-500/10 text-blue-500",
  };

  return (
    <div className="rounded-2xl border border-border bg-card p-4 sm:p-5">
      <div className={`flex h-9 w-9 items-center justify-center rounded-xl ${tones[tone]}`}>{icon}</div>
      <p className="mt-3 text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums">{value}</p>
    </div>
  );
}

function FilterRow({
  value, onChange, options,
}: {
  value: string;
  onChange: (value: string) => void;
  options: { value: string; label: string }[];
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          onClick={() => onChange(option.value)}
          className={`min-h-9 rounded-lg px-3 py-2 text-xs font-semibold transition ${
            value === option.value
              ? "bg-primary text-white"
              : "border border-border text-muted-foreground hover:bg-muted"
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
