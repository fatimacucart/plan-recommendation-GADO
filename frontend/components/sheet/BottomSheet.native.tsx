/**
 * BottomSheet.native.tsx — powered by @gorhom/bottom-sheet (iOS + Android).
 *
 * Requires:
 *   react-native-reanimated ≥ 2
 *   react-native-gesture-handler ≥ 2
 *   GestureHandlerRootView wrapping the app root (done in app/_layout.tsx)
 */
import GorhomBottomSheet, { BottomSheetScrollView } from '@gorhom/bottom-sheet';
import React, { forwardRef, useImperativeHandle, useRef } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { BottomSheetProps, BottomSheetRef } from './types';

const BottomSheet = forwardRef<BottomSheetRef, BottomSheetProps>(
  ({ snapPoints, initialSnapIndex = 1, header, children }, ref) => {
    const sheetRef = useRef<GorhomBottomSheet>(null);
    const scrollRef = useRef<ScrollView>(null);

    useImperativeHandle(ref, () => ({
      snapToIndex: (index) => sheetRef.current?.snapToIndex(index),
      scrollToIndex: (cardIndex, cardHeight = 100) =>
        scrollRef.current?.scrollTo({ y: cardIndex * cardHeight, animated: true }),
    }));

    return (
      <GorhomBottomSheet
        ref={sheetRef}
        index={initialSnapIndex}
        snapPoints={snapPoints}
        enablePanDownToClose={false}
        handleIndicatorStyle={styles.handle}
        backgroundStyle={styles.background}
      >
        {/* Fixed header row — stays visible at all snap points */}
        {header != null && <View style={styles.fixedHeader}>{header}</View>}

        {/* Scrollable list — BottomSheetScrollView coordinates pan gestures with the sheet */}
        <BottomSheetScrollView
          ref={scrollRef as React.Ref<ScrollView>}
          style={styles.scroll}
          contentContainerStyle={styles.scrollContent}
          showsVerticalScrollIndicator={false}
        >
          {children}
        </BottomSheetScrollView>
      </GorhomBottomSheet>
    );
  },
);

BottomSheet.displayName = 'BottomSheet';
export default BottomSheet;

const styles = StyleSheet.create({
  background: {
    backgroundColor: '#FFFFFF',
    borderTopLeftRadius: 20,
    borderTopRightRadius: 20,
    shadowColor: '#000',
    shadowOffset: { width: 0, height: -3 },
    shadowOpacity: 0.1,
    shadowRadius: 12,
    elevation: 16,
  },
  handle: {
    backgroundColor: '#D1D1D6',
    width: 40,
    height: 4,
    borderRadius: 2,
  },
  fixedHeader: {
    paddingHorizontal: 16,
    paddingBottom: 8,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: '#E5E5EA',
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 40,
  },
});
