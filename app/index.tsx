import { supabase } from "@/src/lib/supabase";
import { Redirect } from "expo-router";
import { useEffect, useState } from "react";
import { ActivityIndicator, View } from "react-native";

export default function Index() {
  const [to, setTo] = useState<string | null>(null);

  useEffect(() => {
    let alive = true;

    (async () => {
      const { data } = await supabase.auth.getSession();
      if (!alive) return;
      if (!data.session) {
        setTo("/login");
        return;
      }
      /** Toujours les tabs + bottom bar ; le TOD se fait depuis l’onglet Créer. */
      setTo("/(tabs)/home");
    })();

    return () => {
      alive = false;
    };
  }, []);

  if (!to) {
    return (
      <View style={{ flex: 1, alignItems: "center", justifyContent: "center" }}>
        <ActivityIndicator />
      </View>
    );
  }

  return <Redirect href={to as any} />;
}
