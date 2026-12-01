import { useCallback, useEffect, useState } from "react";
import { ScrollView, StyleSheet, View, useWindowDimensions } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { ArrowRight } from "../icons";
import { blackCinema, sports, titles, type SportsCard, type Title } from "../data";
import { imageSource } from "../session";
import { SportsChannelCard } from "./cards";
import { palette as c, t } from "../theme";
import {
  Body,
  Button,
  Chips,
  Eyebrow,
  Loading,
  PosterCard,
  Problem,
  Rail,
  Title as Heading,
  s,
} from "../ui";
import type { Open, Section } from "./types";

interface Library {
  hero: Title | null;
  black: Title[];
  movies: Title[];
  series: Title[];
}

/**
 * Home: a Black Cinema title full-screen, then rails. Sports comes from the live channels and
 * shows first; the movie catalog can take a while on a big provider, so its rails fill in after.
 */
export function HomeScreen({ open, go }: { open: Open; go: (s: Section) => void }) {
  const [live, setLive] = useState<SportsCard[] | null>(null);
  const [lib, setLib] = useState<Library | null>(null);
  const [problem, setProblem] = useState<string | null>(null);
  const { height } = useWindowDimensions();

  const load = useCallback(() => {
    setProblem(null);
    sports()
      .then((d) =>
        setLive(
          [...d.live, ...d.rows.flatMap((r) => r.items)]
            .filter((x, i, all) => all.findIndex((y) => y.key === x.key) === i)
            .slice(0, 16),
        ),
      )
      .catch((e: Error) => setProblem(e.message));
    Promise.all([
      blackCinema().catch(() => null),
      titles("movie", null, 0).catch(() => []),
      titles("series", null, 0).catch(() => []),
    ]).then(([black, movies, series]) =>
      setLib({
        hero: black?.hero ?? null,
        black: black?.rows[0]?.items.slice(0, 24) ?? [],
        movies: movies.slice(0, 24),
        series: series.slice(0, 24),
      }),
    );
  }, []);
  useEffect(load, [load]);

  if (problem) return <Problem message={problem} onRetry={load} />;
  if (!live) return <Loading label="Loading your channels…" />;
  const hero = lib?.hero ?? null;
  const watch = (card: SportsCard) => () =>
    open({
      name: "player",
      item: { itemType: "channel", itemId: card.channel.id },
      title: card.title,
      subtitle: card.channel.name,
    });
  return (
    <ScrollView style={s.screen} contentContainerStyle={{ paddingBottom: t.safeY }}>
      {hero?.backdrop_url ? (
        <View
          style={{
            height: Math.round(height * 0.62),
            justifyContent: "flex-end",
            marginBottom: t.rowGap / 2,
          }}
        >
          <Image
            source={imageSource(hero.backdrop_url)}
            style={StyleSheet.absoluteFill}
            contentFit="cover"
            transition={250}
          />
          <LinearGradient
            colors={[c.bg, "rgba(11,18,32,0.75)", "rgba(11,18,32,0)"]}
            locations={[0, 0.45, 0.8]}
            start={{ x: 0, y: 0.5 }}
            end={{ x: 1, y: 0.5 }}
            style={StyleSheet.absoluteFill}
          />
          <LinearGradient
            colors={["rgba(11,18,32,0)", c.bg]}
            start={{ x: 0.5, y: 0.55 }}
            end={{ x: 0.5, y: 1 }}
            style={StyleSheet.absoluteFill}
          />
          <View
            style={{
              paddingHorizontal: t.safeX,
              paddingBottom: t.safeY,
              maxWidth: "58%",
              gap: t.typeMeta * 0.6,
            }}
          >
            <Eyebrow>Black Cinema</Eyebrow>
            <Heading size="display" lines={2}>
              {hero.name}
            </Heading>
            <Chips
              items={[
                hero.kind === "movie" ? "Movie" : "Series",
                hero.year ? String(hero.year) : null,
                hero.rating,
                hero.uhd && "4K",
              ]}
            />
            {hero.description ? (
              <Body lines={3} muted>
                {hero.description}
              </Body>
            ) : null}
            <View style={{ marginTop: t.typeMeta / 2 }}>
              <Button
                primary
                preferred
                label="Explore title"
                onPress={() => open({ name: "title", title: hero })}
                icon={(color) => <ArrowRight size={t.typeBody} color={color} />}
              />
            </View>
          </View>
        </View>
      ) : (
        <View style={{ height: t.safeY }} />
      )}

      <Rail
        title="Sports"
        count={live.length}
        data={live}
        keyOf={(x) => x.key}
        render={(card, i) => (
          <SportsChannelCard card={card} preferred={!hero && i === 0} onPress={watch(card)} />
        )}
      />

      {!lib ? <Loading label="Loading movies and series…" /> : null}

      {lib ? (
        <>
          <Rail
            title="Black Cinema"
            data={lib.black}
            keyOf={(m) => m.id}
            render={(m) => (
              <PosterCard
                uri={m.poster_url}
                title={m.name}
                meta={m.year ? String(m.year) : null}
                badge={m.uhd ? "4K" : m.kind === "movie" ? "FILM" : "SERIES"}
                onPress={() => open({ name: "title", title: m })}
              />
            )}
          />
          <Rail
            title="Movies"
            data={lib.movies}
            keyOf={(m) => m.id}
            render={(m) => (
              <PosterCard
                uri={m.poster_url}
                title={m.name}
                meta={m.year ? String(m.year) : null}
                badge={m.uhd ? "4K" : "FILM"}
                onPress={() => open({ name: "title", title: m })}
              />
            )}
          />
          <Rail
            title="Series"
            data={lib.series}
            keyOf={(m) => m.id}
            render={(m) => (
              <PosterCard
                uri={m.poster_url}
                title={m.name}
                meta={m.year ? String(m.year) : null}
                badge="SERIES"
                onPress={() => open({ name: "title", title: m })}
              />
            )}
          />
          {!lib.black.length && !lib.movies.length && !lib.series.length ? (
            <View style={{ paddingHorizontal: t.safeX }}>
              <Button label="Open Live TV" onPress={() => go("live")} />
            </View>
          ) : null}
        </>
      ) : null}
    </ScrollView>
  );
}
