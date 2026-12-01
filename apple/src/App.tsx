import { useCallback, useEffect, useState } from "react";
import { BackHandler, Platform, TVEventControl, View } from "react-native";
import { StatusBar } from "expo-status-bar";
import { SafeAreaProvider } from "react-native-safe-area-context";
import { currentSession, jl, signOut } from "./session";
import { resetCatalog } from "./data";
import { ArrowLeft } from "./icons";
import { Button, Loading, s } from "./ui";
import { SignIn } from "./screens/SignIn";
import { Shell } from "./screens/Shell";
import { TitleDetail } from "./screens/TitleDetail";
import { Player } from "./screens/Player";
import type { Route } from "./screens/types";

type Phase = "starting" | "signin" | "ready";

export default function App() {
  const [phase, setPhase] = useState<Phase>("starting");
  const [stack, setStack] = useState<Route[]>([{ name: "home" }]);

  useEffect(() => {
    currentSession()
      .then((session) => setPhase(session ? "ready" : "signin"))
      .catch(() => setPhase("signin"));
  }, []);

  // A refresh token that stops working (signed out elsewhere, password changed) lands back on sign-in.
  useEffect(() => {
    if (phase !== "ready") return;
    const { data } = jl().auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT") {
        resetCatalog();
        setStack([{ name: "home" }]);
        setPhase("signin");
      }
    });
    return () => data.subscription.unsubscribe();
  }, [phase]);

  // Siri Remote Menu / iPad back: pop a screen. At the top level, let tvOS take Menu (exit to
  // the Home screen), which App Review requires.
  const depth = stack.length;
  useEffect(() => {
    if (Platform.isTV) {
      if (depth > 1) TVEventControl.enableTVMenuKey();
      else TVEventControl.disableTVMenuKey();
    }
    const sub = BackHandler.addEventListener("hardwareBackPress", () => {
      if (depth <= 1) return false;
      setStack((st) => st.slice(0, -1));
      return true;
    });
    return () => sub.remove();
  }, [depth]);

  const open = useCallback((route: Route) => setStack((st) => [...st, route]), []);
  const top = stack[stack.length - 1] ?? { name: "home" as const };

  let body;
  if (phase === "starting") body = <Loading label="Starting…" />;
  else if (phase === "signin")
    body = (
      <SignIn
        onSignedIn={() => {
          resetCatalog();
          setPhase("ready");
        }}
      />
    );
  else if (top.name === "title")
    body = <TitleDetail key={top.title.id} title={top.title} open={open} />;
  else if (top.name === "player")
    body = (
      <Player key={top.item.itemId} item={top.item} title={top.title} subtitle={top.subtitle} />
    );
  else
    body = (
      <Shell
        open={open}
        onSignOut={() =>
          void signOut().then(() => {
            resetCatalog();
            setStack([{ name: "home" }]);
            setPhase("signin");
          })
        }
      />
    );

  return (
    <SafeAreaProvider>
      <StatusBar style="light" hidden={top.name === "player"} />
      <View style={s.screen}>
        {body}
        {/* iPad has no Menu button: give pushed screens an on-screen way back. */}
        {!Platform.isTV && phase === "ready" && depth > 1 ? (
          <View style={{ position: "absolute", top: 24, left: 24 }}>
            <Button
              label="Back"
              onPress={() => setStack((st) => st.slice(0, -1))}
              icon={(color) => <ArrowLeft size={20} color={color} />}
            />
          </View>
        ) : null}
      </View>
    </SafeAreaProvider>
  );
}
