import { useEffect, useRef } from 'react';
import {
  Animated,
  Easing,
  StatusBar,
  StyleSheet,
  Text,
  View,
  useWindowDimensions,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Mark } from './Mark';
import { C } from './theme';

interface AnimatedSplashProps {
  reducedMotion: boolean;
  onFinish: () => void;
}

export function AnimatedSplash({ reducedMotion, onFinish }: AnimatedSplashProps) {
  const { width, height } = useWindowDimensions();
  const glowSize = Math.min(width * 0.8, height * 0.56, 320);
  const approach = useRef(new Animated.Value(0)).current;
  const emblemScale = useRef(new Animated.Value(0.82)).current;
  const titleReveal = useRef(new Animated.Value(0)).current;

  useEffect(() => {
    if (reducedMotion) {
      approach.setValue(1);
      emblemScale.setValue(1);
      titleReveal.setValue(1);
      const handle = setTimeout(onFinish, 450);
      return () => clearTimeout(handle);
    }

    const intro = Animated.sequence([
      Animated.timing(approach, {
        toValue: 1,
        duration: 720,
        easing: Easing.out(Easing.cubic),
        useNativeDriver: true,
      }),
      Animated.sequence([
        Animated.spring(emblemScale, {
          toValue: 1.1,
          speed: 15,
          bounciness: 7,
          useNativeDriver: true,
        }),
        Animated.spring(emblemScale, {
          toValue: 1,
          speed: 18,
          bounciness: 3,
          useNativeDriver: true,
        }),
      ]),
      Animated.delay(100),
      Animated.timing(titleReveal, {
        toValue: 1,
        duration: 380,
        easing: Easing.out(Easing.quad),
        useNativeDriver: true,
      }),
    ]);

    intro.start(({ finished }) => {
      if (finished) onFinish();
    });

    return () => intro.stop();
  }, [approach, emblemScale, onFinish, reducedMotion, titleReveal]);

  const xMotion = approach.interpolate({
    inputRange: [0, 0.72, 1],
    outputRange: [-100, 8, 5],
  });
  const oMotion = approach.interpolate({
    inputRange: [0, 0.72, 1],
    outputRange: [100, -8, -5],
  });
  const xRotation = approach.interpolate({
    inputRange: [0, 1],
    outputRange: ['-22deg', '0deg'],
  });
  const oRotation = approach.interpolate({
    inputRange: [0, 1],
    outputRange: ['22deg', '0deg'],
  });

  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar barStyle="light-content" />
      <View
        pointerEvents="none"
        style={[
          styles.ambientGlow,
          { width: glowSize, height: glowSize, borderRadius: glowSize / 2 },
        ]}
      />
      <Animated.View
        accessible
        accessibilityLabel="XO"
        style={[styles.emblem, { transform: [{ scale: emblemScale }] }]}
      >
        <Animated.View style={{ transform: [{ translateX: xMotion }, { rotate: xRotation }] }}>
          <Mark player="X" size={74} />
        </Animated.View>
        <Animated.View style={{ transform: [{ translateX: oMotion }, { rotate: oRotation }] }}>
          <Mark player="O" size={74} />
        </Animated.View>
      </Animated.View>
      <Animated.View
        style={{
          opacity: titleReveal,
          transform: [{
            translateY: titleReveal.interpolate({
              inputRange: [0, 1],
              outputRange: [12, 0],
            }),
          }],
        }}
      >
        <Text style={styles.title}>
          <Text style={{ color: C.X }}>X</Text>
          <Text style={{ color: C.O }}>O</Text>
          <Text style={styles.titleSuffix}> GAME</Text>
        </Text>
        <Text style={styles.subtitle}>THREE PIECES. ONE LINE.</Text>
      </Animated.View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: {
    flex: 1,
    backgroundColor: C.bg,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  ambientGlow: {
    position: 'absolute',
    backgroundColor: '#142553',
    opacity: 0.5,
  },
  emblem: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 36,
  },
  title: {
    color: C.ink,
    fontSize: 43,
    fontWeight: '900',
    letterSpacing: 3,
    textAlign: 'center',
  },
  titleSuffix: {
    color: C.ink,
    fontSize: 22,
    letterSpacing: 5,
  },
  subtitle: {
    color: C.mute,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 3,
    marginTop: 9,
    textAlign: 'center',
  },
});
