import { type ReactNode, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Pressable,
  StyleSheet,
  Text,
  View,
  type StyleProp,
  type TextStyle,
  type ViewStyle,
} from "react-native";
import { Image } from "expo-image";
import { fonts, isTV, palette as c, t, tracking } from "./theme";
import { imageSource } from "./session";

export { isTV };

/**
 * One focus language (IPTVnator's focus.css, adapted):
 *  button  — control fill; focused: accent fill + ring
 *  primary — light fill; focused: accent fill + ring
 *  row     — surface fill; focused: control fill + ring (the row keeps its shape)
 *  card    — no fill; focused: ring on the artwork + scale (the card draws its own ring)
 *  nav/chip — selected: accent bar; focused: accent fill
 */
export type Variant = "button" | "primary" | "row" | "card" | "nav" | "chip";
export interface FocusState {
  focused: boolean;
  selected: boolean;
}

export function Focusable({
  variant = "button",
  selected = false,
  onPress,
  onFocus,
  preferred,
  disabled,
  style,
  children,
  label,
}: {
  variant?: Variant;
  selected?: boolean;
  onPress?: () => void;
  onFocus?: () => void;
  preferred?: boolean;
  disabled?: boolean;
  style?: StyleProp<ViewStyle>;
  children: (state: FocusState) => ReactNode;
  label?: string;
}) {
  const [focused, setFocused] = useState(false);
  const state = { focused, selected };
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected, disabled }}
      disabled={disabled}
      onPress={onPress}
      hasTVPreferredFocus={preferred}
      onFocus={() => {
        setFocused(true);
        onFocus?.();
      }}
      onBlur={() => setFocused(false)}
      style={({ pressed }) => [
        base[variant],
        style,
        (focused || pressed) && active[variant],
        disabled && { opacity: 0.4 },
      ]}
    >
      {variant === "nav" && selected && !focused ? <View style={s.navBar} /> : null}
      {variant === "chip" && selected && !focused ? <View style={s.chipBar} /> : null}
      {children(state)}
    </Pressable>
  );
}

/** Text colour for a focusable's label. */
export function ink(variant: Variant, { focused }: FocusState): string {
  if (focused && variant !== "card" && variant !== "row") return c.onAccent;
  if (variant === "primary") return c.bg;
  return c.text;
}

const ring: ViewStyle = { borderColor: c.accent };
const base = StyleSheet.create({
  button: {
    backgroundColor: c.control,
    borderRadius: t.controlRadius,
    borderWidth: t.focusWidth,
    borderColor: "transparent",
    minHeight: t.controlHeight,
    paddingHorizontal: t.typeBody,
    justifyContent: "center",
  },
  primary: {
    backgroundColor: c.text,
    borderRadius: t.controlRadius,
    borderWidth: t.focusWidth,
    borderColor: "transparent",
    minHeight: t.controlHeight,
    paddingHorizontal: t.typeBody,
    justifyContent: "center",
  },
  row: {
    backgroundColor: c.surface,
    borderRadius: t.controlRadius,
    borderWidth: t.focusWidth,
    borderColor: "transparent",
  },
  card: {},
  nav: {
    borderRadius: t.controlRadius,
    borderWidth: t.focusWidth,
    borderColor: "transparent",
    minHeight: t.controlHeight,
    paddingHorizontal: t.typeMeta,
    flexDirection: "row",
    alignItems: "center",
    overflow: "hidden",
  },
  chip: {
    backgroundColor: c.control,
    borderRadius: t.controlRadius,
    borderWidth: t.focusWidth,
    borderColor: "transparent",
    minHeight: Math.round(t.controlHeight * 0.85),
    paddingHorizontal: t.typeMeta,
    justifyContent: "center",
    overflow: "hidden",
  },
});
const active = StyleSheet.create({
  button: { ...ring, backgroundColor: c.accent },
  primary: { ...ring, backgroundColor: c.accent },
  row: { ...ring, backgroundColor: c.control },
  card: { transform: [{ scale: t.focusScale }] },
  nav: { ...ring, backgroundColor: c.accent },
  chip: { ...ring, backgroundColor: c.accent },
});

export function Eyebrow({
  children,
  style,
}: {
  children: ReactNode;
  style?: StyleProp<TextStyle>;
}) {
  return <Text style={[s.eyebrow, style]}>{children}</Text>;
}
export function Title({
  children,
  size = "title",
  lines,
  style,
}: {
  children: ReactNode;
  size?: "display" | "title" | "heading";
  lines?: number;
  style?: StyleProp<TextStyle>;
}) {
  const fontSize =
    size === "display" ? t.typeDisplay : size === "title" ? t.typeTitle : t.typeHeading;
  return (
    <Text
      numberOfLines={lines}
      style={[
        s.title,
        { fontSize, lineHeight: Math.round(fontSize * 1.12) },
        size === "heading" && { fontFamily: fonts.sans, fontWeight: "700" },
        style,
      ]}
    >
      {children}
    </Text>
  );
}
export function Body({
  children,
  lines,
  muted,
  style,
}: {
  children: ReactNode;
  lines?: number;
  muted?: boolean;
  style?: StyleProp<TextStyle>;
}) {
  return (
    <Text numberOfLines={lines} style={[s.body, muted && { color: c.muted }, style]}>
      {children}
    </Text>
  );
}
export function Meta({
  children,
  lines = 1,
  style,
}: {
  children: ReactNode;
  lines?: number;
  style?: StyleProp<TextStyle>;
}) {
  return (
    <Text numberOfLines={lines} style={[s.meta, style]}>
      {children}
    </Text>
  );
}

