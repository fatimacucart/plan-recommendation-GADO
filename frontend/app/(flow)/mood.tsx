import { router } from 'expo-router';
import React from 'react';
import {
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import ChoiceChip from '../../components/ChoiceChip';
import { useFlowState } from '../../hooks/useFlowState';

const MOODS = [
  { id: 'quick',       label: 'Quick Bite',     emoji: '⚡' },
  { id: 'casual',      label: 'Casual',          emoji: '😊' },
  { id: 'date',        label: 'Date Night',      emoji: '❤️' },
  { id: 'family',      label: 'Family',          emoji: '👨‍👩‍👧' },
  { id: 'celebration', label: 'Celebration',     emoji: '🎉' },
  { id: 'tapas',       label: 'Tapas & Drinks',  emoji: '🥂' },
];

export default function MoodScreen() {
  const { setMood } = useFlowState();

  function handleSelect(id: string) {
    setMood(id);
    router.push('/(flow)/price');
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
          <Text style={styles.step}>Step 2 of 3</Text>
          <Text style={styles.title}>What's the vibe?</Text>
          <Text style={styles.subtitle}>Choose the mood that fits tonight</Text>
        </View>

        {/* Chips */}
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.chipsContainer}>
            {MOODS.map((item, index) => {
              const isLeft = index % 2 === 0;
              const isRight = index % 2 === 1;
              return (
                <View
                  key={item.id}
                  style={[
                    styles.chipWrapper,
                    isLeft && styles.chipLeft,
                    isRight && styles.chipRight,
                  ]}
                >
                  <ChoiceChip
                    emoji={item.emoji}
                    label={item.label}
                    selected={false}
                    onPress={() => handleSelect(item.id)}
                    halfWidth
                    index={index}
                  />
                </View>
              );
            })}
          </View>
        </ScrollView>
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
    paddingBottom: 16,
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
  scrollContent: {
    paddingBottom: 16,
  },
  chipsContainer: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 12,
  },
  chipWrapper: {
    width: '50%',
  },
  chipLeft: {
    paddingRight: 6,
  },
  chipRight: {
    paddingLeft: 6,
  },
});
