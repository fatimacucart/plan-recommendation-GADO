/**
 * BottomSheet.web.tsx — custom draggable sheet for Expo Web.
 *
 * Uses React Native's Animated + PanResponder (both work in React Native Web).
 * No native-only APIs — pure JS animations targeting transform: translateY.
 *
 * Snap behaviour mirrors Google Maps / Apple Maps:
 *   Index 0 → collapsed  (peek header only)
 *   Index 1 → mid        (~50 % visible, shows 2-3 cards)
 *   Index 2 → expanded   (~92 % visible, full scroll)
 */
import React, {
  forwardRef,
  useCallback,
  useImperativeHandle,
  useRef,
  useState,
} from 'react';
import {
  Animated,
  Dimensions,
  PanResponder,
  ScrollView,
  StyleSheet,
  View,
} from 'react-native';
import { BottomSheetProps, BottomSheetRef } from './types';

// ─── Helpers ──────────────────────────────────────────────────────────────────

function snapToTranslateY(point: string, screenH: number): number {
  const pct = parseFloat(point) / 100;
  return screenH * (1 - pct);
}

// ─── Component ────────────────────────────────────────────────────────────────

const BottomSheet = forwardRef<BottomSheetRef, BottomSheetProps>(
  ({ snapPoints, initialSnapIndex = 1, header, children }, ref) => {
    const screenH = Dimensions.get('window').height;
    const snapYs = snapPoints.map((p) => snapToTranslateY(p, screenH));

    const currentY = useRef(snapYs[initialSnapIndex]);
    const translateY = useRef(new Animated.Value(currentY.current)).current;
    const scrollRef = useRef<ScrollView>(null);
    const [isDragging, setIsDragging] = useState(false);

    // ── Snap animation ──────────────────────────────────────────────────────

    const snapTo = useCallback(
      (yTarget: number) => {
        currentY.current = yTarget;
        Animated.spring(translateY, {
          toValue: yTarget,
          useNativeDriver: true,
          damping: 26,
          stiffness: 280,
          mass: 0.8,
        }).start();
      },
      [translateY],
    );

    const snapToIndex = useCallback(
      (index: number) => {
        const clamped = Math.max(0, Math.min(snapYs.length - 1, index));
        snapTo(snapYs[clamped]);
      },
      [snapYs, snapTo],
    );

    // ── Exposed ref API ─────────────────────────────────────────────────────

    useImperativeHandle(ref, () => ({
      snapToIndex,
      scrollToIndex: (cardIndex, cardHeight = 140) =>
        scrollRef.current?.scrollTo({ y: cardIndex * cardHeight, animated: true }),
    }));

    // ── PanResponder (handle area only) ─────────────────────────────────────

    const dragStartY = useRef(0);

    const panResponder = useRef(
      PanResponder.create({
        onMoveShouldSetPanResponder: (_, gs) =>
          Math.abs(gs.dy) > 4 && Math.abs(gs.dy) > Math.abs(gs.dx),

        onPanResponderGrant: () => {
          setIsDragging(true);
          translateY.stopAnimation((val) => {
            dragStartY.current = val;
          });
        },

        onPanResponderMove: (_, gs) => {
          const minY = Math.min(...snapYs);
          const maxY = Math.max(...snapYs);
          const next = Math.max(minY, Math.min(maxY, dragStartY.current + gs.dy));
          translateY.setValue(next);
          currentY.current = next;
        },

        onPanResponderRelease: (_, gs) => {
          setIsDragging(false);
          const releaseY = dragStartY.current + gs.dy;
          const velocityBias = gs.vy * 100;
          const target = releaseY + velocityBias;

          let nearestIdx = 0;
          let minDist = Infinity;
          snapYs.forEach((y, i) => {
            const dist = Math.abs(target - y);
            if (dist < minDist) {
              minDist = dist;
              nearestIdx = i;
            }
          });

          snapTo(snapYs[nearestIdx]);
        },
      }),
    ).current;

    // ── Render ───────────────────────────────────────────────────────────────

    return (
      <Animated.View style={[styles.sheet, { transform: [{ translateY }] }]}>
        {/* ── Drag handle + fixed header ─────────────────────────────── */}
        <View style={styles.draggable} {...panResponder.panHandlers}>
          <View style={styles.handleArea}>
            <View style={[styles.handleBar, isDragging && styles.handleBarActive]} />
          </View>
          {header != null && <View style={styles.headerContent}>{header}</View>}
        </View>

        {/* ── Scrollable content ─────────────────────────────────────── */}
        <ScrollView
          ref={scrollRef}
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {children}
        </ScrollView>
      </Animated.View>
    );
  },
);

BottomSheet.displayName = 'BottomSheet';
export default BottomSheet;

// ─── Styles ───────────────────────────────────────────────────────────────────

const { height: SCREEN_H } = Dimensions.get('window');

const styles = StyleSheet.create({
  sheet: {
    position: 'absolute',
    left: 0,
    right: 0,
    top: 0,
    height: SCREEN_H,
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -4 },
    shadowOpacity: 0.15,
    shadowRadius: 20,
    elevation: 24,
  },
  draggable: {
    cursor: 'grab' as any,
  },
  handleArea: {
    paddingVertical: 12,
    alignItems: 'center',
  },
  handleBar: {
    width: 36,
    height: 5,
    borderRadius: 3,
    backgroundColor: '#D1D1D6',
  },
  handleBarActive: {
    backgroundColor: '#FF6B35',
    width: 48,
  },
  headerContent: {
    paddingHorizontal: 20,
    paddingBottom: 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E5E5EA',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 60,
  },
});
