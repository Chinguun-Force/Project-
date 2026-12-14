"use client";

import Image from "next/image";
import { useCallback, useEffect, useState } from "react";
import {
  AnimatePresence,
  animate,
  motion,
  useMotionValue,
  usePresenceData,
  useReducedMotion,
  useTransform,
  type PanInfo,
} from "framer-motion";
import { RotateCcw } from "lucide-react";
import { cn } from "@/lib/utils";

export type FactCard = { stat: string; text: string };

type Verdict = "new" | "known";

const SWIPE_DISTANCE = 110;
const SWIPE_VELOCITY = 600;

/**
 * Tinder-style fact deck. Swipe right = "Шинэ юм", left = "Мэдэж байсан".
 * Each "new" fact earns a shagai in the progress row — the deck is the hook,
 * the long history below is optional reading.
 */
export default function FactSwipeDeck({ cards, placeName }: { cards: FactCard[]; placeName: string }) {
  const [verdicts, setVerdicts] = useState<Verdict[]>([]);
  const index = verdicts.length;
  const done = index >= cards.length;
  const newCount = verdicts.filter((v) => v === "new").length;
  // Direction the last card left in; read by the exiting card via AnimatePresence `custom`.
  const exitDir = verdicts[verdicts.length - 1] === "known" ? -1 : 1;

  const decide = useCallback((v: Verdict) => {
    setVerdicts((prev) => (prev.length < cards.length ? [...prev, v] : prev));
  }, [cards.length]);

  if (cards.length === 0) return null;

  return (
    <section aria-label={`${placeName}: сонирхолтой баримтууд`} className="mt-4">
      {/* Shagai progress: lit = new to you, dim = knew it, ring = still ahead */}
      <div className="mb-3 flex items-center justify-between">
        <p className="text-sm font-semibold text-foreground">Мэдэх үү?</p>
        <ol className="flex items-center gap-1.5" aria-label={`${cards.length}-аас ${index} нь үзсэн`}>
          {cards.map((_, i) => {
            const v = verdicts[i];
            return (
              <li key={i} className="relative h-5 w-5">
                {v ? (
                  <Image
                    src="/Shagai.png"
                    alt=""
                    fill
                    sizes="20px"
                    className={cn(
                      "scale-[2] object-contain transition-opacity",
                      v === "new" ? "opacity-100" : "opacity-25 grayscale",
                    )}
                  />
                ) : (
                  <span
                    className={cn(
                      "absolute inset-1 rounded-full border",
                      i === index ? "border-nomad-sky" : "border-nomad-line",
                    )}
                  />
                )}
              </li>
            );
          })}
        </ol>
      </div>

      <div className="relative mx-auto h-[248px] w-full max-w-[340px]">
        {done ? (
          <DeckSummary
            newCount={newCount}
            total={cards.length}
            onReplay={() => setVerdicts([])}
          />
        ) : (
          <AnimatePresence initial={false} custom={exitDir}>
            {cards
              .slice(index, index + 3)
              .map((card, depth) => (
                <SwipeCard
                  key={index + depth}
                  card={card}
                  depth={depth}
                  onDecide={decide}
                />
              ))
              .reverse()}
          </AnimatePresence>
        )}
      </div>

      {!done && (
        <div className="mt-4 grid grid-cols-2 gap-3">
          <button
            type="button"
            onClick={() => decide("known")}
            className="h-12 rounded-2xl border border-nomad-line text-sm font-medium text-muted-foreground transition-colors active:bg-nomad-line focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-nomad-sky"
          >
            Мэдэж байсан
          </button>
          <button
            type="button"
            onClick={() => decide("new")}
            className="h-12 rounded-2xl bg-nomad-lime text-sm font-semibold text-nomad-bg transition-transform active:scale-[0.98] focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-nomad-sky"
          >
            Шинэ юм
          </button>
        </div>
      )}
    </section>
  );
}

