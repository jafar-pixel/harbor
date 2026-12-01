// Loads the app's TypeScript (and the Harbor modules it imports) under Node: transpiles each file,
// resolves Harbor's "@/" alias and applies the same platform swaps as metro.config.js.
const ts = require("typescript");
const fs = require("node:fs");
const path = require("node:path");

const app = path.join(__dirname, "..");
const harborSrc = path.join(app, "..", "src");
const SWAPS = {
  [path.join(harborSrc, "lib", "native-fetch")]: path.join(
    app,
    "src",
    "platform",
    "native-fetch.ts",
  ),
  [path.join(harborSrc, "lib", "safe-fetch")]: path.join(app, "src", "platform", "safe-fetch.ts"),
};
const cache = new Map();

function resolve(from, spec) {
  let target;
  if (spec.startsWith("@/")) target = path.join(harborSrc, spec.slice(2));
  else if (spec.startsWith(".")) target = path.resolve(path.dirname(from), spec);
  else return null;
  const bare = target.replace(/\.(ts|tsx|js)$/, "");
  if (SWAPS[bare]) return SWAPS[bare];
  for (const c of [target, `${bare}.ts`, `${bare}.tsx`, path.join(target, "index.ts")])
    if (fs.existsSync(c) && fs.statSync(c).isFile()) return c;
  throw new Error(`Cannot resolve ${spec} from ${from}`);
}

function load(file) {
  if (cache.has(file)) return cache.get(file).exports;
  const mod = { exports: {} };
  cache.set(file, mod);
  const out = ts.transpileModule(fs.readFileSync(file, "utf8"), {
    compilerOptions: {
      module: ts.ModuleKind.CommonJS,
      target: ts.ScriptTarget.ES2022,
      esModuleInterop: true,
    },
    fileName: file,
  }).outputText;
  const req = (spec) => {
    const r = resolve(file, spec);
    return r ? load(r) : require(spec);
  };
  new Function("module", "exports", "require", out)(mod, mod.exports, req);
  return mod.exports;
}

module.exports = (rel) => load(path.join(app, rel));
