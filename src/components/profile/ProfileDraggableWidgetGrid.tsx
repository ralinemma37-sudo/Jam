import type { ProfileCardKey } from "@/src/components/profile/profileCardsPrefs";
import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Platform, StyleSheet, View } from "react-native";
import type { SharedValue } from "react-native-reanimated";
import { Gesture, GestureDetector, ScrollView } from "react-native-gesture-handler";
import Animated, {
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

import {
  type WidgetLayoutSpec,
  buildWidgetRows,
  cellWidthFor,
  flatKeysFromRows,
  reorderFlat,
  slotMetrics,
} from "@/src/components/profile/profileWidgetLayout";

type WinLayout = { x: number; y: number; width: number; height: number };

type DragHandlers = {
  onStart: (key: ProfileCardKey, layout: WinLayout) => void;
  onMovePageY: (pageY: number) => void;
  onEnd: () => void;
};

type ScrollViewRef = React.ComponentRef<typeof ScrollView>;

type Props = {
  editMode: boolean;
  order: ProfileCardKey[];
  onOrderChange: (next: ProfileCardKey[]) => void;
  widgetsByKey: Record<ProfileCardKey, WidgetLayoutSpec | undefined>;
  gridGap: number;
  gridContentW: number;
  colW: number;
  orderIndexOf: (key: ProfileCardKey) => number;
  onDragLayerChange: (layer: React.ReactNode | null) => void;
  onDraggingChange?: (dragging: boolean) => void;
  /** Mesure du scroll + offset grille (coordonnées contenu) pour un drop précis */
  scrollViewRef?: React.RefObject<ScrollViewRef | null>;
  scrollYRef?: React.MutableRefObject<number>;
  gridTopInContentRef?: React.MutableRefObject<number>;
  renderCell: (
    w: WidgetLayoutSpec,
    width: number,
    opts: { orderIndex: number; hiddenForDragOverlay: boolean }
  ) => React.ReactNode;
};

function orderedWidgetsFromOrder(
  keys: ProfileCardKey[],
  widgetsByKey: Record<ProfileCardKey, WidgetLayoutSpec | undefined>
): WidgetLayoutSpec[] {
  const out: WidgetLayoutSpec[] = [];
  for (const k of keys) {
    const w = widgetsByKey[k];
    if (w) out.push(w);
  }
  return out;
}

function closestFlatIndex(
  metrics: { y0: number; y1: number }[],
  localY: number,
  flatLen: number
): number {
  if (flatLen <= 0) return 0;
  if (metrics.length === 0) return 0;
  let best = 0;
  let bestDist = Number.POSITIVE_INFINITY;
  for (let i = 0; i < metrics.length; i++) {
    const mid = (metrics[i].y0 + metrics[i].y1) / 2;
    const d = Math.abs(localY - mid);
    if (d < bestDist) {
      bestDist = d;
      best = i;
    }
  }
  return Math.min(best, flatLen - 1);
}

function jsStartDrag(key: ProfileCardKey, layout: WinLayout, h: DragHandlers) {
  h.onStart(key, layout);
}

function jsMoveDrag(pageY: number, h: DragHandlers) {
  h.onMovePageY(pageY);
}

function jsEndDrag(h: DragHandlers) {
  h.onEnd();
}

/** ~0,5° en radians — léger penché type widget iOS */
const GHOST_TILT_RAD = 0.5 * (Math.PI / 180);
/** Glissement du ghost vers la fente cible */
const DROP_SLIDE_MS = 160;
/** Disparition une fois aligné avec la carte réelle (placeholder) */
const DROP_FADE_MS = 80;
/** Lissage du ghost vs le doigt (plus haut = plus souple) */
const GHOST_LAG = 0.72;

function DraggableCell({
  cardKey,
  w,
  width,
  editMode,
  hiddenForDragOverlay,
  gestureEnabled,
  dimOpacity,
  dimScale,
  dragHandlersRef,
  ghostTy,
  children,
}: {
  cardKey: ProfileCardKey;
  w: WidgetLayoutSpec;
  width: number;
  editMode: boolean;
  hiddenForDragOverlay: boolean;
  gestureEnabled: boolean;
  dimOpacity: number;
  dimScale: number;
  dragHandlersRef: React.MutableRefObject<DragHandlers>;
  ghostTy: SharedValue<number>;
  children: React.ReactNode;
}) {
  const wrapRef = useRef<View>(null);
  const keyRef = useRef(cardKey);
  keyRef.current = cardKey;
  const pan = useMemo(
    () =>
      Gesture.Pan()
        .enabled(editMode && gestureEnabled)
        .activateAfterLongPress(280)
        .maxPointers(1)
        .onStart(() => {
          wrapRef.current?.measureInWindow((x, y, ww, wh) => {
            runOnJS(jsStartDrag)(keyRef.current, { x, y, width: ww, height: wh }, dragHandlersRef.current);
          });
        })
        .onUpdate((e) => {
          const ty = e.translationY;
          ghostTy.value = ghostTy.value * (1 - GHOST_LAG) + ty * GHOST_LAG;
          runOnJS(jsMoveDrag)(e.absoluteY, dragHandlersRef.current);
        })
        .onEnd(() => {
          runOnJS(jsEndDrag)(dragHandlersRef.current);
        }),
    [editMode, gestureEnabled, dragHandlersRef, ghostTy]
  );

  return (
    <View
      style={{
        width,
        height: w.height,
        opacity: dimOpacity,
        transform: [{ scale: dimScale }],
      }}
    >
      <GestureDetector gesture={pan}>
        <View
          ref={wrapRef}
          collapsable={false}
          style={[styles.cellInner, hiddenForDragOverlay && styles.cellHidden]}
        >
          {children}
        </View>
      </GestureDetector>
    </View>
  );
}

export function ProfileDraggableWidgetGrid({
  editMode,
  order,
  onOrderChange,
  widgetsByKey,
  gridGap,
  gridContentW,
  colW,
  orderIndexOf,
  onDragLayerChange,
  onDraggingChange,
  scrollViewRef,
  scrollYRef,
  gridTopInContentRef,
  renderCell,
}: Props) {
  const [draggingKey, setDraggingKey] = useState<ProfileCardKey | null>(null);
  const [previewOrder, setPreviewOrder] = useState<ProfileCardKey[] | null>(null);
  const [overlay, setOverlay] = useState<{
    layout: WinLayout;
    w: WidgetLayoutSpec;
    width: number;
  } | null>(null);

  const ghostTy = useSharedValue(0);
  const ghostScale = useSharedValue(1.04);
  const ghostRotZ = useSharedValue(GHOST_TILT_RAD);
  const ghostFade = useSharedValue(1);
  const orderRef = useRef(order);
  const previewOrderRef = useRef<ProfileCardKey[] | null>(null);
  const draggingKeyRef = useRef<ProfileCardKey | null>(null);
  const gridRef = useRef<View>(null);
  const gridWinYRef = useRef(0);
  /** Top fenêtre du ghost au début du drag (overlay.layout.y) */
  const ghostStartWinYRef = useRef(0);
  const lastHoverFlatRef = useRef<number | null>(null);
  const finishLockRef = useRef(false);

  const finalizeDrop = useCallback(() => {
    if (!finishLockRef.current) return;
    finishLockRef.current = false;
    onDraggingChange?.(false);
    draggingKeyRef.current = null;
    setDraggingKey(null);
    setOverlay(null);
    ghostTy.value = 0;
    ghostScale.value = 1.04;
    ghostRotZ.value = GHOST_TILT_RAD;
    ghostFade.value = 1;
    lastHoverFlatRef.current = null;
    const next = previewOrderRef.current;
    previewOrderRef.current = null;
    setPreviewOrder(null);
    if (next) {
      onOrderChange(next);
    }
  }, [onDraggingChange, onOrderChange, ghostTy, ghostScale, ghostRotZ, ghostFade]);

  const dragHandlersRef = useRef<DragHandlers>({
    onStart: () => {},
    onMovePageY: () => {},
    onEnd: () => {},
  });
  const renderCellRef = useRef(renderCell);
  const orderIndexOfRef = useRef(orderIndexOf);
  renderCellRef.current = renderCell;
  orderIndexOfRef.current = orderIndexOf;

  useEffect(() => {
    orderRef.current = order;
  }, [order]);

  useEffect(() => {
    previewOrderRef.current = previewOrder;
  }, [previewOrder]);

  useEffect(() => {
    draggingKeyRef.current = draggingKey;
  }, [draggingKey]);

  const anyDragging = draggingKey !== null;

  const effectiveOrder = previewOrder ?? order;

  const orderedWidgets = useMemo(
    () => orderedWidgetsFromOrder(effectiveOrder, widgetsByKey),
    [effectiveOrder, widgetsByKey]
  );

  const rows = useMemo(() => buildWidgetRows(orderedWidgets), [orderedWidgets]);

  const refreshGridWinY = () => {
    gridRef.current?.measureInWindow((_x, y) => {
      gridWinYRef.current = y;
    });
  };

  dragHandlersRef.current = {
    onStart: (key: ProfileCardKey, layout: WinLayout) => {
      finishLockRef.current = false;
      onDraggingChange?.(true);
      draggingKeyRef.current = key;
      setDraggingKey(key);
      const initialPreview = [...orderRef.current];
      previewOrderRef.current = initialPreview;
      setPreviewOrder(initialPreview);
      ghostTy.value = 0;
      ghostScale.value = 1.04;
      ghostRotZ.value = GHOST_TILT_RAD;
      ghostFade.value = 1;
      const spec = widgetsByKey[key];
      if (!spec) return;
      const ow = orderedWidgetsFromOrder(orderRef.current, widgetsByKey);
      const r = buildWidgetRows(ow);
      let cellW = gridContentW;
      for (const row of r) {
        if (row.some((x) => x.key === key)) {
          cellW = cellWidthFor(row, gridContentW, colW);
          break;
        }
      }
      ghostStartWinYRef.current = layout.y;
      setOverlay({ layout, w: spec, width: cellW });
      lastHoverFlatRef.current = null;
      refreshGridWinY();
    },
    onMovePageY: (pageY: number) => {
      const key = draggingKeyRef.current;
      if (!key) return;

      const applyLocalY = (localY: number) => {
        const base = previewOrderRef.current ?? [...orderRef.current];
        const oww = orderedWidgetsFromOrder(base, widgetsByKey);
        const rr = buildWidgetRows(oww);
        const flat = flatKeysFromRows(rr);
        const m = slotMetrics(rr, gridGap);
        const idx = closestFlatIndex(m, localY, flat.length);
        if (lastHoverFlatRef.current === idx) return;
        lastHoverFlatRef.current = idx;
        const nextOrder = reorderFlat(flat, key, idx);
        previewOrderRef.current = nextOrder;
        setPreviewOrder(nextOrder);
      };

      const sv = scrollViewRef?.current;
      if (sv && scrollYRef && gridTopInContentRef) {
        const node = sv as unknown as { measureInWindow?: (cb: (x: number, y: number) => void) => void };
        node.measureInWindow?.((_x: number, svWinY: number) => {
          const fingerInContent = scrollYRef.current + (pageY - svWinY);
          const localY = fingerInContent - gridTopInContentRef.current;
          applyLocalY(localY);
        });
        return;
      }

      refreshGridWinY();
      applyLocalY(pageY - gridWinYRef.current);
    },
    onEnd: () => {
      if (finishLockRef.current) return;
      finishLockRef.current = true;

      const key = draggingKeyRef.current;
      const preview = previewOrderRef.current;
      const startWinY = ghostStartWinYRef.current;

      const slideThenFadeAndCommit = (targetTy: number) => {
        ghostFade.value = 1;
        ghostTy.value = withTiming(targetTy, { duration: DROP_SLIDE_MS }, () => {
          ghostFade.value = withTiming(0, { duration: DROP_FADE_MS }, () => {
            runOnJS(finalizeDrop)();
          });
        });
        ghostScale.value = withTiming(1, { duration: DROP_SLIDE_MS });
        ghostRotZ.value = withTiming(0, { duration: DROP_SLIDE_MS });
      };

      if (!key || !preview) {
        slideThenFadeAndCommit(0);
        return;
      }

      const oww = orderedWidgetsFromOrder(preview, widgetsByKey);
      const rr = buildWidgetRows(oww);
      const flat = flatKeysFromRows(rr);
      const m = slotMetrics(rr, gridGap);
      const idx = flat.indexOf(key);
      if (idx < 0 || idx >= m.length) {
        slideThenFadeAndCommit(0);
        return;
      }

      const targetY0 = m[idx].y0;
      const gridEl = gridRef.current;
      if (!gridEl) {
        slideThenFadeAndCommit(0);
        return;
      }

      gridEl.measureInWindow((_gx, gridWinY) => {
        const targetTy = gridWinY + targetY0 - startWinY;
        slideThenFadeAndCommit(targetTy);
      });
    },
  };

  const overlayStyle = useAnimatedStyle(() => ({
    opacity: ghostFade.value,
    transform: [
      { translateY: ghostTy.value },
      { rotateZ: `${ghostRotZ.value}rad` },
      { scale: ghostScale.value },
    ],
  }));

  useEffect(() => {
    if (!overlay) {
      onDragLayerChange(null);
      return;
    }
    onDragLayerChange(
      <Animated.View
        pointerEvents="none"
        style={[
          {
            position: "absolute",
            left: overlay.layout.x,
            top: overlay.layout.y,
            width: overlay.width,
            height: overlay.w.height,
            zIndex: 9999,
            borderWidth: StyleSheet.hairlineWidth * 2,
            borderColor: "rgba(255,255,255,0.14)",
            ...(Platform.OS === "ios"
              ? {
                  shadowColor: "#000",
                  shadowOffset: { width: 0, height: 34 },
                  shadowOpacity: 0.4,
                  shadowRadius: 48,
                }
              : { elevation: 24 }),
          },
          overlayStyle,
        ]}
      >
        {renderCellRef.current(overlay.w, overlay.width, {
          orderIndex: orderIndexOfRef.current(overlay.w.key),
          hiddenForDragOverlay: false,
        })}
      </Animated.View>
    );
  }, [overlay, onDragLayerChange, overlayStyle]);

  return (
    <View
      ref={gridRef}
      style={{ gap: gridGap, width: gridContentW, alignSelf: "center" }}
      collapsable={false}
    >
      {rows.map((row, rowIndex) => (
        <View
          key={`row-${rowIndex}`}
          style={{
            flexDirection: "row",
            gap: gridGap,
            width: gridContentW,
            alignSelf: "center",
          }}
        >
          {row.map((w) => {
            const cw = cellWidthFor(row, gridContentW, colW);
            const hidden = anyDragging && draggingKey === w.key;
            const oi = orderIndexOf(w.key);
            const cellGestureActive =
              editMode && (!anyDragging || draggingKey === w.key);
            const dimOpacity = anyDragging ? (hidden ? 0 : 0.9) : 1;
            const dimScale = anyDragging ? (hidden ? 1 : 0.98) : 1;

            return (
              <DraggableCell
                key={w.key}
                cardKey={w.key}
                w={w}
                width={cw}
                editMode={editMode}
                hiddenForDragOverlay={hidden}
                gestureEnabled={cellGestureActive}
                dimOpacity={dimOpacity}
                dimScale={dimScale}
                dragHandlersRef={dragHandlersRef}
                ghostTy={ghostTy}
              >
                {renderCell(w, cw, { orderIndex: oi, hiddenForDragOverlay: hidden })}
              </DraggableCell>
            );
          })}
        </View>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  cellInner: { flex: 1 },
  cellHidden: { opacity: 0 },
});
