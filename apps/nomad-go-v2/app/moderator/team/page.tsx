"use client";

import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  getModeratorTeamAction,
  getHireCandidatesAction,
  getModeratorPendingHiresAction,
  hireGuideAction,
  cancelGuideHireAction,
} from "../actions";
import { Spinner } from "@/components/ui/spinner";
import { UserPlus, Users, Clock, X } from "lucide-react";

const roleBadge: Record<string, string> = {
  moderator: "bg-nomad-ember/20 text-nomad-ember border-nomad-ember/30",
  guide: "bg-nomad-sky/20 text-nomad-sky border-nomad-sky/30",
  tourist: "bg-nomad-surface text-nomad-muted border-nomad-line",
};

export default function ModeratorTeamPage() {
  const [team, setTeam] = useState<any[]>([]);
  const [candidates, setCandidates] = useState<any[]>([]);
  const [pending, setPending] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [hiringId, setHiringId] = useState<string | null>(null);
  const [cancellingId, setCancellingId] = useState<string | null>(null);

  const load = async () => {
    setLoading(true);
    try {
      const [t, c, p] = await Promise.all([
        getModeratorTeamAction(),
        getHireCandidatesAction(),
        getModeratorPendingHiresAction(),
      ]);
      setTeam(t);
      setCandidates(c);
      setPending(p);
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    load();
  }, []);

  const handleHire = async (profileId: string) => {
    setHiringId(profileId);
    try {
      await hireGuideAction(profileId);
      toast.success("Invitation sent — guide must confirm before joining");
      await load();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setHiringId(null);
    }
  };

  const handleCancel = async (requestId: string) => {
    setCancellingId(requestId);
    try {
      await cancelGuideHireAction(requestId);
      toast.success("Invitation cancelled");
      await load();
    } catch (e: any) {
      toast.error(e.message);
    } finally {
      setCancellingId(null);
    }
  };

  if (loading) {
    return (
      <div className="flex justify-center py-24">
        <Spinner className="w-8 h-8 text-nomad-lime" />
      </div>
    );
  }

  return (
    <div className="max-w-3xl mx-auto">
      <h1 className="text-2xl font-bold text-white mb-1 flex items-center gap-2">
        <Users className="w-6 h-6 text-nomad-lime" />
        Team
      </h1>
      <p className="text-sm text-nomad-muted mb-6">
        Company staff and field guides. Admin approves guide accounts; you send hire invites and
        guides confirm before joining.
      </p>

      <section className="mb-8">
        <h2 className="text-sm font-semibold text-nomad-muted mb-3 uppercase tracking-wide">
          Your company
        </h2>
        <ul className="space-y-2">
          {team.length === 0 ? (
            <li className="text-sm text-nomad-muted">No team members yet.</li>
          ) : (
            team.map((m) => (
              <li
                key={m.id}
                className="flex items-center justify-between rounded-lg bg-nomad-surface/60 border border-nomad-line px-4 py-3"
              >
                <span className="text-white text-sm">{m.full_name ?? m.id.slice(0, 8)}</span>
                <span
                  className={`text-xs px-2 py-0.5 rounded-full border ${roleBadge[m.role] ?? roleBadge.tourist}`}
                >
                  {m.role}
                </span>
              </li>
            ))
          )}
        </ul>
      </section>

      {pending.length > 0 && (
        <section className="mb-8">
          <h2 className="text-sm font-semibold text-nomad-muted mb-3 uppercase tracking-wide flex items-center gap-2">
            <Clock className="w-4 h-4" />
            Pending invitations
          </h2>
          <ul className="space-y-2">
            {pending.map((p) => (
              <li
                key={p.id}
                className="flex items-center justify-between gap-3 rounded-lg bg-nomad-lime/10 border border-nomad-lime/20 px-4 py-3"
              >
                <div>
                  <p className="text-sm text-white">{p.guide_name}</p>
                  <p className="text-xs text-nomad-muted">{p.guide_email ?? "Awaiting guide response"}</p>
                </div>
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={cancellingId === p.id}
                  onClick={() => handleCancel(p.id)}
                  className="text-nomad-muted hover:text-white shrink-0"
                >
                  {cancellingId === p.id ? (
                    <Spinner className="w-4 h-4" />
                  ) : (
                    <>
                      <X className="w-4 h-4 mr-1" />
                      Cancel
                    </>
                  )}
                </Button>
              </li>
            ))}
          </ul>
        </section>
      )}

      <section>
        <h2 className="text-sm font-semibold text-nomad-muted mb-3 uppercase tracking-wide flex items-center gap-2">
          <UserPlus className="w-4 h-4" />
          Invite unassigned guides
        </h2>
        {candidates.length === 0 ? (
          <p className="text-sm text-nomad-muted">
            No unassigned guides available. Admin must set a user&apos;s role to guide first; they
            appear here until a company hires them.
          </p>
        ) : (
          <ul className="space-y-2">
            {candidates.map((c) => (
              <li
                key={c.id}
                className="flex items-center justify-between gap-3 rounded-lg bg-nomad-surface/40 border border-nomad-line px-4 py-3"
              >
                <div>
                  <p className="text-sm text-white">{c.full_name ?? "Unnamed"}</p>
                  <p className="text-xs text-nomad-muted">{c.email}</p>
                </div>
                <Button
                  size="sm"
                  disabled={hiringId === c.id}
                  onClick={() => handleHire(c.id)}
                  className="bg-nomad-sky text-nomad-bg shrink-0"
                >
                  {hiringId === c.id ? <Spinner className="w-4 h-4" /> : "Send invite"}
                </Button>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
