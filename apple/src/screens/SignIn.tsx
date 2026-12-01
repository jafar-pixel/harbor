import { useRef, useState } from "react";
import { Text, TextInput, View, type TextInputInstance } from "react-native";
import { Image } from "expo-image";
import { signIn } from "../session";
import { palette as c, t } from "../theme";
import { Body, Button, Eyebrow, Meta, Title, s } from "../ui";

/**
 * JL account sign-in, the same email and password as the web and desktop apps. On Apple TV each
 * field opens tvOS's keyboard when selected (focus alone never starts typing), and an iPhone
 * nearby offers to type it.
 */
export function SignIn({ onSignedIn }: { onSignedIn: () => void }) {
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | null>(null);
  const passwordRef = useRef<TextInputInstance>(null);

  const submit = async () => {
    if (busy) return;
    if (!email.trim() || !password) {
      setProblem("Enter your email and password.");
      return;
    }
    setBusy(true);
    setProblem(null);
    try {
      await signIn(email, password);
      onSignedIn();
    } catch (e) {
      setProblem(e instanceof Error ? e.message : "Sign-in failed. Try again.");
    } finally {
      setBusy(false);
    }
  };

  const field = {
    backgroundColor: c.control,
    color: c.text,
    fontSize: t.typeBody,
    borderRadius: t.controlRadius,
    paddingHorizontal: t.typeBody,
    height: t.controlHeight,
    minWidth: t.sidebar * 2,
  };
  return (
    <View
      style={[
        s.screen,
        {
          flexDirection: "row",
          alignItems: "center",
          paddingHorizontal: t.safeX * 2,
          gap: t.safeX * 2,
        },
      ]}
    >
      <View style={{ flex: 1, gap: t.typeMeta }}>
        <Image
          source={require("../../assets/brand/jl-wordmark.png")}
          style={{ width: t.sidebar * 1.3, aspectRatio: 600 / 191 }}
          contentFit="contain"
          accessibilityLabel="JL Media Vision"
        />
        <Eyebrow>Sign in</Eyebrow>
        <Title>Your JL account</Title>
        <Body muted>
          Sign in with the email and password you use at watch.jl-stream.com. Your TV playlists come
          with your account, and your family&apos;s shared setup too.
        </Body>
      </View>
      <View
        style={{
          flex: 1,
          backgroundColor: c.surface,
          borderRadius: t.controlRadius,
          padding: t.safeX,
          gap: t.typeMeta,
        }}
      >
        <Meta>Email</Meta>
        <TextInput
          value={email}
          onChangeText={setEmail}
          style={field}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="email-address"
          textContentType="username"
          autoComplete="email"
          returnKeyType="next"
          onSubmitEditing={() => passwordRef.current?.focus()}
          accessibilityLabel="Email"
        />
        <Meta>Password</Meta>
        <TextInput
          ref={passwordRef}
          value={password}
          onChangeText={setPassword}
          style={field}
          secureTextEntry
          textContentType="password"
          autoComplete="password"
          returnKeyType="go"
          onSubmitEditing={() => void submit()}
          accessibilityLabel="Password"
        />
        {problem ? <Text style={{ color: c.live, fontSize: t.typeMeta }}>{problem}</Text> : null}
        <View style={{ flexDirection: "row", marginTop: t.typeMeta / 2 }}>
          <Button primary label={busy ? "Signing in…" : "Sign in"} onPress={() => void submit()} />
        </View>
      </View>
    </View>
  );
}
