"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";

import {
  ArrowLeft,
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  X,
} from "lucide-react";

import {
  SiInstagram,
  SiFacebook,
  SiTiktok,
} from "react-icons/si";

import { useRouter } from "next/navigation";

import AppShell from "../component/layout/app-shell";
import { createClient } from "@/lib/supabase/client";
import { useWorkspace } from "../providers/workspace-provider";

type Schedule = {
  id: string;
  content_id: string;
  platform: string;
  scheduled_at: string | null;
  status: string;
  contents: {
    title: string;
    content_type: string;
  } | null;
};

export default function CalendarPage() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const { activeWorkspace, loading: workspaceLoading } = useWorkspace();

  const [schedules, setSchedules] = useState<Schedule[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [currentMonth, setCurrentMonth] = useState<Date | null>(null);
  const [selectedSchedule, setSelectedSchedule] = useState<Schedule | null>(
    null,
  );

  useEffect(() => {
    setCurrentMonth(new Date());
  }, []);

  const fetchSchedules = useCallback(async () => {
    if (!activeWorkspace) {
      setSchedules([]);
      setLoading(false);
      return;
    }

    setLoading(true);

    const { data: contentData, error: contentError } = await supabase
      .from("contents")
      .select("id")
      .eq("workspace_id", activeWorkspace.id);

    if (contentError) {
      setError(contentError.message);
      setLoading(false);
      return;
    }

    const contentIds = (contentData ?? []).map((item) => item.id);

    if (contentIds.length === 0) {
      setSchedules([]);
      setError("");
      setLoading(false);
      return;
    }

    const { data, error } = await supabase
      .from("content_platforms")
      .select(
        `
        id,
        content_id,
        platform,
        scheduled_at,
        status,
        contents (
          title,
          content_type
        )
      `,
      )
      .in("content_id", contentIds)
      .not("scheduled_at", "is", null)
      .order("scheduled_at", { ascending: true });

    if (error) {
      setError(error.message);
    } else {
      setSchedules((data ?? []) as unknown as Schedule[]);
      setError("");
    }

    setLoading(false);
  }, [activeWorkspace?.id, supabase]);

  useEffect(() => {
    if (workspaceLoading) return;
    fetchSchedules();
  }, [workspaceLoading, fetchSchedules]);

  const year = currentMonth?.getFullYear() ?? 0;
  const month = currentMonth?.getMonth() ?? 0;

  const firstDay = currentMonth ? new Date(year, month, 1).getDay() : 0;

  const daysInMonth = currentMonth ? new Date(year, month + 1, 0).getDate() : 0;

  const monthName = currentMonth
    ? currentMonth.toLocaleDateString("id-ID", {
        month: "long",
        year: "numeric",
      })
    : "Memuat kalender...";

  function changeMonth(direction: number) {
    if (!currentMonth) return;

    setCurrentMonth(new Date(year, month + direction, 1));
    setSelectedSchedule(null);
  }

  function goToToday() {
    const today = new Date();
    setCurrentMonth(new Date(today.getFullYear(), today.getMonth(), 1));
    setSelectedSchedule(null);
  }

  function isToday(day: number) {
    const today = new Date();

    return (
      today.getFullYear() === year &&
      today.getMonth() === month &&
      today.getDate() === day
    );
  }

  function getSchedulesForDay(day: number) {
    return schedules.filter((item) => {
      if (!item.scheduled_at) return false;

      const date = new Date(item.scheduled_at);

      return (
        date.getFullYear() === year &&
        date.getMonth() === month &&
        date.getDate() === day
      );
    });
  }

  const monthSchedules = schedules.filter((item) => {
    if (!item.scheduled_at || !currentMonth) return false;

    const date = new Date(item.scheduled_at);

    return (
      date.getFullYear() === year &&
      date.getMonth() === month
    );
  });

  function platformStyle(platform: string) {
    switch (platform.toLowerCase()) {
      case "instagram":
        return "bg-pink-500/10 text-pink-600 dark:text-pink-400";
      case "tiktok":
        return "bg-slate-900/10 text-slate-800 dark:bg-white/10 dark:text-white";
      case "facebook":
        return "bg-blue-500/10 text-blue-600 dark:text-blue-400";
      default:
        return "bg-primary/10 text-primary";
    }
  }

  function PlatformIcon({ platform }: { platform: string }) {
    switch (platform.toLowerCase()) {
      case "instagram":
        return <SiInstagram size={14} />;
      case "facebook":
        return <SiFacebook size={14} />;
      case "tiktok":
        return <SiTiktok size={14} />;
      default:
        return <CalendarDays size={14} />;
    }
  }

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-[1500px] space-y-5 sm:space-y-7">
        <button
          type="button"
          onClick={() => router.push("/")}
          className="inline-flex min-h-10 items-center gap-2 rounded-xl text-sm font-medium text-muted-foreground transition hover:text-primary"
        >
          <ArrowLeft size={18} />
          <span>Kembali ke Dashboard</span>
        </button>

        <section className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <div className="mb-2 flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.16em] text-primary">
              <CalendarDays size={15} />
              Content Planner
            </div>
            <h1 className="text-2xl font-bold tracking-tight sm:text-3xl">
              Content Calendar
            </h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Atur dan pantau jadwal publikasi{" "}
              <span className="font-semibold text-foreground">
                {activeWorkspace?.name ?? "workspace"}
              </span>.
            </p>
          </div>

          <div className="grid grid-cols-3 gap-2 sm:gap-3">
            <div className="rounded-2xl border border-border bg-card px-3 py-3 sm:min-w-[112px] sm:px-4">
              <p className="text-[10px] font-medium text-muted-foreground sm:text-xs">Jadwal bulan ini</p>
              <p className="mt-1.5 text-xl font-bold tabular-nums sm:text-2xl">{monthSchedules.length}</p>
            </div>
            <div className="rounded-2xl border border-border bg-card px-3 py-3 sm:min-w-[112px] sm:px-4">
              <p className="text-[10px] font-medium text-muted-foreground sm:text-xs">Platform</p>
              <p className="mt-1.5 text-xl font-bold tabular-nums sm:text-2xl">{new Set(monthSchedules.map((item) => item.platform)).size}</p>
            </div>
            <div className="rounded-2xl border border-border bg-card px-3 py-3 sm:min-w-[112px] sm:px-4">
              <p className="text-[10px] font-medium text-muted-foreground sm:text-xs">Menunggu</p>
              <p className="mt-1.5 text-xl font-bold tabular-nums sm:text-2xl">
                {monthSchedules.filter((item) => ["pending", "scheduled"].includes(item.status.toLowerCase())).length}
              </p>
            </div>
          </div>
        </section>

        {error && (
          <div className="flex items-start justify-between gap-3 rounded-2xl border border-red-500/20 bg-red-500/5 p-4 text-sm text-red-600">
            <span className="break-words">{error}</span>
            <button type="button" onClick={fetchSchedules} className="shrink-0 rounded-lg border border-red-500/20 px-3 py-1.5 text-xs font-semibold">Coba lagi</button>
          </div>
        )}

        <section className="overflow-hidden rounded-3xl border border-border bg-card shadow-sm">
          <div className="flex flex-col gap-4 border-b border-border p-4 sm:flex-row sm:items-center sm:justify-between sm:p-5">
            <div>
              <p className="text-xs font-medium uppercase tracking-wider text-muted-foreground">Tampilan bulanan</p>
              <h2 className="mt-1 text-xl font-bold capitalize sm:text-2xl">{monthName}</h2>
            </div>
            <div className="flex items-center justify-between gap-2 sm:justify-end">
              <button
                type="button"
                onClick={goToToday}
                disabled={!currentMonth}
                className="min-h-10 rounded-xl border border-border px-3 text-xs font-semibold transition hover:bg-muted disabled:opacity-50 sm:text-sm"
              >
                Hari ini
              </button>
              <div className="flex items-center gap-1 rounded-xl border border-border bg-background p-1">
                <button type="button" aria-label="Bulan sebelumnya" onClick={() => changeMonth(-1)} disabled={!currentMonth} className="flex h-9 w-9 items-center justify-center rounded-lg transition hover:bg-muted disabled:opacity-40">
                  <ChevronLeft size={18} />
                </button>
                <button type="button" aria-label="Bulan berikutnya" onClick={() => changeMonth(1)} disabled={!currentMonth} className="flex h-9 w-9 items-center justify-center rounded-lg transition hover:bg-muted disabled:opacity-40">
                  <ChevronRight size={18} />
                </button>
              </div>
            </div>
          </div>

          {loading || workspaceLoading || !currentMonth ? (
            <div className="flex min-h-[320px] flex-col items-center justify-center text-sm text-muted-foreground">
              <CalendarDays size={28} className="mb-3 animate-pulse text-primary" />
              Memuat kalender...
            </div>
          ) : (
            <div className="p-2 sm:p-4">
              <div className="mb-2 grid grid-cols-7 gap-1 sm:gap-2">
                {["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"].map((day) => (
                  <div key={day} className="py-2 text-center text-[10px] font-bold uppercase tracking-wide text-muted-foreground sm:py-3 sm:text-xs">
                    <span className="sm:hidden">{day.slice(0, 1)}</span>
                    <span className="hidden sm:inline">{day}</span>
                  </div>
                ))}
              </div>

              <div className="grid grid-cols-7 gap-1 sm:gap-2">
                {Array.from({ length: firstDay }).map((_, index) => (
                  <div key={`empty-${index}`} className="min-h-[76px] rounded-xl bg-muted/20 sm:min-h-[132px]" />
                ))}

                {Array.from({ length: daysInMonth }).map((_, index) => {
                  const day = index + 1;
                  const daySchedules = getSchedulesForDay(day);
                  const hasSchedules = daySchedules.length > 0;

                  return (
                    <div
                      key={day}
                      className={`min-h-[76px] min-w-0 overflow-hidden rounded-xl border p-1.5 transition sm:min-h-[132px] sm:rounded-2xl sm:p-2.5 ${
                        isToday(day)
                          ? "border-primary/60 bg-primary/[0.06] ring-1 ring-primary/20"
                          : hasSchedules
                            ? "border-border bg-background hover:border-primary/40"
                            : "border-border/70 bg-background/60"
                      }`}
                    >
                      <div className="mb-1.5 flex items-center justify-between sm:mb-2">
                        <span className={`flex h-6 min-w-6 items-center justify-center rounded-full px-1 text-[10px] font-semibold sm:h-7 sm:min-w-7 sm:text-xs ${isToday(day) ? "bg-primary text-white" : "text-muted-foreground"}`}>
                          {day}
                        </span>
                        {hasSchedules && <span className="hidden rounded-full bg-muted px-1.5 py-0.5 text-[9px] font-medium text-muted-foreground sm:inline">{daySchedules.length}</span>}
                      </div>
                      <div className="space-y-1">
                        {daySchedules.slice(0, 2).map((item) => (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => setSelectedSchedule(item)}
                            title={`${item.contents?.title ?? "Konten"} · ${item.platform}`}
                            className={`flex w-full min-w-0 items-center gap-1 overflow-hidden rounded-md px-1 py-1 text-left text-[9px] font-medium leading-tight transition hover:brightness-95 sm:gap-1.5 sm:rounded-lg sm:px-2 sm:py-1.5 sm:text-[11px] ${platformStyle(item.platform)}`}
                          >
                            <span className="shrink-0"><PlatformIcon platform={item.platform} /></span>
                            <span className="hidden truncate sm:block">{item.contents?.title ?? "Konten"}</span>
                            <span className="truncate sm:hidden">
                              {new Date(item.scheduled_at!).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" })}
                            </span>
                          </button>
                        ))}
                        {daySchedules.length > 2 && (
                          <button type="button" onClick={() => setSelectedSchedule(daySchedules[2])} className="w-full truncate text-left text-[9px] font-semibold text-primary sm:px-1 sm:text-[10px]">
                            +{daySchedules.length - 2} lainnya
                          </button>
                        )}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          )}

          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-border px-4 py-3 text-[10px] text-muted-foreground sm:px-5 sm:text-xs">
            <span className="font-semibold text-foreground">Platform:</span>
            <span className="flex items-center gap-1.5 text-pink-600"><SiInstagram size={13} />Instagram</span>
            <span className="flex items-center gap-1.5 text-foreground"><SiTiktok size={13} />TikTok</span>
            <span className="flex items-center gap-1.5 text-blue-600"><SiFacebook size={13} />Facebook</span>
            <span className="ml-auto flex items-center gap-1.5"><span className="h-2 w-2 rounded-full bg-primary" />Hari ini</span>
          </div>
        </section>

        {selectedSchedule && (
          <section className="rounded-2xl border border-primary/20 bg-card p-4 shadow-sm sm:p-6">
            <div className="flex items-start justify-between gap-3">
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider text-primary">Detail publikasi</p>
                <h2 className="mt-1 text-lg font-bold sm:text-xl">{selectedSchedule.contents?.title ?? "Konten"}</h2>
                <p className="mt-1 text-xs text-muted-foreground">
                  {selectedSchedule.scheduled_at ? new Date(selectedSchedule.scheduled_at).toLocaleDateString("id-ID", { weekday: "long", day: "numeric", month: "long", year: "numeric" }) : ""}
                </p>
              </div>
              <button type="button" onClick={() => setSelectedSchedule(null)} aria-label="Tutup detail jadwal" className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl border border-border text-muted-foreground transition hover:bg-muted">
                <X size={17} />
              </button>
            </div>
            <div className="mt-4 grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="rounded-xl bg-muted/50 p-3">
                <p className="text-[10px] font-medium text-muted-foreground">PLATFORM</p>
                <p className="mt-1 text-sm font-semibold capitalize">{selectedSchedule.platform}</p>
              </div>
              <div className="rounded-xl bg-muted/50 p-3">
                <p className="text-[10px] font-medium text-muted-foreground">WAKTU PUBLIKASI</p>
                <p className="mt-1 text-sm font-semibold">
                  {selectedSchedule.scheduled_at ? new Date(selectedSchedule.scheduled_at).toLocaleTimeString("id-ID", { hour: "2-digit", minute: "2-digit" }) : "-"}
                </p>
              </div>
              <div className="rounded-xl bg-muted/50 p-3">
                <p className="text-[10px] font-medium text-muted-foreground">STATUS</p>
                <p className="mt-1 text-sm font-semibold capitalize">{selectedSchedule.status}</p>
              </div>
            </div>
          </section>
        )}

        {!loading && !workspaceLoading && schedules.length === 0 && !error && (
          <div className="rounded-2xl border border-dashed border-border bg-card px-5 py-10 text-center">
            <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-2xl bg-primary/10 text-primary">
              <CalendarDays size={23} />
            </div>
            <p className="mt-4 font-semibold">Belum ada jadwal publikasi</p>
            <p className="mx-auto mt-1 max-w-sm text-sm text-muted-foreground">
              Jadwal konten yang sudah dibuat akan muncul di kalender ini.
            </p>
          </div>
        )}
      </div>
    </AppShell>
  );
}
