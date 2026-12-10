"use client";

import { useAuth } from "@/context/AuthContext";
import { usePathname, useRouter } from "next/navigation";
import { LayoutDashboard, LogOut, Compass, MapPin } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ReactNode } from "react";

const navItems = [
  { path: "/guide", label: "My rooms", icon: LayoutDashboard, exact: true },
];

export default function GuideShell({
  children,
  companyName,
  guideName,
  awaitingCompany,
}: {
  children: ReactNode;
  companyName?: string | null;
  guideName?: string | null;
  awaitingCompany?: boolean;
}) {
  const { logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  const isActive = (path: string, exact: boolean) =>
    exact ? pathname === path : pathname.startsWith(path);

  return (
    <div className="min-h-screen bg-nomad-bg text-white flex">
      <aside className="hidden md:flex w-56 flex-col border-r border-nomad-line shrink-0">
        <div
          className="px-4 py-5 border-b border-nomad-line cursor-pointer"
          onClick={() => router.push("/guide")}
        >
          <div className="flex items-center gap-2">
            <Compass className="w-6 h-6 text-nomad-sky" />
            <span className="font-bold text-sm">
              <span className="text-nomad-sky">Guide</span> panel
            </span>
          </div>
          <p className="text-xs text-nomad-muted mt-2 line-clamp-2">
            {awaitingCompany
              ? "Awaiting company — respond to invitations below"
              : (companyName ?? "Travel company")}
          </p>
          {guideName && (
            <p className="text-xs text-white/80 mt-1 truncate">{guideName}</p>
          )}
        </div>
        <nav className="flex-1 p-3 space-y-1">
          {navItems.map((item) => {
            const active = isActive(item.path, item.exact);
            return (
              <button
                key={item.path}
                type="button"
                onClick={() => router.push(item.path)}
                className={`w-full flex items-center gap-2 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  active
                    ? "bg-nomad-sky/15 text-nomad-sky"
                    : "text-nomad-muted hover:text-white hover:bg-nomad-surface/60"
                }`}
              >
                <item.icon className="w-4 h-4 shrink-0" />
                {item.label}
              </button>
            );
          })}
        </nav>
        <div className="p-3 border-t border-nomad-line">
          <Button
            variant="ghost"
            className="w-full justify-start text-nomad-muted hover:text-white"
            onClick={() => logout()}
          >
            <LogOut className="w-4 h-4 mr-2" />
            Log out
          </Button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="md:hidden sticky top-0 z-40 bg-nomad-bg/95 border-b border-nomad-line px-4 py-3 flex items-center justify-between">
          <button
            type="button"
            onClick={() => router.push("/guide")}
            className="flex items-center gap-2 text-sm font-semibold text-nomad-sky"
          >
            <MapPin className="w-4 h-4" />
            My rooms
          </button>
          <Button variant="ghost" size="sm" onClick={() => logout()} className="text-nomad-muted">
            <LogOut className="w-4 h-4" />
          </Button>
        </header>
        <main className="flex-1 p-4 md:p-8 overflow-auto">{children}</main>
      </div>
    </div>
  );
}
