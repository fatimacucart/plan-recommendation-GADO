import React, {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useState,
} from 'react';
import { Restaurant } from '../types/restaurant';
import { storage } from '../utils/storage';

// ─── Types ────────────────────────────────────────────────────────────────────

interface FlowState {
  category: string | null;
  mood: string | null;
  priceLevel: 1 | 2 | 3 | null;
  results: Restaurant[] | null;
}

interface FlowStateContextValue extends FlowState {
  setCategory: (c: string) => void;
  setMood: (m: string) => void;
  setPriceLevel: (p: 1 | 2 | 3) => void;
  setResults: (r: Restaurant[]) => void;
  reset: () => void;
  /** true once the initial storage load has completed */
  isHydrated: boolean;
}

// ─── Defaults ─────────────────────────────────────────────────────────────────

const DEFAULT_STATE: FlowState = {
  category: null,
  mood: null,
  priceLevel: null,
  results: null,
};

const STORAGE_KEY = '@planrec/flow_state';

// ─── Context ──────────────────────────────────────────────────────────────────

export const FlowStateContext = createContext<FlowStateContextValue | null>(null);

// ─── Provider ─────────────────────────────────────────────────────────────────

export function FlowStateProvider({
  children,
}: {
  children: React.ReactNode;
}): React.ReactElement {
  const [state, setState] = useState<FlowState>(DEFAULT_STATE);
  const [isHydrated, setIsHydrated] = useState(false);

  // Load persisted state on mount
  useEffect(() => {
    storage.getItem(STORAGE_KEY).then((raw) => {
      if (raw) {
        try {
          const parsed = JSON.parse(raw) as Partial<FlowState>;
          setState((prev) => ({ ...prev, ...parsed }));
        } catch {
          // corrupt data — ignore, start fresh
        }
      }
      setIsHydrated(true);
    });
  }, []);

  // Persist whenever state changes (skip before hydration to avoid overwriting)
  useEffect(() => {
    if (!isHydrated) return;
    storage.setItem(STORAGE_KEY, JSON.stringify(state));
  }, [state, isHydrated]);

  // ── Setters ──────────────────────────────────────────────────────────────

  const setCategory = useCallback((category: string) => {
    setState((s) => ({ ...s, category, mood: null, priceLevel: null, results: null }));
  }, []);

  const setMood = useCallback((mood: string) => {
    setState((s) => ({ ...s, mood, priceLevel: null, results: null }));
  }, []);

  const setPriceLevel = useCallback((priceLevel: 1 | 2 | 3) => {
    setState((s) => ({ ...s, priceLevel }));
  }, []);

  const setResults = useCallback((results: Restaurant[]) => {
    setState((s) => ({ ...s, results }));
  }, []);

  const reset = useCallback(() => {
    setState(DEFAULT_STATE);
  }, []);

  const value: FlowStateContextValue = {
    ...state,
    setCategory,
    setMood,
    setPriceLevel,
    setResults,
    reset,
    isHydrated,
  };

  return React.createElement(FlowStateContext.Provider, { value }, children);
}

// ─── Hook ─────────────────────────────────────────────────────────────────────

export function useFlowState(): FlowStateContextValue {
  const ctx = useContext(FlowStateContext);
  if (!ctx) {
    throw new Error('useFlowState must be used inside <FlowStateProvider>');
  }
  return ctx;
}
