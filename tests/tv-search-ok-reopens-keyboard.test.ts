import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const main = readFileSync(
  "android-tv/app/src/main/java/com/jlstream/mediavision/MainActivity.kt",
  "utf8",
);

test("the remote's OK on a text box opens Android's keyboard, every time", () => {
  // The page reports a text box under focus on OK...
  assert.match(main, /return 'field';/);
  // ...and the remote's OK (not a keyboard's Enter) opens Android's keyboard on it.
  assert.match(main, /result == "\\"field\\"" && okButton/);
  assert.match(main, /imm\.showSoftInput\(web, 0\)\s*\n\s*\}\s*\n\s*return@evaluateJavascript/);
  // The app no longer hides the keyboard on its own or takes orders from the page to show it.
  assert.doesNotMatch(main, /isLetterKeyboard|lastKeyFromKeyboard|fun show\(\)/);
});

test("OK on a Search button that puts the viewer in a search box opens Android's keyboard", () => {
  assert.match(
    main,
    /if \(okButton && type == "keydown"\) web\.postDelayed\(\{ openKeyboardIfTyping\(\) \}, 250\)/,
  );
  assert.match(main, /private fun openKeyboardIfTyping\(\)[\s\S]*?imm\.showSoftInput\(web, 0\)/);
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
