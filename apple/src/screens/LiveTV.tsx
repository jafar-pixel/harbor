import { useCallback, useEffect, useRef, useState } from "react";
import { FlatList, ScrollView, Text, View } from "react-native";
import { Play } from "../icons";
import {
  categories,
  channels,
  schedule,
  PAGE,
  type Category,
  type Channel,
  type Programme,
} from "../data";
import { palette as c, t } from "../theme";
import {
  Body,
  Button,
  Eyebrow,
  Focusable,
  LivePill,
  LogoTile,
  Loading,
  Meta,
  Problem,
  Progress,
  Title,
  clock,
  ink,
  isTV,
} from "../ui";
import type { Open } from "./types";

const progressOf = (p: Programme) =>
  (Date.now() - Date.parse(p.starts_at)) / (Date.parse(p.ends_at) - Date.parse(p.starts_at));

/**
 * IPTVnator's live layout: categories, channel rows (logo, "N. name", what's on, progress with
 * times), and the schedule of the focused channel. Focus never starts playback: pressing a row
 * does on Apple TV; on iPad a tap opens the schedule, which has Watch.
 */
export function LiveTV({ open }: { open: Open }) {
  const [groups, setGroups] = useState<Category[] | null>(null);
  const [group, setGroup] = useState<Category | null>(null);
  const [list, setList] = useState<Channel[]>([]);
  const [page, setPage] = useState(0);
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const [current, setCurrent] = useState<Channel | null>(null);

  const loadGroups = useCallback(() => {
    setProblem(null);
    categories("live")
      .then(setGroups)
      .catch((e: Error) => setProblem(e.message));
  }, []);
  useEffect(loadGroups, [loadGroups]);

  useEffect(() => {
    let live = true;
    setList([]);
    setPage(0);
    setDone(false);
    setBusy(true);
    channels(group?.id ?? null, 0)
      .then((rows) => {
        if (!live) return;
        setList(rows);
        setDone(rows.length < PAGE);
        setCurrent((x) => x ?? rows[0] ?? null);
      })
      .catch((e: Error) => live && setProblem(e.message))
      .finally(() => live && setBusy(false));
    return () => {
      live = false;
    };
  }, [group]);

  const more = () => {
    if (busy || done) return;
    setBusy(true);
    channels(group?.id ?? null, page + 1)
      .then((rows) => {
        setList((l) => [...l, ...rows]);
        setPage((p) => p + 1);
        setDone(rows.length < PAGE);
      })
      .catch(() => setDone(true))
      .finally(() => setBusy(false));
  };

  const watch = (ch: Channel) =>
    open({
      name: "player",
      item: { itemType: "channel", itemId: ch.id },
      title: ch.name,
      subtitle: ch.now?.title,
    });

  if (problem) return <Problem message={problem} onRetry={loadGroups} />;
  if (!groups) return <Loading />;
  const all: Category = { id: "", kind: "live", name: "All channels" };
  return (
    <View style={{ flex: 1, paddingTop: t.safeY }}>
      <View style={{ paddingHorizontal: t.safeX, marginBottom: t.cardGap / 2 }}>
        <Eyebrow>Live TV</Eyebrow>
        <Title>{group?.name ?? "All channels"}</Title>
      </View>
      <View style={{ flex: 1, flexDirection: "row", gap: t.cardGap, paddingHorizontal: t.safeX }}>
        <FlatList
          style={{ width: t.sidebar, flexGrow: 0 }}
          data={[all, ...groups]}
          keyExtractor={(g) => g.id || "all"}
          contentContainerStyle={{ gap: t.typeMeta / 3, paddingVertical: t.focusWidth * 2 }}
          renderItem={({ item }) => (
            <Focusable
              variant="nav"
              selected={(group?.id ?? "") === item.id}
              onPress={() => setGroup(item.id ? item : null)}
              label={item.name}
            >
              {(st) => (
                <Text
                  numberOfLines={1}
                  style={{
                    color: st.focused ? ink("nav", st) : st.selected ? c.text : c.muted,
                    fontSize: t.typeMeta,
                    fontWeight: st.selected ? "700" : "500",
                  }}
                >
                  {item.name}
                </Text>
              )}
            </Focusable>
          )}
        />
        <FlatList
          style={{ flex: 1.15 }}
          data={list}
          keyExtractor={(ch) => ch.id}
          onEndReached={more}
          onEndReachedThreshold={0.5}
          contentContainerStyle={{ gap: t.typeMeta / 3, paddingVertical: t.focusWidth * 2 }}
          ListEmptyComponent={
            busy ? <Loading /> : <Meta style={{ padding: t.safeX }}>No channels here.</Meta>
          }
          renderItem={({ item, index }) => (
            <ChannelRow
              channel={item}
              selected={!isTV && current?.id === item.id}
              preferred={index === 0}
              onFocus={() => setCurrent(item)}
              onPress={() => (isTV ? watch(item) : setCurrent(item))}
            />
          )}
        />
        <View style={{ flex: 1 }}>
          {current ? <Schedule channel={current} onWatch={() => watch(current)} /> : null}
        </View>
      </View>
    </View>
  );
}

