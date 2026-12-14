"use client";

import { BookOpen, ExternalLink, Lightbulb, MapPin, Sparkles } from "lucide-react";
import {
  Drawer,
  DrawerContent,
  DrawerDescription,
  DrawerHeader,
  DrawerTitle,
} from "@/components/ui/drawer";
import FactSwipeDeck, { type FactCard } from "@/components/missions/FactSwipeDeck";

export type MissionDetail = {
  id: string;
  title: string;
  description?: string | null;
  image_url?: string | null;
  xp_reward?: number | null;
  history?: string | null;
  fun_facts?: string[] | null;
  visit_tips?: string | null;
  content_sources?: { title: string; url: string }[] | null;
  fact_cards?: FactCard[] | null;
};

export function hasMissionStory(m: MissionDetail): boolean {
  return Boolean(
    m.history?.trim() ||
      (m.fun_facts?.length ?? 0) > 0 ||
      (m.fact_cards?.length ?? 0) > 0 ||
      m.visit_tips?.trim(),
  );
}

type Props = {
  mission: MissionDetail | null;
  distanceLabel?: string | null;
  onOpenChange: (open: boolean) => void;
};

/** Read-before-you-go sheet: history, fun facts and tips for one sight. */
export default function MissionDetailDrawer({ mission, distanceLabel, onOpenChange }: Props) {
  const paragraphs = (mission?.history ?? "")
    .split(/\n\s*\n/)
    .map((p) => p.trim())
    .filter(Boolean);
  const facts = mission?.fun_facts ?? [];
  const sources = Array.isArray(mission?.content_sources) ? mission!.content_sources! : [];
  const cards = Array.isArray(mission?.fact_cards) ? mission!.fact_cards! : [];

  return (
    <Drawer open={mission !== null} onOpenChange={onOpenChange}>
      <DrawerContent className="bg-nomad-bg">
        {mission && (
          <div className="mx-auto w-full max-w-md overflow-y-auto px-4 pb-8 md:max-w-2xl">
            {mission.image_url && (
              <img
                src={mission.image_url}
                alt=""
                className="mt-2 h-44 w-full rounded-2xl object-cover"
              />
            )}
            <DrawerHeader className="px-0 !text-left">
              <DrawerTitle className="!text-left text-2xl font-bold leading-tight">{mission.title}</DrawerTitle>
              <DrawerDescription asChild>
                <div className="flex flex-wrap items-center gap-2 text-sm text-muted-foreground">
                  {distanceLabel && (
                    <span className="flex items-center gap-1">
                      <MapPin className="h-3.5 w-3.5" /> {distanceLabel}
                    </span>
                  )}
                  {(mission.xp_reward ?? 0) > 0 && (
                    <span className="rounded-full bg-nomad-lime/15 px-2 py-0.5 text-xs font-semibold text-nomad-lime">
                      +{mission.xp_reward} XP
                    </span>
                  )}
                </div>
              </DrawerDescription>
            </DrawerHeader>

            {/* English catalog blurb only when there is no Mongolian story to show */}
            {mission.description && paragraphs.length === 0 && cards.length === 0 && (
              <p className="text-sm text-muted-foreground">{mission.description}</p>
            )}

            <FactSwipeDeck key={mission.id} cards={cards} placeName={mission.title} />

            {paragraphs.length > 0 && (
              <section className="mt-5">
                <h3 className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-nomad-sky">
                  <BookOpen className="h-3.5 w-3.5" /> Түүх
                </h3>
                <div className="space-y-3 text-[15px] leading-relaxed text-foreground/90">
                  {paragraphs.map((p, i) => (
                    <p key={i}>{p}</p>
                  ))}
                </div>
              </section>
            )}

            {facts.length > 0 && cards.length === 0 && (
              <section className="mt-5">
                <h3 className="mb-2 flex items-center gap-1.5 text-sm font-semibold text-nomad-lime">
                  <Sparkles className="h-3.5 w-3.5" /> Мэдэх үү?
                </h3>
                <ul className="space-y-2">
                  {facts.map((fact, i) => (
                    <li
                      key={i}
                      className="rounded-xl border border-border bg-card px-3 py-2.5 text-sm leading-relaxed"
                    >
                      {fact}
                    </li>
                  ))}
                </ul>
              </section>
            )}

            {mission.visit_tips && (
              <section className="mt-5 rounded-xl border border-nomad-ember/30 bg-nomad-ember/5 p-3">
                <h3 className="mb-1.5 flex items-center gap-1.5 text-sm font-semibold text-nomad-ember">
                  <Lightbulb className="h-3.5 w-3.5" /> Очихоосоо өмнө
                </h3>
                <p className="text-sm leading-relaxed">{mission.visit_tips}</p>
              </section>
            )}

            {sources.length > 0 && (
              <section className="mt-5">
                <h3 className="mb-1.5 text-sm font-semibold text-muted-foreground">
                  Эх сурвалж
                </h3>
                <ul className="space-y-1">
                  {sources.map((s) => (
                    <li key={s.url}>
                      <a
                        href={s.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs text-muted-foreground underline-offset-2 hover:underline"
                      >
                        {s.title} <ExternalLink className="h-3 w-3" />
                      </a>
                    </li>
                  ))}
                </ul>
              </section>
            )}
          </div>
        )}
      </DrawerContent>
    </Drawer>
  );
}
