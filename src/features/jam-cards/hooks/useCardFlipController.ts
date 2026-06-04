import type { CardFlipDirection } from "@/src/features/jam-cards/components/CardFlip3D";
import {
  createCardFlipPanGesture,
  FLIP_TIMING,
  simultaneousWithNative,
} from "@/src/features/jam-cards/gestures/cardFlipGestures";
import { useCallback, useMemo } from "react";
import { useSharedValue, withTiming, type SharedValue } from "react-native-reanimated";

type Options = {
  setShowBack: (value: boolean) => void;
  cardWidth: number;
};

export function useCardFlipController({ setShowBack, cardWidth }: Options): {
  progress: SharedValue<number>;
  direction: SharedValue<CardFlipDirection>;
  startProgress: SharedValue<number>;
  panFlip: ReturnType<typeof simultaneousWithNative>;
  animateToFlipped: (flipped: boolean) => void;
} {
  const progress = useSharedValue(0);
  const direction = useSharedValue<CardFlipDirection>(-1);
  const startProgress = useSharedValue(0);

  const animateToFlipped = useCallback(
    (flipped: boolean) => {
      progress.value = withTiming(flipped ? 1 : 0, FLIP_TIMING);
    },
    [progress]
  );

  const onSettled = useCallback(
    (flipped: boolean) => {
      setShowBack(flipped);
    },
    [setShowBack]
  );

  const panFlip = useMemo(
    () =>
      simultaneousWithNative(
        createCardFlipPanGesture({
          cardWidth,
          progress,
          direction,
          startProgress,
          onSettled,
        })
      ),
    [cardWidth, progress, direction, startProgress, onSettled]
  );

  return { progress, direction, startProgress, panFlip, animateToFlipped };
}
