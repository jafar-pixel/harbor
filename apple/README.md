# JL Media Vision for Apple TV and iPad

The Apple apps for Harbor's JL Media Vision (the Sports Hub at watch.jl-stream.com). One Expo
(React Native) project builds both:

| Build     | Device                | How                                  |
| --------- | --------------------- | ------------------------------------ |
| `ipad`    | iPad (iPadOS 16.4+)   | default                              |
| `appletv` | Apple TV (tvOS 16.4+) | `EXPO_TV=1`, via `react-native-tvos` |

Both use the bundle id `com.jlstream.mediavision`, so they are one app in App Store Connect.

**No Mac is needed.** Expo's EAS Build compiles on Expo's Macs; you install with TestFlight.

## What it does (IPTV only)

- **Sign in with your JL account** (the same email and password as the web and desktop apps).
  The session is kept in the Keychain.
- **Your playlists come with the account.** They are the ones Harbor syncs
  (`setting:iptvPlaylists` in `media.secrets`, decrypted for their owner by `media.get_secrets()`).
  The family's shared playlists come first, the member's own beside them, exactly as Harbor's key
  sync combines them. Xtream logins and M3U URLs both work.
- **Live TV:** groups, channel rows with what's on now, and the focused channel's schedule (the
  provider's guide, Xtream short EPG).
- **Movies and Series:** the provider's catalog by category or newest first; series open to
  seasons and episodes.
- **Black Cinema:** the JL Vision collection (`black_cinema_titles`), showing only the titles your
  provider carries, matched by Harbor's own rule (same TMDB id, or same title within a year).
- **Sports:** your sports channels sorted the way the Sports Hub sorts them (Harbor's
  `collectSportsChannels`): what's on now first, event feeds by kick-off, then a row per sport.
- **Playback** with Apple's own player: Siri Remote scrubbing on Apple TV; touch controls,
  AirPlay and Picture in Picture on iPad. Live channels play as HLS. If a provider refuses the
  device, the player retries once through the JL playback relay (`/api/relay-ticket`, the same
  relay the web app uses; the account must be in `PLAYBACK_RELAY_USERS` on the server).

Not in this version: the full Sports Hub (ESPN scores, teams, brackets), Stremio add-ons and
debrid, continue-watching sync, and an XMLTV guide for plain M3U playlists.

## How it reuses Harbor

The app has no copies of Harbor's logic. Metro (`metro.config.js`) watches `../src` and imports
Harbor's modules directly: `lib/iptv/xtream.ts`, `xtream-vod.ts`, `m3u.ts`, `vod.ts`,
`vod-lookup.ts`, `black-cinema-core.ts` and `lib/jl/sports/sports-channels.ts`. A fix there
reaches the Apple apps on their next build.

A few Harbor modules assume a browser or the desktop app. The Apple build swaps them for versions
in `src/platform/`:

| Harbor module            | Apple version              | Why                                                   |
| ------------------------ | -------------------------- | ----------------------------------------------------- |
| `lib/native-fetch.ts`    | `platform/native-fetch.ts` | The device reaches providers directly (no CORS)       |
| `lib/iptv/home-relay.ts` | `platform/home-relay.ts`   | Uses the app's session; the player calls `relayUrl()` |
| `lib/safe-fetch.ts`      | `platform/safe-fetch.ts`   | The desktop app's Tauri HTTP bridge                   |
| `@tauri-apps/*`          | `platform/tauri-stub.ts`   | Desktop-only branches, never reached here             |

`types/` holds type stand-ins for the same modules, so `npm run typecheck` checks the code that
actually runs. `index.ts` installs a UTF-8 `TextDecoder` (`platform/text-decoder.ts`) only if the
JavaScript engine has none.

The app's own code is the UI (`src/screens`, `src/ui.tsx`, `src/theme.ts`), the account
(`src/session.ts`) and the catalog (`src/data.ts`, with its pure parts in `src/catalog-core.ts`).

## Settings

Everything has a default; see `.env.example`. For real builds set them as EAS environment
variables (`eas env:create`), never in a committed file:

- `EXPO_PUBLIC_JL_WEB_URL`: the site that signs relay tickets (default `https://watch.jl-stream.com`).
- `EXPO_PUBLIC_JL_SUPABASE_URL` / `EXPO_PUBLIC_JL_SUPABASE_ANON_KEY`: JL Vision (defaults to the
  same public values the web app ships).
- `EXPO_PUBLIC_CF_ACCESS_CLIENT_ID` / `_SECRET` / `_HOSTS`: only if the site is behind a
  Cloudflare Access policy. The token is sent to those hosts only, never to providers.

Most IPTV providers serve plain http, so the app allows it (`NSAllowsArbitraryLoads` in
`app.config.ts`). Mention this in App Review notes.

## Develop and check

```bash
cd apple
npm install
```

```bash
npm run typecheck
```

```bash
npm test
```

```bash
npm run bundle:check
```

`bundle:check` builds the iOS JavaScript bundle (including the Harbor modules) without a Mac.

## Build and install (no Mac)

EAS uploads the whole git repository, so `../src` is there for the build.

```bash
npm install -g eas-cli
```

```bash
eas login
```

```bash
eas build --profile ipad --platform ios
```

```bash
eas build --profile appletv --platform ios
```

```bash
eas submit --profile ipad --platform ios
```

Then install from TestFlight on the iPad and the Apple TV. You need an Apple Developer account
(US$99 a year); EAS creates the certificates and profiles on the first build.

## Known limits

- MKV, AVI and raw `.ts` movie files can't play in Apple's player; the app says so instead of
  failing silently. Live channels use the provider's HLS.
- The catalog is held in memory for the session; a big provider's movie list loads in the
  background the first time Movies, Series, Black Cinema or Home needs it.