/** Pill chips for facts (year, rating, 4K, category). */
export function Chips({ items }: { items: (string | null | undefined | false)[] }) {
  const list = items.filter((x): x is string => !!x);
  if (!list.length) return null;
  return (
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: t.typeMeta / 2 }}>
      {list.map((x) => (
        <Text key={x} style={s.chip}>
          {x}
        </Text>
      ))}
    </View>
  );
}

/** Photo credit, shown on any wallpaper (its licence requires it). */
export function Credit({
  credit,
  license,
  style,
}: {
  credit: string;
  license: string | null;
  style?: StyleProp<ViewStyle>;
}) {
  return (
    <View
      style={[
        {
          position: "absolute",
          right: 8,
          bottom: 6,
          maxWidth: "80%",
          flexDirection: "row",
          backgroundColor: "rgba(11,18,32,0.6)",
          borderRadius: 4,
          paddingHorizontal: 6,
          paddingVertical: 2,
        },
        style,
      ]}
    >
      {/* When space is short the photographer's name shortens; the licence never does. */}
      <Text numberOfLines={1} style={[credits, { flexShrink: 1 }]}>
        Photo: {credit}
      </Text>
      {license ? (
        <Text numberOfLines={1} style={[credits, { flexShrink: 0 }]}>
          {"\u00a0· "}
          {license}
        </Text>
      ) : null}
    </View>
  );
}

const credits = { color: c.muted, fontSize: isTV ? Math.round(t.typeEyebrow * 0.8) : 11 };

export function LivePill() {
  return <Text style={s.live}>LIVE</Text>;
}

/** Accent progress: the only other place the accent appears. */
export function Progress({ value, style }: { value: number; style?: StyleProp<ViewStyle> }) {
  const pct = Math.max(0, Math.min(1, value));
  return (
    <View style={[s.track, style]}>
      <View style={[s.fill, { width: `${pct * 100}%` }]} />
    </View>
  );
}

export function Button({
  label,
  onPress,
  preferred,
  primary,
  icon,
}: {
  label: string;
  onPress: () => void;
  preferred?: boolean;
  primary?: boolean;
  icon?: (color: string) => ReactNode;
}) {
  const variant: Variant = primary ? "primary" : "button";
  return (
    <Focusable
      variant={variant}
      onPress={onPress}
      preferred={preferred}
      label={label}
      style={{ alignSelf: "flex-start" }}
    >
      {(st) => (
        <View style={{ flexDirection: "row", alignItems: "center", gap: t.typeMeta / 2 }}>
          {icon?.(ink(variant, st))}
          <Text style={[s.buttonText, { color: ink(variant, st) }]}>{label}</Text>
        </View>
      )}
    </Focusable>
  );
}

/** A headed horizontal row ("rail") of cards. */
export function Rail<T>({
  title,
  count,
  data,
  keyOf,
  render,
}: {
  title: string;
  count?: number;
  data: T[];
  keyOf: (item: T) => string;
  render: (item: T, index: number) => ReactNode;
}) {
  if (!data.length) return null;
  return (
    <View style={{ marginBottom: t.rowGap }}>
      <View
        style={{
          flexDirection: "row",
          alignItems: "baseline",
          gap: t.typeMeta / 2,
          marginBottom: t.cardGap / 2,
          paddingHorizontal: t.safeX,
        }}
      >
        <Title size="heading">{title}</Title>
        {count ? <Meta>{count}</Meta> : null}
      </View>
      <FlatList
        horizontal
        data={data}
        keyExtractor={keyOf}
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: t.safeX,
          paddingVertical: t.focusWidth * 3,
          gap: t.cardGap,
        }}
        renderItem={({ item, index }) => <View>{render(item, index)}</View>}
      />
    </View>
  );
}

/** Poster card: ring on the artwork and scale on focus, title and meta beneath. */
export function PosterCard({
  uri,
  title,
  meta,
  badge,
  progress,
  onPress,
  onFocus,
  preferred,
  width = t.poster,
}: {
  uri: string | null;
  title: string;
  meta?: string | null;
  badge?: string | null;
  progress?: number;
  onPress: () => void;
  onFocus?: () => void;
  preferred?: boolean;
  width?: number;
}) {
  return (
    <Focusable
      variant="card"
      onPress={onPress}
      onFocus={onFocus}
      preferred={preferred}
      label={title}
      style={{ width }}
    >
      {({ focused }) => (
        <>
          <View
            style={[
              s.art,
              { width, height: Math.round(width * 1.5) },
              focused && { borderColor: c.accent },
            ]}
          >
            {uri ? (
              <Image
                source={imageSource(uri)}
                style={StyleSheet.absoluteFill}
                contentFit="cover"
                transition={150}
              />
            ) : (
              <Text style={[s.meta, { textAlign: "center", padding: 8 }]} numberOfLines={4}>
                {title}
              </Text>
            )}
            {badge ? <Text style={s.badge}>{badge}</Text> : null}
            {progress != null ? (
              <Progress
                value={progress}
                style={{ position: "absolute", left: 8, right: 8, bottom: 8 }}
              />
            ) : null}
          </View>
          <Text numberOfLines={1} style={[s.cardTitle, { width }]}>
            {title}
          </Text>
          {meta ? (
            <Text numberOfLines={1} style={[s.meta, { width }]}>
              {meta}
            </Text>
          ) : null}
        </>
      )}
    </Focusable>
  );
}

