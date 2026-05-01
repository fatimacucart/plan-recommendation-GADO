import { router } from 'expo-router';
import React from 'react';
import {
  SafeAreaView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Animated, { FadeInUp } from 'react-native-reanimated';
import { useFlowState } from '../../hooks/useFlowState';

const PRICE_LEVELS: Array<{
  value: 1 | 2 | 3;
  label: string;
  description: string;
}> = [
  { value: 1, label: '€',   description: 'Budget-friendly' },
  { value: 2, label: '€€',  description: 'Mid-range' },
  { value: 3, label: '€€€', description: 'Premium' },
];

export default function PriceScreen() {
  const { setPriceLevel } = useFlowState();

  function handleSelect(value: 1 | 2 | 3) {
    setPriceLevel(value);
    router.push('/(flow)/results-map');
  }

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>
        {/* Nav bar */}
        <View style={styles.navBar}>
          <TouchableOpacity
            onPress={() => router.back()}
            style={styles.backButton}
            accessibilityRole="button"
            accessibilityLabel="Go back"
          >
            <Text style={styles.backText}>‹ Back</Text>
          </TouchableOpacity>
        </View>

        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.step}>Step 3 of 3</Text>
          <Text style={styles.title}>What's your budget?</Text>
          <Text style={styles.subtitle}>We'll match you to the right price range</Text>
        </View>

        {/* Segmented selector */}
        <Animated.View entering={FadeInUp.duration(400).delay(100).springify().damping(16)} style={styles.segmentWrapper}>
          <View style={styles.segment}>
            {PRICE_LEVELS.map((pl, index) => {
              const isFirst = index === 0;
              const isLast = index === PRICE_LEVELS.length - 1;
              return (
                <TouchableOpacity
                  key={pl.value}
                  onPress={() => handleSelect(pl.value)}
                  style={[
                    styles.segmentItem,
                    isFirst && styles.segmentItemFirst,
                    isLast && styles.segmentItemLast,
                    !isLast && styles.segmentItemBorder,
                  ]}
                  activeOpacity={0.7}
                  accessibilityRole="button"
                  accessibilityLabel={`${pl.label} — ${pl.description}`}
                >
                  <Text style={styles.segmentLabel}>
                    {pl.label}
                  </Text>
                  <Text style={styles.segmentDesc}>
                    {pl.description}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </View>
        </Animated.View>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#F7F8FA',
  },
  container: {
    flex: 1,
    maxWidth: 560,
    width: '100%',
    alignSelf: 'center',
  },
  navBar: {
    paddingHorizontal: 16,
    paddingTop: 8,
    paddingBottom: 4,
  },
  backButton: {
    paddingVertical: 8,
    paddingHorizontal: 4,
  },
  backText: {
    fontSize: 17,
    color: '#FF6B35',
    fontWeight: '600',
  },
  header: {
    paddingHorizontal: 24,
    paddingTop: 8,
    paddingBottom: 32,
  },
  step: {
    fontSize: 12,
    fontWeight: '600',
    color: '#FF6B35',
    letterSpacing: 1,
    textTransform: 'uppercase',
    marginBottom: 6,
  },
  title: {
    fontSize: 28,
    fontWeight: '800',
    color: '#1C1C1E',
    marginBottom: 6,
  },
  subtitle: {
    fontSize: 15,
    color: '#636366',
    lineHeight: 22,
  },
  segmentWrapper: {
    paddingHorizontal: 24,
  },
  segment: {
    flexDirection: 'row',
    borderRadius: 16,
    overflow: 'hidden',
    borderWidth: 2,
    borderColor: '#E5E5EA',
    backgroundColor: '#FFFFFF',
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.06,
    shadowRadius: 8,
    elevation: 2,
  },
  segmentItem: {
    flex: 1,
    paddingVertical: 28,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: '#FFFFFF',
  },
  segmentItemFirst: {
    borderTopLeftRadius: 14,
    borderBottomLeftRadius: 14,
  },
  segmentItemLast: {
    borderTopRightRadius: 14,
    borderBottomRightRadius: 14,
  },
  segmentItemBorder: {
    borderRightWidth: 1,
    borderRightColor: '#E5E5EA',
  },
  segmentLabel: {
    fontSize: 26,
    fontWeight: '700',
    color: '#8E8E93',
    marginBottom: 6,
  },
  segmentDesc: {
    fontSize: 12,
    color: '#AEAEB2',
    fontWeight: '500',
  },
});
