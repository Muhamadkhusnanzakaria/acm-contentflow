
"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useWorkspace } from "@/app/providers/workspace-provider";
import {
  Bell,
  CheckCheck,
  ChevronLeft,
  ChevronRight,
  Loader2,
  Inbox,
} from "lucide-react";

type NotificationItem = {
  id: string;
  type: string;
  title: string;
  message: string;
  link: string | null;
  read_at: string | null;
  created_at: string;
};

type FilterType = "all" | "unread" | "read";

export default function NotificationsPage() {
  const router = useRouter();
  const { activeWorkspace, loading: workspaceLoading } = useWorkspace();

  const [items, setItems] = useState<NotificationItem[]>([]);
  const [filter, setFilter] = useState<FilterType>("all");
  const [page, setPage] = useState(1);
  const [totalPages, setTotalPages] = useState(1);
  const [total, setTotal] = useState(0);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const fetchNotifications = useCallback(async () => {
    if (!activeWorkspace?.id) return;

    setLoading(true);
    setError("");

    try {
      const params = new URLSearchParams({
        workspaceId: activeWorkspace.id,
        page: String(page),
        filter,
      });

      const response = await fetch(`/api/notifications?${params}`);
      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Gagal mengambil notifikasi.");
      }

      setItems(result.notifications ?? []);
      setTotal(result.total ?? 0);
      setTotalPages(Math.max(1, result.totalPages ?? 1));
      setUnreadCount(result.unreadCount ?? 0);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Terjadi kesalahan."
      );
    } finally {
      setLoading(false);
    }
  }, [activeWorkspace?.id, page, filter]);

  useEffect(() => {
    if (!workspaceLoading && activeWorkspace?.id) {
      fetchNotifications();
    }
  }, [workspaceLoading, activeWorkspace?.id, fetchNotifications]);

  async function markAsRead(id: string) {
    if (!activeWorkspace?.id) return;

    const response = await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        workspaceId: activeWorkspace.id,
        notificationId: id,
      }),
    });

    const result = await response.json();

    if (!response.ok) {
      setError(result.error || "Gagal memperbarui notifikasi.");
      return;
    }

    await fetchNotifications();
  }

  async function markAllAsRead() {
    if (!activeWorkspace?.id || unreadCount === 0) return;

    const response = await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        workspaceId: activeWorkspace.id,
        markAll: true,
      }),
    });

    const result = await response.json();

    if (!response.ok) {
      setError(result.error || "Gagal memperbarui notifikasi.");
      return;
    }

    setPage(1);
    await fetchNotifications();
  }

  function handleOpen(item: NotificationItem) {
    if (!item.read_at) {
      markAsRead(item.id);
    }

    if (item.link) {
      router.push(item.link);
    }
  }

  function formatDate(date: string) {
    return new Date(date).toLocaleString("id-ID", {
      dateStyle: "medium",
      timeStyle: "short",
    });
  }

  if (workspaceLoading) {
    return (
      <div className="flex justify-center p-12">
        <Loader2 className="animate-spin" />
      </div>
    );
  }

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <div className="flex items-center gap-2 text-sm text-muted-foreground">
            <Bell size={17} />
            Notification Center
          </div>

          <h1 className="mt-2 text-2xl font-bold">
            Riwayat Notifikasi
          </h1>

          <p className="mt-1 text-sm text-muted-foreground">
            Kelola notifikasi workspace {activeWorkspace?.name}.
          </p>
        </div>

        <button
          onClick={markAllAsRead}
          disabled={unreadCount === 0 || loading}
          className="flex items-center justify-center gap-2 rounded-lg border border-border px-4 py-2.5 text-sm hover:bg-muted disabled:opacity-50"
        >
          <CheckCheck size={17} />
          Tandai semua dibaca
        </button>
      </div>

      <div className="grid grid-cols-2 gap-4">
        <div className="rounded-xl border border-border bg-card p-5">
          <p className="text-sm text-muted-foreground">Total Notifikasi</p>
          <p className="mt-2 text-3xl font-bold">{total}</p>
        </div>

        <div className="rounded-xl border border-border bg-card p-5">
          <p className="text-sm text-muted-foreground">Belum Dibaca</p>
          <p className="mt-2 text-3xl font-bold">{unreadCount}</p>
        </div>
      </div>

      <div className="flex flex-wrap gap-2">
        {([
          ["all", "Semua"],
          ["unread", "Belum Dibaca"],
          ["read", "Sudah Dibaca"],
        ] as [FilterType, string][]).map(([value, label]) => (
          <button
            key={value}
            onClick={() => {
              setFilter(value);
              setPage(1);
            }}
            className={`rounded-lg px-4 py-2 text-sm transition ${
              filter === value
                ? "bg-primary text-primary-foreground"
                : "border border-border hover:bg-muted"
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {error && (
        <div className="rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      <div className="overflow-hidden rounded-xl border border-border bg-card">
        {loading ? (
          <div className="flex justify-center p-12">
            <Loader2 className="animate-spin" />
          </div>
        ) : items.length === 0 ? (
          <div className="p-12 text-center">
            <Inbox className="mx-auto text-muted-foreground" size={38} />
            <p className="mt-3 font-medium">Tidak ada notifikasi</p>
            <p className="mt-1 text-sm text-muted-foreground">
              Belum ada notifikasi pada kategori ini.
            </p>
          </div>
        ) : (
          items.map((item) => (
            <div
              key={item.id}
              className={`flex flex-col gap-4 border-b border-border p-5 sm:flex-row sm:items-center sm:justify-between ${
                !item.read_at ? "bg-primary/[0.04]" : ""
              }`}
            >
              <button
                onClick={() => handleOpen(item)}
                className="flex min-w-0 flex-1 items-start gap-3 text-left"
              >
                <span
                  className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${
                    !item.read_at ? "bg-primary" : "bg-muted"
                  }`}
                />

                <div className="min-w-0">
                  <p className="font-semibold">{item.title}</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {item.message}
                  </p>
                  <p className="mt-2 text-xs text-muted-foreground">
                    {formatDate(item.created_at)}
                  </p>
                </div>
              </button>

              {!item.read_at && (
                <button
                  onClick={() => markAsRead(item.id)}
                  className="self-start text-xs font-medium text-primary hover:underline sm:self-center"
                >
                  Tandai dibaca
                </button>
              )}
            </div>
          ))
        )}
      </div>

      <div className="flex items-center justify-between">
        <p className="text-sm text-muted-foreground">
          Halaman {page} dari {totalPages}
        </p>

        <div className="flex gap-2">
          <button
            onClick={() => setPage((current) => Math.max(1, current - 1))}
            disabled={page <= 1 || loading}
            className="flex items-center gap-1 rounded-lg border border-border px-3 py-2 text-sm disabled:opacity-40"
          >
            <ChevronLeft size={16} />
            Sebelumnya
          </button>

          <button
            onClick={() =>
              setPage((current) => Math.min(totalPages, current + 1))
            }
            disabled={page >= totalPages || loading}
            className="flex items-center gap-1 rounded-lg border border-border px-3 py-2 text-sm disabled:opacity-40"
          >
            Berikutnya
            <ChevronRight size={16} />
          </button>
        </div>
      </div>
    </div>
  );
}
