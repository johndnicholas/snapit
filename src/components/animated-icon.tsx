import { Image } from 'expo-image';
import * as SplashScreen from 'expo-splash-screen';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, Keyframe } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { ThemedText } from '@/components/themed-text';
import { Colors } from '@/constants/theme';

const LOGO_DURATION = 600;
const SPLASH_HOLD_DURATION = 2000;
const SPLASH_FADE_DURATION = 2000;
const SPLASH_DURATION = SPLASH_HOLD_DURATION + SPLASH_FADE_DURATION;

export function AnimatedSplashOverlay() {
  const [visible, setVisible] = useState(true);

  if (!visible) return null;

  const splashKeyframe = new Keyframe({
    0: {
      opacity: 1,
    },
    50: {
      opacity: 1,
    },
    100: {
      opacity: 0,
      easing: Easing.out(Easing.ease),
    },
  });

  const splashContent = (
    <View style={styles.splashContent}>
      <Image style={styles.splashLoginImage} source={require('@/assets/images/splash-bg-transparent.png')} />
      <ThemedText type="title" style={styles.splashTitle}>
        Welcome to{'\u00A0'}
        <ThemedText type="title" style={styles.splashTitleAccent}>
          SnapIt
        </ThemedText>
      </ThemedText>
    </View>
  );

  return (
    <View
      onLayout={() => {
        void SplashScreen.hideAsync();
      }}
      style={styles.splashOverlay}>
      <Animated.View
        entering={splashKeyframe.duration(SPLASH_DURATION).withCallback((finished) => {
          'worklet';
          if (finished) scheduleOnRN(setVisible, false);
        })}
        style={styles.splashContentLayer}>
        {splashContent}
      </Animated.View>
    </View>
  );
}

const logoKeyframe = new Keyframe({
  0: {
    transform: [{ scale: 1.3 }],
    opacity: 0,
  },
  40: {
    transform: [{ scale: 1.3 }],
    opacity: 0,
    easing: Easing.elastic(0.7),
  },
  100: {
    opacity: 1,
    transform: [{ scale: 1 }],
    easing: Easing.elastic(0.7),
  },
});

export function AnimatedIcon() {
  return (
    <View style={styles.iconContainer}>
      <Animated.View style={styles.imageContainer} entering={logoKeyframe.duration(LOGO_DURATION)}>
        <Image style={styles.loginImage} source={require('@/assets/snapit-bookmark.png')} />
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  imageContainer: {
    justifyContent: 'center',
    alignItems: 'center',
  },
  iconContainer: {
    justifyContent: 'center',
    alignItems: 'center',
    width: 180,
    height: 180,
    zIndex: 100,
  },
  splashContent: {
    alignItems: 'center',
    justifyContent: 'center',
  },
  splashLoginImage: {
    width: 225,
    height: 224,
  },
  splashTitle: {
    marginTop: 24,
    textAlign: 'center',
  },
  splashTitleAccent: {
    color: Colors.light.primary,
  },
  loginImage: {
    width: 180,
    height: 179,
  },
  splashContentLayer: {
    ...StyleSheet.absoluteFill,
    alignItems: 'center',
    justifyContent: 'center',
  },
  splashOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: Colors.light.background,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1000,
  },
});
