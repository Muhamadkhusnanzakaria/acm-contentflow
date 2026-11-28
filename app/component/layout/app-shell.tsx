
"use client";

import { Suspense, useState } from "react";
import Sidebar from "./sidebar";
import Topbar from "./topbar";

export default function AppShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  return (
    <div className="flex min-h-screen w-full overflow-x-clip bg-background">
      <Sidebar
        mobileOpen={mobileMenuOpen}
        onClose={() => setMobileMenuOpen(false)}
      />

      <div className="flex min-h-screen min-w-0 flex-1 flex-col">
        <Suspense
          fallback={
            <header className="h-[64px] shrink-0 border-b border-border bg-card sm:h-[76px]" />
          }
        >
          <Topbar onMenuClick={() => setMobileMenuOpen(true)} />
        </Suspense>

        <main className="min-w-0 flex-1 p-4 sm:p-5 lg:p-6">
          {children}
        </main>
      </div>
    </div>
  );
}
