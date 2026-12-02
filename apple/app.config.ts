import type { ExpoConfig } from "expo/config";

// One project, two Apple builds:
//   iPad     → default
//   Apple TV → EXPO_TV=1 (the @react-native-tvos/config-tv plugin switches the native project to tvOS)
const isTV = process.env.EXPO_TV === "1";

const config: ExpoConfig = {
  name: "JL Media Vision",
  slug: "jl-media-vision",
  version: "0.1.0",
  orientation: "landscape",
  userInterfaceStyle: "dark",
  scheme: "jlmediavision",
  icon: "./assets/icon.png",
  ios: {
    // The same bundle id for both, so the iPad and Apple TV builds are one App Store app.
    bundleIdentifier: "com.jlstream.mediavision",
    supportsTablet: true,
    // Designed for iPad and the TV; the phone layout isn't built yet.
    isTabletOnly: true,
    requireFullScreen: true,
    infoPlist: {
      UIBackgroundModes: ["audio"],
      ITSAppUsesNonExemptEncryption: false,
      // Most IPTV providers serve plain http, which App Transport Security blocks by default.
      NSAppTransportSecurity: {
        NSAllowsArbitraryLoads: true,
        NSAllowsArbitraryLoadsForMedia: true,
      },
    },
  },
  plugins: [
    [
      "@react-native-tvos/config-tv",
      {
        isTV,
        // Generated from public/brand by scripts/make-icons.py. Two layers give the focus parallax.
        appleTVImages: {
          iconSmallLayers: {
            back: "./assets/tv/icon-small-back.png",
            front: "./assets/tv/icon-small-front.png",
          },
          iconSmall2xLayers: {
            back: "./assets/tv/icon-small@2x-back.png",
            front: "./assets/tv/icon-small@2x-front.png",
          },
          iconLayers: {
            back: "./assets/tv/icon-large-back.png",
            front: "./assets/tv/icon-large-front.png",
          },
          topShelf: "./assets/tv/topshelf.png",
          topShelf2x: "./assets/tv/topshelf@2x.png",
          topShelfWide: "./assets/tv/topshelf-wide.png",
          topShelfWide2x: "./assets/tv/topshelf-wide@2x.png",
        },
      },
    ],
    ["expo-video", { supportsBackgroundPlayback: true, supportsPictureInPicture: !isTV }],
    "expo-secure-store",
  ],
  // tsconfig "paths" exist for the type-check only (stand-ins for Harbor's web and desktop
  // modules); metro.config.js resolves Harbor's "@/" alias and the platform swaps itself.
  experiments: { tsconfigPaths: false },
  // The Expo account and EAS project that build both apps (expo.dev/accounts/jlvision).
  owner: "jlvision",
  extra: {
    isTV,
    eas: { projectId: "ddf9935f-cd66-45db-850b-af999de976f8" },
  },
};

export default config;
