import { router } from 'expo-router';
import React from 'react';
import { SafeAreaView, ScrollView, StyleSheet, Text, View } from 'react-native';
import ChoiceCard from '../../components/ChoiceCard';
import { useFlowState } from '../../hooks/useFlowState';

const CATEGORIES = [
  { id: 'pizza',     label: 'Pizza',     emoji: '🍕' },
  { id: 'hamburger', label: 'Hamburger', emoji: '🍔' },
  { id: 'sushi',     label: 'Sushi',     emoji: '🍱' },
  { id: 'paella',    label: 'Paella',    emoji: '🥘' },
  { id: 'tacos',     label: 'Tacos',     emoji: '🌮' },
  { id: 'healthy',   label: 'Healthy',   emoji: '🥗' },
  { id: 'vegan',     label: 'Vegan',     emoji: '🌱' },
  { id: 'italian',   label: 'Italian',   emoji: '🍝' },
  { id: 'asian',     label: 'Asian',     emoji: '🍜' },
];

export default function CategoryScreen() {
  const { setCategory } = useFlowState();

  function handleSelect(id: string) {
    setCategory(id);
    router.push('/(flow)/mood');
  }

  return (
    <SafeAreaView style={styles.safe}>
      <View style={styles.container}>
        {/* Header */}
        <View style={styles.header}>
          <Text style={styles.step}>Step 1 of 3</Text>
          <Text style={styles.title}>What are you craving?</Text>
          <Text style={styles.subtitle}>Pick a food type to get personalised picks</Text>
        </View>

        {/* Grid */}
        <ScrollView
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.grid}>
            {CATEGORIES.map((cat, i) => (
              <ChoiceCard
                key={cat.id}
                emoji={cat.emoji}
                label={cat.label}
                selected={false}
                onPress={() => handleSelect(cat.id)}
                index={i}
              />
            ))}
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
  header: {
    paddingHorizontal: 24,
    paddingTop: 28,
    paddingBottom: 12,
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
  grid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    paddingHorizontal: 12,
    paddingTop: 8,
  },
});
