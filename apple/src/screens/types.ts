import type { PlayItem, Title } from "../data";

/** The app's screens. Navigation is a simple stack (see App.tsx). */
export type Route =
  | { name: "home" }
  | { name: "title"; title: Title }
  | { name: "player"; item: PlayItem; title: string; subtitle?: string };

export type Open = (route: Route) => void;

/** The sidebar sections. */
export type Section = "home" | "live" | "movie" | "series" | "blackcinema" | "sports" | "account";