/** Channel logo in a rounded tile (provider logos are all shapes and colours). */
export function LogoTile({
  uri,
  fallback,
  size = t.logoTile,
}: {
  uri: string | null;
  fallback: string;
  size?: number;
}) {
  return (
    <View style={[s.logo, { width: size, height: Math.round(size * 0.62) }]}>
      {uri ? (
        <Image
          source={imageSource(uri)}
          style={{ width: "82%", height: "82%" }}
          contentFit="contain"
        />
      ) : (
        <Text style={[s.meta, { fontWeight: "800" }]} numberOfLines={1}>
          {fallback}
        </Text>
      )}
    </View>
  );
}

export function Loading({ label = "Loading…" }: { label?: string }) {
  return (
    <View style={s.center}>
      <ActivityIndicator color={c.accent} size="large" />
      <Meta style={{ marginTop: 12 }}>{label}</Meta>
    </View>
  );
}

export function Problem({ message, onRetry }: { message: string; onRetry?: () => void }) {
  return (
    <View style={s.center}>
      <Body style={{ textAlign: "center", maxWidth: 900, marginBottom: t.cardGap }}>{message}</Body>
      {onRetry ? <Button label="Try again" onPress={onRetry} preferred primary /> : null}
    </View>
  );
}

export const clock = (iso: string) =>
  new Date(iso).toLocaleTimeString([], { hour: "numeric", minute: "2-digit" });
/** "1h 20m left" */
export function remaining(position: number, duration: number) {
  const m = Math.max(0, Math.round((duration - position) / 60));
  return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m left` : `${m}m left`;
}

export const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: c.bg },
  center: { flex: 1, alignItems: "center", justifyContent: "center", padding: t.safeX },
  eyebrow: {
    color: c.brand,
    fontSize: t.typeEyebrow,
    fontWeight: "700",
    letterSpacing: tracking.eyebrow,
    textTransform: "uppercase",
  },
  title: { color: c.text, fontFamily: fonts.serif, fontWeight: "600" },
  body: { color: c.text, fontSize: t.typeBody, lineHeight: Math.round(t.typeBody * 1.45) },
  meta: { color: c.muted, fontSize: t.typeMeta },
  cardTitle: { color: c.text, fontSize: t.typeMeta, fontWeight: "600", marginTop: t.typeMeta / 2 },
  chip: {
    color: c.text,
    fontSize: t.typeMeta,
    backgroundColor: c.control,
    borderRadius: 999,
    overflow: "hidden",
    paddingHorizontal: t.typeMeta * 0.7,
    paddingVertical: t.typeMeta * 0.25,
  },
  live: {
    flexShrink: 0,
    color: c.live,
    fontSize: t.typeEyebrow,
    fontWeight: "800",
    letterSpacing: 1,
    borderWidth: 2,
    borderColor: c.live,
    borderRadius: 999,
    overflow: "hidden",
    paddingHorizontal: t.typeEyebrow * 0.6,
    paddingVertical: 2,
  },
  track: { height: isTV ? 6 : 4, borderRadius: 3, backgroundColor: c.line, overflow: "hidden" },
  fill: { height: "100%", backgroundColor: c.accent },
  buttonText: { fontSize: t.typeBody, fontWeight: "700" },
  art: {
    borderRadius: t.controlRadius,
    overflow: "hidden",
    backgroundColor: c.surface,
    borderWidth: t.focusWidth,
    borderColor: "transparent",
    alignItems: "center",
    justifyContent: "center",
  },
  badge: {
    position: "absolute",
    left: 8,
    top: 8,
    color: c.text,
    backgroundColor: "rgba(11,18,32,0.85)",
    fontSize: t.typeEyebrow * 0.8,
    fontWeight: "800",
    letterSpacing: 1,
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 4,
    overflow: "hidden",
  },
  logo: {
    borderRadius: t.controlRadius,
    backgroundColor: c.control,
    alignItems: "center",
    justifyContent: "center",
    overflow: "hidden",
  },
  navBar: {
    position: "absolute",
    left: 0,
    top: 0,
    bottom: 0,
    width: t.selectedBar,
    backgroundColor: c.accent,
  },
  chipBar: {
    position: "absolute",
    left: 0,
    right: 0,
    bottom: 0,
    height: t.selectedBar,
    backgroundColor: c.accent,
  },
});
