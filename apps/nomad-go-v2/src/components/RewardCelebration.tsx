"use client";

import { AnimatePresence, motion } from "framer-motion";
import { createContext, useCallback, useContext, useState, type ReactNode } from "react";
import { ShagaiIcon } from "@/components/ShagaiIcon";

export type Reward = {
  title: string;
  sub?: string;
  xp?: number;
  points?: number;
};

const RewardContext = createContext<(reward: Reward) => void>(() => {});

/** Show the reward popup from anywhere inside <RewardProvider>. */
export function useCelebrate() {
  return useContext(RewardContext);
}

export function RewardProvider({ children }: { children: ReactNode }) {
  const [reward, setReward] = useState<Reward | null>(null);
  const celebrate = useCallback((r: Reward) => {
    if (typeof navigator !== "undefined" && "vibrate" in navigator) navigator.vibrate?.(30);
    setReward(r);
  }, []);

  return (
    <RewardContext.Provider value={celebrate}>
      {children}
      <AnimatePresence>
        {reward && (
          <motion.div
            key="reward"
            role="dialog"
            aria-modal="true"
            aria-label={reward.title}
            className="fixed inset-0 z-[100] flex items-center justify-center bg-nomad-bg/70 backdrop-blur-sm"
            onClick={() => setReward(null)}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
          >
            <motion.div
              initial={{ scale: 0.6, y: 30 }}
              animate={{ scale: 1, y: 0 }}
              exit={{ scale: 0.8, opacity: 0 }}
              transition={{ type: "spring", stiffness: 260, damping: 18 }}
              className="mx-6 w-full max-w-xs rounded-3xl border border-nomad-sky/40 bg-card p-6 text-center shadow-[0_0_60px_-10px_rgba(92,200,255,0.45)]"
            >
              <motion.div
                className="mx-auto flex w-fit justify-center"
                initial={{ rotate: -180, scale: 0 }}
                animate={{ rotate: 0, scale: 1 }}
                transition={{ type: "spring", delay: 0.1 }}
              >
                <ShagaiIcon size="lg" />
              </motion.div>
              <h3 className="mt-3 text-xl font-bold">{reward.title}</h3>
              {reward.sub && <p className="mt-1 text-sm text-muted-foreground">{reward.sub}</p>}
              <div className="mt-4 flex justify-center gap-3">
                {!!reward.xp && (
                  <motion.span
                    initial={{ y: 10, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    transition={{ delay: 0.3 }}
                    className="rounded-full bg-nomad-lime/15 px-3 py-1 text-sm font-bold text-nomad-lime"
                  >
                    +{reward.xp} XP
                  </motion.span>
                )}
                {!!reward.points && (
                  <motion.span
                    initial={{ y: 10, opacity: 0 }}
                    animate={{ y: 0, opacity: 1 }}
                    transition={{ delay: 0.4 }}
                    className="rounded-full bg-nomad-sky/15 px-3 py-1 text-sm font-bold text-nomad-sky"
                  >
                    +{reward.points} Shagai
                  </motion.span>
                )}
              </div>
              <p className="mt-5 text-xs text-muted-foreground">Tap anywhere to continue</p>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>
    </RewardContext.Provider>
  );
}
