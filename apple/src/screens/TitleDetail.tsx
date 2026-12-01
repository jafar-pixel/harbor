import { useEffect, useState } from "react";
import { FlatList, ScrollView, StyleSheet, Text, View, useWindowDimensions } from "react-native";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { Play } from "../icons";
import { episodes, type Episode, type Title } from "../data";
import { imageSource } from "../session";
import { palette as c, t } from "../theme";
import {
  Body,
  Button,
  Chips,
  Eyebrow,
  Focusable,
  Loading,
  Meta,
  Problem,
  Title as Heading,
  ink,
  isTV,
  s,
} from "../ui";
import type { Open } from "./types";

/** IPTVnator's detail layout: backdrop, poster, eyebrow, serif title, chips, synopsis, actions, episodes. */
export function TitleDetail({ title, open }: { title: Title; open: Open }) {
  const { height } = useWindowDimensions();
  const [eps, setEps] = useState<Episode[] | null>(title.kind === "series" ? null : []);
  const [problem, setProblem] = useState<string | null>(null);
  const [season, setSeason] = useState<number | null>(null);

  const load = () => {
    if (title.kind !== "series") return;
    setProblem(null);
    setEps(null);
    episodes(title.id)
      .then((list) => {
        setEps(list);
        setSeason(list[0]?.season ?? null);
      })
      .catch((e: Error) => setProblem(e.message));
  };
  useEffect(load, [title.id]); // eslint-disable-line react-hooks/exhaustive-deps

  const playEpisode = (e: Episode) =>
    open({
      name: "player",
      item: { itemType: "episode", itemId: e.id },
      title: title.name,
      subtitle: `S${e.season} E${e.episode} · ${e.title}`,
    });
  const seasons = [...new Set((eps ?? []).map((e) => e.season))];
  const first = (eps ?? []).find((e) => e.season === season);
  const posterWidth = t.poster * 1.15;
  const backdrop = title.backdrop_url ?? title.poster_url;
  return (
    <ScrollView style={s.screen} contentContainerStyle={{ paddingBottom: t.safeY }}>
      <View style={{ minHeight: Math.round(height * 0.55) }}>
        {backdrop ? (
          <Image
            source={imageSource(backdrop)}
            style={[StyleSheet.absoluteFill, !title.backdrop_url && { opacity: 0.35 }]}
            contentFit="cover"
            blurRadius={title.backdrop_url ? 0 : 30}
            transition={250}
          />
        ) : null}
        <LinearGradient
          colors={[c.bg, "rgba(11,18,32,0.82)", "rgba(11,18,32,0.25)"]}
          locations={[0, 0.5, 1]}
          start={{ x: 0, y: 0.5 }}
          end={{ x: 1, y: 0.5 }}
          style={StyleSheet.absoluteFill}
        />
        <LinearGradient
          colors={["rgba(11,18,32,0)", c.bg]}
          start={{ x: 0.5, y: 0.6 }}
          end={{ x: 0.5, y: 1 }}
          style={StyleSheet.absoluteFill}
        />
        <View
          style={{
            flexDirection: "row",
            gap: t.safeX * 0.6,
            paddingHorizontal: t.safeX,
            paddingTop: isTV ? t.safeY * 1.5 : t.safeY + t.controlHeight + t.typeMeta,
            paddingBottom: t.safeY,
          }}
        >
          <View
            style={{
              width: posterWidth,
              height: posterWidth * 1.5,
              borderRadius: t.controlRadius,
              overflow: "hidden",
              backgroundColor: c.surface,
            }}
          >
            {title.poster_url ? (
              <Image
                source={imageSource(title.poster_url)}
                style={StyleSheet.absoluteFill}
                contentFit="cover"
              />
            ) : null}
          </View>
          <View style={{ flex: 1, maxWidth: 1100, gap: t.typeMeta * 0.7 }}>
            <Eyebrow>
              {[title.kind === "movie" ? "Movie" : "Series", title.group]
                .filter(Boolean)
                .join(" · ")}
            </Eyebrow>
            <Heading lines={2}>{title.name}</Heading>
            <Chips
              items={[
                title.year ? String(title.year) : null,
                title.rating,
                title.uhd && "4K",
                title.kind === "series" && eps?.length
                  ? `${seasons.length} season${seasons.length === 1 ? "" : "s"}`
                  : null,
              ]}
            />
            {title.description ? <Body lines={6}>{title.description}</Body> : null}
            <View style={{ flexDirection: "row", gap: t.typeMeta, marginTop: t.typeMeta / 2 }}>
              {title.kind === "movie" ? (
                <Button
                  primary
                  preferred
                  label="Play"
                  icon={(color) => <Play size={t.typeBody} color={color} />}
                  onPress={() =>
                    open({
                      name: "player",
                      item: { itemType: "movie", itemId: title.id },
                      title: title.name,
                    })
                  }
                />
              ) : first ? (
                <Button
                  primary
                  preferred
                  label={`Play S${first.season} E${first.episode}`}
                  icon={(color) => <Play size={t.typeBody} color={color} />}
                  onPress={() => playEpisode(first)}
                />
              ) : null}
            </View>
          </View>
        </View>
      </View>

      {title.kind === "series" ? (
        <View style={{ gap: t.typeMeta }}>
          <View style={{ paddingHorizontal: t.safeX }}>
            <Heading size="heading">Episodes</Heading>
          </View>
          {problem ? <Problem message={problem} onRetry={load} /> : null}
          {!eps && !problem ? <Loading label="Loading episodes…" /> : null}
          {eps && !eps.length ? (
            <Meta style={{ paddingHorizontal: t.safeX }}>
              Your provider has no episodes for this series.
            </Meta>
          ) : null}
          {seasons.length > 1 ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={{
                paddingHorizontal: t.safeX,
                paddingVertical: t.focusWidth * 2,
                gap: t.typeMeta / 2,
              }}
            >
              {seasons.map((n) => (
                <Focusable
                  key={n}
                  variant="chip"
                  selected={n === season}
                  onPress={() => setSeason(n)}
                  label={`Season ${n}`}
                >
                  {(st) => (
                    <Text
                      style={{
                        color: ink("chip", st),
                        fontSize: t.typeMeta,
                        fontWeight: st.selected ? "700" : "500",
                      }}
                    >
                      Season {n}
                    </Text>
                  )}
                </Focusable>
              ))}
            </ScrollView>
          ) : null}
          {eps?.length ? (
            <FlatList
              horizontal
              showsHorizontalScrollIndicator={false}
              data={eps.filter((e) => e.season === season)}
              keyExtractor={(e) => e.id}
              contentContainerStyle={{
                paddingHorizontal: t.safeX,
                paddingVertical: t.focusWidth * 3,
                gap: t.cardGap,
              }}
              renderItem={({ item }) => (
                <EpisodeCard episode={item} onPress={() => playEpisode(item)} />
              )}
            />
          ) : null}
        </View>
      ) : null}
    </ScrollView>
  );
}

