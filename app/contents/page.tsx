
"use client";

import {
  useCallback,
  useEffect,
  useMemo,
  useState,
} from "react";
import type { ChangeEvent, FormEvent } from "react";
import Link from "next/link";

import {
  ArrowLeft,
  Plus,
  Search,
  FileText,
  Image as ImageIcon,
  Video,
  UploadCloud,
  X,
  Check,
  RefreshCw,
  Trash2,
} from "lucide-react";

import AppShell from "../component/layout/app-shell";
import { createClient } from "@/lib/supabase/client";
import { useWorkspace } from "../providers/workspace-provider";

type Content = {
  id: string;
  title: string;
  content_type: string;
  status: string;
  created_at: string;
  created_by: string;
};

type MediaAsset = {
  id: string;
  workspace_id: string;
  file_name: string;
  file_path: string;
  bucket_name: string;
  mime_type: string;
  media_type: "image" | "video";
  file_size: number;
  signedUrl?: string;
};

type WorkspaceRole =
  | "owner"
  | "admin"
  | "creator"
  | "editor"
  | "reviewer"
  | string;

const MAX_FILE_SIZE = 50 * 1024 * 1024;

export default function ContentsPage() {
  const supabase = useMemo(() => createClient(), []);
  const { activeWorkspace, loading: workspaceLoading } = useWorkspace();

  const [contents, setContents] = useState<Content[]>([]);
  const [media, setMedia] = useState<MediaAsset[]>([]);

  const [loading, setLoading] = useState(true);
  const [mediaLoading, setMediaLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [deletingId, setDeletingId] = useState<string | null>(null);

  const [currentUserId, setCurrentUserId] = useState<string | null>(null);
  const [currentRole, setCurrentRole] = useState<WorkspaceRole | null>(null);

  const [search, setSearch] = useState("");
  const [mediaSearch, setMediaSearch] = useState("");
  const [mediaFilter, setMediaFilter] = useState<
    "all" | "image" | "video"
  >("all");

  const [showForm, setShowForm] = useState(false);
  const [showMediaPicker, setShowMediaPicker] = useState(false);

  const [title, setTitle] = useState("");
  const [contentType, setContentType] = useState("post");
  const [selectedPlatforms, setSelectedPlatforms] = useState<string[]>([]);
  const [platformSchedules, setPlatformSchedules] = useState<
    Record<string, string>
  >({});
  const [selectedMediaIds, setSelectedMediaIds] = useState<string[]>([]);

  const [error, setError] = useState("");
  const [message, setMessage] = useState("");

  // Mengambil daftar konten dalam workspace
  const fetchContents = useCallback(async () => {
    if (!activeWorkspace) {
      setContents([]);
      setLoading(false);
      return;
    }

    setLoading(true);

    const { data, error: fetchError } = await supabase
      .from("contents")
      .select(
        "id, title, content_type, status, created_at, created_by"
      )
      .eq("workspace_id", activeWorkspace.id)
      .order("created_at", { ascending: false });

    if (fetchError) {
      setError(fetchError.message);
    } else {
      setContents((data ?? []) as Content[]);
    }

    setLoading(false);
  }, [activeWorkspace?.id, supabase]);

  // Mengambil role pengguna pada workspace aktif
  const fetchCurrentMembership = useCallback(async () => {
    if (!activeWorkspace) {
      setCurrentUserId(null);
      setCurrentRole(null);
      return;
    }

    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) {
      setCurrentUserId(null);
      setCurrentRole(null);
      return;
    }

    setCurrentUserId(user.id);

    const { data, error: membershipError } = await supabase
      .from("workspace_members")
      .select("role")
      .eq("workspace_id", activeWorkspace.id)
      .eq("user_id", user.id)
      .maybeSingle();

    if (membershipError) {
      setError(membershipError.message);
      setCurrentRole(null);
      return;
    }

    setCurrentRole(data?.role ?? null);
  }, [activeWorkspace?.id, supabase]);

  // Mengambil Media Library dan membuat signed URL
  const fetchMedia = useCallback(async () => {
    if (!activeWorkspace) {
      setMedia([]);
      return;
    }

    setMediaLoading(true);

    const { data, error: fetchError } = await supabase
      .from("media_assets")
      .select(
        "id, workspace_id, file_name, file_path, bucket_name, mime_type, media_type, file_size"
      )
      .eq("workspace_id", activeWorkspace.id)
      .order("created_at", { ascending: false });

    if (fetchError) {
      setError(fetchError.message);
      setMedia([]);
      setMediaLoading(false);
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
      })
    );

    setMedia(assetsWithUrls);
    setMediaLoading(false);
  }, [activeWorkspace?.id, supabase]);

  // Memuat data ketika workspace berubah
  useEffect(() => {
    if (workspaceLoading) return;

    if (!activeWorkspace) {
      setContents([]);
      setMedia([]);
      setCurrentUserId(null);
      setCurrentRole(null);
      setLoading(false);
      return;
    }

    fetchContents();
    fetchMedia();
    fetchCurrentMembership();
  }, [
    activeWorkspace?.id,
    workspaceLoading,
    fetchContents,
    fetchMedia,
    fetchCurrentMembership,
  ]);

  // Format ukuran file
  const formatSize = (bytes: number) => {
    if (bytes < 1024) return `${bytes} B`;

    if (bytes < 1024 * 1024) {
      return `${(bytes / 1024).toFixed(1)} KB`;
    }

    return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
  };

  // Memilih atau membatalkan pilihan media
  const toggleMedia = (id: string) => {
    setSelectedMediaIds((current) =>
      current.includes(id)
        ? current.filter((item) => item !== id)
        : [...current, id]
    );
  };

  // Upload media langsung dari form konten
  async function handleDirectUpload(
    event: ChangeEvent<HTMLInputElement>
  ) {
    const files = Array.from(event.target.files ?? []);
    event.target.value = "";

    if (!activeWorkspace || files.length === 0) return;

    setError("");
    setMessage("");
    setUploading(true);

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        throw new Error("Sesi pengguna tidak ditemukan.");
      }

      for (const file of files) {
        if (
          !file.type.startsWith("image/") &&
          !["video/mp4", "video/webm"].includes(file.type)
        ) {
          throw new Error(
            `${file.name}: format file tidak didukung.`
          );
        }

        if (file.size > MAX_FILE_SIZE) {
          throw new Error(
            `${file.name}: ukuran file melebihi 50 MB.`
          );
        }

        const safeName = file.name.replace(/[^\w.-]+/g, "_");

        const filePath = `${activeWorkspace.id}/${Date.now()}-${crypto.randomUUID()}-${safeName}`;

        const { error: uploadError } = await supabase.storage
          .from("content-media")
          .upload(filePath, file, {
            contentType: file.type,
            upsert: false,
          });

        if (uploadError) throw uploadError;

        const { data: insertedMedia, error: insertError } =
          await supabase
            .from("media_assets")
            .insert({
              workspace_id: activeWorkspace.id,
              uploaded_by: user.id,
              file_name: file.name,
              file_path: filePath,
              bucket_name: "content-media",
              mime_type: file.type,
              media_type: file.type.startsWith("image/")
                ? "image"
                : "video",
              file_size: file.size,
            })
            .select("id")
            .single();

        if (insertError) {
          await supabase.storage
            .from("content-media")
            .remove([filePath]);

          throw insertError;
        }

        setSelectedMediaIds((current) => [
          ...current,
          insertedMedia.id,
        ]);
      }

      setMessage("Media berhasil diunggah dan dipilih.");
      await fetchMedia();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal mengunggah media."
      );

      await fetchMedia();
    } finally {
      setUploading(false);
    }
  }

  // Membuat konten baru
  async function handleCreateContent(
    event: FormEvent<HTMLFormElement>
  ) {
    event.preventDefault();

    if (!activeWorkspace || !title.trim()) return;

    if (selectedPlatforms.length === 0) {
      setError("Pilih minimal satu platform publikasi.");
      return;
    }

    setSaving(true);
    setError("");
    setMessage("");

    try {
      const {
        data: { user },
        error: authError,
      } = await supabase.auth.getUser();

      if (authError || !user) {
        throw new Error("Sesi pengguna tidak ditemukan.");
      }

      const { data: newContent, error: contentError } = await supabase
        .from("contents")
        .insert({
          workspace_id: activeWorkspace.id,
          title: title.trim(),
          content_type: contentType,
          status: "draft",
          created_by: user.id,
        })
        .select("id")
        .single();

      if (contentError || !newContent) {
        throw new Error(
          contentError?.message ?? "Gagal membuat konten."
        );
      }

      const platformRecords = selectedPlatforms.map((platform) => ({
        content_id: newContent.id,
        platform,
        scheduled_at: platformSchedules[platform]
          ? new Date(platformSchedules[platform]).toISOString()
          : null,
        status: "pending",
      }));

      const { error: platformError } = await supabase
        .from("content_platforms")
        .insert(platformRecords);

      if (platformError) {
        throw new Error(
          `Konten dibuat, tetapi platform gagal disimpan: ${platformError.message}`
        );
      }

      if (selectedMediaIds.length > 0) {
        const mediaRecords = selectedMediaIds.map((mediaId) => ({
          workspace_id: activeWorkspace.id,
          content_id: newContent.id,
          media_asset_id: mediaId,
          created_by: user.id,
        }));

        const { error: mediaError } = await supabase
          .from("content_media_assets")
          .insert(mediaRecords);

        if (mediaError) {
          throw new Error(
            `Konten dan platform tersimpan, tetapi relasi media gagal: ${mediaError.message}`
          );
        }
      }

      setTitle("");
      setContentType("post");
      setSelectedPlatforms([]);
      setPlatformSchedules({});
      setSelectedMediaIds([]);
      setShowMediaPicker(false);
      setShowForm(false);
      setMessage("Konten berhasil dibuat.");

      await fetchContents();
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal membuat konten."
      );

      await fetchContents();
    } finally {
      setSaving(false);
    }
  }

  // Memeriksa hak akses penghapusan konten
  const canDeleteContent = (content: Content) => {
    if (currentRole === "owner" || currentRole === "admin") {
      return true;
    }

    if (
      currentRole === "creator" &&
      content.created_by === currentUserId
    ) {
      return true;
    }

    return false;
  };

  // Menghapus konten
  async function handleDeleteContent(content: Content) {
    if (!activeWorkspace) return;

    const confirmed = window.confirm(
      `Apakah kamu yakin ingin menghapus konten "${content.title}"? Tindakan ini tidak dapat dibatalkan.`
    );

    if (!confirmed) return;

    setDeletingId(content.id);
    setError("");
    setMessage("");

    try {
      const { error: deleteError } = await supabase
        .from("contents")
        .delete()
        .eq("id", content.id)
        .eq("workspace_id", activeWorkspace.id);

      if (deleteError) {
        throw deleteError;
      }

      setContents((current) =>
        current.filter((item) => item.id !== content.id)
      );

      setMessage(`Konten "${content.title}" berhasil dihapus.`);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "Gagal menghapus konten."
      );
    } finally {
      setDeletingId(null);
    }
  }

  // Media yang dipilih
  const selectedMedia = media.filter((item) =>
    selectedMediaIds.includes(item.id)
  );

  // Filter Media Library
  const filteredMedia = media.filter((item) => {
    const matchesSearch = item.file_name
      .toLowerCase()
      .includes(mediaSearch.toLowerCase());

    const matchesFilter =
      mediaFilter === "all" || item.media_type === mediaFilter;

    return matchesSearch && matchesFilter;
  });

  // Filter daftar konten
  const filteredContents = contents.filter((content) =>
    content.title.toLowerCase().includes(search.toLowerCase())
  );

  return (
    <AppShell>
      <div className="mx-auto w-full max-w-[1400px] space-y-5 sm:space-y-6">
        {/* Header */}
        <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-end">
          <div className="min-w-0">
            <Link
              href="/"
              className="mb-3 inline-flex min-h-9 items-center gap-2 rounded-lg text-sm font-medium text-muted-foreground transition hover:text-primary"
            >
              <ArrowLeft size={17} />
              Kembali ke Dashboard
            </Link>

            <h1 className="text-xl font-bold tracking-tight sm:text-2xl">
              Content Management
            </h1>

            <p className="mt-1 break-words text-sm text-muted-foreground">
              Workspace: {activeWorkspace?.name ?? "Memuat..."}
            </p>
          </div>

          <button
            type="button"
            onClick={() => {
              setShowForm(!showForm);
              setError("");
              setMessage("");
            }}
            className="flex min-h-11 w-full shrink-0 items-center justify-center gap-2 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-white transition hover:opacity-90 sm:w-auto"
          >
            <Plus size={18} />
            Create Content
          </button>
        </div>

        {/* Form pembuatan konten */}
        {showForm && (
          <form
            onSubmit={handleCreateContent}
            className="space-y-5 rounded-2xl border border-border bg-card p-4 sm:p-6"
          >
            <h2 className="font-bold">
              Buat Konten Baru
            </h2>

            <input
              required
              value={title}
              onChange={(event) => setTitle(event.target.value)}
              placeholder="Judul konten"
              className="min-h-11 w-full min-w-0 rounded-xl border border-border bg-background p-3 text-sm"
            />

            <select
              value={contentType}
              onChange={(event) => setContentType(event.target.value)}
              className="min-h-11 w-full min-w-0 rounded-xl border border-border bg-background p-3 text-sm"
            >
              <option value="post">Post</option>
              <option value="carousel">Carousel</option>
              <option value="reels">Reels</option>
              <option value="video">Video</option>
              <option value="story">Story</option>
            </select>

            {/* Media Konten */}
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <label className="text-sm font-semibold">
                    Media Konten
                  </label>

                  <p className="mt-1 text-xs text-muted-foreground">
                    Pilih media yang akan digunakan pada konten ini.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    setShowMediaPicker(!showMediaPicker)
                  }
                  className="flex items-center gap-2 rounded-xl border border-border px-4 py-2 text-sm font-medium hover:bg-muted"
                >
                  <ImageIcon size={17} />

                  {showMediaPicker
                    ? "Tutup Media"
                    : "Pilih Media"}
                </button>
              </div>

              {/* Preview media terpilih */}
              {selectedMedia.length > 0 && (
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                  {selectedMedia.map((item) => (
                    <div
                      key={item.id}
                      className="relative overflow-hidden rounded-xl border border-primary"
                    >
                      {item.signedUrl &&
                      item.media_type === "image" ? (
                        <img
                          src={item.signedUrl}
                          alt={item.file_name}
                          className="aspect-square w-full object-cover"
                        />
                      ) : item.signedUrl ? (
                        <video
                          src={item.signedUrl}
                          className="aspect-square w-full object-cover"
                          controls
                        />
                      ) : (
                        <div className="flex aspect-square items-center justify-center bg-muted">
                          <FileText size={25} />
                        </div>
                      )}

                      <button
                        type="button"
                        onClick={() => toggleMedia(item.id)}
                        className="absolute right-2 top-2 rounded-full bg-red-500 p-1.5 text-white"
                        title="Hapus pilihan"
                      >
                        <X size={15} />
                      </button>
                    </div>
                  ))}
                </div>
              )}

              {/* Media Picker */}
              {showMediaPicker && (
                <div className="space-y-4 rounded-xl border border-border p-3 sm:p-4">
                  <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="relative">
                      <Search
                        size={17}
                        className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground"
                      />

                      <input
                        value={mediaSearch}
                        onChange={(event) =>
                          setMediaSearch(event.target.value)
                        }
                        placeholder="Cari media..."
                        className="w-full rounded-xl border border-border bg-background py-2.5 pl-9 pr-3 text-sm sm:w-64"
                      />
                    </div>

                    <div className="flex flex-wrap gap-2">
                      {(["all", "image", "video"] as const).map(
                        (item) => (
                          <button
                            key={item}
                            type="button"
                            onClick={() => setMediaFilter(item)}
                            className={`rounded-lg px-3 py-2 text-xs font-medium ${
                              mediaFilter === item
                                ? "bg-primary text-white"
                                : "border border-border hover:bg-muted"
                            }`}
                          >
                            {item === "all"
                              ? "Semua"
                              : item === "image"
                                ? "Gambar"
                                : "Video"}
                          </button>
                        )
                      )}
                    </div>
                  </div>

                  {/* Upload media */}
                  <label className="flex cursor-pointer items-center justify-center gap-2 rounded-xl border border-dashed border-border p-4 text-sm font-medium hover:bg-muted">
                    {uploading ? (
                      <RefreshCw
                        size={18}
                        className="animate-spin"
                      />
                    ) : (
                      <UploadCloud size={18} />
                    )}

                    {uploading
                      ? "Mengunggah..."
                      : "Upload Media Baru"}

                    <input
                      type="file"
                      accept="image/*,video/mp4,video/webm"
                      multiple
                      disabled={uploading}
                      onChange={handleDirectUpload}
                      className="hidden"
                    />
                  </label>

                  {/* Daftar media */}
                  {mediaLoading ? (
                    <p className="py-8 text-center text-sm text-muted-foreground">
                      Memuat media...
                    </p>
                  ) : filteredMedia.length === 0 ? (
                    <p className="py-8 text-center text-sm text-muted-foreground">
                      Belum ada media yang tersedia.
                    </p>
                  ) : (
                    <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
                      {filteredMedia.map((item) => {
                        const isSelected =
                          selectedMediaIds.includes(item.id);

                        return (
                          <button
                            key={item.id}
                            type="button"
                            onClick={() => toggleMedia(item.id)}
                            className={`overflow-hidden rounded-xl border text-left transition ${
                              isSelected
                                ? "border-primary ring-2 ring-primary/20"
                                : "border-border hover:border-primary/50"
                            }`}
                          >
                            <div className="relative aspect-square bg-muted">
                              {item.signedUrl &&
                              item.media_type === "image" ? (
                                <img
                                  src={item.signedUrl}
                                  alt={item.file_name}
                                  className="h-full w-full object-cover"
                                />
                              ) : item.signedUrl ? (
                                <video
                                  src={item.signedUrl}
                                  preload="metadata"
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                <div className="flex h-full items-center justify-center">
                                  {item.media_type === "video" ? (
                                    <Video size={30} />
                                  ) : (
                                    <ImageIcon size={30} />
                                  )}
                                </div>
                              )}

                              {isSelected && (
                                <span className="absolute right-2 top-2 rounded-full bg-primary p-1.5 text-white">
                                  <Check size={14} />
                                </span>
                              )}
                            </div>

                            <div className="space-y-1 p-2">
                              <p className="truncate text-xs font-medium">
                                {item.file_name}
                              </p>

                              <p className="text-[10px] text-muted-foreground">
                                {formatSize(Number(item.file_size))}
                              </p>
                            </div>
                          </button>
                        );
                      })}
                    </div>
                  )}

                  <div className="flex items-center justify-between gap-3">
                    <p className="text-xs text-muted-foreground">
                      {selectedMediaIds.length} media dipilih
                    </p>

                    <button
                      type="button"
                      onClick={() => setShowMediaPicker(false)}
                      className="rounded-lg bg-primary px-4 py-2 text-xs font-semibold text-white"
                    >
                      Selesai Memilih
                    </button>
                  </div>
                </div>
              )}
            </div>

            {/* Jadwal publikasi per platform */}
            {selectedPlatforms.length > 0 && (
              <div className="space-y-3">
                <label className="text-sm font-semibold">
                  Jadwal Publikasi per Platform
                </label>

                {selectedPlatforms.map((platform) => (
                  <div
                    key={platform}
                    className="rounded-xl border border-border p-4"
                  >
                    <label className="mb-2 block text-sm font-medium capitalize">
                      {platform}
                    </label>

                    <input
                      type="datetime-local"
                      value={platformSchedules[platform] ?? ""}
                      min={new Date().toISOString().slice(0, 16)}
                      onChange={(event) =>
                        setPlatformSchedules((current) => ({
                          ...current,
                          [platform]: event.target.value,
                        }))
                      }
                      className="min-h-11 w-full min-w-0 rounded-xl border border-border bg-background p-3 text-sm"
                    />
                  </div>
                ))}

                <p className="text-xs text-muted-foreground">
                  Jadwal bersifat opsional. Konten tetap berstatus
                  draft sampai disetujui.
                </p>
              </div>
            )}

            {/* Platform publikasi */}
            <div className="space-y-3">
              <label className="text-sm font-semibold">
                Platform Publikasi
              </label>

              <div className="grid gap-3 sm:grid-cols-3">
                {[
                  { id: "instagram", name: "Instagram" },
                  { id: "tiktok", name: "TikTok" },
                  { id: "facebook", name: "Facebook" },
                ].map((platform) => (
                  <label
                    key={platform.id}
                    className="flex cursor-pointer items-center gap-3 rounded-xl border border-border p-4"
                  >
                    <input
                      type="checkbox"
                      checked={selectedPlatforms.includes(platform.id)}
                      onChange={(event) => {
                        setSelectedPlatforms((current) =>
                          event.target.checked
                            ? [...current, platform.id]
                            : current.filter(
                                (item) => item !== platform.id
                              )
                        );
                      }}
                    />

                    <span className="text-sm font-medium">
                      {platform.name}
                    </span>
                  </label>
                ))}
              </div>
            </div>

            {/* Tombol form */}
            <div className="flex flex-col gap-3 sm:flex-row">
              <button
                type="submit"
                disabled={saving || uploading}
                className="min-h-11 rounded-xl bg-primary px-5 py-3 text-sm font-semibold text-white disabled:opacity-50"
              >
                {saving ? "Menyimpan..." : "Simpan Draft"}
              </button>

              <button
                type="button"
                onClick={() => {
                  setShowForm(false);
                  setShowMediaPicker(false);
                  setError("");
                }}
                className="min-h-11 rounded-xl border border-border px-5 py-3 text-sm font-medium"
              >
                Batal
              </button>
            </div>
          </form>
        )}

        {/* Pesan error */}
        {error && (
          <p className="rounded-xl bg-red-500/10 p-3 text-sm text-red-500">
            {error}
          </p>
        )}

        {/* Pesan berhasil */}
        {message && (
          <p className="rounded-xl bg-green-500/10 p-3 text-sm text-green-600">
            {message}
          </p>
        )}

        {/* Pencarian konten */}
        <div className="flex min-w-0 items-center gap-3 rounded-xl border border-border bg-card px-3 py-3 sm:px-4">
          <Search
            size={18}
            className="text-muted-foreground"
          />

          <input
            value={search}
            onChange={(event) => setSearch(event.target.value)}
            placeholder="Cari konten..."
            className="min-w-0 w-full bg-transparent text-sm outline-none"
          />
        </div>

        {/* Daftar konten */}
        {loading || workspaceLoading ? (
          <p className="text-sm text-muted-foreground">
            Memuat konten...
          </p>
        ) : filteredContents.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-border p-10 text-center">
            <FileText
              size={32}
              className="mx-auto text-muted-foreground"
            />

            <p className="mt-3 font-medium">
              Belum ada konten
            </p>

            <p className="mt-1 text-sm text-muted-foreground">
              Buat konten baru untuk mulai mengelola publikasi.
            </p>
          </div>
        ) : (
          <div className="grid min-w-0 grid-cols-1 gap-3 sm:grid-cols-2 sm:gap-4 xl:grid-cols-3">
            {filteredContents.map((content) => (
              <div
                key={content.id}
                className="min-w-0 rounded-2xl border border-border bg-card p-4 sm:p-5"
              >
                {/* Judul dan tombol hapus */}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="font-semibold">
                      {content.title}
                    </h3>

                    <p className="mt-1 text-xs capitalize text-muted-foreground">
                      {content.content_type}
                    </p>
                  </div>

                  {canDeleteContent(content) && (
                    <button
                      type="button"
                      onClick={() => handleDeleteContent(content)}
                      disabled={deletingId === content.id}
                      title="Hapus konten"
                      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border border-red-500/20 text-red-500 transition hover:bg-red-500/10 disabled:cursor-not-allowed disabled:opacity-50"
                    >
                      {deletingId === content.id ? (
                        <RefreshCw
                          size={16}
                          className="animate-spin"
                        />
                      ) : (
                        <Trash2 size={16} />
                      )}
                    </button>
                  )}
                </div>

                {/* Status dan tanggal */}
                <div className="mt-5 flex justify-between gap-3">
                  <span className="rounded-full bg-primary/10 px-3 py-1 text-xs text-primary">
                    {content.status}
                  </span>

                  <span className="text-xs text-muted-foreground">
                    {new Date(content.created_at).toLocaleDateString(
                      "id-ID"
                    )}
                  </span>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </AppShell>
  );
}
