/**
 * results-map.tsx — Primary results screen (map + bottom sheet).
 *
 * Layout:
 *   - Full-screen map (react-native-maps on native, Leaflet on web)
 *   - User position always visible (blue dot)
 *   - Floating back button top-left
 *   - Draggable bottom sheet with 3 snap points:
 *       - Collapsed  15 % -> header peek only
 *       - Mid        50 % -> ~2-3 cards visible
 *       - Expanded   92 % -> full list, scrollable
 *
 * Interactions:
 *   - Tap a map pin  -> selects restaurant, scrolls list, snaps sheet to mid
 *   - Tap a card     -> navigates directly to details
 */
import { router, useRootNavigationState } from 'expo-router';
import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Animated,
  Easing,
  SafeAreaView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import Map from '../../components/map/Map';
import BottomSheet from '../../components/sheet/BottomSheet';
import { BottomSheetRef } from '../../components/sheet/types';
import RestaurantCard from '../../components/RestaurantCard';
import PrimaryButton from '../../components/PrimaryButton';
import { useFlowState } from '../../hooks/useFlowState';
import { getVotesBatch, recommendRestaurants, VoteData } from '../../services/api';
import { Restaurant } from '../../types/restaurant';
import { formatPriceLevel } from '../../utils/format';

const CARD_HEIGHT = 140; // Updated for taller cards (quote + tags)

type Status = 'loading' | 'success' | 'error';

// ─── Category-specific emoji loading animation ─────────────────────────────

const CATEGORY_EMOJIS: Record<string, string[]> = {
  pizza:     ['🍕', '🧀', '🫓', '🍅', '🌿', '🔥', '🇮🇹', '🫒'],
  hamburger: ['🍔', '🍟', '🥓', '🧅', '🥬', '🥤', '🌭', '🧈'],
  sushi:     ['🍣', '🍱', '🥢', '🐟', '🍙', '🥡', '🍚', '🫚'],
  paella:    ['🥘', '🦐', '🍋', '🌾', '🫑', '🧄', '🐙', '🇪🇸'],
  tacos:     ['🌮', '🫔', '🌶️', '🥑', '🍋', '🫘', '🧅', '🇲🇽'],
  healthy:   ['🥗', '🥒', '🥕', '🍎', '🥦', '🌽', '🫐', '🥬'],
  vegan:     ['🌱', '🥑', '🥬', '🍆', '🫑', '🥕', '🌿', '🥥'],
  italian:   ['🍝', '🍕', '🫒', '🧀', '🍷', '🇮🇹', '🍅', '🌿'],
  asian:     ['🍜', '🥟', '🍛', '🥢', '🫕', '🍥', '🥡', '🧋'],
};
const DEFAULT_EMOJIS = ['🍽️', '🥂', '🍴', '🔥', '⭐', '🧑‍🍳', '🫕', '🥄'];

// Randomized animation patterns — each emoji gets its own timing + movement
type AnimPattern = {
  delay: number;
  upDuration: number;
  downDuration: number;
  maxScale: number;
  translateY: number;
  translateX: number;
  easing: (value: number) => number;
};

const EASINGS = [
  Easing.out(Easing.back(2)),
  Easing.out(Easing.bounce),
  Easing.out(Easing.elastic(1)),
  Easing.out(Easing.cubic),
  Easing.out(Easing.circle),
];

function randomPattern(i: number, total: number): AnimPattern {
  return {
    delay: Math.floor(Math.random() * total * 100),
    upDuration: 400 + Math.floor(Math.random() * 500),
    downDuration: 300 + Math.floor(Math.random() * 400),
    maxScale: 1.0 + Math.random() * 0.6,
    translateY: -(8 + Math.floor(Math.random() * 20)),
    translateX: -10 + Math.floor(Math.random() * 20),
    easing: EASINGS[Math.floor(Math.random() * EASINGS.length)],
  };
}