const STILL = t.poster * 1.9;

/** Episode still with the ring on focus, number and title beneath, synopsis below that. */
function EpisodeCard({ episode, onPress }: { episode: Episode; onPress: () => void }) {
  return (
    <Focusable
      variant="card"
      onPress={onPress}
      label={`Episode ${episode.episode}, ${episode.title}`}
      style={{ width: STILL }}
    >
      {({ focused }) => (
        <>
          <View
            style={[
              s.art,
              { width: STILL, height: Math.round((STILL * 9) / 16) },
              focused && { borderColor: c.accent },
            ]}
          >
            {episode.still_url ? (
              <Image
                source={imageSource(episode.still_url)}
                style={StyleSheet.absoluteFill}
                contentFit="cover"
              />
            ) : (
              <Meta>Episode {episode.episode}</Meta>
            )}
          </View>
          <Text numberOfLines={1} style={[s.cardTitle, { width: STILL }]}>
            {episode.episode}. {episode.title}
          </Text>
          <Meta>{episode.duration_s ? `${Math.round(episode.duration_s / 60)} min` : " "}</Meta>
          {episode.plot ? (
            <Meta lines={2} style={{ width: STILL }}>
              {episode.plot}
            </Meta>
          ) : null}
        </>
      )}
    </Focusable>
  );
}
