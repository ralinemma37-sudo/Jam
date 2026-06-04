import "react-native-gesture-handler";

import { JamThemeProvider, useJamTheme } from "@/src/theme/JamThemeContext";
import { Stack } from "expo-router";
import { StatusBar } from "expo-status-bar";
import React from "react";
import { GestureHandlerRootView } from "react-native-gesture-handler";

function RootLayoutInner() {
  const { colors, mode } = useJamTheme();

  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.background }}>
      <StatusBar style={mode === "dark" ? "light" : "dark"} backgroundColor={colors.background} />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: colors.background },
        }}
      >
        <Stack.Screen name="(tabs)" />
        {/* Swipe bord gauche = retour natif : désactivé sur le flux création (conflit flip carte). */}
        <Stack.Screen
          name="compose-post"
          options={{
            gestureEnabled: false,
            fullScreenGestureEnabled: false,
          }}
        />
        <Stack.Screen
          name="select-track"
          options={{
            gestureEnabled: false,
            fullScreenGestureEnabled: false,
          }}
        />
      </Stack>
    </GestureHandlerRootView>
  );
}

export default function RootLayout() {
  return (
    <JamThemeProvider>
      <RootLayoutInner />
    </JamThemeProvider>
  );
}
