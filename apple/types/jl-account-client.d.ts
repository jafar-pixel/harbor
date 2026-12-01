/**
 * Type stand-in for Harbor's src/lib/jl/account/client.ts (the web app's JL session). Only
 * Harbor's web relay helper imports it, and the Apple build swaps that helper for
 * src/platform/home-relay.ts, which uses the app's own session.
 */
export declare function freshJlSession(): Promise<{ accessToken: string } | null>;
