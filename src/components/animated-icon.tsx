import { Image } from 'expo-image';
import * as SplashScreen from 'expo-splash-screen';
import { useEffect, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import Animated, { Easing, Keyframe } from 'react-native-reanimated';
import { scheduleOnRN } from 'react-native-worklets';

import { ThemedText } from '@/components/themed-text';
import { Colors } from '@/constants/theme';

const LOGO_DURATION = 600;
const SPLASH_FADE_DURATION = 1000;
const INTERSTITIAL_DURATION = 3000;

export function AnimatedSplashOverlay() {
  const [animate, setAnimate] = useState(false);
  const [visible, setVisible] = useState(true);
  const transitionTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    return () => {
      if (transitionTimer.current) clearTimeout(transitionTimer.current);
    };
  }, []);

  if (!visible) return null;

  const splashKeyframe = new Keyframe({
    0: {
      transform: [{ scale: 1 }],
      opacity: 1,
    },
    20: {
      opacity: 1,
    },
    70: {
      opacity: 0,
      easing: Easing.elastic(0.7),
    },
    100: {
      opacity: 0,
      transform: [{ scale: 1 }],
      easing: Easing.elastic(0.7),
    },
  });

  const splashContent = (
    <View style={styles.splashContent}>
      <Image style={styles.splashLoginImage} source={require('@/assets/images/login-image.png')} />
      <ThemedText type="title" style={styles.splashTitle}>
        Welcome to{'\u00A0'}
        <ThemedText type="title" style={styles.splashTitleAccent}>
          SnapIt
        </ThemedText>
      </ThemedText>
    </View>
  );

  return animate ? (
    <Animated.View
      entering={splashKeyframe.duration(SPLASH_FADE_DURATION).withCallback((finished) => {
        'worklet';
        if (finished) {
          scheduleOnRN(setVisible, false);
        }
      })}
      style={styles.splashOverlay}>
      {splashContent}
    </Animated.View>
  ) : (
    <View
      onLayout={() => {
        SplashScreen.hideAsync().finally(() => {
          transitionTimer.current = setTimeout(() => {
            transitionTimer.current = null;
            setAnimate(true);
          }, Math.max(0, INTERSTITIAL_DURATION - SPLASH_FADE_DURATION));
        });
      }}
      style={styles.splashOverlay}>
      {splashContent}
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
        <Image style={styles.loginImage} source={require('@/assets/images/login-image.png')} />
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
    width: 180,
    height: 179,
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
  splashOverlay: {
    ...StyleSheet.absoluteFill,
    backgroundColor: Colors.light.background,
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1000,
  },
});
