/**
 * Apple version of Harbor's src/lib/safe-fetch.ts (the desktop app's Tauri HTTP bridge). Harbor
 * only reaches it from Tauri code paths; on Apple devices the system fetch is already unrestricted.
 */
export const safeFetch = (input: string, init?: RequestInit): Promise<Response> =>
  fetch(input, init);
