import { useEffect, useState } from "react";
import { View } from "react-native";
import { LogOut } from "../icons";
import { settings } from "../config";
import { playlistSummary } from "../data";
import { currentSession } from "../session";
import { t } from "../theme";
import { Body, Button, Eyebrow, Meta, Title } from "../ui";

/** Who is signed in, which playlists the account brings, and sign out. */
export function Account({ onSignOut }: { onSignOut: () => void }) {
  const [email, setEmail] = useState<string | null>(null);
  const [lists, setLists] = useState<{ names: string[]; channels: number } | null>(null);
  useEffect(() => {
    currentSession()
      .then((x) => setEmail(x?.user.email ?? null))
      .catch(() => null);
    playlistSummary()
      .then(setLists)
      .catch(() => null);
  }, []);
  return (
    <View style={{ flex: 1, paddingHorizontal: t.safeX, paddingTop: t.safeY, gap: t.typeMeta }}>
      <View>
        <Eyebrow>Account</Eyebrow>
        <Title>{email ?? "Your JL account"}</Title>
      </View>
      <Body muted style={{ maxWidth: 900 }}>
        {lists
          ? `Playlists: ${lists.names.join(", ")} · ${lists.channels.toLocaleString()} channels.`
          : "Loading your playlists…"}
      </Body>
      <Body muted style={{ maxWidth: 900 }}>
        Playlists are managed in the JL app or at watch.jl-stream.com (Settings → Live TV). Changes
        show here after you sign out and in again, or restart the app.
      </Body>
      <View style={{ flexDirection: "row", gap: t.typeMeta }}>
        <Button
          label="Sign out"
          onPress={onSignOut}
          icon={(color) => <LogOut size={t.typeBody} color={color} />}
        />
      </View>
      <Meta style={{ marginTop: t.rowGap }}>
        Connected to {settings().serverUrl.replace(/^https:\/\//, "")}
      </Meta>
    </View>
  );
}
