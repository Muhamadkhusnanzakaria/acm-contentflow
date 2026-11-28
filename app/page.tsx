
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import Link from "next/link";
import {
  CalendarDays,
  FileText,
  Clock,
  CheckCircle2,
  ArrowUpRight,
  Video,
  Activity,
  Globe,
  Plus,
  ChevronRight,
  RefreshCw,
} from "lucide-react";

import AppShell from "./component/layout/app-shell";
import { createClient } from "@/lib/supabase/client";
import { useWorkspace } from "./providers/workspace-provider";

type Content = {
  id: string;
  title: string;
  status: string;
};

type PlatformSchedule = {
  id: string;
  content_id: string;
  platform: string;
  scheduled_at: string | null;
  status: string;
};

type ActivityItem = {
  id: string;
  content_id: string | null;
  action: string;
  details: Record<string, unknown> | null;
  created_at: string;
};

export default function DashboardPage() {
  const supabase = useMemo(() => createClient(), []);
  const { activeWorkspace, loading: workspaceLoading } = useWorkspace();

  const [now, setNow] = useState<Date | null>(null);
  const [contents, setContents] = useState<Content[]>([]);
  const [schedules, setSchedules] = useState<PlatformSchedule[]>([]);
  const [activities, setActivities] = useState<ActivityItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  const requestIdRef = useRef(0);

  const fetchDashboard = useCallback(async () => {
    const requestId = ++requestIdRef.current;

    if (!activeWorkspace?.id) {
      setContents([]);
      setSchedules([]);
      setActivities([]);
      setError("");
      setLoading(false);
      return;
    }

    const workspaceId = activeWorkspace.id;

    setLoading(true);
    setError("");

    try {
      const { data: contentData, error: contentError } = await supabase
        .from("contents")
        .select("id, title, status")
        .eq("workspace_id", workspaceId);

      if (contentError) throw contentError;

      const currentContents = (contentData ?? []) as Content[];
      const contentIds = currentContents.map((item) => item.id);

      const platformQuery =
        contentIds.length > 0
          ? supabase
              .from("content_platforms")
              .select("id, content_id, platform, scheduled_at, status")
              .in("content_id", contentIds)
              .order("scheduled_at", { ascending: true })
          : Promise.resolve({
              data: [] as PlatformSchedule[],
              error: null,
            });

      const activityQuery = supabase
        .from("content_activities")
        .select("id, content_id, action, details, created_at")
        .eq("workspace_id", workspaceId)
        .order("created_at", { ascending: false })
        .limit(5);

      const [
        { data: platformData, error: platformError },
        { data: activityData, error: activityError },
      ] = await Promise.all([platformQuery, activityQuery]);

      if (platformError) throw platformError;
      if (activityError) throw activityError;

      if (requestId !== requestIdRef.current) return;

      setContents(currentContents);
      setSchedules((platformData ?? []) as PlatformSchedule[]);
      setActivities((activityData ?? []) as ActivityItem[]);
    } catch (err) {
      if (requestId !== requestIdRef.current) return;

      console.error("Dashboard fetch error:", err);

      setError(
        err instanceof Error
          ? err.message
          : "Gagal mengambil data dashboard."
      );
    } finally {
      if (requestId === requestIdRef.current) {
        setLoading(false);
      }
    }
  }, [activeWorkspace?.id, supabase]);

  useEffect(() => {
    if (workspaceLoading) return;

    fetchDashboard();

    return () => {
      requestIdRef.current += 1;
    };
  }, [workspaceLoading, fetchDashboard]);

  useEffect(() => {
    setNow(new Date());
  }, []);

  // Statistik konten
  const totalContent = contents.length;

  const inProduction = contents.filter(
    (item) => item.status === "in_production"
  ).length;

  // Konten dihitung Published jika seluruh platform-nya published.
  const publishedContentIds = useMemo(() => {
    const platformByContent = new Map<string, PlatformSchedule[]>();

    schedules.forEach((schedule) => {
      const existing = platformByContent.get(schedule.content_id) ?? [];
      existing.push(schedule);
      platformByContent.set(schedule.content_id, existing);
    });

    return new Set(
      contents
        .filter((content) => {
          const platforms = platformByContent.get(content.id);

          return (
            platforms !== undefined &&
            platforms.length > 0 &&
            platforms.every((platform) => platform.status === "published")
          );
        })
        .map((content) => content.id)
    );
  }, [contents, schedules]);

  const published = publishedContentIds.size;

  // Jadwal mendatang dihitung per platform.
  const upcoming = useMemo(() => {
    if (!now) return [];

    return schedules.filter(
      (item) =>
        item.scheduled_at !== null &&
        new Date(item.scheduled_at).getTime() >= now.getTime() &&
        ["pending", "scheduled"].includes(item.status)
    );
  }, [schedules, now]);

  const statistics = [
    {
      title: "Total Content",
      value: totalContent,
      description: "Total konten",
      icon: FileText,
      color: "text-primary",
      bg: "bg-primary/10",
      accent: "border-l-primary",
    },
    {
      title: "Published",
      value: published,
      description: "Berhasil dipublikasikan",
      icon: CheckCircle2,
      color: "text-success",
      bg: "bg-success/10",
      accent: "border-l-success",
    },
    {
      title: "In Production",
      value: inProduction,
      description: "Sedang dikerjakan",
      icon: Clock,
      color: "text-warning",
      bg: "bg-warning/10",
      accent: "border-l-warning",
    },
    {
      title: "Scheduled",
      value: upcoming.length,
      description: "Jadwal mendatang",
      icon: CalendarDays,
      color: "text-blue-500",
      bg: "bg-blue-500/10",
      accent: "border-l-blue-500",
    },
  ];

  const contentMap = useMemo(
    () => new Map(contents.map((item) => [item.id, item.title])),
    [contents]
  );

  function getPlatformIcon(platform: string) {
    switch (platform.toLowerCase()) {
      case "instagram":
        return Globe;
      case "tiktok":
        return Video;
      case "facebook":
        return Globe;
      default:
        return FileText;
    }
  }

  function getActionLabel(action: string) {
    const labels: Record<string, string> = {
      approved: "menyetujui konten",
      rejected: "menolak konten",
      created: "membuat konten",
      submitted: "mengirim konten untuk diperiksa",
    };

    return labels[action] ?? action.replaceAll("_", " ");
  }

  function formatDate(date: string) {
    return new Date(date).toLocaleString("id-ID", {
      day: "numeric",
      month: "short",
      hour: "2-digit",
      minute: "2-digit",
    });
  }

  const greetingDate = now
    ? now.toLocaleDateString("id-ID", {
        weekday: "long",
        day: "numeric",
        month: "long",
        year: "numeric",
      })
    : "Memuat tanggal...";

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-[1600px] space-y-6 sm:space-y-8">
        {/* Welcome section */}
        <section className="relative overflow-hidden rounded-2xl border border-border bg-card p-5 sm:p-7 lg:p-8">
          <div className="pointer-events-none absolute -right-12 -top-16 h-48 w-48 rounded-full bg-primary/10 blur-3xl sm:h-64 sm:w-64" />

          <div className="relative flex flex-col justify-between gap-5 sm:flex-row sm:items-center">
            <div className="min-w-0">
              <div className="mb-3 flex items-center gap-2 text-xs font-medium text-muted-foreground sm:text-sm">
                <CalendarDays size={15} />
                <span>{greetingDate}</span>
              </div>

              <h1 className="text-2xl font-bold tracking-tight sm:text-3xl lg:text-4xl">
                Welcome back,
                <span className="text-primary"> ACM Team!</span>
              </h1>

              <p className="mt-2 max-w-xl text-sm leading-relaxed text-muted-foreground">
                Pantau aktivitas, kelola konten, dan pastikan seluruh jadwal
                publikasi berjalan sesuai rencana.
              </p>

              <div className="mt-4 inline-flex max-w-full items-center gap-2 rounded-full bg-muted px-3 py-1.5 text-xs font-medium text-foreground">
                <span className="h-2 w-2 shrink-0 rounded-full bg-success" />
                <span className="truncate">
                  {activeWorkspace?.name ?? "Memuat workspace..."}
                </span>
              </div>
            </div>

            <Link
              href="/contents"
              className="inline-flex min-h-12 w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-white shadow-sm transition hover:opacity-90 sm:w-auto"
            >
              <Plus size={18} />
              Create New Content
            </Link>
          </div>
        </section>

        {/* Error message */}
        {error && (
          <div
            role="alert"
            className="flex flex-col gap-3 rounded-xl border border-red-500/20 bg-red-500/10 p-4 text-sm text-red-500 sm:flex-row sm:items-center sm:justify-between"
          >
            <span>{error}</span>

            <button
              type="button"
              onClick={fetchDashboard}
              className="inline-flex min-h-10 items-center gap-2 font-semibold underline"
            >
              <RefreshCw size={15} />
              Coba lagi
            </button>
          </div>
        )}

        {/* Statistics */}
        <section>
          <div className="mb-4 flex items-end justify-between gap-3">
            <div>
              <h2 className="text-base font-bold sm:text-lg">
                Content Overview
              </h2>
              <p className="mt-1 text-xs text-muted-foreground sm:text-sm">
                Ringkasan performa workspace
              </p>
            </div>

            <span className="shrink-0 text-xs text-muted-foreground">
              {now
                ? now.toLocaleDateString("id-ID", {
                    month: "long",
                    year: "numeric",
                  })
                : "Memuat..."}
            </span>
          </div>

          <div className="grid grid-cols-2 gap-3 sm:gap-4 xl:grid-cols-4">
            {statistics.map((item) => (
              <div
                key={item.title}
                className={`min-w-0 rounded-2xl border border-border border-l-[3px] ${item.accent} bg-card p-3.5 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md sm:p-5`}
              >
                <div className="flex items-start justify-between gap-2">
                  <p className="text-xs font-medium leading-snug text-muted-foreground sm:text-sm">
                    {item.title}
                  </p>

                  <div
                    className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-xl sm:h-10 sm:w-10 ${item.bg} ${item.color}`}
                  >
                    <item.icon size={18} />
                  </div>
                </div>

                <h3 className="mt-4 text-2xl font-bold tabular-nums sm:mt-5 sm:text-3xl">
                  {loading || workspaceLoading ? "..." : item.value}
                </h3>

                <p className="mt-1.5 text-[10px] leading-relaxed text-muted-foreground sm:text-xs">
                  {item.description}
                </p>
              </div>
            ))}
          </div>
        </section>

        {/* Main dashboard content */}
        <section className="grid min-w-0 grid-cols-1 gap-5 xl:grid-cols-3">
          {/* Upcoming content */}
          <div className="min-w-0 rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-5 xl:col-span-2">
            <div className="mb-5 flex items-center justify-between gap-3">
              <div>
                <h2 className="font-bold sm:text-lg">Upcoming Content</h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  Jadwal publikasi mendatang
                </p>
              </div>

              <Link
                href="/calendar"
                className="inline-flex shrink-0 items-center gap-1 text-xs font-semibold text-primary hover:underline"
              >
                View Calendar
                <ArrowUpRight size={15} />
              </Link>
            </div>

            {loading || workspaceLoading ? (
              <div className="space-y-3">
                {[1, 2, 3].map((item) => (
                  <div
                    key={item}
                    className="h-[76px] animate-pulse rounded-xl bg-muted"
                  />
                ))}
              </div>
            ) : upcoming.length === 0 ? (
              <div className="rounded-xl border border-dashed border-border px-4 py-10 text-center">
                <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-muted text-muted-foreground">
                  <CalendarDays size={22} />
                </div>

                <p className="mt-3 text-sm font-semibold">
                  Belum ada jadwal publikasi
                </p>

                <p className="mt-1 text-xs text-muted-foreground">
                  Jadwal konten berikutnya akan muncul di sini.
                </p>

                <Link
                  href="/calendar"
                  className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-primary"
                >
                  Buka kalender
                  <ChevronRight size={14} />
                </Link>
              </div>
            ) : (
              <div className="space-y-3">
                {upcoming.slice(0, 5).map((item) => {
                  const PlatformIcon = getPlatformIcon(item.platform);

                  return (
                    <div
                      key={item.id}
                      className="flex min-w-0 items-center gap-3 rounded-xl border border-border p-3 transition hover:bg-muted/50 sm:gap-4 sm:p-4"
                    >
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-primary/10 text-primary sm:h-12 sm:w-12">
                        <PlatformIcon size={21} />
                      </div>

                      <div className="min-w-0 flex-1">
                        <h3 className="truncate text-sm font-semibold">
                          {contentMap.get(item.content_id) ?? "Konten"}
                        </h3>

                        <p className="mt-1 text-xs capitalize text-muted-foreground">
                          {item.platform}
                        </p>

                        <p className="mt-1 text-[11px] text-muted-foreground sm:hidden">
                          {formatDate(item.scheduled_at!)}
                        </p>
                      </div>

                      <div className="hidden shrink-0 text-right sm:block">
                        <p className="text-sm font-semibold">
                          {formatDate(item.scheduled_at!)}
                        </p>

                        <span className="mt-1 inline-block rounded-full bg-blue-500/10 px-2.5 py-1 text-[10px] font-medium capitalize text-blue-500">
                          {item.status}
                        </span>
                      </div>

                      <div className="flex shrink-0 flex-col items-end gap-1 sm:hidden">
                        <span className="rounded-full bg-blue-500/10 px-2 py-1 text-[10px] font-medium capitalize text-blue-500">
                          {item.status}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* Recent activity */}
          <div className="min-w-0 rounded-2xl border border-border bg-card p-4 shadow-sm sm:p-5">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="font-bold sm:text-lg">Recent Activity</h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  Aktivitas terbaru workspace
                </p>
              </div>

              <div className="flex h-9 w-9 items-center justify-center rounded-xl bg-primary/10 text-primary">
                <Activity size={18} />
              </div>
            </div>

            {loading || workspaceLoading ? (
              <div className="mt-6 space-y-5">
                {[1, 2, 3].map((item) => (
                  <div key={item} className="flex gap-3">
                    <div className="h-9 w-9 shrink-0 animate-pulse rounded-full bg-muted" />
                    <div className="flex-1 space-y-2">
                      <div className="h-3 w-3/4 animate-pulse rounded bg-muted" />
                      <div className="h-3 w-1/2 animate-pulse rounded bg-muted" />
                    </div>
                  </div>
                ))}
              </div>
            ) : activities.length === 0 ? (
              <div className="py-10 text-center">
                <Activity
                  size={28}
                  className="mx-auto text-muted-foreground"
                />

                <p className="mt-3 text-sm font-medium">
                  Belum ada aktivitas
                </p>

                <p className="mt-1 text-xs text-muted-foreground">
                  Aktivitas workspace akan muncul di sini.
                </p>
              </div>
            ) : (
              <div className="mt-6">
                {activities.map((activity, index) => (
                  <div key={activity.id} className="relative flex gap-3 pb-6 last:pb-0">
                    {index !== activities.length - 1 && (
                      <div className="absolute bottom-0 left-[17px] top-9 w-px bg-border" />
                    )}

                    <div className="relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-primary/10 bg-primary/10 text-primary">
                      <Activity size={16} />
                    </div>

                    <div className="min-w-0 flex-1 pt-0.5">
                      <p className="text-sm leading-relaxed">
                        <strong>Anggota tim</strong>{" "}
                        {getActionLabel(activity.action)}{" "}
                        <strong className="break-words">
                          {contentMap.get(activity.content_id ?? "") ??
                            "konten"}
                        </strong>
                        .
                      </p>

                      <p className="mt-1.5 text-[11px] text-muted-foreground">
                        {new Date(activity.created_at).toLocaleString(
                          "id-ID",
                          {
                            day: "numeric",
                            month: "short",
                            hour: "2-digit",
                            minute: "2-digit",
                          }
                        )}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>

        {/* Quick navigation */}
        <section className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          <Link
            href="/contents"
            className="group flex min-h-20 items-center justify-between gap-2 rounded-xl border border-border bg-card p-3 transition hover:border-primary/40 hover:bg-primary/[0.03] sm:p-4"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                <FileText size={18} />
              </div>
              <span className="text-xs font-semibold sm:text-sm">
                Content Management
              </span>
            </div>
            <ChevronRight
              size={16}
              className="shrink-0 text-muted-foreground transition group-hover:translate-x-1"
            />
          </Link>

          <Link
            href="/calendar"
            className="group flex min-h-20 items-center justify-between gap-2 rounded-xl border border-border bg-card p-3 transition hover:border-primary/40 hover:bg-primary/[0.03] sm:p-4"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-blue-500/10 text-blue-500">
                <CalendarDays size={18} />
              </div>
              <span className="text-xs font-semibold sm:text-sm">
                Content Calendar
              </span>
            </div>
            <ChevronRight
              size={16}
              className="shrink-0 text-muted-foreground transition group-hover:translate-x-1"
            />
          </Link>

          <Link
            href="/approvals"
            className="group flex min-h-20 items-center justify-between gap-2 rounded-xl border border-border bg-card p-3 transition hover:border-primary/40 hover:bg-primary/[0.03] sm:p-4"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-success/10 text-success">
                <CheckCircle2 size={18} />
              </div>
              <span className="text-xs font-semibold sm:text-sm">
                Approval Center
              </span>
            </div>
            <ChevronRight
              size={16}
              className="shrink-0 text-muted-foreground transition group-hover:translate-x-1"
            />
          </Link>

          <Link
            href="/media"
            className="group flex min-h-20 items-center justify-between gap-2 rounded-xl border border-border bg-card p-3 transition hover:border-primary/40 hover:bg-primary/[0.03] sm:p-4"
          >
            <div className="flex min-w-0 items-center gap-2.5">
              <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-warning/10 text-warning">
                <Video size={18} />
              </div>
              <span className="text-xs font-semibold sm:text-sm">
                Media Library
              </span>
            </div>
            <ChevronRight
              size={16}
              className="shrink-0 text-muted-foreground transition group-hover:translate-x-1"
            />
          </Link>
        </section>
      </div>
    </AppShell>
  );
}
