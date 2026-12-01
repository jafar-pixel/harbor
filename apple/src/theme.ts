import { Platform } from "react-native";

/**
 * Design tokens. Structure, type scale, spacing and focus rules follow IPTVnator's TV edition
 * (apps/tv/src/tokens.css + focus.css, MIT; see THIRD_PARTY_NOTICES.md). The colours are
 * JL Media Vision's own; IPTVnator's name and logo are not used.
 *
 * Rules carried over:
 *  - The accent marks focus and progress only. Nothing else is accent-coloured.
 *  - Selected (current tab, category, season) is an accent bar, never a ring.
 *  - Live is red, and only live is red.
 *  - TV: a 1920×1080 canvas read from ~3 m, so nothing below 22pt. iPad: the denser scale.
 *  - Serif for content titles (system serif, "New York"); sans for everything else.
 */
export const isTV = Platform.isTV;

export const palette = {
  bg: "#0b1220", // JL navy (IPTVnator role: --tv-bg)
  surface: "#121a2c",
  control: "#1c2740",
  controlHover: "#24314f",
  text: "#eef1f5",
  muted: "#b9c1cf",
  accent: "#3b7bff", // JL blue: focus and progress only (IPTVnator role: --tv-accent)
  onAccent: "#ffffff",
  brand: "#ff7a2e", // JL orange: eyebrows / brand marks
  live: "#e5484d",
  line: "#26324a",
};

const tv = {
  typeDisplay: 88,
  typeTitle: 56,
  typeHeading: 32,
  typeBody: 28,
  typeMeta: 24,
  typeEyebrow: 22,
  safeX: 64,
  safeY: 48,
  rowGap: 56,
  cardGap: 32,
  controlHeight: 72,
  controlRadius: 14,
  listRow: 96,
  focusWidth: 5,
  focusScale: 1.06,
  selectedBar: 5,
  sidebar: 340,
  poster: 220,
  logoTile: 112,
};
const dense = {
  typeDisplay: 52,
  typeTitle: 40,
  typeHeading: 26,
  typeBody: 18,
  typeMeta: 15,
  typeEyebrow: 13,
  safeX: 32,
  safeY: 24,
  rowGap: 36,
  cardGap: 18,
  controlHeight: 48,
  controlRadius: 10,
  listRow: 72,
  focusWidth: 3,
  focusScale: 1.04,
  selectedBar: 4,
  sidebar: 230,
  poster: 140,
  logoTile: 76,
};
export const t = isTV ? tv : dense;

export const fonts = {
  serif: "ui-serif", // the system serif on iOS and tvOS
  sans: undefined as string | undefined, // the system font
};
export const tracking = { eyebrow: Math.round(t.typeEyebrow * 0.14 * 10) / 10 };
