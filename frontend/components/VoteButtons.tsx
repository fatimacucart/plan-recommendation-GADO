import React, { useCallback, useEffect, useState } from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { castVote, VoteData } from '../services/api';

interface Props {
  restaurantId: string;
  initial?: VoteData;
}

export default function VoteButtons({ restaurantId, initial }: Props) {
  const [likes, setLikes] = useState(initial?.likes ?? 0);
  const [dislikes, setDislikes] = useState(initial?.dislikes ?? 0);
  const [userVote, setUserVote] = useState(initial?.userVote ?? 0);
  const [loading, setLoading] = useState(false);

  // Sync state when initial prop updates (e.g. after batch fetch resolves)
  useEffect(() => {
    if (initial) {
      setLikes(initial.likes);
      setDislikes(initial.dislikes);
      setUserVote(initial.userVote);
    }
  }, [initial?.likes, initial?.dislikes, initial?.userVote]);

  const handleVote = useCallback(
    async (vote: 1 | -1) => {
      if (loading) return;
      setLoading(true);

      const prevLikes = likes;
      const prevDislikes = dislikes;
      const prevUserVote = userVote;

      if (userVote === vote) {
        setUserVote(0);
        if (vote === 1) setLikes((l) => l - 1);
        else setDislikes((d) => d - 1);
      } else {
        if (userVote === 1) setLikes((l) => l - 1);
        if (userVote === -1) setDislikes((d) => d - 1);
        setUserVote(vote);
        if (vote === 1) setLikes((l) => l + 1);
        else setDislikes((d) => d + 1);
      }

      try {
        const result = await castVote(restaurantId, vote);
        setUserVote(result.vote);
      } catch {
        setLikes(prevLikes);
        setDislikes(prevDislikes);
        setUserVote(prevUserVote);
      } finally {
        setLoading(false);
      }
    },
    [restaurantId, likes, dislikes, userVote, loading],
  );

  // Web: use plain divs (View) with onClick. No <button> elements at all.
  // Native: use onTouchEnd on Views.
  const webProps = (vote: 1 | -1) =>
    Platform.OS === 'web'
      ? { onClick: (e: any) => { e.stopPropagation(); e.preventDefault(); handleVote(vote); } }
      : {};

  const nativeProps = (vote: 1 | -1) =>
    Platform.OS !== 'web'
      ? {
          onStartShouldSetResponder: () => true,
          onResponderRelease: (e: any) => { e.stopPropagation(); handleVote(vote); },
        }
      : {};

  return (
    <View
      style={styles.container}
      // @ts-ignore
      onClick={Platform.OS === 'web' ? (e: any) => { e.stopPropagation(); e.preventDefault(); } : undefined}
    >
      <View
        style={[styles.btn, userVote === 1 && styles.btnLikeActive]}
        // @ts-ignore
        {...webProps(1)}
        {...nativeProps(1)}
      >
        <Text style={styles.icon}>
          {userVote === 1 ? '👍' : '👍🏻'}
        </Text>
        <Text style={[styles.count, userVote === 1 && styles.countLikeActive]}>
          {likes}
        </Text>
      </View>

      <View
        style={[styles.btn, userVote === -1 && styles.btnDislikeActive]}
        // @ts-ignore
        {...webProps(-1)}
        {...nativeProps(-1)}
      >
        <Text style={styles.icon}>
          {userVote === -1 ? '👎' : '👎🏻'}
        </Text>
        <Text style={[styles.count, userVote === -1 && styles.countDislikeActive]}>
          {dislikes}
        </Text>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    gap: 8,
  },
  btn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: '#F2F2F7',
    borderRadius: 20,
    paddingVertical: 6,
    paddingHorizontal: 12,
    borderWidth: 1.5,
    borderColor: '#E5E5EA',
    cursor: 'pointer' as any,
    userSelect: 'none' as any,
  },
  btnLikeActive: {
    backgroundColor: '#E8F5E9',
    borderColor: '#4CAF50',
  },
  btnDislikeActive: {
    backgroundColor: '#FFEBEE',
    borderColor: '#F44336',
  },
  icon: {
    fontSize: 14,
  },
  count: {
    fontSize: 13,
    fontWeight: '600',
    color: '#636366',
  },
  countLikeActive: {
    color: '#2E7D32',
    fontWeight: '700',
  },
  countDislikeActive: {
    color: '#C62828',
    fontWeight: '700',
  },
});
