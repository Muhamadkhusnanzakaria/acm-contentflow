"use client";

import { useCallback, useEffect, useState } from "react";
import { useTheme } from "next-themes";
import {
  Search,
  Bell,
  Sun,
  Moon,
  Menu,
  LogOut,
  CheckCheck,
  Loader2,
  Inbox,
  ExternalLink,
} from "lucide-react";
import { createClient } from "@/lib/supabase/client";
import { usePathname, useRouter } from "next/navigation";
import { useWorkspace } from "@/app/providers/workspace-provider";

type NotificationItem = {
  id: string;
  type: string;
  title: string;
  message: string;
  link: string | null;
  read_at: string | null;
  created_at: string;
};

type TopbarProps = {
  onMenuClick?: () => void;
};

const pageTitles: Record<string, string> = {
  "/": "Dashboard",
  "/clients": "Clients",
  "/calendar": "Content Calendar",
  "/board": "Content Board",
  "/contents": "Content Management",
  "/media": "Media Library",
  "/approvals": "Approval Center",
  "/publishing": "Publishing Queue",
  "/history": "Publishing History",
  "/analytics": "Analytics",
  "/team": "Team Management",
  "/settings": "Settings",
  "/notifications": "Notifications",
};

function getPageTitle(pathname: string) {
  if (pageTitles[pathname]) {
    return pageTitles[pathname];
  }

  if (pathname.startsWith("/clients/")) {
    return "Client Detail";
  }

  return "ACM ContentFlow";
}