function FoodEmojiLoader({ category }: { category: string | null }) {
  const emojis = CATEGORY_EMOJIS[category ?? ''] ?? DEFAULT_EMOJIS;

  const patternsRef = useRef<AnimPattern[]>(
    emojis.map((_, i) => randomPattern(i, emojis.length)),
  );
  const animValues = useRef(emojis.map(() => new Animated.Value(0))).current;

  useEffect(() => {
    const patterns = patternsRef.current;
    const animations = animValues.map((anim, i) => {
      const p = patterns[i];
      return Animated.loop(
        Animated.sequence([
          Animated.delay(p.delay),
          Animated.timing(anim, {
            toValue: 1,
            duration: p.upDuration,
            easing: p.easing,
            useNativeDriver: true,
          }),
          Animated.timing(anim, {
            toValue: 0,
            duration: p.downDuration,
            easing: Easing.in(Easing.ease),
            useNativeDriver: true,
          }),
          Animated.delay(200 + Math.floor(Math.random() * 600)),
        ]),
      );
    });
    Animated.parallel(animations).start();
    return () => animations.forEach((a) => a.stop());
  }, [animValues]);

  return (
    <View style={loadingStyles.emojiRow}>
      {emojis.map((emoji, i) => {
        const p = patternsRef.current[i];
        return (
          <Animated.Text
            key={`${emoji}-${i}`}
            style={[
              loadingStyles.emoji,
              {
                transform: [
                  {
                    scale: animValues[i].interpolate({
                      inputRange: [0, 1],
                      outputRange: [0.5, p.maxScale],
                    }),
                  },
                  {
                    translateY: animValues[i].interpolate({
                      inputRange: [0, 1],
                      outputRange: [0, p.translateY],
                    }),
                  },
                  {
                    translateX: animValues[i].interpolate({
                      inputRange: [0, 1],
                      outputRange: [0, p.translateX],
                    }),
                  },
                  {
                    rotate: animValues[i].interpolate({
                      inputRange: [0, 0.5, 1],
                      outputRange: ['0deg', `${-10 + Math.floor(Math.random() * 20)}deg`, '0deg'],
                    }),
                  },
                ],
                opacity: animValues[i].interpolate({
                  inputRange: [0, 1],
                  outputRange: [0.3, 1],
                }),
              },
            ]}
          >
            {emoji}
          </Animated.Text>
        );
      })}
    </View>
  );
}

const loadingStyles = StyleSheet.create({
  emojiRow: {
    flexDirection: 'row',
    justifyContent: 'center',
    flexWrap: 'wrap',
    gap: 12,
    marginBottom: 20,
    paddingHorizontal: 16,
  },
  emoji: {
    fontSize: 32,
  },
});

// ─── Main screen ────────────────────────────────────────────────────────────

