"use client";
import { trpc } from "@/providers/trpc";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { Button } from "@/components/ui/button";
import XPProgressBar from "@/components/XPProgressBar";
import EnergyCore from "@/components/EnergyCore";
import {
  Trophy,
  Flame,
  TrendingUp,
  Award,
  Calendar,
  Star,
  Target,
  Settings as SettingsIcon,
} from "lucide-react";

export default function Profile() {
  const router = useRouter();
  const { user } = useAuth();
  const { data: progress } = trpc.progress.me.useQuery(undefined, {
    enabled: !!user,
  });
  const { data: history } = trpc.quest.getUserCompletions.useQuery(undefined, {
    enabled: !!user,
  });
  const { data: leaderboard } = trpc.progress.leaderboard.useQuery();

  if (!user) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-nomad-bg">
        <p className="text-nomad-muted">Please login to view your profile</p>
      </div>
    );
  }

  const userRank =
    leaderboard?.findIndex((p: any) => p.userId === user.id) ?? -1;

  const displayName = (user.user_metadata?.playerName || user.user_metadata?.full_name || user.email?.split('@')[0]) ?? "Nomad";

  return (
    <div className="min-h-screen bg-nomad-bg">
      <div className="max-w-4xl mx-auto px-4 py-6">
        {/* Top bar */}
        <div className="flex items-center justify-between mb-4">
          <h1 className="text-2xl font-bold text-white">Profile</h1>
          <Button
            variant="outline"
            onClick={() => router.push("/settings")}
            className="border-nomad-line text-nomad-muted hover:text-nomad-lime hover:border-nomad-lime/40 hover:bg-nomad-surface/50"
          >
            <SettingsIcon className="w-4 h-4 mr-2" />
            Settings
          </Button>
        </div>

        {/* Profile Header */}
        <div className="bg-nomad-surface/80 rounded-xl border border-nomad-line p-6 mb-6">
          <div className="flex flex-col sm:flex-row items-center gap-6">
            <div className="relative">
              <img
                src={(user.user_metadata?.avatar_url as string) ?? "/rank-nomad.png"}
                alt="avatar"
                className="w-24 h-24 rounded-full border-4 border-nomad-lime/40 object-cover"
              />
              <div className="absolute -bottom-2 -right-2 bg-nomad-lime text-nomad-bg text-xs font-bold px-2.5 py-1 rounded-full">
                Lv.{progress?.currentLevel ?? 1}
              </div>
            </div>
            <div className="text-center sm:text-left flex-1">
              <h2 className="text-2xl font-bold text-white mb-1">
                {displayName}
              </h2>
              <div className="flex items-center gap-2 justify-center sm:justify-start mb-2">
                <Award className="w-4 h-4 text-nomad-lime" />
                <span
                  className="text-lg font-semibold text-nomad-lime"
                  style={{
                    textShadow: "0 0 10px rgba(182,243,106, 0.3)",
                  }}
                >
                  {progress?.currentRank ?? "Nomad"}
                </span>
              </div>
              <div className="flex items-center gap-4 justify-center sm:justify-start">
                <span className="text-xs text-nomad-muted">
                  {user.user_metadata?.role ? (user.user_metadata.role as string).charAt(0).toUpperCase() + (user.user_metadata.role as string).slice(1) : "User"}
                </span>
                <span className="text-xs text-nomad-muted">
                  Joined{" "}
                  {user.created_at
                    ? new Date(user.created_at).toLocaleDateString()
                    : "Recently"}
                </span>
                {userRank >= 0 && (
                  <span className="text-xs text-nomad-lime">
                    Rank #{userRank + 1} globally
                  </span>
                )}
              </div>
            </div>
            <EnergyCore
              points={progress?.pointsBalance ?? 0}
              size="lg"
            />
          </div>
        </div>

        {/* XP Progress */}
        <div className="bg-nomad-surface/80 rounded-xl border border-nomad-line p-4 mb-6">
          <XPProgressBar
            current={progress?.totalXp ?? 0}
            max={progress?.xpToNextLevel ?? 300}
            level={progress?.currentLevel ?? 1}
          />
        </div>

        {/* Stats Grid */}
        <div className="grid grid-cols-2 md:grid-cols-4 gap-3 mb-6">
          <div className="bg-nomad-surface/80 rounded-xl p-4 border border-nomad-line">
            <div className="flex items-center gap-2 mb-2">
              <Target className="w-4 h-4 text-nomad-sky" />
              <span className="text-xs text-nomad-muted">Level</span>
            </div>
            <span className="text-xl font-bold text-white font-mono-data">
              {progress?.currentLevel ?? 1}
            </span>
          </div>
          <div className="bg-nomad-surface/80 rounded-xl p-4 border border-nomad-line">
            <div className="flex items-center gap-2 mb-2">
              <Trophy className="w-4 h-4 text-nomad-lime" />
              <span className="text-xs text-nomad-muted">Quests Done</span>
            </div>
            <span className="text-xl font-bold text-white font-mono-data">
              {progress?.questsCompleted ?? 0}
            </span>
          </div>
          <div className="bg-nomad-surface/80 rounded-xl p-4 border border-nomad-line">
            <div className="flex items-center gap-2 mb-2">
              <TrendingUp className="w-4 h-4 text-nomad-ember" />
              <span className="text-xs text-nomad-muted">Multiplier</span>
            </div>
            <span className="text-xl font-bold text-white font-mono-data">
              {progress?.multiplier ?? 1}x
            </span>
          </div>
          <div className="bg-nomad-surface/80 rounded-xl p-4 border border-nomad-line">
            <div className="flex items-center gap-2 mb-2">
              <Flame className="w-4 h-4 text-nomad-ember" />
              <span className="text-xs text-nomad-muted">Streak</span>
            </div>
            <span className="text-xl font-bold text-white font-mono-data">
              {progress?.streakDays ?? 0}d
            </span>
          </div>
        </div>

        {/* Quest History */}
        <div className="bg-nomad-surface/80 rounded-xl border border-nomad-line p-4">
          <h2 className="text-lg font-bold text-white mb-4 flex items-center gap-2">
            <Calendar className="w-5 h-5 text-nomad-lime" />
            Quest History
          </h2>
          {history && history.length > 0 ? (
            <div className="space-y-2 max-h-96 overflow-y-auto">
              {history.map((h) => (
                <div
                  key={h.id}
                  className="flex items-center justify-between p-3 rounded-lg bg-nomad-bg/50 hover:bg-nomad-bg transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <div
                      className={`w-8 h-8 rounded-full flex items-center justify-center ${
                        h.xpEarned > 100
                          ? "bg-nomad-lime/20"
                          : "bg-nomad-sky/20"
                      }`}
                    >
                      <Star
                        className={`w-4 h-4 ${
                          h.xpEarned > 100
                            ? "text-nomad-lime"
                            : "text-nomad-sky"
                        }`}
                      />
                    </div>
                    <div>
                      <p className="text-sm font-medium text-white">
                        Quest #{h.questId}
                      </p>
                      <p className="text-xs text-nomad-muted">
                        {h.completedAt
                          ? new Date(h.completedAt).toLocaleDateString()
                          : ""}
                      </p>
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-xs font-mono-data text-nomad-sky">
                      +{h.xpEarned} XP
                    </span>
                    <span className="text-xs font-mono-data text-nomad-lime">
                      +{h.pointsEarned} pts
                    </span>
                  </div>
                </div>
              ))}
            </div>
          ) : (
            <div className="text-center py-8">
              <Target className="w-10 h-10 text-nomad-surface mx-auto mb-2" />
              <p className="text-sm text-nomad-muted">
                No quests completed yet. Start exploring!
              </p>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
