// one motion vocabulary for the game page, so timings and feel stay consistent
export const spring = {
  snap: { type: "spring" as const, stiffness: 520, damping: 30 }, // buttons, chips, selection
  card: { type: "spring" as const, stiffness: 260, damping: 22 }, // cards entering, settling
  slam: { type: "spring" as const, stiffness: 600, damping: 16 }, // impacts, headline slams
};
export const ease = { out: [0.16, 1, 0.3, 1] as const };
export const dur = { fast: 0.16, base: 0.32, slow: 0.6 };
