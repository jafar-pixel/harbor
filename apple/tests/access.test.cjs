const { test } = require("node:test");
const assert = require("node:assert/strict");
const ts = require("typescript");
const { readFileSync } = require("node:fs");
const path = require("node:path");

// src/access.ts is plain TypeScript (no React Native), so it runs here as-is.
const source = ts.transpileModule(readFileSync(path.join(__dirname, "../src/access.ts"), "utf8"), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022 },
}).outputText;
const mod = { exports: {} };
new Function("module", "exports", source)(mod, mod.exports);
const { readAccessSettings, accessHeadersFor, absoluteUrl, isAccessBlock } = mod.exports;

const env = {
  EXPO_PUBLIC_JL_WEB_URL: "https://watch.example.com/ ",
  EXPO_PUBLIC_CF_ACCESS_CLIENT_ID: "abc.access",
  EXPO_PUBLIC_CF_ACCESS_CLIENT_SECRET: "shh",
  EXPO_PUBLIC_CF_ACCESS_HOSTS: "TV.Example.com, db.example.com",
};
const TOKEN = { "CF-Access-Client-Id": "abc.access", "CF-Access-Client-Secret": "shh" };

test("settings: trailing slashes and spaces are tidied; extra hosts are lower-cased", () => {
  const s = readAccessSettings(env);
  assert.equal(s.serverUrl, "https://watch.example.com");
  assert.deepEqual(s.extraHosts, ["tv.example.com", "db.example.com"]);
});

test("settings: the site defaults to watch.jl-stream.com; a bad or non-https address is a readable error", () => {
  assert.equal(readAccessSettings({}).serverUrl, "https://watch.jl-stream.com");
  assert.throws(
    () => readAccessSettings({ EXPO_PUBLIC_JL_WEB_URL: "not a url" }),
    /invalid site address/,
  );
  assert.throws(
    () => readAccessSettings({ EXPO_PUBLIC_JL_WEB_URL: "http://watch.example.com" }),
    /https/,
  );
});

test("the service token goes to our server, relative paths and listed hosts", () => {
  const s = readAccessSettings(env);
  assert.deepEqual(accessHeadersFor("https://watch.example.com/api/v1/play", s), TOKEN);
  assert.deepEqual(accessHeadersFor("/api/stream/abc?resource=stream.m3u8", s), TOKEN);
  assert.deepEqual(accessHeadersFor("https://tv.example.com/s/123/index.m3u8", s), TOKEN);
});

test("the service token never leaks to anyone else", () => {
  const s = readAccessSettings(env);
  for (const url of [
    "https://image.tmdb.org/t/p/w500/x.jpg", // posters
    "https://abcd.supabase.co/rest/v1/channels", // hosted Supabase is not behind Access
    "https://watch.example.com.evil.net/api", // look-alike host
    "https://evil.net/?https://watch.example.com", // our host in the query only
    "http://watch.example.com/api", // never over plain http
  ])
    assert.deepEqual(accessHeadersFor(url, s), {}, url);
});

test("no token configured: no headers at all", () => {
  const s = readAccessSettings({ EXPO_PUBLIC_JL_WEB_URL: "https://watch.example.com" });
  assert.deepEqual(accessHeadersFor("https://watch.example.com/api", s), {});
});

test("server-relative play URLs resolve against the server", () => {
  const s = readAccessSettings(env);
  assert.equal(
    absoluteUrl("/api/stream/t?resource=stream.mp4", s),
    "https://watch.example.com/api/stream/t?resource=stream.mp4",
  );
});

test("a Cloudflare login redirect or HTML 403 reads as an Access block; our JSON 403 does not", () => {
  assert.equal(
    isAccessBlock(200, "https://team.cloudflareaccess.com/cdn-cgi/access/login", "text/html"),
    true,
  );
  assert.equal(
    isAccessBlock(403, "https://watch.example.com/api/v1/play", "text/html; charset=UTF-8"),
    true,
  );
  assert.equal(
    isAccessBlock(403, "https://watch.example.com/api/v1/play", "application/json"),
    false,
  );
  assert.equal(
    isAccessBlock(401, "https://watch.example.com/api/v1/play", "application/json"),
    false,
  );
});
