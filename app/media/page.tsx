
"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useRouter } from "next/navigation";
import {
  ArrowLeft,
  Image as ImageIcon,
  Video,
  UploadCloud,
  Search,
  Trash2,
  FileText,
  RefreshCw,
  X,
} from "lucide-react";

import AppShell from "../component/layout/app-shell";
import { createClient } from "@/lib/supabase/client";
import { useWorkspace } from "../providers/workspace-provider";

type MediaAsset = {
  id: string;
  workspace_id: string;
  content_id: string | null;
  uploaded_by: string;
  file_name: string;
  file_path: string;
  bucket_name: string;
  mime_type: string;
  media_type: "image" | "video";
  file_size: number;
  created_at: string;
  signedUrl?: string;
};

type FilterType = "all" | "image" | "video";

const MAX_FILE_SIZE = 50 * 1024 * 1024;

export default function MediaPage() {
  const router = useRouter();
  const supabase = useMemo(() => createClient(), []);
  const { activeWorkspace, loading: workspaceLoading } = useWorkspace();

  const [media, setMedia] = useState<MediaAsset[]>([]);
  const [loading, setLoading] = useState(true);
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [search, setSearch] = useState("");
  const [filter, setFilter] = useState<FilterType>("all");
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  const fetchMedia = useCallback(async () => {
    if (!activeWorkspace) {
      setMedia([]);
      setLoading(false);
      return;
    }

    setLoading(true);
    setError("");

    const { data, error: fetchError } = await supabase
      .from("media_assets")
      .select("*")
      .eq("workspace_id", activeWorkspace.id)
      .order("created_at", { ascending: false });

    if (fetchError) {
      setError(fetchError.message);
      setMedia([]);
      setLoading(false);
      return;
    }

    const assets = (data ?? []) as MediaAsset[];

    const assetsWithUrls = await Promise.all(
      assets.map(async (asset) => {
        const { data: signedData } = await supabase.storage
          .from(asset.bucket_name)
          .createSignedUrl(asset.file_path, 3600);

        return {
          ...asset,
          signedUrl: signedData?.signedUrl,
        };
      }),
    );

    setMedia(assetsWithUrls);
    setLoading(false);
  }, [activeWorkspace?.id, supabase]);

  useEffect(() => {
    if (!workspaceLoading) {
      fetchMedia();
    }
  }, [workspaceLoading, fetchMedia]);

  const handleUpload = async (
    event: React.ChangeEvent<HTMLInputElement>,
  ) => {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";

    if (!files.length || !activeWorkspace) return;

    setError("");
    setMessage("");
    setUploading(true);

    try {
      const { data: authData, error: authError } =
        await supabase.auth.getUser();

      if (authError || !authData.user) {
        throw new Error("Sesi login tidak ditemukan. Silakan login kembali.");
      }

      let successCount = 0;

      for (const file of files) {
        if (!file.type.startsWith("image/") &&
            !file.type.startsWith("video/")) {
          throw new Error(`${file.name}: format file tidak didukung.`);
        }

        if (file.size > MAX_FILE_SIZE) {
          throw new Error(
            `${file.name}: ukuran file melebihi batas 50 MB.`,
          );
        }

        const mediaType = file.type.startsWith("image/")
          ? "image"
          : "video";

        const safeName = file.name.replace(/[^\w.-]+/g, "_");
        const filePath =
          `${activeWorkspace.id}/${Date.now()}-${crypto.randomUUID()}-${safeName}`;

        const { error: uploadError } = await supabase.storage
          .from("content-media")
          .upload(filePath, file, {
            contentType: file.type,
            upsert: false,
          });

        if (uploadError) {
          throw new Error(`${file.name}: ${uploadError.message}`);
        }

        const { error: insertError } = await supabase
          .from("media_assets")
          .insert({
            workspace_id: activeWorkspace.id,
            uploaded_by: authData.user.id,
            file_name: file.name,
            file_path: filePath,
            bucket_name: "content-media",
            mime_type: file.type,
            media_type: mediaType,
            file_size: file.size,
          });

        if (insertError) {
          await supabase.storage
            .from("content-media")
            .remove([filePath]);

          throw new Error(
            `File terunggah, tetapi metadata gagal disimpan: ${insertError.message}`,
          );
        }

        successCount++;
      }

      setMessage(`${successCount} file berhasil diunggah.`);
      await fetchMedia();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal mengunggah media.",
      );
      await fetchMedia();
    } finally {
      setUploading(false);
    }
  };

  const handleDelete = async (asset: MediaAsset) => {
    const confirmed = window.confirm(
      `Hapus file "${asset.file_name}"? Tindakan ini tidak dapat dibatalkan.`,
    );

    if (!confirmed) return;

    setDeletingId(asset.id);
    setError("");
    setMessage("");

    try {
      const { error: storageError } = await supabase.storage
        .from(asset.bucket_name)
        .remove([asset.file_path]);

      if (storageError) {
        throw new Error(storageError.message);
      }

      const { error: databaseError } = await supabase
        .from("media_assets")
        .delete()
        .eq("id", asset.id)
        .eq("workspace_id", asset.workspace_id);

      if (databaseError) {
        throw new Error(
          `File sudah dihapus dari Storage, tetapi metadata gagal dihapus: ${databaseError.message}`,
        );
      }

      setMessage("Media berhasil dihapus.");
      await fetchMedia();
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "Gagal menghapus media.",
      );
    } finally {
      setDeletingId(null);
    }
  };

  const filteredMedia = media.filter((asset) => {
    const matchesSearch = asset.file_name
      .toLowerCase()
      .includes(search.toLowerCase());

    const matchesFilter =
      filter === "all" || asset.media_type === filter;

    return matchesSearch && matchesFilter;
  });

  const totalImages = media.filter(
    (item) => item.media_type === "image",
  ).length;

  const totalVideos = media.filter(
    (item) => item.media_type === "video",
  ).length;

  const totalSize = media.reduce(
    (total, item) => total + Number(item.file_size),
    0,
  );

  const formatSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;
    if (bytes < 1024 * 1024)
      return `${(bytes / 1024).toFixed(1)} KB`;
    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-[1600px] space-y-5 sm:space-y-7">
        <button
          type="button"
          onClick={() => router.push("/")}
          className="inline-flex min-h-10 items-center gap-2 rounded-xl text-sm font-medium text-muted-foreground transition hover:text-primary"
        >
          <ArrowLeft size={18} />
          <span>Kembali ke Dashboard</span>
        </button>

        <section className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
          <div>
            <h1 className="text-2xl font-bold sm:text-3xl">
              Media Library
            </h1>
            <p className="mt-2 text-sm text-muted-foreground">
              Kelola seluruh aset gambar dan video workspace{" "}
              <strong>{activeWorkspace?.name ?? "..."}</strong>.
            </p>
          </div>

          <label className="flex min-h-11 w-full cursor-pointer items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-white transition hover:opacity-90 sm:w-auto">
            {uploading ? (
              <RefreshCw size={18} className="animate-spin" />
            ) : (
              <UploadCloud size={18} />
            )}
            {uploading ? "Mengunggah..." : "Upload Media"}
            <input
              type="file"
              accept="image/*,video/mp4,video/webm"
              multiple
              disabled={uploading || !activeWorkspace}
              onChange={handleUpload}
              className="hidden"
            />
          </label>
        </section>

        <section className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4">
          <div className="rounded-2xl border border-border bg-card p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <p className="text-sm text-muted-foreground">Total Images</p>
              <ImageIcon className="text-primary" size={21} />
            </div>
            <h2 className="mt-4 text-3xl font-bold">{totalImages}</h2>
          </div>

          <div className="rounded-2xl border border-border bg-card p-4 sm:p-5">
            <div className="flex items-center justify-between">
              <p className="text-sm text-muted-foreground">Total Videos</p>
              <Video className="text-primary" size={21} />
            </div>
            <h2 className="mt-4 text-3xl font-bold">{totalVideos}</h2>
          </div>

          <div className="col-span-2 rounded-2xl border border-border bg-card p-4 sm:col-span-1 sm:p-5">
            <div className="flex items-center justify-between">
              <p className="text-sm text-muted-foreground">
                Storage Used
              </p>
              <FileText className="text-primary" size={21} />
            </div>
            <h2 className="mt-4 text-3xl font-bold">
              {formatSize(totalSize)}
            </h2>
            <p className="mt-1 text-xs text-muted-foreground">
              Total file terdaftar pada workspace ini
            </p>
          </div>
        </section>

        {error && (
          <div className="flex items-start gap-2 rounded-xl bg-red-500/10 p-4 text-sm text-red-500">
            <X size={18} className="shrink-0" />
            {error}
          </div>
        )}

        {message && (
          <div className="rounded-xl bg-green-500/10 p-4 text-sm text-green-600">
            {message}
          </div>
        )}

        <section className="space-y-4 rounded-2xl border border-border bg-card p-3 sm:space-y-5 sm:p-5">
          <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
            <div className="relative w-full md:max-w-sm">
              <Search
                size={18}
                className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
              />
              <input
                type="text"
                value={search}
                onChange={(event) => setSearch(event.target.value)}
                placeholder="Cari nama file..."
                className="w-full rounded-xl border border-border bg-background py-2.5 pl-10 pr-4 text-sm outline-none focus:border-primary"
              />
            </div>

            <div className="grid grid-cols-3 gap-2 sm:flex sm:flex-wrap">
              {(["all", "image", "video"] as FilterType[]).map(
                (item) => (
                  <button
                    key={item}
                    onClick={() => setFilter(item)}
                    className={`min-h-10 rounded-xl px-3 py-2 text-xs font-medium transition sm:px-4 sm:text-sm ${
                      filter === item
                        ? "bg-primary text-white"
                        : "border border-border text-muted-foreground hover:bg-muted"
                    }`}
                  >
                    {item === "all"
                      ? "Semua"
                      : item === "image"
                        ? "Gambar"
                        : "Video"}
                  </button>
                ),
              )}
            </div>
          </div>

          {loading || workspaceLoading ? (
            <div className="py-16 text-center text-sm text-muted-foreground">
              Memuat media...
            </div>
          ) : filteredMedia.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border py-16 text-center">
              <UploadCloud
                size={38}
                className="mx-auto text-muted-foreground"
              />
              <h3 className="mt-4 font-semibold">
                {search ? "Media tidak ditemukan" : "Belum ada media"}
              </h3>
              <p className="mt-2 text-sm text-muted-foreground">
                Upload gambar atau video untuk mulai mengisi Media Library.
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-3 xl:grid-cols-4">
              {filteredMedia.map((asset) => (
                <div
                  key={asset.id}
                  className="group min-w-0 overflow-hidden rounded-xl border border-border bg-background"
                >
                  <div className="relative flex aspect-[4/3] items-center justify-center overflow-hidden bg-muted">
                    {asset.signedUrl && asset.media_type === "image" ? (
                      <img
                        src={asset.signedUrl}
                        alt={asset.file_name}
                        className="h-full w-full object-cover transition duration-300 group-hover:scale-105"
                      />
                    ) : asset.signedUrl ? (
                      <video
                        src={asset.signedUrl}
                        controls
                        preload="metadata"
                        className="h-full w-full object-contain"
                      />
                    ) : (
                      <div className="text-center text-muted-foreground">
                        <FileText size={35} className="mx-auto" />
                        <p className="mt-2 text-xs">Preview tidak tersedia</p>
                      </div>
                    )}

                    <button
                      onClick={() => handleDelete(asset)}
                      disabled={deletingId === asset.id}
                      title="Hapus media"
                      className="absolute right-2 top-2 flex h-9 w-9 items-center justify-center rounded-lg bg-red-500 text-white transition hover:bg-red-600 sm:right-3 sm:top-3"
                    >
                      {deletingId === asset.id ? (
                        <RefreshCw size={16} className="animate-spin" />
                      ) : (
                        <Trash2 size={16} />
                      )}
                    </button>
                  </div>

                  <div className="min-w-0 space-y-2 p-3 sm:p-4">
                    <p className="truncate text-xs font-semibold sm:text-sm">
                      {asset.file_name}
                    </p>

                    <div className="flex flex-wrap items-center justify-between gap-1 text-[10px] text-muted-foreground sm:text-xs">
                      <span className="capitalize">
                        {asset.media_type}
                      </span>
                      <span>{formatSize(Number(asset.file_size))}</span>
                    </div>

                    <p className="text-[10px] text-muted-foreground sm:text-xs">
                      {new Date(asset.created_at).toLocaleDateString(
                        "id-ID",
                        {
                          day: "numeric",
                          month: "short",
                          year: "numeric",
                        },
                      )}
                    </p>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>
    </AppShell>
  );
}
