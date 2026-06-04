import type { CardFlipDirection } from "@/src/features/jam-cards/components/CardFlip3D";
import { Gesture } from "react-native-gesture-handler";
import type { SharedValue } from "react-native-reanimated";
import { Easing, runOnJS, withTiming } from "react-native-reanimated";

const FLIP_EDGE_EXCLUDE_PX = 32;
/** Relâchement : en dessous → face, au-dessus → dos. */
const FLIP_COMMIT_THRESHOLD = 0.28;
/** Distance de swipe ≈ 55 % de la largeur carte = 180°. */
const FLIP_DRAG_FRACTION = 0.55;

export const FLIP_TIMING = {
  duration: 340,
  easing: Easing.out(Easing.cubic),
};

type FlipGestureOpts = {
  cardWidth: number;
  progress: SharedValue<number>;
  direction: SharedValue<CardFlipDirection>;
  startProgress: SharedValue<number>;
  onSettled: (flipped: boolean) => void;
};

/**
 * Pan unique : suit le doigt depuis la progress actuelle, ouvre ou ferme sans se couper.
 */
export function createCardFlipPanGesture(opts: FlipGestureOpts) {
  const { cardWidth, progress, direction, startProgress, onSettled } = opts;

  return Gesture.Pan()
    .activeOffsetX([-14, 14])
    .failOffsetY([-12, 12])
    .onBegin(() => {
      "worklet";
      startProgress.value = progress.value;
    })
    .onUpdate((e) => {
      "worklet";
      const tx = e.translationX;
      const w = Math.max(cardWidth, 1);
      if (Math.abs(tx) < 2) return;

      const sp = startProgress.value;
      const delta = Math.abs(tx) / (w * FLIP_DRAG_FRACTION);

      if (sp < 0.5) {
        const touchStartX = e.absoluteX - tx;
        if (tx > 0 && touchStartX < FLIP_EDGE_EXCLUDE_PX) return;
        direction.value = tx > 0 ? 1 : -1;
        progress.value = Math.min(1, sp + delta);
      } else {
        progress.value = Math.max(0, sp - delta);
      }
    })
    .onEnd((e) => {
      "worklet";
      const p = progress.value;
      const sp = startProgress.value;
      const flick = Math.abs(e.velocityX) > 420 && Math.abs(e.translationX) > 12;

      let target: number;
      if (sp >= 0.5) {
        target = flick || p <= 1 - FLIP_COMMIT_THRESHOLD ? 0 : 1;
      } else if (flick) {
        const open =
          (e.velocityX > 0 && direction.value === 1) || (e.velocityX < 0 && direction.value === -1);
        target = open ? 1 : 0;
      } else {
        target = p >= FLIP_COMMIT_THRESHOLD ? 1 : 0;
      }

      progress.value = withTiming(target, FLIP_TIMING);
      runOnJS(onSettled)(target === 1);
    });
}

export function simultaneousWithNative<T extends ReturnType<typeof Gesture.Pan>>(gesture: T) {
  return Gesture.Simultaneous(gesture, Gesture.Native());
}
