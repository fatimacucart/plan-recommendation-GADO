import React, { useEffect } from 'react';
import { StyleSheet, Text, TouchableOpacity } from 'react-native';
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
} from 'react-native-reanimated';

interface Props {
  emoji: string;
  label: string;
  selected: boolean;
  onPress: () => void;
  index?: number;
}

/**
 * Full-width 1/3 grid cell used on the Category screen.
 * Width is 33.33% of the parent (set via wrapper style).
 * Aspect ratio 1:1 keeps cards square.
 */
export default function ChoiceCard({ emoji, label, selected, onPress, index = 0 }: Props) {
  const scale = useSharedValue(0.85);
  const opacity = useSharedValue(0);

  useEffect(() => {
    const delay = index * 80;
    opacity.value = withDelay(delay, withTiming(1, { duration: 500 }));
    scale.value = withDelay(delay, withSpring(1, { damping: 20, stiffness: 80 }));
  }, []);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ scale: scale.value }],
  }));

  return (
    <TouchableOpacity
      style={styles.wrapper}
      onPress={onPress}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected }}
    >
      <Animated.View style={[styles.card, selected && styles.cardSelected, animStyle]}>
        <Text style={styles.emoji}>{emoji}</Text>
        <Text style={[styles.label, selected && styles.labelSelected]} numberOfLines={1}>
          {label}
        </Text>
      </Animated.View>
    </TouchableOpacity>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    width: '33.33%',
    padding: 5,
  },
  card: {
    backgroundColor: '#FFFFFF',
    borderRadius: 18,
    padding: 14,
    alignItems: 'center',
    justifyContent: 'center',
    aspectRatio: 0.88,
    borderWidth: 2,
    borderColor: 'transparent',
    // iOS & web shadow
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 3 },
    shadowOpacity: 0.08,
    shadowRadius: 10,
    // Android shadow
    elevation: 3,
  },
  cardSelected: {
    borderColor: '#FF6B35',
    backgroundColor: '#FFF5F0',
    shadowOpacity: 0.12,
    elevation: 4,
  },
  emoji: {
    fontSize: 38,
    marginBottom: 10,
    lineHeight: 44,
  },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: '#1C1C1E',
    textAlign: 'center',
  },
  labelSelected: {
    color: '#FF6B35',
  },
});
