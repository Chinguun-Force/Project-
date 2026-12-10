"use client";

import { motion } from "framer-motion";
import { ShagaiIcon } from "@/components/ShagaiIcon";

type NomadBootScreenProps = {
  message?: string;
  submessage?: string;
};

export function NomadBootScreen({
  message = "Loading your expedition",
  submessage = "Saddling the horses…",
}: NomadBootScreenProps) {
  return (
    <div
      className="fixed inset-0 z-[200] flex flex-col items-center justify-center bg-nomad-bg px-6 text-center text-foreground"
      role="status"
      aria-live="polite"
      aria-busy="true"
    >
      <motion.div
        animate={{ rotate: [0, 180, 360], scale: [1, 1.1, 1] }}
        transition={{ repeat: Infinity, duration: 1.6, ease: "easeInOut" }}
      >
        <ShagaiIcon size="lg" />
      </motion.div>
      <p className="mt-6 text-lg font-semibold">{message}</p>
      <div className="mt-4 h-1 w-40 overflow-hidden rounded-full bg-nomad-line">
        <motion.div
          className="h-full w-1/2 rounded-full bg-nomad-lime"
          animate={{ x: ["-100%", "200%"] }}
          transition={{ repeat: Infinity, duration: 1.1, ease: "linear" }}
        />
      </div>
      <p className="mt-3 text-xs text-nomad-muted">{submessage}</p>
    </div>
  );
}
