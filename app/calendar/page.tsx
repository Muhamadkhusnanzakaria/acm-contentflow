"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  ChevronLeft,
  ChevronRight,
  CalendarDays,
  Video,
  Globe,
} from "lucide-react";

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

  function getPlatformIcon(platform: string) {
    if (platform === "instagram") return Globe;
    if (platform === "tiktok") return Video;
    if (platform === "facebook") return Globe;

    return CalendarDays;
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

  return (
    <AppShell>
      <div className="mx-auto max-w-[1500px] space-y-6">
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-2xl font-bold">Content Calendar</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              Workspace: {activeWorkspace?.name ?? "Memuat..."}
            </p>
          </div>

          <div className="flex items-center gap-2">
            <button
              onClick={() => changeMonth(-1)}
              disabled={!currentMonth}
              className="rounded-xl border border-border p-2 hover:bg-muted"
            >
              <ChevronLeft size={20} />
            </button>

            <span className="min-w-[150px] text-center text-sm font-semibold">
              {monthName}
            </span>

            <button
              onClick={() => changeMonth(1)}
              disabled={!currentMonth}
              className="rounded-xl border border-border p-2 hover:bg-muted"
            >
              <ChevronRight size={20} />
            </button>
          </div>
        </div>

        {error && (
          <p className="rounded-xl bg-red-500/10 p-3 text-sm text-red-500">
            {error}
          </p>
        )}

        <div className="rounded-2xl border border-border bg-card p-4">
          <div className="mb-3 grid grid-cols-7 gap-2">
            {["Min", "Sen", "Sel", "Rab", "Kam", "Jum", "Sab"].map((day) => (
              <div
                key={day}
                className="py-3 text-center text-xs font-bold text-muted-foreground"
              >
                {day}
              </div>
            ))}
          </div>

          {loading || workspaceLoading || !currentMonth ? (
            <p className="py-12 text-center text-sm text-muted-foreground">
              Memuat kalender...
            </p>
          ) : (
            <div className="grid grid-cols-7 gap-2">
              {Array.from({ length: firstDay }).map((_, index) => (
                <div key={`empty-${index}`} className="min-h-[110px]" />
              ))}

              {Array.from({ length: daysInMonth }).map((_, index) => {
                const day = index + 1;
                const daySchedules = getSchedulesForDay(day);

                return (
                  <div
                    key={day}
                    className="min-h-[110px] overflow-hidden rounded-xl border border-border p-2"
                  >
                    <p className="mb-2 text-xs font-semibold">{day}</p>

                    <div className="space-y-1">
                      {daySchedules.slice(0, 3).map((item) => {
                        const Icon = getPlatformIcon(item.platform);

                        return (
                          <button
                            key={item.id}
                            onClick={() => setSelectedSchedule(item)}
                            className="flex w-full items-center gap-1 truncate rounded-md bg-primary/10 px-1.5 py-1 text-left text-[10px] text-primary hover:bg-primary/20"
                          >
                            <Icon size={12} className="shrink-0" />
                            <span className="truncate">
                              {item.contents?.title ?? "Konten"}
                            </span>
                          </button>
                        );
                      })}

                      {daySchedules.length > 3 && (
                        <p className="text-[10px] text-muted-foreground">
                          +{daySchedules.length - 3} lainnya
                        </p>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {selectedSchedule && (
          <div className="rounded-2xl border border-border bg-card p-5">
            <div className="flex items-center justify-between">
              <h2 className="font-bold">Detail Jadwal</h2>
              <button
                onClick={() => setSelectedSchedule(null)}
                className="text-sm text-muted-foreground hover:text-foreground"
              >
                Tutup
              </button>
            </div>

            <h3 className="mt-4 font-semibold">
              {selectedSchedule.contents?.title ?? "Konten"}
            </h3>

            <div className="mt-3 space-y-2 text-sm text-muted-foreground">
              <p className="capitalize">
                Platform: {selectedSchedule.platform}
              </p>
              <p>
                Jadwal:{" "}
                {selectedSchedule.scheduled_at
                  ? new Date(selectedSchedule.scheduled_at).toLocaleString(
                      "id-ID",
                    )
                  : "-"}
              </p>
              <p>Status: {selectedSchedule.status}</p>
            </div>
          </div>
        )}

        {!loading && schedules.length === 0 && !error && (
          <div className="rounded-xl border border-dashed border-border p-6 text-center">
            <CalendarDays className="mx-auto mb-2 text-muted-foreground" />
            <p className="text-sm text-muted-foreground">
              Belum ada jadwal publikasi untuk workspace ini.
            </p>
          </div>
        )}
      </div>
    </AppShell>
  );
}
