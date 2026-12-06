import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useState } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useReducedMotion,
  useSharedValue,
  withDelay,
  withSequence,
  withTiming,
} from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';
import { scheduleOnRN } from 'react-native-worklets';

import { Brand, FontFamily } from '@/constants/theme';

// App-start intro (prototype): the brand mark's two parts - the ship's wheel
// and the euro - sail in from opposite sides, lock together, and then the
// assembled mark slides left to reveal the "Menoluotsi" wordmark before the
// overlay fades away. Geometry is the same as assets/brand/menoluotsi-mark.svg,
// split into two layers so each part can move on its own.

// The mark is drawn at ASSEMBLE_SIZE while the parts meet, then shrinks to
// MARK_SIZE as it makes room for the wordmark.
const MARK_SIZE = 84;
const ASSEMBLE_SIZE = 120;
const ASSEMBLE_SCALE = ASSEMBLE_SIZE / MARK_SIZE;
const GAP = 14;

// Timeline, in milliseconds.
const ASSEMBLE = 750;
const EURO_DELAY = 120;
const LOCK_AT = ASSEMBLE + EURO_DELAY;
const REVEAL_AT = LOCK_AT + 220;
const REVEAL = 620;
const FADE_AT = REVEAL_AT + REVEAL + 650;
const FADE = 380;

const sail = Easing.out(Easing.cubic);
const glide = Easing.inOut(Easing.cubic);

function WheelLayer() {
  return (
    <Svg viewBox="0 0 64 64" width="100%" height="100%">
      <Path
        d="M53.5 32H60.5M47.2 47.2L52.2 52.2M32 53.5V60.5M16.8 47.2L11.8 52.2M10.5 32H3.5M16.8 16.8L11.8 11.8M32 10.5V3.5M47.2 16.8L52.2 11.8"
        stroke={Brand.markLight}
        strokeWidth={4.5}
        strokeLinecap="round"
        fill="none"
      />
      <Circle cx={32} cy={32} r={19} stroke={Brand.markLight} strokeWidth={5} fill="none" />
    </Svg>
  );
}

function EuroLayer() {
  return (
    <Svg viewBox="0 0 64 64" width="100%" height="100%">
      <Path
        d="M40.57 23.57A11 11 0 1 0 40.57 40.43"
        stroke={Brand.markLight}
        strokeWidth={4.5}
        strokeLinecap="round"
        fill="none"
      />
      <Path
        d="M19 29H33M19 35H33"
        stroke={Brand.markLight}
        strokeWidth={3.5}
        strokeLinecap="round"
        fill="none"
      />
    </Svg>
  );
}

export function BrandIntro() {
  const [visible, setVisible] = useState(true);
  const { width } = useWindowDimensions();
  const reduceMotion = useReducedMotion();

  // Distance from the screen edge to the centre, plus a margin so both parts
  // start fully off-screen.
  const offscreen = width / 2 + ASSEMBLE_SIZE;

  const wheel = useSharedValue(0); // 0 = off-screen left, 1 = in place
  const euro = useSharedValue(0); // 0 = off-screen right, 1 = in place
  const lock = useSharedValue(1); // scale pulse when the parts meet
  const reveal = useSharedValue(0); // 0 = mark centred, 1 = lockup with wordmark
  const fade = useSharedValue(1);
  const wordWidth = useSharedValue(0);

  useEffect(() => {
    // The native splash shows the finished mark on spruce; hand off to this
    // overlay (same background) as soon as it is mounted.
    SplashScreen.hideAsync().catch(() => {});

    const done = (finished?: boolean) => {
      'worklet';
      if (finished) scheduleOnRN(setVisible, false);
    };

    if (reduceMotion) {
      // No travel: show the finished lockup and fade it out.
      wheel.value = 1;
      euro.value = 1;
      reveal.value = 1;
      fade.value = withDelay(900, withTiming(0, { duration: FADE }, done));
      return;
    }

    wheel.value = withTiming(1, { duration: ASSEMBLE, easing: sail });
    euro.value = withDelay(EURO_DELAY, withTiming(1, { duration: ASSEMBLE, easing: sail }));
    lock.value = withDelay(
      LOCK_AT,
      withSequence(
        withTiming(1.07, { duration: 110, easing: Easing.out(Easing.quad) }),
        withTiming(1, { duration: 200, easing: Easing.inOut(Easing.quad) }),
      ),
    );
    reveal.value = withDelay(REVEAL_AT, withTiming(1, { duration: REVEAL, easing: glide }));
    fade.value = withDelay(FADE_AT, withTiming(0, { duration: FADE }, done));
  }, [reduceMotion, wheel, euro, lock, reveal, fade]);

  // The row is laid out in its final lockup position; while the mark is
  // still alone it is pushed right by half the wordmark's width so it sits in
  // the middle of the screen.
  const markStyle = useAnimatedStyle(() => {
    const shift = ((wordWidth.value + GAP) / 2) * (1 - reveal.value);
    const scale = (ASSEMBLE_SCALE + (1 - ASSEMBLE_SCALE) * reveal.value) * lock.value;
    return { transform: [{ translateX: shift }, { scale }] };
  });

  const wheelStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, wheel.value * 3),
    transform: [
      { translateX: -offscreen * (1 - wheel.value) },
      { rotate: `${-240 * (1 - wheel.value)}deg` },
    ],
  }));

  const euroStyle = useAnimatedStyle(() => ({
    opacity: Math.min(1, euro.value * 3),
    transform: [{ translateX: offscreen * (1 - euro.value) }],
  }));

  // The wordmark slides out from behind the mark inside a clipping box, so
  // it never shows to the left of where the mark's edge will end up.
  const wordStyle = useAnimatedStyle(() => ({
    opacity: wordWidth.value === 0 ? 0 : 1,
    transform: [{ translateX: -(wordWidth.value + GAP) * (1 - reveal.value) }],
  }));

  const overlayStyle = useAnimatedStyle(() => ({ opacity: fade.value }));

  if (!visible) return null;

  return (
    <Animated.View
      style={[styles.overlay, overlayStyle]}
      accessible
      accessibilityRole="image"
      accessibilityLabel="Menoluotsi">
      <View style={styles.row}>
        <View style={styles.wordClip}>
          <Animated.View style={wordStyle}>
            <Text
              style={styles.word}
              onLayout={(event) => {
                wordWidth.value = event.nativeEvent.layout.width;
              }}>
              Menoluotsi
            </Text>
          </Animated.View>
        </View>
        <Animated.View style={[styles.mark, markStyle]}>
          <Animated.View style={[StyleSheet.absoluteFill, wheelStyle]}>
            <WheelLayer />
          </Animated.View>
          <Animated.View style={[StyleSheet.absoluteFill, euroStyle]}>
            <EuroLayer />
          </Animated.View>
        </Animated.View>
      </View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  overlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: Brand.spruce,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1000,
  },
  // row-reverse so the mark is painted after (on top of) the wordmark while
  // it still reads mark-then-word from left to right.
  row: {
    flexDirection: 'row-reverse',
    alignItems: 'center',
    gap: GAP,
  },
  mark: {
    width: MARK_SIZE,
    height: MARK_SIZE,
  },
  wordClip: {
    overflow: 'hidden',
  },
  word: {
    fontFamily: FontFamily.semibold,
    fontSize: 40,
    lineHeight: 48,
    letterSpacing: -0.4,
    color: Brand.markLight,
  },
});
