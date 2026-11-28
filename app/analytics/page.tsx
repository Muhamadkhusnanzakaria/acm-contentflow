"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  Activity,
  ArrowLeft,
  CalendarDays,
  CheckCircle2,
  Clock3,
  FileText,
  RefreshCw,
  TrendingUp,
  XCircle,
} from "lucide-react";
import { SiFacebook, SiInstagram, SiTiktok } from "react-icons/si";
import { useRouter } from "next/navigation";

import AppShell from "../component/layout/app-shell";
import { createClient } from "@/lib/supabase/client";
import { useWorkspace } from "../providers/workspace-provider";

type ContentRecord = {
  id: string;
  title: string;
  status: string;
};

type PlatformRecord = {
  id: string;
  content_id: string;
  platform: string;
  scheduled_at: string | null;
  status: string;
};

type PeriodFilter = "30" | "90" | "all";

const PLATFORM_NAMES = ["instagram", "facebook", "tiktok"] as const;

export default function AnalyticsPage() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const { activeWorkspace, loading: workspaceLoading } = useWorkspace();

  const [contents, setContents] = useState<ContentRecord[]>([]);
  const [platforms, setPlatforms] = useState<PlatformRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [period, setPeriod] = useState<PeriodFilter>("30");
  const [now, setNow] = useState<Date | null>(null);

  useEffect(() => {
    setNow(new Date());
  }, []);

  const fetchAnalytics = useCallback(async () => {
    if (!activeWorkspace?.id) {
      setContents([]);
      setPlatforms([]);
      setLoading(false);
      setError("");
      return;
    }

    setLoading(true);
    setError("");

    try {
      const { data: contentData, error: contentError } = await supabase
        .from("contents")
        .select("id, title, status")
        .eq("workspace_id", activeWorkspace.id);

      if (contentError) throw contentError;

      const currentContents = (contentData ?? []) as ContentRecord[];
      const contentIds = currentContents.map((item) => item.id);

      let platformData: PlatformRecord[] = [];

      if (contentIds.length > 0) {
        const { data, error: platformError } = await supabase
          .from("content_platforms")
          .select("id, content_id, platform, scheduled_at, status")
          .in("content_id", contentIds);

        if (platformError) throw platformError;
        platformData = (data ?? []) as PlatformRecord[];
      }

      setContents(currentContents);
      setPlatforms(platformData);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal memuat data analytics."
      );
    } finally {
      setLoading(false);
    }
  }, [activeWorkspace?.id, supabase]);

  useEffect(() => {
    if (!workspaceLoading) fetchAnalytics();
  }, [workspaceLoading, activeWorkspace?.id, fetchAnalytics]);

  const cutoff = useMemo(() => {
    if (period === "all" || !now) return null;
    const date = new Date(now.getTime());
    date.setDate(date.getDate() - Number(period));
    date.setHours(0, 0, 0, 0);
    return date;
  }, [period, now]);

  const periodPlatforms = useMemo(() => {
    if (!cutoff) return platforms;
    return platforms.filter((item) => {
      if (!item.scheduled_at) return false;
      return new Date(item.scheduled_at).getTime() >= cutoff.getTime();
    });
  }, [platforms, cutoff]);

  const publishedCount = platforms.filter(
    (item) => item.status === "published"
  ).length;
  const pendingCount = platforms.filter(
    (item) => item.status === "pending" || item.status === "scheduled"
  ).length;
  const failedCount = platforms.filter(
    (item) => item.status === "failed"
  ).length;

  const publishedContentCount = useMemo(() => {
    const byContent = new Map<string, PlatformRecord[]>();
    platforms.forEach((item) => {
      const group = byContent.get(item.content_id) ?? [];
      group.push(item);
      byContent.set(item.content_id, group);
    });

    return contents.filter((content) => {
      const rows = byContent.get(content.id);
      return Boolean(rows?.length) && rows!.every((row) => row.status === "published");
    }).length;
  }, [contents, platforms]);

  const platformBreakdown = useMemo(() => {
    return PLATFORM_NAMES.map((platform) => {
      const rows = periodPlatforms.filter(
        (item) => item.platform.toLowerCase() === platform
      );
      return {
        platform,
        total: rows.length,
        published: rows.filter((item) => item.status === "published").length,
        pending: rows.filter((item) => ["pending", "scheduled"].includes(item.status)).length,
        failed: rows.filter((item) => item.status === "failed").length,
      };
    });
  }, [periodPlatforms]);

  const maxPlatformTotal = Math.max(1, ...platformBreakdown.map((item) => item.total));

  const monthlyTrend = useMemo(() => {
    if (!now) return [];

    const months = Array.from({ length: 6 }, (_, index) => {
      const date = new Date(now.getFullYear(), now.getMonth() - (5 - index), 1);
      return {
        key: `${date.getFullYear()}-${date.getMonth()}`,
        label: date.toLocaleDateString("id-ID", { month: "short" }),
        year: date.getFullYear(),
        month: date.getMonth(),
        total: 0,
        published: 0,
        failed: 0,
      };
    });

    platforms.forEach((item) => {
      if (!item.scheduled_at) return;
      const date = new Date(item.scheduled_at);
      const month = months.find(
        (entry) => entry.year === date.getFullYear() && entry.month === date.getMonth()
      );
      if (!month) return;
      month.total += 1;
      if (item.status === "published") month.published += 1;
      if (item.status === "failed") month.failed += 1;
    });

    return months;
  }, [platforms, now]);

  const maxMonthlyTotal = Math.max(1, ...monthlyTrend.map((item) => item.total));

  function PlatformLogo({ platform, size = 18 }: { platform: string; size?: number }) {
    switch (platform) {
      case "instagram":
        return <SiInstagram size={size} />;
      case "facebook":
        return <SiFacebook size={size} />;
      case "tiktok":
        return <SiTiktok size={size} />;
      default:
        return <Activity size={size} />;
    }
  }

  function platformTone(platform: string) {
    switch (platform) {
      case "instagram":
        return "text-pink-600 bg-pink-500/10";
      case "facebook":
        return "text-blue-600 bg-blue-500/10";
      case "tiktok":
        return "text-foreground bg-muted";
      default:
        return "text-primary bg-primary/10";
    }
  }

  const contentStatusCounts = useMemo(() => {
    const counts = new Map<string, number>();
    contents.forEach((item) => {
      counts.set(item.status, (counts.get(item.status) ?? 0) + 1);
    });
    return Array.from(counts.entries()).sort((a, b) => b[1] - a[1]);
  }, [contents]);

  const maxContentStatus = Math.max(1, ...contentStatusCounts.map((item) => item[1]));

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-[1500px] space-y-5 sm:space-y-7">
        <button
          type="button"
          onClick={() => router.push("/")}
          className="inline-flex min-h-10 items-center gap-2 text-sm font-medium text-muted-foreground transition hover:text-primary"
        >
          <ArrowLeft size={18} />
          Kembali ke Dashboard
        </button>

        <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div className="min-w-0">
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-primary">
              <TrendingUp size={15} />
              Workspace Insights
            </div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Analytics
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Ringkasan data konten dan aktivitas penjadwalan{" "}
              <span className="font-semibold text-foreground">
                {activeWorkspace?.name ?? "workspace"}
              </span>
            </p>
          </div>

          <div className="flex flex-col gap-2 sm:flex-row">
            <select
              value={period}
              onChange={(event) => setPeriod(event.target.value as PeriodFilter)}
              className="min-h-11 rounded-xl border border-border bg-card px-3 text-sm"
              aria-label="Pilih periode analytics"
            >
              <option value="30">30 hari terakhir</option>
              <option value="90">90 hari terakhir</option>
              <option value="all">Semua waktu</option>
            </select>
            <button
              type="button"
              onClick={fetchAnalytics}
              disabled={loading || workspaceLoading}
              className="inline-flex min-h-11 items-center justify-center gap-2 rounded-xl border border-border bg-card px-4 text-sm font-semibold transition hover:bg-muted disabled:opacity-50"
            >
              <RefreshCw size={16} className={loading ? "animate-spin" : ""} />
              Refresh
            </button>
          </div>
        </section>

        <div className="rounded-xl border border-blue-500/20 bg-blue-500/5 px-4 py-3 text-xs leading-relaxed text-blue-700 dark:text-blue-300">
          Analytics ini dihitung dari data tabel <strong>contents</strong> dan{" "}
          <strong>content_platforms</strong>. Grafik bulanan menggunakan tanggal{" "}
          <strong>scheduled_at</strong>, bukan waktu publikasi aktual. Data reach,
          impressions, likes, dan engagement belum ditampilkan karena belum
          tersedia pada sumber data yang diberikan.
        </div>

        {error && (
          <div role="alert" className="flex flex-col gap-3 rounded-xl border border-red-500/20 bg-red-500/5 p-4 text-sm text-red-600 sm:flex-row sm:items-center sm:justify-between">
            <span className="break-words">{error}</span>
            <button type="button" onClick={fetchAnalytics} className="inline-flex min-h-9 items-center gap-2 font-semibold underline">
              <RefreshCw size={14} /> Coba lagi
            </button>
          </div>
        )}

        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4 sm:gap-4">
          <MetricCard label="Total Konten" value={loading ? "—" : contents.length} description="Konten dalam workspace" icon={<FileText size={18} />} tone="primary" />
          <MetricCard label="Konten Published" value={loading ? "—" : publishedContentCount} description="Semua platform konten berstatus published" icon={<CheckCircle2 size={18} />} tone="green" />
          <MetricCard label="Publikasi Pending" value={loading ? "—" : pendingCount} description="Pending atau scheduled" icon={<Clock3 size={18} />} tone="amber" />
          <MetricCard label="Publikasi Failed" value={loading ? "—" : failedCount} description="Publikasi berstatus gagal" icon={<XCircle size={18} />} tone="red" />
        </section>

        <section className="grid min-w-0 grid-cols-1 gap-4 xl:grid-cols-3">
          <div className="min-w-0 rounded-2xl border border-border bg-card p-4 sm:p-5 xl:col-span-2">
            <div className="mb-5 flex items-start justify-between gap-3">
              <div>
                <h2 className="font-bold sm:text-lg">Aktivitas Penjadwalan</h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  Jumlah entri platform berdasarkan bulan scheduled_at
                </p>
              </div>
              <CalendarDays size={19} className="text-muted-foreground" />
            </div>

            {loading ? (
              <div className="h-52 animate-pulse rounded-xl bg-muted" />
            ) : (
              <div className="space-y-4">
                <div className="flex h-48 items-end justify-around gap-2 border-b border-border px-1">
                  {monthlyTrend.map((item) => (
                    <div key={item.key} className="flex h-full min-w-0 flex-1 flex-col items-center justify-end gap-2">
                      <span className="text-[10px] font-semibold tabular-nums text-muted-foreground">
                        {item.total}
                      </span>
                      <div className="flex h-36 w-full max-w-12 items-end overflow-hidden rounded-t-lg bg-muted">
                        <div
                          className="w-full rounded-t-lg bg-primary transition-all"
                          style={{ height: `${(item.total / maxMonthlyTotal) * 100}%`, minHeight: item.total ? "4px" : "0" }}
                          title={`${item.total} entri`}
                        />
                      </div>
                      <span className="text-[10px] font-medium text-muted-foreground">
                        {item.label}
                      </span>
                    </div>
                  ))}
                </div>
                <p className="text-[11px] text-muted-foreground">
                  Menampilkan enam bulan terakhir. Setiap entri mewakili satu platform konten yang memiliki tanggal jadwal.
                </p>
              </div>
            )}
          </div>

          <div className="min-w-0 rounded-2xl border border-border bg-card p-4 sm:p-5">
            <h2 className="font-bold sm:text-lg">Status Konten</h2>
            <p className="mt-1 text-xs text-muted-foreground">Berdasarkan kolom status pada contents</p>

            {loading ? (
              <div className="mt-5 h-40 animate-pulse rounded-xl bg-muted" />
            ) : contentStatusCounts.length === 0 ? (
              <EmptyState text="Belum ada data konten." />
            ) : (
              <div className="mt-5 space-y-4">
                {contentStatusCounts.map(([status, count]) => (
                  <div key={status}>
                    <div className="mb-1.5 flex items-center justify-between gap-2 text-xs">
                      <span className="break-all font-medium capitalize">{status.replaceAll("_", " ")}</span>
                      <span className="tabular-nums text-muted-foreground">{count}</span>
                    </div>
                    <div className="h-2 overflow-hidden rounded-full bg-muted">
                      <div
                        className="h-full rounded-full bg-primary"
                        style={{ width: `${(count / maxContentStatus) * 100}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        <section className="rounded-2xl border border-border bg-card p-4 sm:p-5">
          <div className="mb-5">
            <h2 className="font-bold sm:text-lg">Performa Aktivitas per Platform</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Jumlah entri publikasi menurut platform pada periode terpilih
            </p>
          </div>

          {loading ? (
            <div className="h-40 animate-pulse rounded-xl bg-muted" />
          ) : (
            <div className="grid gap-4 md:grid-cols-3">
              {platformBreakdown.map((item) => (
                <div key={item.platform} className="min-w-0 rounded-xl border border-border p-4">
                  <div className="flex items-center gap-2">
                    <div className={`flex h-9 w-9 items-center justify-center rounded-xl ${platformTone(item.platform)}`}>
                      <PlatformLogo platform={item.platform} />
                    </div>
                    <span className="font-semibold capitalize">{item.platform}</span>
                  </div>
                  <p className="mt-4 text-2xl font-bold tabular-nums">{item.total}</p>
                  <p className="text-xs text-muted-foreground">Total entri platform</p>
                  <div className="mt-4 space-y-2 text-xs">
                    <div className="flex justify-between"><span className="text-muted-foreground">Published</span><strong className="text-green-600">{item.published}</strong></div>
                    <div className="flex justify-between"><span className="text-muted-foreground">Pending / Scheduled</span><strong>{item.pending}</strong></div>
                    <div className="flex justify-between"><span className="text-muted-foreground">Failed</span><strong className="text-red-500">{item.failed}</strong></div>
                  </div>
                  <div className="mt-4 h-2 overflow-hidden rounded-full bg-muted">
                    <div className="h-full rounded-full bg-primary" style={{ width: `${(item.total / maxPlatformTotal) * 100}%` }} />
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {!loading && contents.length === 0 && !error && (
          <EmptyState text="Belum ada konten pada workspace ini. Buat konten terlebih dahulu untuk mulai melihat analytics." />
        )}
      </div>
    </AppShell>
  );
}

function MetricCard({
  label,
  value,
  description,
  icon,
  tone,
}: {
  label: string;
  value: number | string;
  description: string;
  icon: React.ReactNode;
  tone: "primary" | "green" | "amber" | "red";
}) {
  const tones = {
    primary: "bg-primary/10 text-primary",
    green: "bg-green-500/10 text-green-600",
    amber: "bg-amber-500/10 text-amber-600",
    red: "bg-red-500/10 text-red-500",
  };

  return (
    <div className="min-w-0 rounded-2xl border border-border bg-card p-4 sm:p-5">
      <div className={`flex h-9 w-9 items-center justify-center rounded-xl ${tones[tone]}`}>{icon}</div>
      <p className="mt-3 text-xs text-muted-foreground">{label}</p>
      <p className="mt-1 text-2xl font-bold tabular-nums sm:text-3xl">{value}</p>
      <p className="mt-1 text-[10px] leading-relaxed text-muted-foreground sm:text-xs">{description}</p>
    </div>
  );
}

function EmptyState({ text }: { text: string }) {
  return (
    <div className="py-8 text-center text-sm text-muted-foreground">
      <Activity size={25} className="mx-auto mb-2 opacity-60" />
      {text}
    </div>
  );
}

function PlatformLogo({ platform }: { platform: string }) {
  switch (platform) {
    case "instagram":
      return <SiInstagram size={17} />;
    case "facebook":
      return <SiFacebook size={17} />;
    case "tiktok":
      return <SiTiktok size={17} />;
    default:
      return <Activity size={17} />;
  }
}
