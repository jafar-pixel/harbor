import { useCallback, useEffect, useState } from "react";
import { FlatList, StyleSheet, View, useWindowDimensions } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { blackCinema, type BlackCinema as Data } from "../data";
import { ArrowRight } from "../icons";
import { imageSource } from "../session";
import { palette as c, t } from "../theme";
import {
  Body,
  Button,
  Chips,
  Eyebrow,
  Loading,
  Meta,
  PosterCard,
  Problem,
  Rail,
  Title,
} from "../ui";
import type { Open } from "./types";

/**
 * Your Black Cinema collection (curated in JL Vision), showing only what your library can play:
 * a hero, then one rail per curated category.
 */
export function BlackCinema({ open }: { open: Open }) {
  const { height } = useWindowDimensions();
  const [data, setData] = useState<Data | null>(null);
  const [problem, setProblem] = useState<string | null>(null);

  const load = useCallback(() => {
    setProblem(null);
    blackCinema()
      .then(setData)
      .catch((e: Error) => setProblem(e.message));
  }, []);
  useEffect(load, [load]);

  if (problem) return <Problem message={problem} onRetry={load} />;
  if (!data) return <Loading label="Loading Black Cinema…" />;
  if (!data.rows.length)
    return (
      <Problem message="None of the Black Cinema titles are in your library yet." onRetry={load} />
    );
  const { hero } = data;
  return (
    <FlatList
      data={data.rows}
      keyExtractor={(r) => r.category}
      initialNumToRender={4}
      windowSize={5}
      contentContainerStyle={{ paddingBottom: t.safeY }}
      ListHeaderComponent={
        hero ? (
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
              <Title size="display" lines={2}>
                {hero.name}
              </Title>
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
          <View
            style={{ paddingHorizontal: t.safeX, paddingTop: t.safeY, marginBottom: t.cardGap }}
          >
            <Eyebrow>Collection</Eyebrow>
            <Title>Black Cinema</Title>
          </View>
        )
      }
      ListFooterComponent={
        <Meta style={{ paddingHorizontal: t.safeX }}>
          {data.playable} of {data.curated} titles in the collection are in your library.
        </Meta>
      }
      renderItem={({ item: row }) => (
        <Rail
          title={row.category}
          count={row.items.length}
          data={row.items}
          keyOf={(x) => x.id}
          render={(x) => (
            <PosterCard
              uri={x.poster_url}
              title={x.name}
              meta={x.year ? String(x.year) : null}
              badge={x.uhd ? "4K" : x.kind === "movie" ? "FILM" : "SERIES"}
              onPress={() => open({ name: "title", title: x })}
            />
          )}
        />
      )}
    />
  );
}
