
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

  // Mencegah respons request lama menimpa workspace yang baru dipilih.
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
      // Query pertama: konten milik workspace aktif.
      const { data: contentData, error: contentError } = await supabase
        .from("contents")
        .select("id, title, status")
        .eq("workspace_id", workspaceId);

      if (contentError) throw contentError;

      const currentContents = (contentData ?? []) as Content[];
      const contentIds = currentContents.map((item) => item.id);

      // Query platform dan aktivitas tidak saling bergantung.
      const platformQuery = contentIds.length > 0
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

      // Abaikan hasil jika ada request workspace yang lebih baru.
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
          : "Gagal mengambil data dashboard.",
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

  // Statistik konten.
  const totalContent = contents.length;

  const inProduction = contents.filter(
    (item) => item.status === "in_production",
  ).length;

  // Konten dihitung Published jika memiliki platform dan
  // seluruh platform untuk konten tersebut sudah published.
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
        .map((content) => content.id),
    );
  }, [contents, schedules]);

  const published = publishedContentIds.size;

  // Jadwal mendatang dihitung per platform, bukan per konten.
  const upcoming = useMemo(() => {
    if (!now) return [];

    return schedules.filter(
      (item) =>
        item.scheduled_at !== null &&
        new Date(item.scheduled_at).getTime() >= now.getTime() &&
        ["pending", "scheduled"].includes(item.status),
    );
  }, [schedules, now]);

  const statistics = [
    {
      title: "Total Content",
      value: totalContent,
      description: "Total konten pada workspace ini",
      icon: FileText,
      color: "text-primary",
      bg: "bg-primary/10",
    },
    {
      title: "Published",
      value: published,
      description: "Seluruh platform berhasil dipublikasikan",
      icon: CheckCircle2,
      color: "text-success",
      bg: "bg-success/10",
    },
    {
      title: "In Production",
      value: inProduction,
      description: "Konten sedang dikerjakan",
      icon: Clock,
      color: "text-warning",
      bg: "bg-warning/10",
    },
    {
      title: "Scheduled",
      value: upcoming.length,
      description: "Jadwal mendatang per platform",
      icon: CalendarDays,
      color: "text-blue-500",
      bg: "bg-blue-500/10",
    },
  ];

  const contentMap = useMemo(
    () => new Map(contents.map((item) => [item.id, item.title])),
    [contents],
  );

  function getPlatformIcon(platform: string) {
    switch (platform) {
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

  return (
    <AppShell>
      <div className="mx-auto max-w-[1600px] space-y-8">
        <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <p className="mb-2 text-sm text-muted-foreground">
              {now
                ? now.toLocaleDateString("id-ID", {
                    weekday: "long",
                    day: "numeric",
                    month: "long",
                    year: "numeric",
                  })
                : "Memuat tanggal..."}
            </p>

            <h1 className="text-2xl font-bold sm:text-3xl">
              Welcome back, ACM Team!
            </h1>

            <p className="mt-2 text-sm text-muted-foreground">
              Dashboard workspace: {activeWorkspace?.name ?? "Memuat..."}
            </p>
          </div>

          <Link
            href="/contents"
            className="flex items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-white"
          >
            <FileText size={18} />
            Create New Content
          </Link>
        </section>

        {error && (
          <div
            role="alert"
            className="rounded-xl bg-red-500/10 p-3 text-sm text-red-500"
          >
            {error}
            <button
              type="button"
              onClick={fetchDashboard}
              className="ml-3 font-semibold underline"
            >
              Coba lagi
            </button>
          </div>
        )}

        <section>
          <div className="mb-4 flex items-center justify-between">
            <h2 className="text-base font-bold">Content Overview</h2>
            <span className="text-xs text-muted-foreground">
              {now
                ? now.toLocaleDateString("id-ID", {
                    month: "long",
                    year: "numeric",
                  })
                : "Memuat..."}
            </span>
          </div>

          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
            {statistics.map((item) => (
              <div
                key={item.title}
                className="rounded-2xl border border-border bg-card p-5"
              >
                <div className="flex items-center justify-between">
                  <p className="text-sm text-muted-foreground">{item.title}</p>
                  <div className={`rounded-xl p-2.5 ${item.bg} ${item.color}`}>
                    <item.icon size={20} />
                  </div>
                </div>

                <h3 className="mt-5 text-3xl font-bold">
                  {loading || workspaceLoading ? "..." : item.value}
                </h3>

                <p className="mt-2 text-xs text-muted-foreground">
                  {item.description}
                </p>
              </div>
            ))}
          </div>
        </section>

        <section className="grid grid-cols-1 gap-6 xl:grid-cols-3">
          <div className="rounded-2xl border border-border bg-card p-5 xl:col-span-2">
            <div className="mb-6 flex items-center justify-between">
              <div>
                <h2 className="font-bold">Upcoming Content</h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  Jadwal publikasi mendatang
                </p>
              </div>

              <Link
                href="/calendar"
                className="flex items-center gap-1 text-xs font-semibold text-primary"
              >
                View Calendar
                <ArrowUpRight size={15} />
              </Link>
            </div>

            {loading || workspaceLoading ? (
              <p className="text-sm text-muted-foreground">
                Memuat jadwal...
              </p>
            ) : upcoming.length === 0 ? (
              <p className="rounded-xl border border-dashed border-border p-8 text-center text-sm text-muted-foreground">
                Belum ada jadwal publikasi mendatang.
              </p>
            ) : (
              <div className="space-y-4">
                {upcoming.slice(0, 5).map((item) => {
                  const PlatformIcon = getPlatformIcon(item.platform);

                  return (
                    <div
                      key={item.id}
                      className="flex flex-col gap-3 rounded-xl border border-border p-4 sm:flex-row sm:items-center sm:justify-between"
                    >
                      <div className="flex items-center gap-3">
                        <div className="rounded-xl bg-primary/10 p-3 text-primary">
                          <PlatformIcon size={21} />
                        </div>

                        <div>
                          <h3 className="text-sm font-semibold">
                            {contentMap.get(item.content_id) ?? "Konten"}
                          </h3>
                          <p className="mt-1 text-xs capitalize text-muted-foreground">
                            {item.platform}
                          </p>
                        </div>
                      </div>

                      <div className="flex items-center justify-between gap-3 sm:flex-col sm:items-end">
                        <span className="text-sm font-semibold">
                          {new Date(item.scheduled_at!).toLocaleString(
                            "id-ID",
                            {
                              day: "numeric",
                              month: "short",
                              hour: "2-digit",
                              minute: "2-digit",
                            },
                          )}
                        </span>

                        <span className="rounded-full bg-blue-500/10 px-3 py-1 text-[11px] text-blue-500">
                          {item.status}
                        </span>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          <div className="rounded-2xl border border-border bg-card p-5">
            <h2 className="font-bold">Recent Activity</h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Aktivitas terbaru pada workspace ini
            </p>

            {loading || workspaceLoading ? (
              <p className="mt-6 text-sm text-muted-foreground">Memuat...</p>
            ) : activities.length === 0 ? (
              <p className="mt-6 text-sm text-muted-foreground">
                Belum ada aktivitas.
              </p>
            ) : (
              <div className="mt-6 space-y-6">
                {activities.map((activity) => (
                  <div key={activity.id} className="flex gap-3">
                    <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary/10 text-primary">
                      <Activity size={17} />
                    </div>

                    <div className="min-w-0">
                      <p className="text-sm">
                        <strong>Anggota tim</strong>{" "}
                        {getActionLabel(activity.action)}{" "}
                        <strong>
                          {contentMap.get(activity.content_id ?? "") ??
                            "konten"}
                        </strong>
                        .
                      </p>

                      <p className="mt-1 text-xs text-muted-foreground">
                        {new Date(activity.created_at).toLocaleString("id-ID", {
                          day: "numeric",
                          month: "short",
                          hour: "2-digit",
                          minute: "2-digit",
                        })}
                      </p>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </section>
      </div>
    </AppShell>
  );
}
