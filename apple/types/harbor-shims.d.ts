/**
 * Types for the parts of Harbor's shared code that only the web and desktop builds reach. The
 * Apple build swaps those modules out (metro.config.js); these keep its type-check focused on what
 * runs here.
 */
interface ImportMetaEnv {
  readonly [key: string]: string | undefined;
}
interface ImportMeta {
  readonly env: ImportMetaEnv;
}

declare module "@tauri-apps/plugin-http" {
  export function fetch(input: string | URL | Request, init?: RequestInit): Promise<Response>;
}

declare module "@tauri-apps/api/core" {
  export function invoke<T>(cmd: string, args?: Record<string, unknown>): Promise<T>;
  export function isTauri(): boolean;
  export function convertFileSrc(path: string, protocol?: string): string;
}
