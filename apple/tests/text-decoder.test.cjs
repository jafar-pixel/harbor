const { test } = require("node:test");
const assert = require("node:assert/strict");
const load = require("./load-ts.cjs");

const { Utf8Decoder } = load("src/platform/text-decoder.ts");
const bytes = (s) => new TextEncoder().encode(s);
const sample = "Café · Ñandú · 日本語 · 🏈 Football";

test("decodes UTF-8 like the engine's own TextDecoder", () => {
  assert.equal(new Utf8Decoder().decode(bytes(sample)), new TextDecoder().decode(bytes(sample)));
  assert.equal(new Utf8Decoder().decode(bytes("﻿hello")), "hello");
});

test("streaming: characters split across chunks come out whole", () => {
  const all = bytes(sample);
  for (let cut = 1; cut < all.length; cut++) {
    const d = new Utf8Decoder();
    const out =
      d.decode(all.subarray(0, cut), { stream: true }) +
      d.decode(all.subarray(cut), { stream: true }) +
      d.decode();
    assert.equal(out, sample, `split at ${cut}`);
  }
});

test("fatal: invalid bytes throw; otherwise they become U+FFFD", () => {
  const broken = Uint8Array.from([0x61, 0xff, 0x62, 0xc3]);
  assert.throws(() => new Utf8Decoder("utf-8", { fatal: true }).decode(broken), TypeError);
  assert.equal(new Utf8Decoder().decode(broken), "a�b�");
  assert.throws(() => new Utf8Decoder("latin1"), RangeError);
});
