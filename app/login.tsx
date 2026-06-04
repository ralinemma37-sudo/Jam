import {
  JAM_BRAND_GRADIENT,
  JAM_GRADIENT_END,
  JAM_GRADIENT_START,
} from "@/src/components/pastel";
import { supabase } from "@/src/lib/supabase";
import { COLORS, RADIUS } from "@/src/theme/colors";
import MaskedView from "@react-native-masked-view/masked-view";
import { Ionicons } from "@expo/vector-icons";
import { Image } from "expo-image";
import { LinearGradient } from "expo-linear-gradient";
import { router } from "expo-router";
import React, { useMemo, useState } from "react";
import {
  ActivityIndicator,
  Alert,
  Pressable,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView, useSafeAreaInsets } from "react-native-safe-area-context";

const JAM_LOGO = require("@/assets/Logo jam.png");

const VISUAL_LIFT = 58;

/** Fond écran — noir pur */
const BG = "#000000";
const CARD_INNER = "#121218";
/** Fond bouton principal : proche de la carte, moins noir que le fond écran */
const PRIMARY_BTN_BG = "#1A1A22";
const INPUT_BG = "#1A1A22";
const INPUT_BORDER = "rgba(255,255,255,0.12)";
/** Contour discret carte / boutons (remplace le dégradé coloré) */
const RING_BORDER = "rgba(255,255,255,0.16)";
const MUTED = "rgba(244,244,255,0.52)";
const ICON = "rgba(255,255,255,0.9)";

/**
 * Remplissage logo uniquement : un peu plus saturé + stops resserrés au centre
 * pour éviter que tout se lise « rose » (le masque mélangeait trop le milieu du dégradé).
 */
const LOGO_FILL_BLUE = "#0085FF";
const LOGO_FILL_PURPLE = "#7500FF";
const LOGO_FILL_PINK = "#FF2DB8";
const LOGO_FILL_YELLOW = "#FFF056";

/** Logo : gauche → droite, larges plages bleue et jaune, passage rose court. */
const LOGO_GRAD_START = { x: 0, y: 0.5 } as const;
const LOGO_GRAD_END = { x: 1, y: 0.5 } as const;

const LOGO_GRADIENT_COLORS = [
  LOGO_FILL_BLUE,
  LOGO_FILL_BLUE,
  LOGO_FILL_PURPLE,
  LOGO_FILL_PINK,
  LOGO_FILL_YELLOW,
  LOGO_FILL_YELLOW,
] as [string, string, string, string, string, string];

/** Bleu 0–22 %, jaune ~58–100 %, rose/violet concentrés au centre (~22–44 %). */
const LOGO_GRADIENT_LOCATIONS = [0, 0.22, 0.32, 0.44, 0.58, 1] as const;

