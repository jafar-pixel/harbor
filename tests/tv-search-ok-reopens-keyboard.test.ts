import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const main = readFileSync(
  "android-tv/app/src/main/java/com/jlstream/mediavision/MainActivity.kt",
  "utf8",
);

test("the remote's OK on a search box being typed in brings the keyboard back", () => {
  // The page tells the TV app the field is being typed in...
  assert.match(main, /data-search-editing'\)\)\)\)return 'typing';/);
  // ...and the remote's OK then reopens the keyboard instead of searching again.
  assert.match(main, /result == "\\"typing\\"" && key == "Enter" && fromRemote/);
  assert.match(main, /imm\.showSoftInput\(web, 0\)\s*\n\s*\}\s*\n\s*return@evaluateJavascript/);
});

test("a speech prompt that returns no words says so", () => {
  assert.match(main, /Voice search didn't get any words/);
  assert.match(
    readFileSync("android-tv/app/src/main/AndroidManifest.xml", "utf8"),
    /android\.speech\.action\.RECOGNIZE_SPEECH/,
  );
});

test("voice search asks for the microphone before opening the speech prompt", () => {
  assert.match(
    readFileSync("android-tv/app/src/main/AndroidManifest.xml", "utf8"),
    /<uses-permission android:name="android\.permission\.RECORD_AUDIO" \/>/,
  );
  assert.match(main, /checkSelfPermission\(android\.Manifest\.permission\.RECORD_AUDIO\)/);
  assert.match(main, /micPermission\.launch\(android\.Manifest\.permission\.RECORD_AUDIO\)/);
});
