"use client";
import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { useUserRole } from "@/hooks/useUserRole";
import { Button } from "@/components/ui/button";
import { Switch } from "@/components/ui/switch";
import { trpc } from "@/providers/trpc";
import { toast } from "sonner";
import { IosInstallGuide } from "@/components/IosInstallGuide";
import { canShowIosInstallGuide } from "@/lib/pwa/iosInstall";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import {
  getPushPermission,
  getPushUnavailableReason,
  getExistingPushSubscription,
  subscribeToPush,
  unsubscribeFromPush,
} from "@/lib/notifications/pushClient";
import {
  Settings as SettingsIcon,
  Volume2,
  Bell,
  Moon,
  MapPin,
  Shield,
  LogOut,
  Trash2,
  Info,
  Smartphone,
  ChevronRight,
  User,
  UserCog,
} from "lucide-react";

export default function Settings() {
  const router = useRouter();
  const { user, logout } = useAuth();
  const { showModeratorPanelNav, showAdminPanelNav, isStaffRole } =
    useUserRole();
  const dailyLoginMutation = trpc.progress.dailyLogin.useMutation({
    onSuccess: (data) => {
      alert(
        `Daily login bonus! +${data.xpGained} XP, +${data.pointsGained} points`
      );
    },
  });

  const [soundEnabled, setSoundEnabled] = useState(true);
  const [notifications, setNotifications] = useState(false);
  const [notifReason, setNotifReason] = useState<string | null>(null);
  const [notifBusy, setNotifBusy] = useState(false);
  const [darkMode, setDarkMode] = useState(true);
  const [locationSharing, setLocationSharing] = useState(true);
  const [showIosGuide, setShowIosGuide] = useState(false);
  const [showIosInstallSection, setShowIosInstallSection] = useState(false);

  useEffect(() => {
    setShowIosInstallSection(canShowIosInstallGuide());
  }, []);

  useEffect(() => {
    const reason = getPushUnavailableReason();
    setNotifReason(reason);
    getExistingPushSubscription().then((sub) => {
      setNotifications(Boolean(sub) && getPushPermission() === "granted");
    });
  }, []);

  const handleNotificationsToggle = async (next: boolean) => {
    if (notifBusy) return;

    if (next) {
      const reason = getPushUnavailableReason();
      if (reason) {
        setNotifReason(reason);
        toast.error(reason, { duration: 8000 });
        return;
      }
    }

    setNotifBusy(true);
    try {
      if (next) {
        const { success, error } = await subscribeToPush();
        setNotifications(success);
        if (success) {
          setNotifReason(null);
          toast.success("Notifications enabled. You'll get quest, mission & guide alerts.");
        } else {
          const msg = error ?? "Could not enable notifications.";
          setNotifReason(msg);
          toast.error(msg, { duration: 8000 });
        }
      } else {
        const { success, error } = await unsubscribeFromPush();
        if (success) {
          setNotifications(false);
          toast.success("Notifications turned off.");
        } else {
          toast.error(error ?? "Could not disable notifications.", { duration: 8000 });
        }
      }
    } catch (err) {
      const msg = err instanceof Error ? err.message : "Something went wrong enabling notifications.";
      setNotifReason(msg);
      toast.error(msg, { duration: 8000 });
    } finally {
      setNotifBusy(false);
    }
  };

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-nomad-bg">
        <p className="text-nomad-muted">Please login to access settings</p>
      </div>
    );
  }

  const profileName =
    (user.user_metadata?.playerName ||
      user.user_metadata?.full_name ||
      user.email?.split("@")[0]) ??
    "Nomad";
  const showPanelLinks =
    !isStaffRole && (showModeratorPanelNav || showAdminPanelNav);

  return (
    <div className="min-h-screen bg-nomad-bg">
      <div className="max-w-2xl mx-auto px-4 py-6">
        {/* Header */}
        <div className="mb-6">
          <h1 className="text-2xl font-bold text-white mb-2 flex items-center gap-2">
            <SettingsIcon className="w-6 h-6 text-nomad-lime" />
            Settings
          </h1>
          <p className="text-sm text-nomad-muted">
            Customize your Nomad-Go experience
          </p>
        </div>

        {/* Profile shortcut */}
        {/* <button
          type="button"
          onClick={() => router.push("/profile")}
          className="w-full text-left bg-nomad-surface/80 rounded-xl border border-nomad-line p-4 mb-6 flex items-center gap-4 hover:border-nomad-lime/40 hover:bg-nomad-surface transition-colors"
        >
          <Avatar className="w-12 h-12 border-2 border-nomad-lime/30">
            <AvatarImage src={user.user_metadata?.avatar_url as string} />
            <AvatarFallback className="bg-nomad-bg text-nomad-lime">
              {profileName.charAt(0).toUpperCase()}
            </AvatarFallback>
          </Avatar>
          <div className="flex-1 min-w-0">
            <p className="text-sm font-semibold text-white truncate">
              {profileName}
            </p>
            <p className="text-xs text-nomad-muted flex items-center gap-1">
              <User className="w-3 h-3" />
              View your profile & stats
            </p>
          </div>
          <ChevronRight className="w-5 h-5 text-nomad-muted" />
        </button> */}

        {/* Daily Login Bonus */}
        {/* <div className="bg-gradient-to-r from-nomad-lime/10 to-nomad-sky/10 rounded-xl border border-nomad-lime/20 p-4 mb-6">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-3">
              <div className="w-10 h-10 rounded-full bg-nomad-lime/20 flex items-center justify-center">
                <Shield className="w-5 h-5 text-nomad-lime" />
              </div>
              <div>
                <p className="text-sm font-medium text-white">
                  Daily Login Bonus
                </p>
                <p className="text-xs text-nomad-muted">
                  Claim your daily XP and points reward
                </p>
              </div>
            </div>
            <Button
              onClick={() => dailyLoginMutation.mutate()}
              disabled={dailyLoginMutation.isPending}
              className="bg-nomad-lime hover:bg-nomad-lime/90 text-nomad-bg font-semibold"
            >
              {dailyLoginMutation.isPending ? "Claiming..." : "Claim"}
            </Button>
          </div>
        </div> */}

        {showIosInstallSection ? (
          <div className="bg-gradient-to-r from-nomad-lime/10 to-nomad-sky/10 rounded-xl border border-nomad-lime/25 p-4 mb-6">
            <div className="flex items-start gap-3">
              <div className="w-10 h-10 rounded-full bg-nomad-lime/20 flex items-center justify-center shrink-0">
                <Smartphone className="w-5 h-5 text-nomad-lime" />
              </div>
              <div className="flex-1 min-w-0">
                <p className="text-sm font-medium text-white">
                  Install on iPhone / iPad
                </p>
                <p className="text-xs text-nomad-muted mt-1">
                  Add Nomad-Go to your home screen via Safari.
                </p>
                <Button
                  type="button"
                  variant="outline"
                  onClick={() => setShowIosGuide(true)}
                  className="mt-3 border-nomad-lime/40 text-nomad-lime hover:bg-nomad-lime/10 hover:text-nomad-lime"
                >
                  View install guide
                  <ChevronRight className="w-4 h-4 ml-1" />
                </Button>
              </div>
            </div>
          </div>
        ) : null}

        <IosInstallGuide
          open={showIosGuide}
          onOpenChange={setShowIosGuide}
          persistDismiss={false}
        />

        {/* Preferences */}
        <div className="bg-nomad-surface/80 rounded-xl border border-nomad-line mb-6">
          <div className="p-4 border-b border-nomad-bg">
            <h2 className="text-sm font-semibold text-white uppercase tracking-wider">
              Preferences
            </h2>
          </div>

          <div className="divide-y divide-nomad-bg">
            <div className="flex items-center justify-between p-4">
              <div className="flex items-center gap-3">
                <Volume2 className="w-4 h-4 text-nomad-sky" />
                <div>
                  <p className="text-sm text-white">Sound Effects</p>
                  <p className="text-xs text-nomad-muted">
                    Play sounds during gameplay
                  </p>
                </div>
              </div>
              <Switch
                checked={soundEnabled}
                onCheckedChange={setSoundEnabled}
              />
            </div>

            <div className="flex items-start justify-between gap-3 p-4">
              <div className="flex items-start gap-3 min-w-0">
                <Bell className="w-4 h-4 text-nomad-lime mt-0.5 shrink-0" />
                <div className="min-w-0">
                  <p className="text-sm text-white">Notifications</p>
                  <p className="text-xs text-nomad-muted">
                    Quest, mission & guide push alerts
                  </p>
                  {notifReason && !notifications && (
                    <p className="mt-1 text-xs text-nomad-lime/90 leading-snug">
                      {notifReason}
                    </p>
                  )}
                </div>
              </div>
              <Switch
                checked={notifications}
                onCheckedChange={handleNotificationsToggle}
                disabled={notifBusy}
                className="mt-0.5 shrink-0"
              />
            </div>

            <div className="flex items-center justify-between p-4">
              <div className="flex items-center gap-3">
                <Moon className="w-4 h-4 text-nomad-muted" />
                <div>
                  <p className="text-sm text-white">Dark Mode</p>
                  <p className="text-xs text-nomad-muted">
                    Always use dark theme
                  </p>
                </div>
              </div>
              <Switch checked={darkMode} onCheckedChange={setDarkMode} />
            </div>

            <div className="flex items-center justify-between p-4">
              <div className="flex items-center gap-3">
                <MapPin className="w-4 h-4 text-nomad-ember" />
                <div>
                  <p className="text-sm text-white">Location Sharing</p>
                  <p className="text-xs text-nomad-muted">
                    Share GPS for mission detection
                  </p>
                </div>
              </div>
              <Switch
                checked={locationSharing}
                onCheckedChange={setLocationSharing}
              />
            </div>
          </div>
        </div>

        {/* Account */}
        {/* <div className="bg-nomad-surface/80 rounded-xl border border-nomad-line mb-6">
          <div className="p-4 border-b border-nomad-bg">
            <h2 className="text-sm font-semibold text-white uppercase tracking-wider">
              Account
            </h2>
          </div>

          <div className="divide-y divide-nomad-bg">
            <div className="p-4">
              <div className="flex items-center gap-3 mb-2">
                <Info className="w-4 h-4 text-nomad-muted" />
                <p className="text-sm text-white">Account Info</p>
              </div>
              <div className="ml-7 space-y-1">
                <p className="text-xs text-nomad-muted">
                  Name: {(user.user_metadata?.playerName || user.user_metadata?.full_name || user.email?.split('@')[0]) ?? "Not set"}
                </p>
                <p className="text-xs text-nomad-muted">
                  Email: {user.email ?? "Not set"}
                </p>
                <p className="text-xs text-nomad-muted">
                  Role: {user.user_metadata?.role as string ?? "user"}
                </p>
                <p className="text-xs text-nomad-muted">
                  Joined:{" "}
                  {user.created_at
                    ? new Date(user.created_at).toLocaleDateString()
                    : "N/A"}
                </p>
              </div>
            </div>
          </div>
        </div> */}

        {/* Panels (staff access for non-staff accounts) */}
        {showPanelLinks ? (
          <div className="bg-nomad-surface/80 rounded-xl border border-nomad-line mb-6">
            <div className="p-4 border-b border-nomad-bg">
              <h2 className="text-sm font-semibold text-white uppercase tracking-wider">
                Panels
              </h2>
            </div>
            <div className="divide-y divide-nomad-bg">
              {showModeratorPanelNav ? (
                <button
                  type="button"
                  onClick={() => router.push("/moderator")}
                  className="w-full flex items-center justify-between p-4 hover:bg-nomad-bg/50 transition-colors"
                >
                  <span className="flex items-center gap-3 text-sm text-white">
                    <UserCog className="w-4 h-4 text-nomad-sky" />
                    Moderator Panel
                  </span>
                  <ChevronRight className="w-4 h-4 text-nomad-muted" />
                </button>
              ) : null}
              {showAdminPanelNav ? (
                <button
                  type="button"
                  onClick={() => router.push("/admin")}
                  className="w-full flex items-center justify-between p-4 hover:bg-nomad-bg/50 transition-colors"
                >
                  <span className="flex items-center gap-3 text-sm text-white">
                    <Shield className="w-4 h-4 text-nomad-lime" />
                    Admin Panel
                  </span>
                  <ChevronRight className="w-4 h-4 text-nomad-muted" />
                </button>
              ) : null}
            </div>
          </div>
        ) : null}

        {/* Danger Zone */}
        <div className="bg-red-500/5 rounded-xl border border-red-500/20">
          <div className="p-4 border-b border-red-500/10">
            <h2 className="text-sm font-semibold text-red-400 uppercase tracking-wider flex items-center gap-2">
              <Trash2 className="w-4 h-4" />
              Danger Zone
            </h2>
          </div>
          <div className="p-4">
            <Button
              onClick={logout}
              variant="outline"
              className="w-full border-red-500/50 text-red-400 hover:bg-red-500/10 hover:text-red-300"
            >
              <LogOut className="w-4 h-4 mr-2" />
              Logout
            </Button>
          </div>
        </div>
      </div>
    </div>
  );
}
