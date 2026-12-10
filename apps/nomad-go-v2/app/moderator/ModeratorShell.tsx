"use client";

import { useAuth } from "@/context/AuthContext";
import { usePathname, useRouter } from "next/navigation";
import {
  LayoutDashboard,
  Users,
  Map,
  DoorOpen,
  LogOut,
  Compass,
  Building2,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import type { ReactNode } from "react";

const navItems = [
  { path: "/moderator", label: "Dashboard", icon: LayoutDashboard, exact: true },
  { path: "/moderator/company", label: "Company", icon: Building2, exact: false },
  { path: "/moderator/team", label: "Team", icon: Users, exact: false },
  { path: "/moderator/templates", label: "Tour templates", icon: Map, exact: false },
  { path: "/moderator/rooms", label: "Rooms", icon: DoorOpen, exact: false },
];

export default function ModeratorShell({
  children,
  companyName,
}: {
  children: ReactNode;
  companyName?: string | null;
}) {
  const { logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  const isActive = (path: string, exact: boolean) =>
    exact ? pathname === path : pathname.startsWith(path);

  return (
    <div className="min-h-screen bg-nomad-bg text-white flex">
      <aside className="hidden md:flex w-56 flex-col border-r border-nomad-line bg-nomad-bg shrink-0">
        <div
          className="px-4 py-5 border-b border-nomad-line cursor-pointer"
          onClick={() => router.push("/moderator")}
        >
          <div className="flex items-center gap-2">
            <Compass className="w-6 h-6 text-nomad-lime" />
            <span className="font-bold text-sm">
              <span className="text-nomad-lime">Nomad</span>-Go
            </span>
          </div>
          <p className="text-xs text-nomad-muted mt-2 line-clamp-2">
            {companyName ?? "Company panel"}
          </p>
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
                    ? "bg-nomad-lime/15 text-nomad-lime"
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
            Гарах
          </Button>
        </div>
      </aside>

      <div className="flex-1 flex flex-col min-w-0">
        <header className="md:hidden sticky top-0 z-40 bg-nomad-bg/95 border-b border-nomad-line px-4 py-3 flex items-center justify-between gap-2">
          <button
            type="button"
            onClick={() => router.push("/moderator")}
            className="flex items-center gap-2 text-sm font-semibold text-nomad-lime min-w-0"
          >
            <Compass className="w-4 h-4 shrink-0" />
            <span className="truncate">{companyName ?? "Moderator"}</span>
          </button>
          <Button
            variant="ghost"
            size="sm"
            onClick={() => logout()}
            className="text-nomad-muted shrink-0"
          >
            <LogOut className="w-4 h-4" />
          </Button>
        </header>
        <div className="md:hidden border-b border-nomad-line px-3 py-2">
          <div className="flex gap-1 overflow-x-auto no-scrollbar">
            {navItems.map((item) => {
              const active = isActive(item.path, item.exact);
              return (
                <button
                  key={item.path}
                  type="button"
                  onClick={() => router.push(item.path)}
                  className={`shrink-0 px-3 py-1.5 rounded-lg text-xs font-medium ${
                    active ? "bg-nomad-lime/20 text-nomad-lime" : "text-nomad-muted"
                  }`}
                >
                  {item.label}
                </button>
              );
            })}
          </div>
        </div>
        <main className="flex-1 p-4 md:p-8 overflow-auto">{children}</main>
      </div>
    </div>
  );
}
