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
  // The page never tells the app to show or hide it (the keyboard bridge is gone).
  assert.doesNotMatch(main, /fun show\(\)|fun hide\(\)/);
});

test("typing on a real keyboard closes the on-screen one", () => {
  // While the on-screen keyboard is up Android hands it a real keyboard's letters first, so they
  // never reached the box.
  assert.match(
    main,
    /if \(isLetterKeyboard\(event\)\) \{\s*\n\s*\(getSystemService\(INPUT_METHOD_SERVICE\) as InputMethodManager\)\s*\n\s*\.hideSoftInputFromWindow/,
  );
  assert.match(main, /keyboardType == InputDevice\.KEYBOARD_TYPE_ALPHABETIC/);
});

test("the remote's OK starts typing in the page before Android's keyboard opens", () => {
  // Without it the page kept the box in navigation mode and turned the keyboard's letters away.
  assert.match(
    main,
    /if\(\$okButton&&'\$type'==='keydown'&&!a\.hasAttribute\('data-search-editing'\)\)" \+\s*"a\.dispatchEvent\(new KeyboardEvent\('keydown',\{key:'Enter'/,
  );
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
