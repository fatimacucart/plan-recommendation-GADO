import { router } from 'expo-router';
import React, { useEffect, useRef } from 'react';
import {
  Dimensions,
  Image,
  StyleSheet,
} from 'react-native';
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

const { width } = Dimensions.get('window');
const LOGO_SIZE = Math.min(width * 0.38, 150);

export default function SplashScreen() {
  const logoScale = useSharedValue(0.4);
  const logoOpacity = useSharedValue(0);
  const titleOpacity = useSharedValue(0);
  const titleY = useSharedValue(16);
  const tagOpacity = useSharedValue(0);
  const dot1 = useSharedValue(0.2);
  const dot2 = useSharedValue(0.2);
  const dot3 = useSharedValue(0.2);
  const containerOpacity = useSharedValue(1);

  const navigated = useRef(false);

  useEffect(() => {
    // Phase 1: Logo fades in slowly
    logoOpacity.value = withTiming(1, { duration: 1000, easing: Easing.out(Easing.quad) });
    logoScale.value = withSpring(1, { damping: 20, stiffness: 60, mass: 1.2 });

    // Phase 2: "GADO" text slides up
    titleOpacity.value = withDelay(900, withTiming(1, { duration: 800, easing: Easing.out(Easing.quad) }));
    titleY.value = withDelay(900, withSpring(0, { damping: 20, stiffness: 70 }));

    // Phase 3: Tagline
    tagOpacity.value = withDelay(1600, withTiming(1, { duration: 700 }));

    // Phase 4: Loading dots pulse
    const pulseDot = (delay: number) =>
      withDelay(
        2300 + delay,
        withRepeat(
          withSequence(
            withTiming(1, { duration: 450, easing: Easing.inOut(Easing.ease) }),
            withTiming(0.2, { duration: 450, easing: Easing.inOut(Easing.ease) }),
          ),
          -1,
        ),
      );
    dot1.value = pulseDot(0);
    dot2.value = pulseDot(150);
    dot3.value = pulseDot(300);

    // Phase 5: Fade out and navigate
    const navTimer = setTimeout(() => {
      if (navigated.current) return;
      navigated.current = true;
      containerOpacity.value = withTiming(0, { duration: 500 });
      setTimeout(() => router.replace('/(flow)/category'), 500);
    }, 5800);

    return () => clearTimeout(navTimer);
  }, []);

  const logoStyle = useAnimatedStyle(() => ({
    opacity: logoOpacity.value,
    transform: [{ scale: logoScale.value }],
  }));

  const titleStyle = useAnimatedStyle(() => ({
    opacity: titleOpacity.value,
    transform: [{ translateY: titleY.value }],
  }));

  const tagStyle = useAnimatedStyle(() => ({
    opacity: tagOpacity.value,
  }));

  const makeDotStyle = (sv: Animated.SharedValue<number>) =>
    useAnimatedStyle(() => ({
      opacity: sv.value,
      transform: [{ scale: 0.6 + sv.value * 0.4 }],
    }));

  const dot1Style = makeDotStyle(dot1);
  const dot2Style = makeDotStyle(dot2);
  const dot3Style = makeDotStyle(dot3);

  const containerStyle = useAnimatedStyle(() => ({
    opacity: containerOpacity.value,
  }));

  return (
    <Animated.View style={[styles.container, containerStyle]}>
      <Animated.View style={styles.content}>
        <Animated.View style={[styles.logoWrap, logoStyle]}>
          <Image
            source={require('../assets/gado-logo.jpeg')}
            style={styles.logo}
            resizeMode="cover"
          />
        </Animated.View>

        <Animated.Text style={[styles.title, titleStyle]}>GADO</Animated.Text>

        <Animated.Text style={[styles.tagline, tagStyle]}>
          Find your perfect bite
        </Animated.Text>

        <Animated.View style={[styles.dotsRow, tagStyle]}>
          <Animated.View style={[styles.dot, dot1Style]} />
          <Animated.View style={[styles.dot, dot2Style]} />
          <Animated.View style={[styles.dot, dot3Style]} />
        </Animated.View>
      </Animated.View>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: '#F7F8FA',
  },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoWrap: {
    width: LOGO_SIZE,
    height: LOGO_SIZE,
    borderRadius: 30,
    overflow: 'hidden',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 6 },
    shadowOpacity: 0.12,
    shadowRadius: 20,
    elevation: 8,
  },
  logo: {
    width: '100%',
    height: '100%',
  },
  title: {
    fontSize: 36,
    fontWeight: '900',
    color: '#1C1C1E',
    letterSpacing: 8,
    marginTop: 24,
  },
  tagline: {
    fontSize: 15,
    fontWeight: '400',
    color: '#8E8E93',
    marginTop: 8,
  },
  dotsRow: {
    flexDirection: 'row',
    gap: 10,
    marginTop: 36,
  },
  dot: {
    width: 8,
    height: 8,
    borderRadius: 4,
    backgroundColor: '#FF6B35',
  },
});
