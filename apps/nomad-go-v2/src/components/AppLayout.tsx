"use client";

import { useAuth } from "@/context/AuthContext";
import { useUserRole } from "@/hooks/useUserRole";
import { useUserStats } from "@/hooks/useUserStats";
import { usePathname, useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import type { LucideIcon } from "lucide-react";
import {
  Compass,
  Home,
  LayoutDashboard,
  Lock,
  Map,
  Settings,
  Shield,
  Swords,
  Target,
  UserCog,
} from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { ShagaiBalance } from "@/components/ShagaiBalance";
import { NomadBootScreen } from "@/components/NomadBootScreen";
import { CurrencyConverter } from "@/components/CurrencyConverter";
import { RewardProvider } from "@/components/RewardCelebration";
import { cn } from "@/lib/utils";
import {
  clearPostLoginBoot,
  shouldShowPostLoginBoot,
} from "@/lib/auth/postLoginBoot";

type NavItem = {
  path: string;
  label: string;
  icon: LucideIcon;
  locked?: boolean;
  /** Active only on this exact path (so /admin isn't lit on /admin/dashboard). */
  exact?: boolean;
};

const TOURIST_NAV: NavItem[] = [
  { path: "/", label: "Dashboard", icon: Home },
  { path: "/quests", label: "Quests", icon: Swords },
  { path: "/missions", label: "Missions", icon: Target },
  { path: "/tours", label: "Tours", icon: Compass },
  { path: "/map", label: "Map", icon: Map },
];

function isActivePath(pathname: string, path: string, exact?: boolean) {
  if (path === "/" || exact) return pathname === path;
  return pathname === path || pathname.startsWith(`${path}/`);
}

export default function AppLayout({ children }: { children: ReactNode }) {
  const { user, isLoading: authLoading } = useAuth();
  const {
    role,
    loading: roleLoading,
    isStaffRole,
    showModeratorPanelNav,
    showAdminPanelNav,
  } = useUserRole();
  const { userStats, refreshStats, isLoading: statsLoading } = useUserStats();
  const pathname = usePathname();
  const router = useRouter();

  const displayName =
    user?.user_metadata?.playerName ||
    user?.user_metadata?.full_name ||
    user?.email?.split("@")[0] ||
    "Nomad";
  const avatarUrl = user?.user_metadata?.avatar_url as string | undefined;
  const pointsBalance = Number(userStats?.availablePoints ?? 0);
  const level = Number(userStats?.level ?? 1);

  useEffect(() => {
    if (user?.id) refreshStats();
  }, [user?.id, pathname, refreshStats]);

  const postLoginBoot = shouldShowPostLoginBoot();
  const shellBooting =
    authLoading || (postLoginBoot && user && (roleLoading || statsLoading));

  useEffect(() => {
    if (postLoginBoot && user && !roleLoading && !statsLoading && !authLoading) {
      clearPostLoginBoot();
    }
  }, [postLoginBoot, user, roleLoading, statsLoading, authLoading]);

  if (shellBooting) {
    return (
      <NomadBootScreen
        message={authLoading ? "Restoring your session" : "Loading your expedition"}
        submessage="Saddling the horses…"
      />
    );
  }

  const staffNav: NavItem[] = [
    ...(showModeratorPanelNav ? [{ path: "/moderator", label: "Moderator", icon: UserCog }] : []),
    ...(showAdminPanelNav
      ? [
          { path: "/admin/dashboard", label: "Dashboard", icon: LayoutDashboard },
          { path: "/admin", label: "Admin", icon: Shield, exact: true },
        ]
      : []),
  ];
  const isTourist = Boolean(user) && !roleLoading && !isStaffRole;
  const navItems = !user || roleLoading ? [] : isStaffRole ? staffNav : TOURIST_NAV;
  const homePath =
    role === "moderator" ? "/moderator" : role === "admin" ? "/admin/dashboard" : role === "guide" ? "/guide" : "/";

  const go = (item: NavItem) => {
    if (!item.locked) router.push(item.path);
  };

  return (
    <RewardProvider>
    <div className="flex min-h-screen flex-col bg-background text-foreground">
      <header className="sticky top-0 z-50 border-b border-nomad-line/60 bg-nomad-bg/90 backdrop-blur-md">
        <div className="mx-auto flex w-full max-w-5xl items-center justify-between gap-3 px-4 py-3">
          {isTourist ? (
            <button
              type="button"
              onClick={() => router.push("/profile")}
              className="flex items-center gap-2 rounded-full active:scale-95 transition-transform"
              aria-label="Open profile"
            >
              <Avatar className="h-9 w-9 border border-nomad-lime/40">
                <AvatarImage src={avatarUrl} />
                <AvatarFallback className="bg-nomad-lime/15 text-sm font-bold text-nomad-lime">
                  {displayName.charAt(0).toUpperCase()}
                </AvatarFallback>
              </Avatar>
              <span className="text-sm font-semibold text-nomad-lime">Lv {level}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => router.push(homePath)}
              className="text-lg font-bold tracking-tight"
            >
              <span className="text-foreground">Nomad</span>
              <span className="text-nomad-lime">-Go</span>
            </button>
          )}

          <nav className="hidden items-center gap-1 md:flex">
            {navItems.map((item) => {
              const active = !item.locked && isActivePath(pathname, item.path, item.exact);
              return (
                <Button
                  key={item.path}
                  variant="ghost"
                  disabled={item.locked}
                  onClick={() => go(item)}
                  className={cn(
                    "gap-2 text-sm",
                    active ? "bg-nomad-lime/10 text-nomad-lime" : "text-nomad-muted hover:text-foreground",
                  )}
                >
                  <item.icon className="h-4 w-4" />
                  {item.label}
                  {item.locked && <Lock className="h-3 w-3" />}
                </Button>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            {user ? (
              <>
                {isTourist && <ShagaiBalance value={pointsBalance} />}
                <button
                  type="button"
                  onClick={() => router.push("/settings")}
                  aria-label="Open settings"
                  className={cn(
                    "flex h-9 w-9 items-center justify-center rounded-full border border-nomad-line bg-nomad-surface/60 transition-transform active:scale-95",
                    pathname === "/settings" ? "text-nomad-lime" : "text-nomad-muted hover:text-foreground",
                  )}
                >
                  <Settings className="h-4 w-4" />
                </button>
              </>
            ) : (
              <Button onClick={() => router.push("/login")} className="font-semibold">
                Log in
              </Button>
            )}
          </div>
        </div>
      </header>

      <main className="flex-1 overflow-y-auto pb-20 md:pb-0">{children}</main>

      {isTourist && <CurrencyConverter />}

      {navItems.length > 0 && (
        <nav
          className="fixed inset-x-0 bottom-0 z-50 border-t border-nomad-line/60 bg-nomad-bg/95 backdrop-blur-md md:hidden"
          style={{ paddingBottom: "env(safe-area-inset-bottom)" }}
        >
          <div className="mx-auto flex max-w-md items-stretch justify-around">
            {navItems.map((item) => {
              const active = !item.locked && isActivePath(pathname, item.path, item.exact);
              return (
                <button
                  key={item.path}
                  type="button"
                  disabled={item.locked}
                  aria-current={active ? "page" : undefined}
                  title={item.locked ? "Coming soon" : item.label}
                  onClick={() => go(item)}
                  className={cn(
                    "relative flex flex-1 flex-col items-center gap-1 pb-2 pt-2.5 text-[11px] font-medium transition-colors active:scale-95",
                    item.locked
                      ? "cursor-not-allowed text-nomad-muted/40"
                      : active
                        ? "text-nomad-lime"
                        : "text-nomad-muted",
                  )}
                  style={{ touchAction: "manipulation" }}
                >
                  {active && (
                    <span className="absolute inset-x-4 top-0 h-0.5 rounded-full bg-nomad-lime" />
                  )}
                  <item.icon className="h-5 w-5" />
                  <span>{item.label}</span>
                  {item.locked && (
                    <Lock className="absolute right-3 top-1.5 h-2.5 w-2.5" aria-label="Coming soon" />
                  )}
                </button>
              );
            })}
          </div>
        </nav>
      )}
    </div>
    </RewardProvider>
  );
}
