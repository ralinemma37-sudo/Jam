
import { COLORS, RADIUS } from "@/src/theme/colors";
import { router } from "expo-router";
import { Pressable, StyleSheet, Text, View } from "react-native";

export default function ModalScreen() {
  return (
    <View style={styles.container}>
      <Text style={styles.title}>Modal</Text>

      <Pressable onPress={() => router.back()} style={styles.btn}>
        <Text style={styles.btnText}>Retour</Text>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.background,
    alignItems: "center",
    justifyContent: "center",
    padding: 24,
  },
  title: {
    fontSize: 26,
    fontWeight: "900",
    color: COLORS.text,
    marginBottom: 20,
  },
  btn: {
    backgroundColor: COLORS.card,
    borderWidth: 1,
    borderColor: COLORS.border,
    paddingVertical: 14,
    paddingHorizontal: 24,
    borderRadius: RADIUS.md,
  },
  btnText: {
    color: COLORS.text,
    fontWeight: "900",
  },
});