function ChannelRow({
  channel,
  selected,
  preferred,
  onFocus,
  onPress,
}: {
  channel: Channel;
  selected: boolean;
  preferred: boolean;
  onFocus: () => void;
  onPress: () => void;
}) {
  const now = channel.now;
  return (
    <Focusable
      variant="row"
      selected={selected}
      preferred={preferred}
      onFocus={onFocus}
      onPress={onPress}
      label={`${channel.number ? `${channel.number}. ` : ""}${channel.name}${now ? `, now ${now.title}` : ""}`}
      style={[
        {
          minHeight: t.listRow,
          paddingHorizontal: t.typeMeta * 0.6,
          paddingVertical: t.typeMeta * 0.4,
          flexDirection: "row",
          alignItems: "center",
          gap: t.typeMeta * 0.7,
        },
        selected && { borderColor: c.line },
      ]}
    >
      {() => (
        <>
          <LogoTile uri={channel.logo_url} fallback={channel.name.slice(0, 3)} />
          <View style={{ flex: 1, gap: 2 }}>
            <Text
              numberOfLines={1}
              style={{ color: c.text, fontSize: t.typeBody, fontWeight: "700" }}
            >
              {channel.number ? `${channel.number}. ` : ""}
              {channel.name}
            </Text>
            <Meta>{now?.title ?? "No programme information available"}</Meta>
            {now ? (
              <View style={{ flexDirection: "row", alignItems: "center", gap: t.typeMeta / 2 }}>
                <Meta>{clock(now.starts_at)}</Meta>
                <Progress value={progressOf(now)} style={{ flex: 1 }} />
                <Meta>{clock(now.ends_at)}</Meta>
              </View>
            ) : null}
          </View>
        </>
      )}
    </Focusable>
  );
}

/** The focused channel's programmes: now (LIVE, progress, description), then what follows. */
function Schedule({ channel, onWatch }: { channel: Channel; onWatch: () => void }) {
  const [items, setItems] = useState<Programme[] | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    setItems(null);
    if (!channel.epg_channel_id) {
      setItems([]);
      return;
    }
    let live = true;
    // Focus moves fast down a list: only load once it settles on a channel.
    timer.current = setTimeout(() => {
      schedule(channel.epg_channel_id as string)
        .then((p) => live && setItems(p))
        .catch(() => live && setItems([]));
    }, 250);
    return () => {
      live = false;
      if (timer.current) clearTimeout(timer.current);
    };
  }, [channel.id, channel.epg_channel_id]);

  return (
    <View
      style={{
        flex: 1,
        backgroundColor: c.surface,
        borderRadius: t.controlRadius,
        padding: t.typeBody,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          alignItems: "center",
          gap: t.typeMeta * 0.7,
          marginBottom: t.typeMeta,
        }}
      >
        <LogoTile uri={channel.logo_url} fallback={channel.name.slice(0, 3)} />
        <Title size="heading" lines={2} style={{ flex: 1 }}>
          {channel.name}
        </Title>
      </View>
      {!isTV ? (
        <View style={{ marginBottom: t.typeMeta }}>
          <Button
            primary
            label="Watch live"
            onPress={onWatch}
            icon={(color) => <Play size={t.typeBody} color={color} />}
          />
        </View>
      ) : null}
      {!items ? <Loading label="Loading schedule…" /> : null}
      {items && !items.length ? <Meta>No programme information available.</Meta> : null}
      <ScrollView contentContainerStyle={{ gap: t.typeMeta / 2 }}>
        {(items ?? []).map((p) => {
          const live = Date.parse(p.starts_at) <= Date.now();
          return (
            <View
              key={`${p.starts_at}-${p.title}`}
              style={{
                backgroundColor: live ? c.control : "transparent",
                borderRadius: t.controlRadius,
                padding: t.typeMeta * 0.6,
                gap: 4,
              }}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: t.typeMeta / 2 }}>
                <Meta>
                  {clock(p.starts_at)} – {clock(p.ends_at)}
                </Meta>
                {live ? <LivePill /> : null}
              </View>
              <Text
                numberOfLines={2}
                style={{ color: c.text, fontSize: t.typeBody, fontWeight: live ? "700" : "500" }}
              >
                {p.title}
              </Text>
              {live ? <Progress value={progressOf(p)} /> : null}
              {live && p.description ? (
                <Body
                  lines={3}
                  muted
                  style={{ fontSize: t.typeMeta, lineHeight: t.typeMeta * 1.4 }}
                >
                  {p.description}
                </Body>
              ) : null}
            </View>
          );
        })}
      </ScrollView>
    </View>
  );
}
