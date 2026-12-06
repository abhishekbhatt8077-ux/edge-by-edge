"use client";

import { MotionConfig } from "motion/react";
import { Seam } from "./Seam";
import { Manifesto } from "./Manifesto";
import { Fighter } from "./Fighter";
import { Edges } from "./Edges";
import { Corner, Finale, StickyNav } from "./Finale";

// The homepage: drag the edge, read why, build a fighter, hit the five edges, meet jammie, enter the fight.
export function Home() {
  return (
    <MotionConfig reducedMotion="user">
      <StickyNav />
      <main>
        <Seam />
        <Manifesto />
        <Fighter />
        <Edges />
        <Corner />
        <Finale />
      </main>
    </MotionConfig>
  );
}
