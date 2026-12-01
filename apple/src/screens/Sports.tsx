import { useCallback, useEffect, useState } from "react";
import { FlatList, View, useWindowDimensions } from "react-native";
import { sports, type SportsCard, type SportsData } from "../data";
import { t } from "../theme";
import { Eyebrow, Loading, Meta, Problem, Rail, Title } from "../ui";
import { SportsChannelCard } from "./cards";
import type { Open } from "./types";

/**
 * Sports, sorted the way the Sports Hub sorts your channels: what's on now (event feeds by their
 * kick-off, channels by their guide), then one row per sport.
 */
export function Sports({ open }: { open: Open }) {
  const { width } = useWindowDimensions();
  const [data, setData] = useState<SportsData | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const load = useCallback((quiet = false) => {
    if (!quiet) setProblem(null);
    sports()
      .then(setData)
      .catch((e: Error) => {
        if (!quiet) setProblem(e.message);
      });
  }, []);
  useEffect(() => {
    load();
    const timer = setInterval(() => load(true), 60_000); // games start and finish
    return () => clearInterval(timer);
  }, [load]);

  if (problem) return <Problem message={problem} onRetry={() => load()} />;
  if (!data) return <Loading label="Finding your sports channels…" />;
  if (!data.rows.length)
    return (
      <Problem message="None of your channels look like sports channels." onRetry={() => load()} />
    );
  const watch = (card: SportsCard) => () =>
    open({
      name: "player",
      item: { itemType: "channel", itemId: card.channel.id },
      title: card.title,
      subtitle: card.channel.name,
    });
  const area = width - t.sidebar - t.safeX * 2;
  const columns = Math.max(1, Math.floor((area + t.cardGap) / (t.poster * 1.9 + t.cardGap)));
  const cardWidth = Math.floor((area - t.cardGap * (columns - 1)) / columns);
  return (
    <FlatList
      data={data.rows}
      keyExtractor={(r) => r.sport}
      contentContainerStyle={{ paddingBottom: t.safeY }}
      ListHeaderComponent={
        <View style={{ paddingTop: t.safeY }}>
          <View style={{ paddingHorizontal: t.safeX, marginBottom: t.cardGap / 2 }}>
            <Eyebrow>Sports</Eyebrow>
            <Title>
              {data.live.length ? `${data.live.length} on now` : "Your sports channels"}
            </Title>
          </View>
          {data.live.length ? (
            <View
              style={{
                flexDirection: "row",
                flexWrap: "wrap",
                gap: t.cardGap,
                paddingHorizontal: t.safeX,
                paddingVertical: t.focusWidth * 2,
                marginBottom: t.rowGap,
              }}
            >
              {data.live.slice(0, columns * 3).map((card, i) => (
                <SportsChannelCard
                  key={card.key}
                  card={card}
                  preferred={i === 0}
                  onPress={watch(card)}
                  width={cardWidth}
                />
              ))}
            </View>
          ) : (
            <Meta style={{ paddingHorizontal: t.safeX, marginBottom: t.rowGap }}>
              Nothing is marked live right now. Your sports channels are below.
            </Meta>
          )}
        </View>
      }
      renderItem={({ item: row }) => (
        <Rail
          title={row.sport}
          count={row.items.length}
          data={row.items}
          keyOf={(x) => x.key}
          render={(card) => <SportsChannelCard card={card} onPress={watch(card)} />}
        />
      )}
    />
  );
}
