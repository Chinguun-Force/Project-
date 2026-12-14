"use client";

import { useMemo, useState } from "react";
import { CheckCircle2, ChevronDown, ChevronUp, Eye, EyeOff, Search } from "lucide-react";
import type { AdminQuestRow } from "@/lib/quest/questAdminTypes";

const TYPE_LABEL: Record<string, string> = {
  quiz: "Quiz",
  choice: "Multiple choice",
  photo: "Photo",
  action: "QR / audio",
  timer: "Time window",
};

const TYPE_FILTERS = [
  { id: "all", label: "All" },
  { id: "answers", label: "Quiz & choice" },
  { id: "other", label: "Other" },
] as const;

type Filter = (typeof TYPE_FILTERS)[number]["id"];

/**
 * Admin list of created quests. Quiz and choice quests show their question
 * and the correct answer (hidden until "Show answers" so it isn't on screen
 * by accident while sharing it).
 */
export default function AdminQuestList({
  quests,
  loading,
}: {
  quests: AdminQuestRow[];
  loading: boolean;
}) {
  const [filter, setFilter] = useState<Filter>("all");
  const [query, setQuery] = useState("");
  const [showAnswers, setShowAnswers] = useState(false);
  const [openId, setOpenId] = useState<string | null>(null);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return quests.filter((quest) => {
      const isAnswerQuest = quest.type === "quiz" || quest.type === "choice";
      if (filter === "answers" && !isAnswerQuest) return false;
      if (filter === "other" && isAnswerQuest) return false;
      if (!q) return true;
      return (
        quest.title.toLowerCase().includes(q) ||
        (quest.question ?? "").toLowerCase().includes(q) ||
        (quest.missionTitle ?? "").toLowerCase().includes(q)
      );
    });
  }, [quests, filter, query]);

  return (
    <div className="rounded-xl border border-nomad-line bg-nomad-surface p-6">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h2 className="text-xl font-bold text-white">Created quests</h2>
          <p className="mt-1 text-sm text-nomad-muted">
            {quests.length} quests · answers are visible to admins only
          </p>
        </div>
        <button
          type="button"
          onClick={() => setShowAnswers((v) => !v)}
          className="inline-flex items-center gap-2 self-start rounded-md border border-nomad-line px-3 py-2 text-sm text-white hover:border-nomad-lime/50"
        >
          {showAnswers ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
          {showAnswers ? "Hide answers" : "Show answers"}
        </button>
      </div>

      <div className="mt-4 flex flex-col gap-3 sm:flex-row">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-nomad-muted" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search title, question or mission"
            className="h-10 w-full rounded-md border border-nomad-line bg-nomad-bg pl-9 pr-3 text-sm text-white focus:border-nomad-lime/50 focus:outline-none"
          />
        </div>
        <div className="flex gap-1 rounded-md border border-nomad-line bg-nomad-bg p-1">
          {TYPE_FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setFilter(f.id)}
              className={`rounded px-3 py-1.5 text-sm ${
                filter === f.id ? "bg-nomad-surface text-nomad-lime" : "text-nomad-muted hover:text-white"
              }`}
            >
              {f.label}
            </button>
          ))}
        </div>
      </div>

      {loading ? (
        <p className="py-8 text-center text-sm text-nomad-muted">Loading quests…</p>
      ) : visible.length === 0 ? (
        <p className="py-8 text-center text-sm text-nomad-muted">No quests match.</p>
      ) : (
        <ul className="mt-4 divide-y divide-nomad-line">
          {visible.map((quest) => {
            const open = openId === quest.id;
            const isAnswerQuest = quest.type === "quiz" || quest.type === "choice";
            return (
              <li key={quest.id}>
                <button
                  type="button"
                  onClick={() => setOpenId(open ? null : quest.id)}
                  aria-expanded={open}
                  className="flex w-full items-center gap-3 py-3 text-left"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-medium text-white">{quest.title}</p>
                    <p className="mt-0.5 truncate text-xs text-nomad-muted">
                      {TYPE_LABEL[quest.type] ?? quest.type}
                      {" · "}
                      {quest.isCasual ? "Casual" : quest.missionTitle ?? "Mission"}
                      {quest.pointReward != null ? ` · +${quest.pointReward} Shagai` : ""}
                      {quest.status && quest.status !== "available" ? ` · ${quest.status}` : ""}
                    </p>
                  </div>
                  {isAnswerQuest && !quest.answerKnown && (
                    <span className="shrink-0 rounded bg-amber-500/15 px-2 py-0.5 text-xs text-amber-300">
                      No answer saved
                    </span>
                  )}
                  {open ? (
                    <ChevronUp className="h-4 w-4 shrink-0 text-nomad-muted" />
                  ) : (
                    <ChevronDown className="h-4 w-4 shrink-0 text-nomad-muted" />
                  )}
                </button>

                {open && (
                  <div className="mb-4 space-y-3 rounded-lg bg-nomad-bg p-4 text-sm">
                    {quest.description && <p className="text-nomad-muted">{quest.description}</p>}

                    {isAnswerQuest && (
                      <>
                        <div>
                          <p className="text-xs text-nomad-muted">Question</p>
                          <p className="mt-1 text-white">
                            {quest.question ?? <span className="text-nomad-muted">No question saved</span>}
                          </p>
                        </div>

                        {quest.options.length > 0 && (
                          <ul className="space-y-1.5">
                            {quest.options.map((opt) => {
                              const correct = showAnswers && opt.id === quest.correctOptionId;
                              return (
                                <li
                                  key={opt.id}
                                  className={`flex items-center gap-2 rounded-md border px-3 py-2 ${
                                    correct
                                      ? "border-nomad-lime/60 bg-nomad-lime/10 text-nomad-lime"
                                      : "border-nomad-line text-white"
                                  }`}
                                >
                                  <span className="font-mono text-xs text-nomad-muted">{opt.id}</span>
                                  <span className="flex-1">{opt.label}</span>
                                  {correct && <CheckCircle2 className="h-4 w-4" aria-label="Correct answer" />}
                                </li>
                              );
                            })}
                          </ul>
                        )}

                        {quest.options.length === 0 && (
                          <div>
                            <p className="text-xs text-nomad-muted">Correct answer</p>
                            <p className="mt-1 font-medium text-nomad-lime">
                              {!quest.answerKnown ? (
                                <span className="font-normal text-amber-300">
                                  Not saved — this quest was created before answers were stored.
                                </span>
                              ) : showAnswers ? (
                                quest.answerText
                              ) : (
                                <span className="font-normal text-nomad-muted">Hidden — press “Show answers”</span>
                              )}
                            </p>
                          </div>
                        )}

                        {quest.options.length > 0 && !quest.answerKnown && (
                          <p className="text-xs text-amber-300">
                            The correct option couldn’t be recovered for this quest.
                          </p>
                        )}
                        {quest.options.length > 0 && quest.answerKnown && !showAnswers && (
                          <p className="text-xs text-nomad-muted">Press “Show answers” to highlight the correct option.</p>
                        )}
                      </>
                    )}

                    {quest.type === "action" && quest.validationCode && (
                      <div>
                        <p className="text-xs text-nomad-muted">QR code value</p>
                        <p className="mt-1 break-all font-mono text-xs text-white">
                          {showAnswers ? quest.validationCode : "Hidden — press “Show answers”"}
                        </p>
                      </div>
                    )}

                    <p className="text-xs text-nomad-muted">
                      Created {new Date(quest.createdAt).toLocaleDateString()} · {quest.difficulty ?? "—"}
                    </p>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
