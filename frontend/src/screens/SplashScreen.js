import React, { useEffect, useState } from 'react';
import { View, Text, StyleSheet, Animated, StatusBar } from 'react-native';
import { COLORS } from '../config/theme';

export default function SplashScreen({ onFinish }) {
  const [scale] = useState(() => new Animated.Value(0.75));
  const [opacity] = useState(() => new Animated.Value(0));
  const [pulse] = useState(() => new Animated.Value(1));

  useEffect(() => {
    Animated.parallel([
      Animated.spring(scale, { toValue: 1, tension: 55, friction: 7, useNativeDriver: true }),
      Animated.timing(opacity, { toValue: 1, duration: 550, useNativeDriver: true }),
    ]).start();

    Animated.loop(
      Animated.sequence([
        Animated.timing(pulse, { toValue: 1.12, duration: 750, useNativeDriver: true }),
        Animated.timing(pulse, { toValue: 1, duration: 750, useNativeDriver: true }),
      ])
    ).start();

    const timer = setTimeout(() => {
      onFinish?.();
    }, 1500);
    return () => clearTimeout(timer);
  }, [onFinish, opacity, pulse, scale]);

  return (
    <View style={styles.container}>
      <StatusBar barStyle="light-content" backgroundColor={COLORS.navy} />
      <Animated.View style={[styles.ring, { transform: [{ scale: pulse }], opacity }]}>
        <Animated.View style={[styles.logoBox, { transform: [{ scale }] }]}>
          <Text style={styles.logoText}>SS</Text>
        </Animated.View>
      </Animated.View>

      <Animated.View style={{ alignItems: 'center', opacity }}>
        <Text style={styles.title}>Smart Store PRO</Text>
        <Text style={styles.subtitle}>Quầy ăn tự phục vụ thông minh</Text>
        <View style={styles.badge}>
          <Text style={styles.badgeText}>UNO • USB • RFID</Text>
        </View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flex: 1,
    backgroundColor: COLORS.navy,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
  },
  ring: {
    width: 118,
    height: 118,
    borderRadius: 59,
    backgroundColor: 'rgba(37, 99, 235, 0.24)',
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 22,
  },
  logoBox: {
    width: 84,
    height: 84,
    borderRadius: 28,
    backgroundColor: COLORS.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logoText: {
    color: COLORS.white,
    fontSize: 34,
    fontWeight: '900',
    letterSpacing: 1,
  },
  title: {
    fontSize: 28,
    fontWeight: '800',
    color: COLORS.white,
    letterSpacing: 0.4,
  },
  subtitle: {
    fontSize: 13.5,
    color: '#94A3B8',
    marginTop: 6,
    textAlign: 'center',
  },
  badge: {
    marginTop: 24,
    paddingHorizontal: 14,
    paddingVertical: 6,
    borderRadius: 99,
    backgroundColor: 'rgba(255,255,255,0.08)',
    borderWidth: 1,
    borderColor: 'rgba(255,255,255,0.12)',
  },
  badgeText: {
    color: '#38BDF8',
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1.2,
  },
});
