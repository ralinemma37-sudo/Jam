import { Ionicons } from "@expo/vector-icons";
import React, { useEffect, useMemo, useRef } from "react";
import {
  Animated,
  Dimensions,
  Modal,
  Pressable,
  StyleSheet,
  Text,
  View,
  type View as RNView,
} from "react-native";

import { JAM } from "@/src/theme/jamTokens";

export type JamMenuAnchor = {
  x: number;
  y: number;
  width: number;
  height: number;
};

export type JamContextMenuItem = {
  id: string;
  label: string;
  icon?: keyof typeof Ionicons.glyphMap;
  destructive?: boolean;
  onPress: () => void;
};

type Props = {
  visible: boolean;
  anchor: JamMenuAnchor | null;
  title?: string;
  items: JamContextMenuItem[];
  onClose: () => void;
};

const MENU_WIDTH = 252;
const SCREEN = Dimensions.get("window");

function computeMenuLayout(anchor: JamMenuAnchor, itemCount: number, hasTitle: boolean) {
  const rowH = 46;
  const titleH = hasTitle ? 34 : 0;
  const pad = 8;
  const estimatedHeight = titleH + itemCount * rowH + pad;

  let top = anchor.y + anchor.height + 6;
  let left = anchor.x + anchor.width - MENU_WIDTH;

  if (left < 12) left = 12;
  if (left + MENU_WIDTH > SCREEN.width - 12) left = SCREEN.width - MENU_WIDTH - 12;

  if (top + estimatedHeight > SCREEN.height - 20) {
    top = Math.max(12, anchor.y - estimatedHeight - 6);
  }

  return { top, left, width: MENU_WIDTH };
}

/** Mesure un bouton (ex. ⋯) pour ancrer le menu Jam. */
export function measureJamMenuAnchor(
  ref: React.RefObject<RNView | null>,
  onMeasured: (anchor: JamMenuAnchor) => void
) {
  ref.current?.measureInWindow((x, y, width, height) => {
    onMeasured({ x, y, width, height });
  });
}

export function JamContextMenu({ visible, anchor, title, items, onClose }: Props) {
  const opacity = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(0.96)).current;

  const layout = useMemo(() => {
    if (!anchor || items.length === 0) return null;
    return computeMenuLayout(anchor, items.length, !!title?.trim());
  }, [anchor, items.length, title]);

  useEffect(() => {
    if (!visible) {
      opacity.setValue(0);
      scale.setValue(0.96);
      return;
    }
    Animated.parallel([
      Animated.timing(opacity, { toValue: 1, duration: 160, useNativeDriver: true }),
      Animated.spring(scale, { toValue: 1, friction: 8, tension: 140, useNativeDriver: true }),
    ]).start();
  }, [visible, opacity, scale]);

  if (!visible || !layout) return null;

  return (
    <Modal visible transparent animationType="none" onRequestClose={onClose}>
      <Pressable style={styles.backdrop} onPress={onClose}>
        <Animated.View
          style={[
            styles.menu,
            {
              top: layout.top,
              left: layout.left,
              width: layout.width,
              opacity,
              transform: [{ scale }],
            },
          ]}
        >
          <Pressable onPress={(e) => e.stopPropagation()}>
            {title?.trim() ? (
              <Text style={styles.menuTitle} numberOfLines={1}>
                {title}
              </Text>
            ) : null}
            {items.map((item, index) => (
              <React.Fragment key={item.id}>
                {item.destructive && index > 0 ? <View style={styles.divider} /> : null}
                <Pressable
                  onPress={() => {
                    onClose();
                    requestAnimationFrame(() => item.onPress());
                  }}
                  style={({ pressed }) => [styles.row, pressed && styles.rowPressed]}
                  accessibilityRole="button"
                  accessibilityLabel={item.label}
                >
                  {item.icon ? (
                    <Ionicons
                      name={item.icon}
                      size={20}
                      color={item.destructive ? "#ff5c7a" : "rgba(255,255,255,0.72)"}
                    />
                  ) : (
                    <View style={styles.iconSpacer} />
                  )}
                  <Text
                    style={[styles.rowLabel, item.destructive && styles.rowLabelDestructive]}
                    numberOfLines={1}
                  >
                    {item.label}
                  </Text>
                </Pressable>
              </React.Fragment>
            ))}
          </Pressable>
        </Animated.View>
      </Pressable>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: "rgba(0,0,0,0.42)",
  },
  menu: {
    position: "absolute",
    borderRadius: 16,
    backgroundColor: JAM.canvas.elevated,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: JAM.border.subtle,
    paddingVertical: 6,
    shadowColor: "#000",
    shadowOpacity: 0.45,
    shadowRadius: 24,
    shadowOffset: { width: 0, height: 12 },
    elevation: 16,
    overflow: "hidden",
  },
  menuTitle: {
    paddingHorizontal: 14,
    paddingTop: 8,
    paddingBottom: 4,
    fontSize: 11,
    fontWeight: "800",
    letterSpacing: 0.9,
    color: JAM.text.tertiary,
    textTransform: "uppercase",
  },
  row: {
    flexDirection: "row",
    alignItems: "center",
    gap: 12,
    paddingHorizontal: 14,
    paddingVertical: 12,
    minHeight: 46,
  },
  rowPressed: {
    backgroundColor: "rgba(255,255,255,0.06)",
  },
  rowLabel: {
    flex: 1,
    color: JAM.text.primary,
    fontSize: 15,
    fontWeight: "700",
  },
  rowLabelDestructive: {
    color: "#ff5c7a",
  },
  iconSpacer: { width: 20 },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: JAM.border.hairline,
    marginHorizontal: 10,
    marginVertical: 4,
  },
});