function SwipeCard({
  card,
  depth,
  onDecide,
}: {
  card: FactCard;
  depth: number;
  onDecide: (v: Verdict) => void;
}) {
  const reduceMotion = useReducedMotion();
  const x = useMotionValue(0);
  const rotate = useTransform(x, [-220, 0, 220], reduceMotion ? [0, 0, 0] : [-14, 0, 14]);
  const newStamp = useTransform(x, [20, SWIPE_DISTANCE], [0, 1]);
  const knownStamp = useTransform(x, [-SWIPE_DISTANCE, -20], [1, 0]);
  const isTop = depth === 0;
  // Stack position is driven imperatively: the `animate` prop did not re-run for cards
  // that were already mounted when the drawer opened, leaving them stuck behind.
  const stackY = useMotionValue(depth * 14 + 24);
  const stackScale = useMotionValue(0.9);
  const stackOpacity = useMotionValue(0);
  useEffect(() => {
    const spring = { type: "spring" as const, stiffness: 300, damping: 30 };
    const controls = [
      animate(stackY, depth * 14, spring),
      animate(stackScale, 1 - depth * 0.05, spring),
      animate(stackOpacity, depth > 1 ? 0.5 : 1, { duration: 0.2 }),
    ];
    return () => controls.forEach((c) => c.stop());
  }, [depth, stackY, stackScale, stackOpacity]);
  // AnimatePresence `custom` = direction the deck was just swiped (read while exiting).
  const exitDir = (usePresenceData() as number | undefined) ?? 1;
  const fling = useCallback(
    (dir: 1 | -1) => {
      onDecide(dir === 1 ? "new" : "known");
    },
    [onDecide],
  );

  // Arrow keys work on the top card (keyboard + desktop testing).
  useEffect(() => {
    if (!isTop) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "ArrowRight") fling(1);
      if (e.key === "ArrowLeft") fling(-1);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isTop, fling]);

  const onDragEnd = (_: unknown, info: PanInfo) => {
    if (info.offset.x > SWIPE_DISTANCE || info.velocity.x > SWIPE_VELOCITY) fling(1);
    else if (info.offset.x < -SWIPE_DISTANCE || info.velocity.x < -SWIPE_VELOCITY) fling(-1);
    else animate(x, 0, { type: "spring", stiffness: 420, damping: 32 });
  };

  return (
    <motion.article
      className={cn(
        "absolute inset-0 flex flex-col justify-between overflow-hidden rounded-[28px] border p-6",
        "bg-nomad-surface",
        isTop ? "cursor-grab touch-pan-y border-nomad-line active:cursor-grabbing" : "pointer-events-none border-nomad-line/60",
      )}
      style={{ x, rotate, y: stackY, scale: stackScale, opacity: stackOpacity, zIndex: 10 - depth }}
      exit={{
        x: exitDir * 420,
        rotate: reduceMotion ? 0 : exitDir * 22,
        opacity: 0,
        transition: { duration: reduceMotion ? 0.12 : 0.28, ease: [0.4, 0, 0.2, 1] },
      }}
      drag={isTop ? "x" : false}
      dragElastic={0.9}
      dragMomentum={false}
      onDragEnd={onDragEnd}
    >
      {/* Passport-style stamps that ink in as you drag */}
      <motion.span
        style={{ opacity: newStamp }}
        className="absolute right-5 top-5 rotate-[10deg] rounded-lg border-2 border-nomad-lime px-2.5 py-1 text-base font-extrabold text-nomad-lime"
        aria-hidden
      >
        Шинэ юм
      </motion.span>
      <motion.span
        style={{ opacity: knownStamp }}
        className="absolute left-5 top-5 -rotate-[10deg] rounded-lg border-2 border-muted-foreground px-2.5 py-1 text-base font-extrabold text-muted-foreground"
        aria-hidden
      >
        Мэдэж байсан
      </motion.span>

      <p
        className="mt-6 break-words text-[clamp(2.75rem,15vw,4rem)] font-extrabold leading-[0.95] tracking-[-0.03em] text-nomad-sky tabular-nums"
      >
        {card.stat}
      </p>
      <p className="text-xl font-medium leading-snug text-foreground">{card.text}</p>
    </motion.article>
  );
}

function DeckSummary({
  newCount,
  total,
  onReplay,
}: {
  newCount: number;
  total: number;
  onReplay: () => void;
}) {
  const message =
    newCount === 0
      ? "Та энэ газрыг сайн мэддэг юм байна."
      : newCount === total
        ? "Бүгд шинэ байлаа — очихдоо тэдгээрийг өөрийн нүдээр хараарай."
        : "Очихоосоо өмнө түүхийг нь доороос уншаарай.";

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.96 }}
      animate={{ opacity: 1, scale: 1 }}
      className="absolute inset-0 flex flex-col justify-between rounded-[28px] border border-nomad-lime/40 bg-nomad-surface p-6"
    >
      <div>
        <p className="text-[clamp(2.75rem,15vw,4rem)] font-extrabold leading-none tracking-[-0.03em] text-nomad-lime tabular-nums">
          {newCount}/{total}
        </p>
        <p className="mt-3 text-xl font-medium leading-snug">шинэ баримт мэдлээ</p>
        <p className="mt-2 text-sm text-muted-foreground">{message}</p>
      </div>
      <button
        type="button"
        onClick={onReplay}
        className="flex items-center gap-2 self-start rounded-full px-1 text-sm font-medium text-nomad-sky focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-nomad-sky"
      >
        <RotateCcw className="h-4 w-4" aria-hidden /> Дахин үзэх
      </button>
    </motion.div>
  );
}
