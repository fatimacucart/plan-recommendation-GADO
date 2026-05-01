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
  label: string;
  emoji?: string;
  selected: boolean;
  onPress: () => void;
  /** Set to true to fill half the row (2-col grid). Default: auto width. */
  halfWidth?: boolean;
  index?: number;
}

export default function ChoiceChip({
  label,
  emoji,
  selected,
  onPress,
  halfWidth = false,
  index = 0,
}: Props) {
  const scale = useSharedValue(0.88);
  const opacity = useSharedValue(0);

  useEffect(() => {
    const delay = index * 90;
    opacity.value = withDelay(delay, withTiming(1, { duration: 450 }));
    scale.value = withDelay(delay, withSpring(1, { damping: 20, stiffness: 80 }));
  }, []);

  const animStyle = useAnimatedStyle(() => ({
    opacity: opacity.value,
    transform: [{ scale: scale.value }],
  }));

  return (
    <Animated.View style={animStyle}>
      <TouchableOpacity
        style={[
          styles.chip,
          selected && styles.chipSelected,
          halfWidth && styles.halfWidth,
        ]}
        onPress={onPress}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel={label}
        accessibilityState={{ selected }}
      >
        {emoji ? (
          <Text style={styles.emoji}>{emoji}</Text>
        ) : null}
        <Text style={[styles.label, selected && styles.labelSelected]}>
          {label}
        </Text>
      </TouchableOpacity>
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
    borderRadius: 100,
    paddingVertical: 18,
    paddingHorizontal: 22,
    margin: 6,
    borderWidth: 2,
    borderColor: '#E5E5EA',
    // shadow
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 6,
    elevation: 2,
  },
  chipSelected: {
    borderColor: '#FF6B35',
    backgroundColor: '#FFF5F0',
    shadowOpacity: 0.1,
    elevation: 3,
  },
  halfWidth: {
    flex: 1,
    marginHorizontal: 6,
  },
  emoji: {
    fontSize: 22,
    marginRight: 10,
    lineHeight: 28,
  },
  label: {
    fontSize: 16,
    fontWeight: '600',
    color: '#1C1C1E',
  },
  labelSelected: {
    color: '#FF6B35',
  },
});