export default function Topbar({ onMenuClick }: TopbarProps) {
  const { theme, setTheme } = useTheme();
  const { activeWorkspace } = useWorkspace();

  const [mounted, setMounted] = useState(false);
  const [notifications, setNotifications] = useState<NotificationItem[]>([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [notificationOpen, setNotificationOpen] = useState(false);
  const [notificationLoading, setNotificationLoading] = useState(false);
  const [notificationError, setNotificationError] = useState("");

  const router = useRouter();
  const pathname = usePathname();
  const supabase = createClient();

  const pageTitle = getPageTitle(pathname);

  async function handleLogout() {
    const { error } = await supabase.auth.signOut();

    if (error) {
      console.error("Logout failed:", error.message);
      return;
    }

    router.replace("/login");
    router.refresh();
  }

  const fetchNotifications = useCallback(async () => {
    if (!activeWorkspace?.id) {
      setNotifications([]);
      setUnreadCount(0);
      return;
    }

    try {
      setNotificationLoading(true);
      setNotificationError("");

      const response = await fetch(
        `/api/notifications?workspaceId=${encodeURIComponent(activeWorkspace.id)}`
      );

      const result = await response.json();

      if (!response.ok) {
        throw new Error(result.error || "Gagal mengambil notifikasi.");
      }

      setNotifications((result.notifications ?? []).slice(0, 10));
      setUnreadCount(result.unreadCount ?? 0);
    } catch (error) {
      console.error("Fetch notifications error:", error);
      setNotificationError(
        error instanceof Error
          ? error.message
          : "Gagal mengambil notifikasi."
      );
    } finally {
      setNotificationLoading(false);
    }
  }, [activeWorkspace?.id]);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    fetchNotifications();

    const interval = window.setInterval(fetchNotifications, 30000);

    return () => window.clearInterval(interval);
  }, [fetchNotifications]);

  async function markAsRead(notificationId: string) {
    if (!activeWorkspace?.id) return false;

    const response = await fetch("/api/notifications", {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        workspaceId: activeWorkspace.id,
        notificationId,
      }),
    });

    const result = await response.json();

    if (!response.ok) {
      setNotificationError(
        result.error || "Gagal memperbarui notifikasi."
      );
      return false;
    }

    await fetchNotifications();
    return true;
  }

  async function markAllAsRead() {
    if (!activeWorkspace?.id || unreadCount === 0) return;

    try {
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
        setNotificationError(
          result.error || "Gagal memperbarui notifikasi."
        );
        return;
      }

      await fetchNotifications();
    } catch (error) {
      console.error("Mark all notifications error:", error);
      setNotificationError("Gagal memperbarui notifikasi.");
    }
  }

  async function handleNotificationClick(item: NotificationItem) {
    if (!item.read_at) {
      const success = await markAsRead(item.id);
      if (!success) return;
    }

    setNotificationOpen(false);

    if (item.link) {
      router.push(item.link);
    }
  }

  function formatTime(date: string) {
    return new Intl.RelativeTimeFormat("id", {
      numeric: "auto",
    }).format(
      Math.round(
        (new Date(date).getTime() - Date.now()) / 60000
      ),
      "minute"
    );
  }

  return (
    <header className="sticky top-0 z-30 flex h-[64px] shrink-0 items-center justify-between gap-3 border-b border-border bg-card px-3 sm:h-[76px] sm:px-5 lg:px-6">
      {/* Left section */}
      <div className="flex min-w-0 items-center gap-2 sm:gap-4">
        <button
          type="button"
          onClick={onMenuClick}
          className="flex h-10 w-10 shrink-0 items-center justify-center rounded-lg text-muted-foreground transition hover:bg-muted hover:text-foreground lg:hidden"
          aria-label="Buka menu navigasi"
        >
          <Menu size={21} />
        </button>

        <div className="flex min-w-0 items-center gap-2 text-sm">
          <span className="hidden text-muted-foreground sm:inline">
            ACM ContentFlow
          </span>

          <span className="hidden text-muted-foreground sm:inline">/</span>

          <span className="truncate font-semibold text-foreground">
            {pageTitle}
          </span>
        </div>
      </div>

      {/* Right section */}
      <div className="flex shrink-0 items-center gap-2 sm:gap-3">
        {/* Search */}
        <div className="hidden items-center gap-2 rounded-xl border border-border bg-background px-3 py-2.5 md:flex">
          <Search size={17} className="text-muted-foreground" />

          <input
            type="text"
            placeholder="Search anything..."
            className="w-36 bg-transparent text-sm outline-none placeholder:text-muted-foreground lg:w-44"
          />

          <kbd className="rounded border border-border px-1.5 py-0.5 text-[10px] text-muted-foreground">
            /
          </kbd>
        </div>

        {/* Theme switcher */}
        <button
          type="button"
          onClick={() =>
            setTheme(theme === "dark" ? "light" : "dark")
          }
          className="flex h-10 w-10 items-center justify-center rounded-xl border border-border text-muted-foreground transition hover:bg-muted hover:text-foreground"
          title="Ganti tema"
          aria-label="Ganti tema"
        >
          {mounted && theme === "dark" ? (
            <Sun size={19} />
          ) : (
            <Moon size={19} />
          )}
        </button>

        {/* Notifications */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              setNotificationOpen((previous) => !previous);

              if (!notificationOpen) {
                fetchNotifications();
              }
            }}
            className="relative flex h-10 w-10 items-center justify-center rounded-xl border border-border text-muted-foreground transition hover:bg-muted"
            title="Notifications"
            aria-label="Notifications"
            aria-expanded={notificationOpen}
          >
            <Bell size={19} />

            {unreadCount > 0 && (
              <span className="absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-red-500 px-1 text-[10px] font-bold text-white ring-2 ring-card">
                {unreadCount > 99 ? "99+" : unreadCount}
              </span>
            )}
          </button>

          {notificationOpen && (
            <>
              <button
                type="button"
                aria-label="Tutup notifikasi"
                className="fixed inset-0 z-40 cursor-default"
                onClick={() => setNotificationOpen(false)}
              />

              <div className="absolute right-0 top-12 z-50 w-[min(380px,calc(100vw-24px))] overflow-hidden rounded-xl border border-border bg-card shadow-xl">
                <div className="flex items-center justify-between gap-2 border-b border-border p-4">
                  <div>
                    <h3 className="font-semibold">Notifikasi</h3>
                    <p className="mt-1 text-xs text-muted-foreground">
                      {unreadCount} belum dibaca
                    </p>
                  </div>

                  <button
                    type="button"
                    onClick={markAllAsRead}
                    disabled={unreadCount === 0}
                    className="flex items-center gap-1.5 whitespace-nowrap text-xs font-medium text-primary hover:underline disabled:opacity-40"
                  >
                    <CheckCheck size={15} />
                    Baca semua
                  </button>
                </div>

                <div className="max-h-[min(380px,60vh)] overflow-y-auto">
                  {notificationLoading && notifications.length === 0 ? (
                    <div className="flex justify-center p-8">
                      <Loader2
                        size={22}
                        className="animate-spin text-muted-foreground"
                      />
                    </div>
                  ) : notificationError ? (
                    <div className="p-6 text-center text-sm text-red-500">
                      {notificationError}

                      <button
                        type="button"
                        onClick={fetchNotifications}
                        className="mt-2 block w-full text-xs underline"
                      >
                        Coba lagi
                      </button>
                    </div>
                  ) : notifications.length === 0 ? (
                    <div className="p-8 text-center">
                      <Inbox
                        size={32}
                        className="mx-auto text-muted-foreground"
                      />

                      <p className="mt-3 text-sm font-medium">
                        Belum ada notifikasi
                      </p>

                      <p className="mt-1 text-xs text-muted-foreground">
                        Notifikasi baru akan muncul di sini.
                      </p>
                    </div>
                  ) : (
                    notifications.map((item) => (
                      <button
                        type="button"
                        key={item.id}
                        onClick={() => handleNotificationClick(item)}
                        className={`flex w-full items-start gap-3 border-b border-border p-4 text-left transition hover:bg-muted ${
                          !item.read_at ? "bg-primary/[0.04]" : ""
                        }`}
                      >
                        <div
                          className={`mt-1 h-2.5 w-2.5 shrink-0 rounded-full ${
                            !item.read_at
                              ? "bg-primary"
                              : "bg-transparent"
                          }`}
                        />

                        <div className="min-w-0 flex-1">
                          <p className="text-sm font-semibold">
                            {item.title}
                          </p>

                          <p className="mt-1 line-clamp-2 text-xs text-muted-foreground">
                            {item.message}
                          </p>

                          <p className="mt-2 text-[11px] text-muted-foreground">
                            {formatTime(item.created_at)}
                          </p>
                        </div>

                        {item.link && (
                          <ExternalLink
                            size={14}
                            className="mt-1 shrink-0 text-muted-foreground"
                          />
                        )}
                      </button>
                    ))
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setNotificationOpen(false);
                    router.push("/notifications");
                  }}
                  className="w-full border-t border-border p-3 text-center text-sm font-medium text-primary transition hover:bg-muted"
                >
                  Lihat semua notifikasi
                </button>
              </div>
            </>
          )}
        </div>

        {/* Profile */}
        <div className="flex items-center gap-2 border-l border-border pl-2 sm:gap-3 sm:pl-4">
          <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-primary text-sm font-bold text-white">
            A
          </div>

          <div className="hidden text-left sm:block">
            <p className="text-sm font-semibold">ACM Admin</p>
            <p className="text-[11px] text-muted-foreground">
              Administrator
            </p>
          </div>

          <button
            type="button"
            onClick={handleLogout}
            title="Logout"
            aria-label="Logout"
            className="flex h-10 w-10 items-center justify-center rounded-lg text-muted-foreground transition hover:bg-red-500/10 hover:text-red-500"
          >
            <LogOut size={18} />
          </button>
        </div>
      </div>
    </header>
  );
}