import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const link = readFileSync("src/lib/music/account-link.ts", "utf8");
const auth = readFileSync("src/lib/music/youtube-web/auth.ts", "utf8");
const pairFn = readFileSync("supabase/functions/music-pair/index.ts", "utf8");

test("YouTube calls name the profile, and another profile's link is not this one's", () => {
  assert.match(link, /body\.provider === "youtube" \? \{ profile: youtubeProfileKey\(\) \}/);
  assert.match(link, /l\.provider === "youtube" && \(l\.profile \?\? ""\) !== profile\) continue/);
  assert.match(link, /harbor:active-profile-changed/);
});

test("a sign in kept on the device belongs to its profile", () => {
  assert.match(
    auth,
    /const profileKey = \(base: string\) => `\$\{base\}:\$\{youtubeProfileKey\(\)\}`/,
  );
  assert.doesNotMatch(auth, /localStorage\.getItem\(TOKEN_KEY\)/);
});

test("a QR pairing is single use and short lived", () => {
  assert.match(
    pairFn,
    /pair\.done_at \|\| Date\.now\(\) - Date\.parse\(pair\.created_at\) > 15 \* 60_000/,
  );
  assert.match(pairFn, /prompt=consent|refresh_token/);
});
