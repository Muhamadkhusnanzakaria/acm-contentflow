
"use client";

import { useCallback, useEffect, useState } from "react";
import {
  ArrowLeft,
  Bot,
  CheckCircle2,
  ExternalLink,
  Loader2,
  MessageCircle,
  RefreshCw,
  ShieldCheck,
  Unlink,
} from "lucide-react";

import { useRouter } from "next/navigation";
import { useWorkspace } from "@/app/providers/workspace-provider";


type TelegramConnection = {
  id: string;
  telegram_username: string | null;
  connected_at: string;
};

type TelegramStatusResponse = {
  connected: boolean;
  connection: TelegramConnection | null;
  error?: string;
};

type TelegramConnectResponse = {
  message?: string;
  startUrl?: string;
  expiresAt?: string;
  error?: string;
};

export default function SettingsPage() {
  const router = useRouter();
  const { activeWorkspace, loading: workspaceLoading } = useWorkspace();

  const [connection, setConnection] =
    useState<TelegramConnection | null>(null);
  const [statusLoading, setStatusLoading] = useState(true);
  const [connecting, setConnecting] = useState(false);
  const [disconnecting, setDisconnecting] = useState(false);
  const [startUrl, setStartUrl] = useState<string | null>(null);
  const [expiresAt, setExpiresAt] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  const workspaceId = activeWorkspace?.id;

  const fetchStatus = useCallback(async () => {
    if (!workspaceId) {
      setConnection(null);
      setStatusLoading(false);
      return;
    }

    setStatusLoading(true);
    setError(null);

    try {
      const response = await fetch(
        `/api/telegram/status?workspaceId=${encodeURIComponent(workspaceId)}`,
        { cache: "no-store" },
      );

      const result =
        (await response.json()) as TelegramStatusResponse;

      if (!response.ok) {
        throw new Error(
          result.error || "Gagal mengambil status Telegram.",
        );
      }

      setConnection(result.connection);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat memuat status Telegram.",
      );
    } finally {
      setStatusLoading(false);
    }
  }, [workspaceId]);

  useEffect(() => {
    setStartUrl(null);
    setExpiresAt(null);
    setSuccess(null);
    void fetchStatus();
  }, [fetchStatus]);

  async function handleConnect() {
    if (!workspaceId) return;

    setConnecting(true);
    setError(null);
    setSuccess(null);
    setStartUrl(null);
    setExpiresAt(null);

    try {
      const response = await fetch("/api/telegram/connect", {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ workspaceId }),
      });

      const result =
        (await response.json()) as TelegramConnectResponse;

      if (!response.ok || !result.startUrl) {
        throw new Error(
          result.error || "Gagal membuat tautan Telegram.",
        );
      }

      setStartUrl(result.startUrl);
      setExpiresAt(result.expiresAt ?? null);
      setSuccess("Tautan penghubung berhasil dibuat.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat menghubungkan Telegram.",
      );
    } finally {
      setConnecting(false);
    }
  }

  async function handleDisconnect() {
    if (!workspaceId) return;

    const confirmed = window.confirm(
      "Apakah kamu yakin ingin memutuskan koneksi Telegram dari workspace ini?",
    );

    if (!confirmed) return;

    setDisconnecting(true);
    setError(null);
    setSuccess(null);

    try {
      const response = await fetch("/api/telegram/status", {
        method: "DELETE",
        headers: {
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ workspaceId }),
      });

      const result = await response.json();

      if (!response.ok) {
        throw new Error(
          result.error || "Gagal memutuskan koneksi Telegram.",
        );
      }

      setConnection(null);
      setStartUrl(null);
      setExpiresAt(null);
      setSuccess("Koneksi Telegram berhasil diputuskan.");
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Terjadi kesalahan saat memutuskan koneksi.",
      );
    } finally {
      setDisconnecting(false);
    }
  }

  const formattedDate = connection?.connected_at
    ? new Date(connection.connected_at).toLocaleString("id-ID", {
        dateStyle: "long",
        timeStyle: "short",
      })
    : null;

  if (workspaceLoading) {
    return (
      <div className="flex min-h-[300px] items-center justify-center">
        <Loader2 className="animate-spin text-primary" size={28} />
      </div>
    );
  }

  if (!activeWorkspace) {
    return (
      <div className="rounded-2xl border border-border bg-card p-8">
        <h1 className="text-xl font-bold">Settings</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Tidak ada workspace aktif. Pilih workspace terlebih dahulu.
        </p>
      </div>
    );
  }

  return (
    <div className="mx-auto w-full max-w-5xl space-y-8 p-4 md:p-8">
      <div>
        <p className="text-sm font-medium text-primary">
          MANAGEMENT
        </p>
        <button
          type="button"
          onClick={() => router.push("/")}
          className="inline-flex min-h-10 items-center gap-2 rounded-xl text-sm font-medium text-muted-foreground transition hover:text-primary"
        >
          <ArrowLeft size={18} />
          <span>Kembali ke Dashboard</span>
        </button>
        <h1 className="mt-2 text-2xl font-bold tracking-tight">
          Settings
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Kelola pengaturan dan integrasi workspace{" "}
          <span className="font-semibold text-foreground">
            {activeWorkspace.name}
          </span>
          .
        </p>
      </div>

      <section className="space-y-4">
        <div>
          <h2 className="text-lg font-semibold">
            Integrasi Aplikasi
          </h2>
          <p className="text-sm text-muted-foreground">
            Hubungkan layanan eksternal dengan ACM ContentFlow.
          </p>
        </div>

        <div className="overflow-hidden rounded-2xl border border-border bg-card">
          <div className="flex flex-col gap-4 border-b border-border p-5 sm:flex-row sm:items-center sm:justify-between">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-sky-500/10 text-sky-500">
                <SendIcon />
              </div>

              <div>
                <h3 className="font-semibold">Telegram Bot</h3>
                <p className="text-xs text-muted-foreground">
                  Pengingat jadwal publikasi dan notifikasi tim
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              {statusLoading ? (
                <span className="inline-flex items-center gap-2 rounded-full bg-muted px-3 py-1.5 text-xs text-muted-foreground">
                  <Loader2 size={13} className="animate-spin" />
                  Memeriksa...
                </span>
              ) : connection ? (
                <span className="inline-flex items-center gap-2 rounded-full bg-emerald-500/10 px-3 py-1.5 text-xs font-semibold text-emerald-600">
                  <CheckCircle2 size={14} />
                  Terhubung
                </span>
              ) : (
                <span className="inline-flex items-center gap-2 rounded-full bg-muted px-3 py-1.5 text-xs font-semibold text-muted-foreground">
                  <MessageCircle size={14} />
                  Belum terhubung
                </span>
              )}
            </div>
          </div>

          <div className="space-y-5 p-5">
            {statusLoading ? (
              <div className="flex items-center gap-2 py-3 text-sm text-muted-foreground">
                <Loader2 size={17} className="animate-spin" />
                Memuat informasi koneksi Telegram...
              </div>
            ) : connection ? (
              <>
                <div className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-4">
                  <div className="flex items-start gap-3">
                    <ShieldCheck
                      size={20}
                      className="mt-0.5 shrink-0 text-emerald-600"
                    />
                    <div className="min-w-0">
                      <p className="font-semibold text-emerald-700 dark:text-emerald-400">
                        Telegram berhasil terhubung
                      </p>

                      <p className="mt-1 text-sm text-muted-foreground">
                        {connection.telegram_username
                          ? `@${connection.telegram_username}`
                          : "Username Telegram tidak tersedia"}
                      </p>

                      {formattedDate && (
                        <p className="mt-1 text-xs text-muted-foreground">
                          Terhubung pada {formattedDate}
                        </p>
                      )}
                    </div>
                  </div>
                </div>

                <div className="flex flex-col gap-3 sm:flex-row">
                  <button
                    type="button"
                    onClick={fetchStatus}
                    disabled={statusLoading}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-border px-4 py-2.5 text-sm font-medium transition hover:bg-muted disabled:opacity-50"
                  >
                    <RefreshCw size={16} />
                    Perbarui Status
                  </button>

                  <button
                    type="button"
                    onClick={handleDisconnect}
                    disabled={disconnecting}
                    className="inline-flex items-center justify-center gap-2 rounded-xl border border-red-500/30 px-4 py-2.5 text-sm font-semibold text-red-600 transition hover:bg-red-500/10 disabled:opacity-50"
                  >
                    {disconnecting ? (
                      <Loader2 size={16} className="animate-spin" />
                    ) : (
                      <Unlink size={16} />
                    )}
                    Putuskan Koneksi
                  </button>
                </div>
              </>
            ) : (
              <>
                <p className="text-sm leading-6 text-muted-foreground">
                  Hubungkan akun Telegram agar kamu bisa menerima
                  pengingat jadwal publikasi langsung melalui bot
                  ACM ContentFlow.
                </p>

                <button
                  type="button"
                  onClick={handleConnect}
                  disabled={connecting}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-white transition hover:opacity-90 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  {connecting ? (
                    <Loader2 size={17} className="animate-spin" />
                  ) : (
                    <MessageCircle size={17} />
                  )}
                  {connecting
                    ? "Membuat tautan..."
                    : "Hubungkan Telegram"}
                </button>
              </>
            )}

            {startUrl && !connection && (
              <div className="space-y-3 rounded-xl border border-sky-500/20 bg-sky-500/5 p-4">
                <div>
                  <p className="font-semibold text-sky-700 dark:text-sky-400">
                    Tautan penghubung siap
                  </p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    Buka bot Telegram dan tekan Start untuk
                    menghubungkan akunmu.
                  </p>
                </div>

                <a
                  href={startUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white transition hover:bg-sky-700"
                >
                  Buka Telegram
                  <ExternalLink size={16} />
                </a>

                {expiresAt && (
                  <p className="text-xs text-muted-foreground">
                    Tautan berlaku sampai{" "}
                    {new Date(expiresAt).toLocaleString("id-ID")}
                    . Jika kedaluwarsa, buat tautan baru.
                  </p>
                )}
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="rounded-xl border border-red-500/20 bg-red-500/5 p-3 text-sm text-red-600"
              >
                {error}
              </div>
            )}

            {success && (
              <div
                role="status"
                className="rounded-xl border border-emerald-500/20 bg-emerald-500/5 p-3 text-sm text-emerald-600"
              >
                {success}
              </div>
            )}
          </div>
        </div>
      </section>

      <div className="rounded-xl border border-border bg-muted/30 p-4">
        <p className="text-xs leading-5 text-muted-foreground">
          Koneksi Telegram berlaku untuk workspace yang sedang aktif.
          Setiap anggota perlu menghubungkan akun Telegram mereka
          sendiri. Jangan membagikan tautan penghubung kepada orang lain.
        </p>
      </div>
    </div>
  );
}

function SendIcon() {
  return <Bot size={24} />;
}
