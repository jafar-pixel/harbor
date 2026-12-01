import { useCallback, useEffect, useState } from "react";
import { FlatList, ScrollView, Text, View, useWindowDimensions } from "react-native";
import { categories, titles, PAGE, type Category, type Title } from "../data";
import { palette as c, t } from "../theme";
import {
  Eyebrow,
  Focusable,
  Loading,
  Meta,
  PosterCard,
  Problem,
  Title as Heading,
  ink,
} from "../ui";
import type { Open } from "./types";

/** Movies or Series: heading, category chips (selected = accent bar), poster grid. */
export function Library({ kind, open }: { kind: "movie" | "series"; open: Open }) {
  const { width } = useWindowDimensions();
  const [groups, setGroups] = useState<Category[] | null>(null);
  const [group, setGroup] = useState<Category | null>(null);
  const [list, setList] = useState<Title[]>([]);
  const [page, setPage] = useState(0);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);

  const loadGroups = useCallback(() => {
    setProblem(null);
    categories(kind)
      .then(setGroups)
      .catch((e: Error) => setProblem(e.message));
  }, [kind]);
  useEffect(loadGroups, [loadGroups]);

  useEffect(() => {
    let live = true;
    setList([]);
    setPage(0);
    setDone(false);
    setBusy(true);
    titles(kind, group?.id ?? null, 0)
      .then((rows) => {
        if (!live) return;
        setList(rows);
        setDone(rows.length < PAGE);
      })
      .catch((e: Error) => live && setProblem(e.message))
      .finally(() => live && setBusy(false));
    return () => {
      live = false;
    };
  }, [kind, group]);

  const more = () => {
    if (busy || done) return;
    setBusy(true);
    titles(kind, group?.id ?? null, page + 1)
      .then((rows) => {
        setList((l) => [...l, ...rows]);
        setPage((p) => p + 1);
        setDone(rows.length < PAGE);
      })
      .catch(() => setDone(true))
      .finally(() => setBusy(false));
  };

  if (problem) return <Problem message={problem} onRetry={loadGroups} />;
  if (!groups) return <Loading />;
  const contentWidth = width - t.sidebar - t.safeX * 2;
  const columns = Math.max(2, Math.floor((contentWidth + t.cardGap) / (t.poster + t.cardGap)));
  const label = kind === "movie" ? "Movies" : "Series";
  const chips: (Category | null)[] = [null, ...groups];
  return (
    <View style={{ flex: 1, paddingTop: t.safeY }}>
      <View style={{ paddingHorizontal: t.safeX }}>
        <Eyebrow>{label}</Eyebrow>
        <Heading>{group?.name ?? `Newest ${label.toLowerCase()}`}</Heading>
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={{ flexGrow: 0 }}
        contentContainerStyle={{
          paddingHorizontal: t.safeX,
          paddingVertical: t.typeMeta * 0.7,
          gap: t.typeMeta / 2,
        }}
      >
        {chips.map((g) => (
          <Focusable
            key={g?.id ?? "new"}
            variant="chip"
            selected={(g?.id ?? null) === (group?.id ?? null)}
            onPress={() => setGroup(g)}
            label={g?.name ?? "Newest"}
          >
            {(st) => (
              <Text
                style={{
                  color: ink("chip", st),
                  fontSize: t.typeMeta,
                  fontWeight: st.selected ? "700" : "500",
                }}
              >
                {g?.name ?? "Newest"}
              </Text>
            )}
          </Focusable>
        ))}
      </ScrollView>
      <FlatList
        key={columns}
        data={list}
        numColumns={columns}
        keyExtractor={(x) => x.id}
        onEndReached={more}
        onEndReachedThreshold={0.6}
        columnWrapperStyle={{ gap: t.cardGap }}
        contentContainerStyle={{
          paddingHorizontal: t.safeX,
          paddingTop: t.focusWidth * 3,
          paddingBottom: t.safeY,
          gap: t.cardGap,
        }}
        ListEmptyComponent={
          busy ? <Loading /> : <Meta style={{ padding: t.safeX }}>Nothing here yet.</Meta>
        }
        renderItem={({ item, index }) => (
          <PosterCard
            preferred={index === 0}
            uri={item.poster_url}
            title={item.name}
            meta={item.year ? String(item.year) : null}
            badge={item.uhd ? "4K" : kind === "movie" ? "FILM" : "SERIES"}
            onPress={() => open({ name: "title", title: item })}
          />
        )}
      />
      {busy && list.length ? (
        <Meta
          style={{ position: "absolute", bottom: t.safeY / 2, alignSelf: "center", color: c.muted }}
        >
          Loading more…
        </Meta>
      ) : null}
    </View>
  );
}
