const { getDefaultConfig } = require("expo/metro-config");
const path = require("path");

/**
 * The app reuses Harbor's own modules (../src/lib: Xtream, M3U, VOD, Black Cinema, sports
 * channels) instead of copies. Metro watches ../src, resolves its "@/" alias, and swaps the few
 * modules that are web- or desktop-only for Apple versions in src/platform.
 */
const app = __dirname;
const harborSrc = path.join(app, "..", "src");
const config = getDefaultConfig(app);
config.watchFolders = [harborSrc];
config.resolver.nodeModulesPaths = [path.join(app, "node_modules")];

const platform = (name) => path.join(app, "src", "platform", `${name}.ts`);
const SWAPS = {
  // Provider requests go straight out from the device (no browser CORS or mixed-content rules).
  [path.join(harborSrc, "lib", "native-fetch")]: platform("native-fetch"),
  // The web app's relay helper reads Vite env and the browser session; the app has its own.
  [path.join(harborSrc, "lib", "iptv", "home-relay")]: platform("home-relay"),
  // The desktop app's Tauri HTTP bridge; the system fetch does its job here.
  [path.join(harborSrc, "lib", "safe-fetch")]: platform("safe-fetch"),
};

config.resolver.resolveRequest = (context, moduleName, platformName) => {
  // Desktop-only branches (Tauri) are never taken on Apple devices; they resolve to an empty module.
  if (moduleName.startsWith("@tauri-apps/"))
    return { type: "sourceFile", filePath: platform("tauri-stub") };
  const from = context.originModulePath;
  let target = moduleName;
  if (moduleName.startsWith("@/")) target = path.join(harborSrc, moduleName.slice(2));
  else if (moduleName.startsWith(".") && from.startsWith(harborSrc))
    target = path.resolve(path.dirname(from), moduleName);
  const swap = SWAPS[target.replace(/\.(ts|tsx|js)$/, "")];
  if (swap) return { type: "sourceFile", filePath: swap };
  return context.resolveRequest(context, target, platformName);
};

module.exports = config;
