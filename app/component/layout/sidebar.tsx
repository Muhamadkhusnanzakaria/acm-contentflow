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

function SidebarContent() {
  const pathname = usePathname();
  const { workspaces, activeWorkspace, setActiveWorkspace, loading } =
    useWorkspace();

  return (
    <aside className="flex h-screen w-[260px] shrink-0 flex-col border-r border-border bg-sidebar">
      <div className="flex h-[76px] items-center gap-3 border-b border-border px-6">
        <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary text-white">
          <Layers3 size={22} />
        </div>

        <div>
          <h1 className="text-base font-bold tracking-tight">
            ACM ContentFlow
          </h1>
          <p className="text-xs text-muted-foreground">Content Management</p>
        </div>
      </div>

      <div className="border-b border-border p-4">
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
            className="w-full appearance-none rounded-xl border border-border bg-background p-3 pr-10 text-sm font-semibold outline-none transition focus:border-primary disabled:cursor-not-allowed disabled:opacity-60"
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

      <nav className="flex-1 space-y-7 overflow-y-auto px-4 py-6">
        {navigation.map((group) => (
          <div key={group.title}>
            <p className="mb-3 px-3 text-[10px] font-bold tracking-[0.15em] text-muted-foreground">
              {group.title}
            </p>

            <div className="space-y-1">
              {group.items.map((item) => {
                const active = pathname === item.href;

                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`flex items-center gap-3 rounded-lg px-3 py-2.5 text-[13px] font-medium transition-colors ${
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

      <div className="border-t border-border p-4">
        <button className="flex w-full items-center gap-3 rounded-xl bg-primary px-4 py-3 text-sm font-semibold text-white transition hover:opacity-90">
          <Plus size={18} />
          Create New Content
        </button>
      </div>
    </aside>
  );
}

export default function Sidebar() {
  return (
    <Suspense
      fallback={
        <aside className="flex h-screen w-[260px] shrink-0 flex-col border-r border-border bg-sidebar" />
      }
    >
      <SidebarContent />
    </Suspense>
  );
}
