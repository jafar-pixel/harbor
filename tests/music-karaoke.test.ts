import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const activity = readFileSync(
  "android-tv/app/src/main/java/com/jlstream/mediavision/MainActivity.kt",
  "utf8",
);
const mic = readFileSync("src/lib/music/karaoke-mic.ts", "utf8");
const manifest = readFileSync("android-tv/app/src/main/AndroidManifest.xml", "utf8");

test("the TV app lets only its own page use the microphone, and nothing else", () => {
  assert.match(activity, /val ownPage = request\.origin\?\.host == appHost/);
  assert.match(activity, /if \(!ownPage \|\| !wantsMic\) \{ request\.deny\(\); return \}/);
  assert.match(activity, /request\.grant\(arrayOf\(PermissionRequest\.RESOURCE_AUDIO_CAPTURE\)\)/);
  assert.match(manifest, /android\.permission\.MODIFY_AUDIO_SETTINGS/);
});

test("the singer isn't cancelled as noise by the song from the speakers", () => {
  assert.match(mic, /echoCancellation: false,\s+noiseSuppression: false,\s+autoGainControl: false/);
});
