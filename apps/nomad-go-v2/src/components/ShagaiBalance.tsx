"use client";

import { AnimatePresence, motion } from "framer-motion";
import { ShagaiIcon } from "@/components/ShagaiIcon";
import { cn } from "@/lib/utils";

type ShagaiBalanceProps = {
  value: number;
  className?: string;
};

/** Header balance chip: coin flips and the number rolls like an odometer when it changes. */
export function ShagaiBalance({ value, className }: ShagaiBalanceProps) {
  return (
    <div
      className={cn(
        "flex items-center gap-1.5 rounded-full border border-nomad-sky/30 bg-nomad-sky/10 py-1 pl-1 pr-3",
        className,
      )}
      aria-label={`${value.toLocaleString()} Shagai`}
    >
      <ShagaiIcon size="xs" balance={value} className="h-6 w-6" />
      <div className="relative h-5 overflow-hidden" style={{ perspective: 200 }}>
        <AnimatePresence mode="popLayout" initial={false}>
          <motion.span
            key={value}
            className="block text-sm font-bold tabular-nums text-nomad-sky"
            initial={{ rotateX: -90, opacity: 0 }}
            animate={{ rotateX: 0, opacity: 1 }}
            exit={{ rotateX: 90, opacity: 0 }}
            transition={{ duration: 0.35 }}
          >
            {value.toLocaleString()}
          </motion.span>
        </AnimatePresence>
      </div>
    </div>
  );
}
