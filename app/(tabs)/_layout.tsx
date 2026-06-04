import { useJamTheme } from "@/src/theme/JamThemeContext";
import { PASTEL_GRADIENT } from "@/src/components/pastel";
import { Ionicons } from "@expo/vector-icons";
import { LinearGradient } from "expo-linear-gradient";
import { Tabs } from "expo-router";
import React from "react";
import { Platform, StyleSheet, View } from "react-native";

export default function TabsLayout() {
  const { jam } = useJamTheme();

  return (
    <Tabs
      initialRouteName="home"
      screenOptions={({ route }) => ({
        headerShown: false,
        /** Tous les onglets restent montés : pas de rechargement visuel au changement d’onglet. */
        lazy: false,
        /** Créer : caméra live — pas de gel d’écran (évite un flash au tap +). */
        freezeOnBlur: route.name !== "create",
        tabBarShowLabel: true,
        tabBarStyle: {
          backgroundColor: "#000000",
          borderTopWidth: StyleSheet.hairlineWidth,
          borderTopColor: "rgba(255,255,255,0.08)",
          height: Platform.OS === "ios" ? 90 : 64,
          paddingTop: 10,
          paddingBottom: Platform.OS === "ios" ? 26 : 10,
        },
        tabBarActiveTintColor: "#FFFFFF",
        tabBarInactiveTintColor: "rgba(255,255,255,0.38)",
        tabBarLabelStyle: {
          fontWeight: "800",
          fontSize: 9,
          letterSpacing: -0.15,
        },
        tabBarItemStyle: {
          paddingHorizontal: 0,
        },
        tabBarIcon: ({ color, size, focused }) => {
          const name = route.name;

          let icon: keyof typeof Ionicons.glyphMap = "home-outline";

          if (name === "home") icon = focused ? "home" : "home-outline";
          if (name === "messages") icon = focused ? "chatbubble" : "chatbubble-outline";
          if (name === "notifications") icon = focused ? "notifications" : "notifications-outline";
          if (name === "profile") icon = focused ? "person" : "person-outline";

          return <Ionicons name={icon} size={size} color={color} />;
        },
      })}
    >
      <Tabs.Screen name="home" options={{ title: "Accueil" }} />
      <Tabs.Screen name="notifications" options={{ title: "Notifications" }} />
      <Tabs.Screen
        name="create"
        options={{
          title: "Créer",
          tabBarAccessibilityLabel: "Créer",
          tabBarLabel: () => null,
          tabBarIcon: () => (
            <View style={styles.createTabIconSlot}>
              <LinearGradient
                colors={[...PASTEL_GRADIENT]}
                start={jam.gradientStart}
                end={jam.gradientEnd}
                style={styles.createTabGradient}
              >
                <Ionicons name="add" size={30} color="#FFFFFF" />
              </LinearGradient>
            </View>
          ),
        }}
      />
      <Tabs.Screen name="messages" options={{ title: "Messages" }} />
      <Tabs.Screen name="profile" options={{ title: "Profil" }} />
    </Tabs>
  );
}

const styles = StyleSheet.create({
  createTabIconSlot: {
    flex: 1,
    width: "100%",
    alignItems: "center",
    justifyContent: "center",
    paddingTop: 2,
  },
  createTabGradient: {
    width: 46,
    height: 46,
    borderRadius: 23,
    alignItems: "center",
    justifyContent: "center",
  },
});