export default function LoginScreen() {
  const insets = useSafeAreaInsets();

  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);

  const [blockH, setBlockH] = useState(0);

  const translateY = useMemo(() => {
    return -(blockH / 2) - VISUAL_LIFT;
  }, [blockH]);

  async function login() {
    if (!email || password.length < 6) {
      Alert.alert("Erreur", "Email invalide ou mot de passe trop court");
      return;
    }

    setLoading(true);
    const { error } = await supabase.auth.signInWithPassword({
      email: email.trim(),
      password,
    });

    if (error) {
      setLoading(false);
      Alert.alert("Connexion impossible", error.message);
      return;
    }

    const { data: sess } = await supabase.auth.getSession();
    setLoading(false);
    if (!sess.session) {
      Alert.alert("Session", "Connexion instable, réessaie.");
      return;
    }

    router.replace("/(tabs)/home");
  }

  async function signup() {
    if (!email || password.length < 6) {
      Alert.alert("Erreur", "Email invalide ou mot de passe trop court");
      return;
    }

    setLoading(true);
    const { error } = await supabase.auth.signUp({
      email: email.trim(),
      password,
    });
    setLoading(false);

    if (error) {
      Alert.alert("Inscription impossible", error.message);
      return;
    }

    Alert.alert("Compte créé", "Tu peux maintenant te connecter");
  }

  async function forgotPassword() {
    const e = email.trim();
    if (!e) {
      Alert.alert("Email", "Saisis ton email dans le champ ci-dessus, puis réessaie.");
      return;
    }
    setLoading(true);
    const { error } = await supabase.auth.resetPasswordForEmail(e);
    setLoading(false);
    if (error) {
      Alert.alert("Envoi impossible", error.message);
      return;
    }
    Alert.alert("Vérifie ta boîte mail", "Un lien pour réinitialiser ton mot de passe t’a été envoyé.");
  }

  return (
    <SafeAreaView style={styles.safe} edges={["top", "bottom"]}>
      <View style={styles.container}>
        <View
          style={[
            styles.centerBlock,
            {
              top: "50%",
              transform: [{ translateY }],
              paddingTop: insets.top * 0.2,
              paddingBottom: insets.bottom * 0.2,
            },
          ]}
          onLayout={(e) => setBlockH(e.nativeEvent.layout.height)}
        >
          <View style={styles.logoWrap}>
            <MaskedView
              style={styles.logoMask}
              androidRenderingMode="software"
              maskElement={
                <View style={styles.logoMaskElement} collapsable={false}>
                  <Image
                    source={JAM_LOGO}
                    style={styles.logoMaskImage}
                    contentFit="contain"
                  />
                </View>
              }
            >
              <LinearGradient
                colors={LOGO_GRADIENT_COLORS}
                locations={[...LOGO_GRADIENT_LOCATIONS]}
                start={LOGO_GRAD_START}
                end={LOGO_GRAD_END}
                style={styles.logoGradientFill}
              />
            </MaskedView>
          </View>

          <View style={styles.cardOuter}>
            <View style={styles.cardInner}>
              <View style={styles.fieldRow}>
                <Ionicons name="mail-outline" size={20} color={ICON} style={styles.fieldIcon} />
                <TextInput
                  placeholder="Email"
                  placeholderTextColor={MUTED}
                  autoCapitalize="none"
                  keyboardType="email-address"
                  autoCorrect={false}
                  value={email}
                  onChangeText={setEmail}
                  style={styles.input}
                />
              </View>

              <View style={styles.fieldRow}>
                <Ionicons name="lock-closed-outline" size={20} color={ICON} style={styles.fieldIcon} />
                <TextInput
                  placeholder="Mot de passe"
                  placeholderTextColor={MUTED}
                  secureTextEntry={!showPassword}
                  value={password}
                  onChangeText={setPassword}
                  style={styles.input}
                />
                <Pressable
                  onPress={() => setShowPassword((v) => !v)}
                  hitSlop={12}
                  style={styles.eyeBtn}
                  accessibilityLabel={showPassword ? "Masquer le mot de passe" : "Afficher le mot de passe"}
                >
                  <Ionicons
                    name={showPassword ? "eye-off-outline" : "eye-outline"}
                    size={22}
                    color={ICON}
                  />
                </Pressable>
              </View>

              <LinearGradient
                colors={[...JAM_BRAND_GRADIENT]}
                start={JAM_GRADIENT_START}
                end={JAM_GRADIENT_END}
                style={styles.primaryGradientWrap}
              >
                <Pressable
                  onPress={login}
                  disabled={loading}
                  style={({ pressed }) => [
                    styles.primaryBtnInner,
                    loading && { opacity: 0.65 },
                    pressed && !loading ? { opacity: 0.9 } : null,
                  ]}
                >
                  {loading ? (
                    <ActivityIndicator color={JAM_BRAND_GRADIENT[3]} />
                  ) : (
                    <Text style={styles.primaryText}>Se connecter</Text>
                  )}
                </Pressable>
              </LinearGradient>

              <View style={styles.dividerRow}>
                <View style={styles.dividerLine} />
                <Text style={styles.dividerOu}>ou</Text>
                <View style={styles.dividerLine} />
              </View>

              <View style={styles.secondaryRing}>
                <Pressable
                  style={({ pressed }) => [styles.secondaryBtnInner, pressed && { opacity: 0.88 }]}
                  onPress={signup}
                  disabled={loading}
                >
                  <Text style={styles.secondaryText}>Créer un compte</Text>
                </Pressable>
              </View>
            </View>
          </View>

          <Pressable onPress={forgotPassword} disabled={loading} style={styles.forgotWrap}>
            <Text style={styles.forgotText}>Mot de passe oublié ?</Text>
          </Pressable>
        </View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: BG },

  container: {
    flex: 1,
    backgroundColor: BG,
  },

  centerBlock: {
    position: "absolute",
    left: 24,
    right: 24,
    alignItems: "center",
  },

  logoWrap: {
    width: 360,
    height: 190,
    marginBottom: -40,
  },

  logoMask: {
    width: 360,
    height: 190,
  },

  /** Le masque doit avoir une taille explicite (sinon `absoluteFill` dans le masque = 0 px). */
  logoMaskElement: {
    width: 360,
    height: 190,
    backgroundColor: "transparent",
    alignItems: "center",
    justifyContent: "center",
  },

  logoMaskImage: {
    width: 360,
    height: 190,
  },

  logoGradientFill: {
    width: 360,
    height: 190,
  },

  cardOuter: {
    width: "100%",
    maxWidth: 520,
    borderRadius: 22,
    borderWidth: 1,
    borderColor: RING_BORDER,
    overflow: "hidden",
  },

  cardInner: {
    backgroundColor: CARD_INNER,
    borderRadius: 21,
    paddingHorizontal: 18,
    paddingTop: 22,
    paddingBottom: 20,
    gap: 14,
  },

  fieldRow: {
    flexDirection: "row",
    alignItems: "center",
    borderWidth: 1,
    borderColor: INPUT_BORDER,
    borderRadius: RADIUS.lg,
    backgroundColor: INPUT_BG,
    paddingHorizontal: 14,
    minHeight: 52,
  },

  fieldIcon: {
    marginRight: 10,
  },

  input: {
    flex: 1,
    paddingVertical: 14,
    color: COLORS.text,
    fontSize: 16,
    fontWeight: "600",
  },

  eyeBtn: {
    paddingLeft: 8,
    paddingVertical: 4,
  },

  primaryGradientWrap: {
    borderRadius: RADIUS.lg,
    padding: 2,
    marginTop: 4,
  },

  primaryBtnInner: {
    borderRadius: RADIUS.lg - 1,
    backgroundColor: PRIMARY_BTN_BG,
    paddingVertical: 16,
    alignItems: "center",
    justifyContent: "center",
  },

  primaryText: {
    color: "#F0F4FF",
    fontWeight: "800",
    fontSize: 16,
  },

  dividerRow: {
    flexDirection: "row",
    alignItems: "center",
    marginTop: 6,
    marginBottom: 2,
  },

  dividerLine: {
    flex: 1,
    height: StyleSheet.hairlineWidth,
    backgroundColor: "rgba(255,255,255,0.12)",
  },

  dividerOu: {
    marginHorizontal: 14,
    fontSize: 13,
    color: MUTED,
    fontWeight: "500",
    textTransform: "lowercase",
  },

  secondaryRing: {
    borderRadius: RADIUS.lg,
    borderWidth: 1,
    borderColor: RING_BORDER,
    overflow: "hidden",
  },

  secondaryBtnInner: {
    paddingVertical: 16,
    borderRadius: RADIUS.lg - 1,
    alignItems: "center",
    backgroundColor: CARD_INNER,
  },

  secondaryText: {
    color: "#FFFFFF",
    fontWeight: "800",
    fontSize: 16,
  },

  forgotWrap: {
    marginTop: 22,
    paddingVertical: 8,
    alignSelf: "stretch",
    alignItems: "center",
  },

  forgotText: {
    fontSize: 14,
    color: MUTED,
    fontWeight: "400",
    textAlign: "center",
  },
});
