import { readAccessSettings, type AccessSettings } from "./access";

/**
 * Build settings (EXPO_PUBLIC_* are inlined by Expo when read as literal process.env.NAME).
 * The JL Vision values are the same public ones the web app ships (VITE_JL_SUPABASE_*); RLS and
 * the account's own sign-in protect the data.
 */
export const JL = {
  supabaseUrl: (
    process.env.EXPO_PUBLIC_JL_SUPABASE_URL ?? "https://ajbjyjfiglzodbdcdapr.supabase.co"
  )
    .trim()
    .replace(/\/+$/, ""),
  supabaseKey: (
    process.env.EXPO_PUBLIC_JL_SUPABASE_ANON_KEY ?? "sb_publishable_Nzp9lbbMCuZ6fd03XeSxXw_r-YtRr0k"
  ).trim(),
};

let cached: AccessSettings | null = null;

/** The JL Media Vision site (playback relay tickets) and the optional Cloudflare Access token. */
export function settings(): AccessSettings {
  cached ??= readAccessSettings({
    EXPO_PUBLIC_JL_WEB_URL: process.env.EXPO_PUBLIC_JL_WEB_URL,
    EXPO_PUBLIC_CF_ACCESS_CLIENT_ID: process.env.EXPO_PUBLIC_CF_ACCESS_CLIENT_ID,
    EXPO_PUBLIC_CF_ACCESS_CLIENT_SECRET: process.env.EXPO_PUBLIC_CF_ACCESS_CLIENT_SECRET,
    EXPO_PUBLIC_CF_ACCESS_HOSTS: process.env.EXPO_PUBLIC_CF_ACCESS_HOSTS,
  });
  return cached;
}
