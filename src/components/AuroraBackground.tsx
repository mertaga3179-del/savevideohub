"use client";

import { motion } from "framer-motion";

export function AuroraBackground() {
  return (
    <div
      aria-hidden="true"
      className="pointer-events-none fixed inset-0 -z-10 overflow-hidden bg-[#07070D]"
    >
      {/* Top radial light wash */}
      <div className="absolute inset-x-0 top-0 h-[620px] bg-[radial-gradient(ellipse_80%_50%_at_50%_-15%,rgba(124,58,237,0.22),transparent)]" />

      {/* Subtle masked dot grid */}
      <div className="bg-grid-pattern absolute inset-0 [mask-image:radial-gradient(ellipse_65%_55%_at_50%_25%,#000_25%,transparent_100%)]" />

      {/* Slow drifting aurora mesh layers */}
      <motion.div
        animate={{
          x: [-40, 50, -20],
          y: [-20, 35, -10],
          scale: [1, 1.08, 0.96],
        }}
        transition={{
          duration: 22,
          repeat: Infinity,
          repeatType: "mirror",
          ease: "easeInOut",
        }}
        className="absolute -top-36 left-[12%] h-[480px] w-[560px] rounded-full bg-purple-600/20 blur-[140px] will-change-transform"
      />

      <motion.div
        animate={{
          x: [45, -45, 25],
          y: [15, -35, 20],
          scale: [1.04, 0.94, 1.06],
        }}
        transition={{
          duration: 26,
          repeat: Infinity,
          repeatType: "mirror",
          ease: "easeInOut",
        }}
        className="absolute top-[10%] right-[8%] h-[440px] w-[520px] rounded-full bg-blue-600/18 blur-[145px] will-change-transform"
      />

      <motion.div
        animate={{
          x: [-30, 35, -15],
          y: [30, -25, 15],
          scale: [0.96, 1.07, 1],
        }}
        transition={{
          duration: 20,
          repeat: Infinity,
          repeatType: "mirror",
          ease: "easeInOut",
        }}
        className="absolute top-[28%] left-[36%] h-[360px] w-[460px] rounded-full bg-fuchsia-600/14 blur-[150px] will-change-transform"
      />

      {/* Bottom edge fade for deep grounding */}
      <div className="absolute inset-x-0 bottom-0 h-48 bg-gradient-to-t from-[#07070D] to-transparent" />
    </div>
  );
}
