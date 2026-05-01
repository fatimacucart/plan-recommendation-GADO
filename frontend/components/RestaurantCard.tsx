import React from 'react';
import { Platform, StyleSheet, Text, View } from 'react-native';
import { VoteData } from '../services/api';
import { Restaurant } from '../types/restaurant';
import { formatDistance, formatPriceLevel, formatRating, formatReviews } from '../utils/format';
import VoteButtons from './VoteButtons';

interface Props {
  restaurant: Restaurant;
  index: number;
  onPress: () => void;
  selected?: boolean;
  voteData?: VoteData;
}

/**
 * On web, TouchableOpacity renders as <button>. If VoteButtons also contains
 * interactive elements, the DOM complains about <button> inside <button>.
 * Using a plain View wrapper with onClick (web) / responder (native) avoids this.
 */
export default function RestaurantCard({
  restaurant,
  index,
  onPress,
  selected = false,
  voteData,
}: Props) {
  const distance = restaurant.distanceM > 0 ? formatDistance(restaurant.distanceM) : null;

  return (
    <View
      style={[styles.card, selected && styles.cardSelected]}
      // @ts-ignore — web onClick
      onClick={Platform.OS === 'web' ? onPress : undefined}
      onStartShouldSetResponder={Platform.OS !== 'web' ? () => true : undefined}
      onResponderRelease={Platform.OS !== 'web' ? onPress : undefined}
      accessibilityRole="button"
      accessibilityLabel={`${restaurant.name}, ${formatPriceLevel(restaurant.priceLevel)}, rated ${restaurant.rating} out of 5`}
      accessibilityState={{ selected }}
    >
      {/* Rank badge */}
      <View style={[styles.rankBadge, selected && styles.rankBadgeSelected]}>
        <Text style={styles.rankText}>{index + 1}</Text>
      </View>

      <View style={styles.body}>
        {/* Top row: name + price + distance */}
        <View style={styles.topRow}>
          <Text style={styles.name} numberOfLines={1}>
            {restaurant.name}
          </Text>
          <View style={styles.topRight}>
            {distance != null && (
              <Text style={styles.distanceBadge}>{distance}</Text>
            )}
            <Text style={[styles.price, selected && styles.priceSelected]}>
              {formatPriceLevel(restaurant.priceLevel)}
            </Text>
          </View>
        </View>

        {/* Tagline */}
        <Text style={styles.tagline} numberOfLines={1}>
          {restaurant.tagline}
        </Text>

        {/* Best review quote */}
        {restaurant.bestReviewQuote ? (
          <Text style={styles.quote} numberOfLines={2}>
            &ldquo;{restaurant.bestReviewQuote}&rdquo;
          </Text>
        ) : null}

        {/* Rating + reviews */}
        <View style={styles.metaRow}>
          <Text style={styles.star}>★</Text>
          <Text style={styles.rating}>{formatRating(restaurant.rating)}</Text>
          <Text style={styles.reviews}>
            &nbsp;({formatReviews(restaurant.reviewsCount)} reviews)
          </Text>
        </View>

        {/* Emoji tags */}
        {restaurant.tags.length > 0 && (
          <View style={styles.tagsRow}>
            {restaurant.tags.slice(0, 4).map((tag, i) => (
              <View key={i} style={styles.tag}>
                <Text style={styles.tagText}>{tag}</Text>
              </View>
            ))}
          </View>
        )}

        {/* Vote buttons */}
        <View style={styles.voteRow}>
          <VoteButtons restaurantId={restaurant.id} initial={voteData} />
        </View>
      </View>

      {/* Chevron */}
      <Text style={[styles.chevron, selected && styles.chevronSelected]}>›</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    backgroundColor: '#FFFFFF',
    borderRadius: 16,
    padding: 16,
    marginBottom: 12,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.07,
    shadowRadius: 8,
    elevation: 2,
    borderWidth: 2,
    borderColor: 'transparent',
    cursor: 'pointer' as any,
  },
  cardSelected: {
    borderColor: '#FF6B35',
    backgroundColor: '#FFFAF7',
  },
  rankBadge: {
    width: 32,
    height: 32,
    borderRadius: 16,
    backgroundColor: '#FF6B35',
    alignItems: 'center',
    justifyContent: 'center',
    marginRight: 12,
    marginTop: 2,
    flexShrink: 0,
  },
  rankBadgeSelected: {
    backgroundColor: '#FF6B35',
    shadowColor: '#FF6B35',
    shadowOffset: { width: 0, height: 2 },
    shadowOpacity: 0.4,
    shadowRadius: 4,
    elevation: 4,
  },
  rankText: {
    color: '#FFFFFF',
    fontSize: 14,
    fontWeight: '700',
  },
  body: {
    flex: 1,
    marginRight: 8,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    marginBottom: 3,
  },
  topRight: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  name: {
    fontSize: 16,
    fontWeight: '700',
    color: '#1C1C1E',
    flex: 1,
    marginRight: 8,
  },
  distanceBadge: {
    fontSize: 12,
    fontWeight: '600',
    color: '#636366',
    backgroundColor: '#F2F2F7',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 6,
    overflow: 'hidden',
  },
  price: {
    fontSize: 14,
    fontWeight: '600',
    color: '#FF6B35',
  },
  priceSelected: {
    color: '#FF6B35',
  },
  tagline: {
    fontSize: 13,
    color: '#636366',
    marginBottom: 4,
  },
  quote: {
    fontSize: 12,
    fontStyle: 'italic',
    color: '#8E8E93',
    marginBottom: 6,
    lineHeight: 17,
  },
  metaRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 6,
  },
  star: {
    fontSize: 13,
    color: '#FFCC00',
  },
  rating: {
    fontSize: 13,
    fontWeight: '600',
    color: '#1C1C1E',
    marginLeft: 3,
  },
  reviews: {
    fontSize: 13,
    color: '#8E8E93',
  },
  tagsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 4,
  },
  tag: {
    backgroundColor: '#FFF5F0',
    borderRadius: 8,
    paddingHorizontal: 8,
    paddingVertical: 3,
  },
  tagText: {
    fontSize: 11,
    color: '#FF6B35',
    fontWeight: '500',
  },
  voteRow: {
    marginTop: 8,
  },
  chevron: {
    fontSize: 22,
    color: '#C7C7CC',
    fontWeight: '300',
    marginTop: 4,
  },
  chevronSelected: {
    color: '#FF6B35',
  },
});
