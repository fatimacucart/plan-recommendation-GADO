/**
 * BottomSheet.tsx — TypeScript type-resolution helper.
 *
 * Metro NEVER bundles this file at runtime:
 *   - iOS/Android  →  BottomSheet.native.tsx  (@gorhom/bottom-sheet)
 *   - Web          →  BottomSheet.web.tsx      (custom PanResponder)
 *
 * This file lets TypeScript resolve types when the caller does:
 *   import BottomSheet from './BottomSheet'
 */
export { default } from './BottomSheet.native';
export type { BottomSheetRef, BottomSheetProps } from './types';
