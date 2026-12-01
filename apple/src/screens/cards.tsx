import { Text, View } from "react-native";
import type { Channel, SportsCard } from "../data";
import { t } from "../theme";
import { Focusable, LivePill, LogoTile, Meta, Progress, clock, s } from "../ui";

export const WIDE = Math.round(t.poster * 1.9);

const progressOf = (start: string, end: string) =>
  (Date.now() - Date.parse(start)) / (Date.parse(end) - Date.parse(start));

/** A live channel: logo, name, what's on, live progress (IPTVnator's "Live now" card). */
export function LiveCard({ channel, onPress }: { channel: Channel; onPress: () => void }) {
  const now = channel.now;
  return (
    <Focusable
      variant="row"
      onPress={onPress}
      label={`${channel.name}${now ? `, ${now.title}` : ""}`}
      style={{ width: WIDE, padding: t.typeMeta * 0.6 }}
    >
      {() => (
        <View style={{ gap: t.typeMeta / 2 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: t.typeMeta * 0.6 }}>
            <LogoTile
              uri={channel.logo_url}
              fallback={channel.name.slice(0, 3)}
              size={t.logoTile * 0.8}
            />
            <View style={{ flex: 1 }}>
              <Text numberOfLines={1} style={[s.cardTitle, { marginTop: 0, fontSize: t.typeBody }]}>
                {channel.name}
              </Text>
              <Meta>{now?.title ?? channel.group ?? " "}</Meta>
            </View>
          </View>
          {now ? (
            <View style={{ flexDirection: "row", alignItems: "center", gap: t.typeMeta / 2 }}>
              <LivePill />
              <Progress value={progressOf(now.starts_at, now.ends_at)} style={{ flex: 1 }} />
              <Meta>
                {clock(now.starts_at)} – {clock(now.ends_at)}
              </Meta>
            </View>
          ) : null}
        </View>
      )}
    </Focusable>
  );
}

export function sportsWhen(card: SportsCard) {
  if (card.live) return "Live";
  if (card.start == null) return null;
  return new Date(card.start).toLocaleString([], {
    weekday: "short",
    hour: "numeric",
    minute: "2-digit",
  });
}

/** A sports channel or event feed (the Sports Hub's card): sport and time, the game, the channel. */
export function SportsChannelCard({
  card,
  onPress,
  preferred,
  width = WIDE,
}: {
  card: SportsCard;
  onPress: () => void;
  preferred?: boolean;
  width?: number;
}) {
  const when = sportsWhen(card);
  return (
    <Focusable
      variant="row"
      onPress={onPress}
      preferred={preferred}
      label={`${card.title}${card.live ? ", live" : ""}, watch`}
      style={{ width, padding: t.typeMeta * 0.6 }}
    >
      {() => (
        <View style={{ flexDirection: "row", alignItems: "center", gap: t.typeMeta * 0.6 }}>
          <LogoTile
            uri={card.channel.logo_url}
            fallback={card.title.slice(0, 3)}
            size={t.logoTile * 0.8}
          />
          <View style={{ flex: 1, gap: 2 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: t.typeMeta / 2 }}>
              {card.live ? <LivePill /> : null}
              <Meta style={{ flexShrink: 1 }}>
                {[card.sport, card.live ? null : when].filter(Boolean).join(" · ")}
              </Meta>
            </View>
            <Text numberOfLines={2} style={[s.cardTitle, { marginTop: 0 }]}>
              {card.title}
            </Text>
            {card.channel.now && !card.event ? <Meta>{card.channel.now.title}</Meta> : null}
          </View>
        </View>
      )}
    </Focusable>
  );
}
