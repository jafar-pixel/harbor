import { AppState } from "react-native";
import * as SecureStore from "expo-secure-store";
import { createClient, type Session, type SupabaseClient } from "@supabase/supabase-js";
import { accessHeadersFor } from "./access";
import { JL, settings } from "./config";

/**
 * The JL account (JL Vision), the same one the web, desktop and Android TV apps use. The session
 * lives in the Keychain, in numbered chunks because the Keychain rejects large values.
 */
const CHUNK = 1800;
const keyFor = (key: string) => key.replace(/[^A-Za-z0-9._-]/g, "_");
const keychain = {
  async getItem(key: string) {
    const k = keyFor(key);
    const count = Number(await SecureStore.getItemAsync(`${k}.n`));
    if (!count) return null;
    const parts = await Promise.all(
      Array.from({ length: count }, (_, i) => SecureStore.getItemAsync(`${k}.${i}`)),
    );
    return parts.some((p) => p === null) ? null : parts.join("");
  },
  async setItem(key: string, value: string) {
    const k = keyFor(key);
    await keychain.removeItem(key);
    const parts = value.match(new RegExp(`[\\s\\S]{1,${CHUNK}}`, "g")) ?? [""];
    await Promise.all(parts.map((p, i) => SecureStore.setItemAsync(`${k}.${i}`, p)));
    await SecureStore.setItemAsync(`${k}.n`, String(parts.length));
  },
  async removeItem(key: string) {
    const k = keyFor(key);
    const count = Number(await SecureStore.getItemAsync(`${k}.n`)) || 0;
    await Promise.all(
      Array.from({ length: count }, (_, i) => SecureStore.deleteItemAsync(`${k}.${i}`)),
    );
    await SecureStore.deleteItemAsync(`${k}.n`);
  },
};

let client: SupabaseClient | null = null;

export function jl(): SupabaseClient {
  if (client) return client;
  client = createClient(JL.supabaseUrl, JL.supabaseKey, {
    auth: {
      storage: keychain,
      persistSession: true,
      autoRefreshToken: true,
      detectSessionInUrl: false,
    },
  });
  // Refresh tokens only while the app is on screen (the Supabase guidance for React Native).
  AppState.addEventListener("change", (state) => {
    if (state === "active") client?.auth.startAutoRefresh();
    else client?.auth.stopAutoRefresh();
  });
  return client;
}

export async function currentSession(): Promise<Session | null> {
  const { data } = await jl().auth.getSession();
  return data.session;
}

/** Email and password, as in the web app (JL account sign-in). */
export async function signIn(email: string, password: string): Promise<void> {
  const { error } = await jl().auth.signInWithPassword({ email: email.trim(), password });
  if (error)
    throw new Error(
      /invalid/i.test(error.message)
        ? "That email and password don’t match a JL account."
        : error.message,
    );
}

export async function signOut(): Promise<void> {
  await jl()
    .auth.signOut()
    .catch(() => null);
}

/**
 * The account's synced settings (IPTV logins, followed teams), decrypted by the database for their
 * owner only: media.get_secrets() for the member's own, media.get_family_secrets() for the
 * family's shared setup. Kept apart: playlists combine the two (catalog-core.accountPlaylists).
 */
export async function accountSecrets(): Promise<{
  own: Map<string, string>;
  family: Map<string, string>;
}> {
  const media = jl().schema("media");
  const [own, family] = await Promise.all([
    media.rpc("get_secrets"),
    media.rpc("get_family_secrets"),
  ]);
  if (own.error && family.error)
    throw new Error("Your JL account settings could not be loaded. Try again.");
  const toMap = (rows: unknown) =>
    new Map(
      ((rows ?? []) as { name: string; value: string }[])
        .filter((r) => r?.value)
        .map((r) => [r.name, r.value]),
    );
  return { own: toMap(own.data), family: toMap(family.data) };
}

/** An expo-image source: our site's images get the Cloudflare token if one is set; others nothing. */
export function imageSource(
  uri: string | null | undefined,
): { uri: string; headers?: Record<string, string> } | null {
  if (!uri) return null;
  let url: string;
  try {
    url = new URL(uri, settings().serverUrl).href;
  } catch {
    return null;
  }
  if (!/^https?:/.test(url)) return null;
  const headers = accessHeadersFor(url, settings());
  return Object.keys(headers).length ? { uri: url, headers } : { uri: url };
}
