import { useState } from "react";
import { Text, TVFocusGuideView, View } from "react-native";
import { Image } from "expo-image";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  Clapperboard,
  Film,
  House,
  LayoutGrid,
  Radio,
  Trophy,
  UserRound,
  type LucideIcon,
} from "../icons";
import { palette as c, t } from "../theme";
import { Focusable, ink, s } from "../ui";
import { HomeScreen } from "./HomeScreen";
import { LiveTV } from "./LiveTV";
import { Library } from "./Library";
import { Sports } from "./Sports";
import { BlackCinema } from "./BlackCinema";
import { Account } from "./Account";
import type { Open, Section } from "./types";

const NAV: { key: Section; label: string; icon: LucideIcon }[] = [
  { key: "home", label: "Home", icon: House },
  { key: "live", label: "Live TV", icon: Radio },
  { key: "movie", label: "Movies", icon: Clapperboard },
  { key: "series", label: "Series", icon: LayoutGrid },
  { key: "blackcinema", label: "Black Cinema", icon: Film },
  { key: "sports", label: "Sports", icon: Trophy },
  { key: "account", label: "Account", icon: UserRound },
];

/**
 * IPTVnator-style shell: a fixed sidebar (logo, sections, tagline) and one content area with a
 * single left edge. Focus guides remember the last focused item on each side, so moving left to
 * the menu and back returns you to the same poster.
 */
export function Shell({ open, onSignOut }: { open: Open; onSignOut: () => void }) {
  const [section, setSection] = useState<Section>("home");
  const insets = useSafeAreaInsets();
  return (
    <View style={[s.screen, { flexDirection: "row" }]}>
      <TVFocusGuideView
        autoFocus
        style={{
          width: t.sidebar,
          paddingTop: t.safeY + insets.top,
          paddingBottom: t.safeY,
          paddingHorizontal: t.typeMeta,
          backgroundColor: c.bg,
        }}
      >
        <Image
          source={require("../../assets/brand/jl-wordmark.png")}
          style={{
            width: t.sidebar * 0.62,
            aspectRatio: 600 / 191,
            marginLeft: t.typeMeta / 2,
            marginBottom: t.safeY,
          }}
          contentFit="contain"
          accessibilityLabel="JL Media Vision"
        />
        <View style={{ gap: t.typeMeta / 3 }}>
          {NAV.map(({ key, label, icon: Icon }) => (
            <Focusable
              key={key}
              variant="nav"
              selected={key === section}
              onPress={() => setSection(key)}
              label={label}
            >
              {(st) => (
                <View style={{ flexDirection: "row", alignItems: "center", gap: t.typeMeta * 0.7 }}>
                  <Icon
                    size={t.typeBody}
                    color={st.focused ? c.onAccent : st.selected ? c.text : c.muted}
                    strokeWidth={2}
                  />
                  <Text
                    numberOfLines={1}
                    adjustsFontSizeToFit
                    minimumFontScale={0.8}
                    style={{
                      flexShrink: 1,
                      color: st.focused ? ink("nav", st) : st.selected ? c.text : c.muted,
                      fontSize: t.typeBody,
                      fontWeight: st.selected ? "700" : "500",
                    }}
                  >
                    {label}
                  </Text>
                </View>
              )}
            </Focusable>
          ))}
        </View>
      </TVFocusGuideView>
      <TVFocusGuideView autoFocus style={{ flex: 1, paddingTop: insets.top }}>
        {section === "home" ? <HomeScreen open={open} go={setSection} /> : null}
        {section === "live" ? <LiveTV open={open} /> : null}
        {section === "movie" ? <Library key="movie" kind="movie" open={open} /> : null}
        {section === "series" ? <Library key="series" kind="series" open={open} /> : null}
        {section === "blackcinema" ? <BlackCinema open={open} /> : null}
        {section === "sports" ? <Sports open={open} /> : null}
        {section === "account" ? <Account onSignOut={onSignOut} /> : null}
      </TVFocusGuideView>
    </View>
  );
}
