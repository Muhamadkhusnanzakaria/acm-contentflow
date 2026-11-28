"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";
import { useWorkspace } from "../../providers/workspace-provider";
import { Suspense } from "react";
import {
  LayoutDashboard,
  CalendarDays,
  KanbanSquare,
  FileText,
  FolderOpen,
  ClipboardCheck,
  Send,
  History,
  ChartNoAxesCombined,
  Users,
  Settings,
  Layers,
  ChevronDown,
  Plus,
  Layers3,
  X,
} from "lucide-react";

const navigation = [
  {
    title: "WORKSPACE",
    items: [
      { name: "Dashboard", href: "/", icon: LayoutDashboard },
      { name: "Clients", href: "/clients", icon: Layers },
      { name: "Content Calendar", href: "/calendar", icon: CalendarDays },
      { name: "Content Board", href: "/board", icon: KanbanSquare },
      { name: "Content Management", href: "/contents", icon: FileText },
      { name: "Media Library", href: "/media", icon: FolderOpen },
      { name: "Approval Center", href: "/approvals", icon: ClipboardCheck },
    ],
  },
  {
    title: "PUBLISHING",
    items: [
      { name: "Publishing Queue", href: "/publishing", icon: Send },
      { name: "Publishing History", href: "/history", icon: History },
      { name: "Analytics", href: "/analytics", icon: ChartNoAxesCombined },
    ],
  },
  {
    title: "MANAGEMENT",
    items: [
      { name: "Team Management", href: "/team", icon: Users },
      { name: "Settings", href: "/settings", icon: Settings },
    ],
  },
];

type SidebarProps = {
  mobileOpen?: boolean;
  onClose?: () => void;
};

function SidebarContent({
  onClose,
}: {
  onClose?: () => void;
}) {
  const pathname = usePathname();
  const { workspaces, activeWorkspace, setActiveWorkspace, loading } =
    useWorkspace();

  return (
    <div className="flex h-full min-h-0 flex-col bg-sidebar">
      <div className="flex h-[76px] shrink-0 items-center justify-between border-b border-border px-5 sm:px-6">
        <div className="flex items-center gap-3">
          <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-white">
            <Layers3 size={22} />
          </div>

          <div>
            <h1 className="text-base font-bold tracking-tight">
              ACM ContentFlow
            </h1>
            <p className="text-xs text-muted-foreground">
              Content Management
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onClose}
          aria-label="Tutup menu"
          className="flex h-10 w-10 items-center justify-center rounded-lg text-muted-foreground hover:bg-muted lg:hidden"
        >
          <X size={20} />
        </button>
      </div>

      <div className="shrink-0 border-b border-border p-4">
        <div className="relative">
          <label
            htmlFor="workspace-selector"
            className="mb-2 block text-[11px] text-muted-foreground"
          >
            ACTIVE WORKSPACE
          </label>

          <select
            id="workspace-selector"
            value={activeWorkspace?.id ?? ""}
            onChange={(event) => setActiveWorkspace(event.target.value)}
            disabled={loading || workspaces.length === 0}
            className="min-h-11 w-full appearance-none rounded-xl border border-border bg-background p-3 pr-10 text-sm font-semibold outline-none transition focus:border-primary disabled:cursor-not-allowed disabled:opacity-60"
          >
            {loading && <option value="">Memuat workspace...</option>}

            {!loading && workspaces.length === 0 && (
              <option value="">Tidak ada workspace</option>
            )}

            {workspaces.map((workspace) => (
              <option key={workspace.id} value={workspace.id}>
                {workspace.name}
              </option>
            ))}
          </select>

          <ChevronDown
            size={17}
            className="pointer-events-none absolute right-3 top-[38px] text-muted-foreground"
          />
        </div>
      </div>

      <nav className="min-h-0 flex-1 space-y-7 overflow-y-auto px-4 py-6">
        {navigation.map((group) => (
          <div key={group.title}>
            <p className="mb-3 px-3 text-[10px] font-bold tracking-[0.15em] text-muted-foreground">
              {group.title}
            </p>

            <div className="space-y-1">
              {group.items.map((item) => {
                const active =
                  item.href === "/"
                    ? pathname === "/"
                    : pathname === item.href ||
                      pathname.startsWith(`${item.href}/`);

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    onClick={onClose}
                    className={`flex min-h-11 items-center gap-3 rounded-lg px-3 py-2.5 text-[13px] font-medium transition-colors ${
                      active
                        ? "bg-primary/10 text-primary"
                        : "text-muted-foreground hover:bg-muted hover:text-foreground"
                    }`}
                  >
                    <item.icon size={18} strokeWidth={1.8} />
                    {item.name}
                  </Link>
                );
              })}
            </div>
          </div>
        ))}
      </nav>

      <div className="shrink-0 border-t border-border p-4">
        <button
          type="button"
          className="flex min-h-11 w-full items-center gap-3 rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-white transition hover:opacity-90"
        >
          <Plus size={18} />
          Create New Content
        </button>
      </div>
    </div>
  );
}

export default function Sidebar({
  mobileOpen = false,
  onClose,
}: SidebarProps) {
  return (
    <Suspense
      fallback={
        <aside className="hidden h-screen w-[260px] shrink-0 border-r border-border bg-sidebar lg:block" />
      }
    >
      <>
        {/* Desktop sidebar */}
        <aside className="hidden h-screen w-[260px] shrink-0 border-r border-border bg-sidebar lg:sticky lg:top-0 lg:flex lg:flex-col">
          <SidebarContent />
        </aside>

        {/* Mobile overlay */}
        <div
          className={`fixed inset-0 z-50 lg:hidden ${
            mobileOpen ? "visible" : "invisible pointer-events-none"
          }`}
          aria-hidden={!mobileOpen}
        >
          <button
            type="button"
            aria-label="Tutup menu"
            onClick={onClose}
            className={`absolute inset-0 bg-black/50 transition-opacity duration-300 ${
              mobileOpen ? "opacity-100" : "opacity-0"
            }`}
          />

          <aside
            className={`absolute inset-y-0 left-0 flex h-full w-[min(290px,85vw)] flex-col border-r border-border bg-sidebar shadow-2xl transition-transform duration-300 ${
              mobileOpen ? "translate-x-0" : "-translate-x-full"
            }`}
          >
            <SidebarContent onClose={onClose} />
          </aside>
        </div>
      </>
    </Suspense>
  );
}