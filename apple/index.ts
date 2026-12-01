import "react-native-url-polyfill/auto";
import { registerRootComponent } from "expo";
import { Utf8Decoder } from "./src/platform/text-decoder";
import App from "./src/App";

// Harbor's shared provider code decodes responses with TextDecoder; older Hermes builds lack it.
if (typeof globalThis.TextDecoder === "undefined") {
  (globalThis as { TextDecoder?: unknown }).TextDecoder = Utf8Decoder;
}

registerRootComponent(App);