export default function ResultsMapScreen() {
  const { category, mood, priceLevel, setResults } = useFlowState();
  const rootNavigationState = useRootNavigationState();
  const canNavigate = Boolean(rootNavigationState?.key);

  const [status, setStatus] = useState<Status>('loading');
  const [restaurants, setRestaurants] = useState<Restaurant[]>([]);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [errorMsg, setErrorMsg] = useState('');
  const [votesMap, setVotesMap] = useState<Record<string, VoteData>>({});

  const sheetRef = useRef<BottomSheetRef>(null);

  // ── Data fetch ──────────────────────────────────────────────────────────────

  const load = useCallback(async () => {
    if (!category || !mood || !priceLevel) {
      if (canNavigate) {
        router.replace('/(flow)/category');
      }
      return;
    }
    setStatus('loading');
    setErrorMsg('');
    try {
      const { top } = await recommendRestaurants({ category, mood, priceLevel });
      setRestaurants(top);
      setResults(top);
      setStatus('success');
      // Fetch votes in background (non-blocking)
      getVotesBatch(top.map((r) => r.id))
        .then(setVotesMap)
        .catch(() => {});
    } catch (e) {
      setErrorMsg(
        e instanceof Error ? e.message : 'Something went wrong. Please try again.',
      );
      setStatus('error');
    }
  }, [canNavigate, category, mood, priceLevel, setResults]);

  useEffect(() => {
    void load();
  }, [load]);

  // ── Selection ───────────────────────────────────────────────────────────────

  const handlePinSelect = useCallback(
    (id: string) => {
      setSelectedId(id);
      const idx = restaurants.findIndex((r) => r.id === id);
      if (idx >= 0) {
        sheetRef.current?.snapToIndex(1);
        sheetRef.current?.scrollToIndex(idx, CARD_HEIGHT);
      }
    },
    [restaurants],
  );

  const handleCardPress = useCallback(
    (id: string) => {
      setSelectedId(id);
      router.push({ pathname: '/(flow)/details', params: { id } });
    },
    [],
  );

  // ── Labels ──────────────────────────────────────────────────────────────────

  const categoryLabel = category
    ? category.charAt(0).toUpperCase() + category.slice(1)
    : '';
  const moodLabel = mood ? mood.charAt(0).toUpperCase() + mood.slice(1) : '';
  const priceLabel = priceLevel ? formatPriceLevel(priceLevel) : '';

  // ── Sheet header ────────────────────────────────────────────────────────────

  const sheetHeader = (
    <View style={styles.sheetHeader}>
      <Text style={styles.sheetTitle}>Top 5 for you</Text>
      <View style={styles.pills}>
        {categoryLabel ? (
          <View style={styles.pill}>
            <Text style={styles.pillText}>{categoryLabel}</Text>
          </View>
        ) : null}
        {moodLabel ? (
          <View style={styles.pill}>
            <Text style={styles.pillText}>{moodLabel}</Text>
          </View>
        ) : null}
        {priceLabel ? (
          <View style={styles.pill}>
            <Text style={styles.pillText}>{priceLabel}</Text>
          </View>
        ) : null}
      </View>
    </View>
  );

  // ── Sheet content ───────────────────────────────────────────────────────────

  const sheetContent = (() => {
    if (status === 'loading') {
      return (
        <View style={styles.centered}>
          <FoodEmojiLoader category={category} />
          <Text style={styles.loadingText}>Finding the best spots...</Text>
          <Text style={styles.loadingSubText}>
            Analyzing reviews, ratings &amp; your vibe
          </Text>
        </View>
      );
    }

    if (status === 'error') {
      return (
        <View style={styles.centered}>
          <Text style={styles.errorEmoji}>😞</Text>
          <Text style={styles.errorTitle}>Something went wrong</Text>
          <Text style={styles.errorMsg}>{errorMsg}</Text>
          <View style={styles.retryBtn}>
            <PrimaryButton label="Try Again" onPress={load} />
          </View>
        </View>
      );
    }

    return (
      <>
        {restaurants.map((r, i) => (
          <RestaurantCard
            key={r.id}
            restaurant={r}
            index={i}
            selected={selectedId === r.id}
            onPress={() => handleCardPress(r.id)}
            voteData={votesMap[r.id]}
          />
        ))}
      </>
    );
  })();

  // ── Render ──────────────────────────────────────────────────────────────────

  return (
    <View style={StyleSheet.absoluteFill}>
      {status === 'success' && restaurants.length > 0 && (
        <Map
          restaurants={restaurants}
          selectedId={selectedId}
          onSelectRestaurant={handlePinSelect}
          votesMap={votesMap}
        />
      )}

      {status !== 'success' && <View style={styles.mapPlaceholder} />}

      <SafeAreaView style={styles.topSafe} pointerEvents="box-none">
        <TouchableOpacity
          style={styles.backButton}
          onPress={() => router.back()}
          accessibilityRole="button"
          accessibilityLabel="Go back"
        >
          <Text style={styles.backText}>‹ Back</Text>
        </TouchableOpacity>
      </SafeAreaView>

      <BottomSheet
        ref={sheetRef}
        snapPoints={['15%', '50%', '92%']}
        initialSnapIndex={1}
        header={sheetHeader}
      >
        {sheetContent}
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  mapPlaceholder: {
    ...StyleSheet.absoluteFillObject,
    backgroundColor: '#E5E5EA',
  },
  topSafe: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    zIndex: 10,
  },
  backButton: {
    margin: 16,
    paddingVertical: 8,
    paddingHorizontal: 14,
    backgroundColor: '#FFFFFF',
    borderRadius: 20,
    alignSelf: 'flex-start',
    shadowColor: '#000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.12,
    shadowRadius: 6,
    elevation: 4,
  },
  backText: {
    fontSize: 16,
    color: '#FF6B35',
    fontWeight: '700',
  },
  sheetHeader: {
    paddingTop: 4,
    paddingBottom: 4,
  },
  sheetTitle: {
    fontSize: 20,
    fontWeight: '800',
    color: '#1C1C1E',
    marginBottom: 8,
  },
  pills: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  pill: {
    backgroundColor: '#FF6B35',
    borderRadius: 100,
    paddingVertical: 4,
    paddingHorizontal: 12,
  },
  pillText: {
    color: '#FFFFFF',
    fontSize: 12,
    fontWeight: '600',
  },
  centered: {
    alignItems: 'center',
    paddingVertical: 32,
    paddingHorizontal: 24,
  },
  loadingText: {
    fontSize: 17,
    fontWeight: '700',
    color: '#1C1C1E',
    textAlign: 'center',
  },
  loadingSubText: {
    marginTop: 6,
    fontSize: 13,
    color: '#636366',
    textAlign: 'center',
    lineHeight: 19,
  },
  errorEmoji: {
    fontSize: 48,
    marginBottom: 12,
  },
  errorTitle: {
    fontSize: 18,
    fontWeight: '700',
    color: '#1C1C1E',
    marginBottom: 6,
    textAlign: 'center',
  },
  errorMsg: {
    fontSize: 14,
    color: '#636366',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 20,
  },
  retryBtn: {
    width: '100%',
    maxWidth: 260,
  },
});
