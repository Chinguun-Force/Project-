import { useState } from "react";
import { Camera, MapPin, HelpCircle, Hand, QrCode, Mic, Timer } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Spinner } from "@/components/ui/spinner";
import QuestExecutionCard from "@/components/QuestExecutionCard";
import type { QuestExecutionConfig } from "@/types/questExecution";

interface QuestCardProps {
  id: string;
  title: string;
  description: string | null;
  baseXp: number;
  basePoints: number;
  logicType: string;
  category: string;
  imageUrl: string | null;
  onComplete?: (payload: { baseXp: number; basePoints: number }) => void | Promise<void>;
  /** Called after quest engine persisted locally (sync already queued). */
  onExecutionComplete?: (payload: { baseXp: number; basePoints: number }) => void | Promise<void>;
  executionConfig?: QuestExecutionConfig | null;
  roomId?: string | null;
  userId?: string | null;
}

const logicIcons: Record<string, typeof Camera> = {
  photo: Camera,
  gps: MapPin,
  quiz: HelpCircle,
  manual: Hand,
  qr: QrCode,
  audio: Mic,
  timer: Timer,
};

export default function QuestCard({
  id,
  title,
  description,
  baseXp,
  basePoints,
  logicType,
  category,
  imageUrl,
  onComplete,
  onExecutionComplete,
  executionConfig,
  roomId,
  userId,
}: QuestCardProps) {
  const [expanded, setExpanded] = useState(false);
  const [completing, setCompleting] = useState(false);
  const [showExecutor, setShowExecutor] = useState(false);
  const effectiveRoomId = roomId?.trim() || "global";
  const isInteractive = Boolean(executionConfig && userId);

  const Icon = logicIcons[logicType] ?? Hand;

  const handleComplete = async () => {
    if (!onComplete || completing) return;
    setCompleting(true);
    try {
      await onComplete({ baseXp, basePoints });
    } finally {
      setCompleting(false);
    }
  };

  const openCard = () => {
    const next = !expanded;
    setExpanded(next);
    if (next && isInteractive) setShowExecutor(true);
  };

  return (
    <div
      className={`rounded-2xl border bg-card transition-colors ${
        expanded ? "border-nomad-lime/40" : "border-border"
      }`}
    >
      <button
        type="button"
        onClick={openCard}
        aria-expanded={expanded}
        className="flex w-full items-start gap-3 p-4 text-left transition-transform active:scale-[0.99]"
        style={{ touchAction: "manipulation" }}
      >
        <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-full bg-nomad-lime/10 text-nomad-lime">
          <Icon className="h-5 w-5" />
        </span>
        <span className="min-w-0 flex-1">
          <span className="block font-semibold leading-snug">{title}</span>
          {description && (
            <span className="mt-0.5 line-clamp-2 block text-sm text-muted-foreground">{description}</span>
          )}
        </span>
        <span className="shrink-0 rounded-full bg-nomad-sky/15 px-2.5 py-1 text-xs font-semibold text-nomad-sky">
          +{basePoints} Shagai
        </span>
      </button>

      {expanded && (
        <div className="px-4 pb-4">
          {isInteractive && showExecutor && executionConfig && userId ? (
            <QuestExecutionCard
              questId={id}
              roomId={effectiveRoomId}
              userId={userId}
              title={title}
              config={executionConfig}
              onSuccess={() => {
                setShowExecutor(false);
                setCompleting(true);
                const done = onExecutionComplete ?? onComplete;
                void Promise.resolve(done?.({ baseXp, basePoints })).finally(() => {
                  setCompleting(false);
                  setExpanded(false);
                });
              }}
            />
          ) : (
            <Button
              onClick={() => void handleComplete()}
              disabled={completing}
              className="h-11 w-full font-semibold"
            >
              {completing ? <Spinner className="h-4 w-4" /> : "Complete quest"}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}
