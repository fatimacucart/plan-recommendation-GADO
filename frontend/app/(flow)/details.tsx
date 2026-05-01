import { router, useLocalSearchParams } from 'expo-router';
import React from 'react';
import {
  Image,
  Linking,
  Platform,
  SafeAreaView,
  ScrollView,
  StyleSheet,
  Text,
  TouchableOpacity,
  View,
} from 'react-native';
import PrimaryButton from '../../components/PrimaryButton';
import VoteButtons from '../../components/VoteButtons';
import { useFlowState } from '../../hooks/useFlowState';
import { formatDistance, formatPriceLevel, formatRating, formatReviews } from '../../utils/format';
import { shareRestaurant } from '../../utils/share';

function openDirections(lat: number, lng: number, name: string) {
  const encoded = encodeURIComponent(name);
  if (Platform.OS === 'ios') {
    Linking.openURL(`maps:?daddr=${lat},${lng}&q=${encoded}`);
  } else if (Platform.OS === 'android') {
    Linking.openURL(`google.navigation:q=${lat},${lng}`);
  } else {
    Linking.openURL(`https://www.google.com/maps/dir/?api=1&destination=${lat},${lng}&destination_place_id=${encoded}`);
  }
}

export default function DetailsScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { results } = useFlowState();

  const restaurant = results?.find((r) => r.id === id);

  if (!restaurant) {
    return (
      <SafeAreaView style={styles.safe}>
        <View style={styles.notFound}>
          <Text style={styles.notFoundEmoji}>🍽️</Text>
          <Text style={styles.notFoundTitle}>Restaurant not found</Text>
          <Text style={styles.notFoundSub}>
            Your session may have expired. Start a new search.
          </Text>
          <View style={styles.notFoundButton}>
            <PrimaryButton
              label="Start Over"
              onPress={() => router.replace('/(flow)/category')}
            />
          </View>
        </View>
      </SafeAreaView>
    );
  }

  const distance = restaurant.distanceM > 0 ? formatDistance(restaurant.distanceM) : null;

  async function handleShare() {
    await shareRestaurant(restaurant!);
  }

  function handleCall() {
    Linking.openURL(`tel:${restaurant!.phone}`);
  }

  function handleDirections() {
    openDirections(restaurant!.lat, restaurant!.lng, restaurant!.name);
  }

  return (
    <SafeAreaView style={styles.safe}>
      {/* Floating back button over the photo */}
      <TouchableOpacity
        style={styles.floatingBack}
        onPress={() => router.back()}
        accessibilityRole="button"
        accessibilityLabel="Go back"
      >
        <Text style={styles.floatingBackText}>‹</Text>
      </TouchableOpacity>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.scrollContent}
        showsVerticalScrollIndicator={false}
      >
        {/* Hero photo */}
        <View>
          <Image
            source={{ uri: restaurant.photoUrl }}
            style={styles.photo}
            resizeMode="cover"
            accessibilityLabel={`Photo of ${restaurant.name}`}
          />
          <View style={styles.photoGradient} />
        </View>

        {/* Card content */}
        <View style={styles.card}>
          {/* Name + price */}
          <View style={styles.topRow}>
            <Text style={styles.name}>{restaurant.name}</Text>
            <Text style={styles.price}>
              {formatPriceLevel(restaurant.priceLevel)}
            </Text>
          </View>

          {/* Rating + distance */}
          <View style={styles.ratingRow}>
            <Text style={styles.star}>★</Text>
            <Text style={styles.rating}>{formatRating(restaurant.rating)}</Text>
            <Text style={styles.reviews}>
              &nbsp;· {formatReviews(restaurant.reviewsCount)} reviews
            </Text>
            {distance && (
              <Text style={styles.distanceText}>&nbsp;· {distance}</Text>
            )}
          </View>

          {/* Emoji tags */}
          {restaurant.tags.length > 0 && (
            <View style={styles.tagsRow}>
              {restaurant.tags.map((tag, i) => (
                <View key={i} style={styles.tag}>
                  <Text style={styles.tagText}>{tag}</Text>
                </View>
              ))}
            </View>
          )}

          {/* Address */}
          <View style={styles.infoRow}>
            <Text style={styles.infoIcon}>📍</Text>
            <Text style={styles.infoText}>{restaurant.address}</Text>
          </View>

          {/* Phone */}
          <View style={styles.infoRow}>
            <Text style={styles.infoIcon}>📞</Text>
            <Text style={styles.infoText}>{restaurant.phone}</Text>
          </View>

          <View style={styles.divider} />

          {/* Tagline */}
          <Text style={styles.tagline}>{restaurant.tagline}</Text>

          {/* Best review quote */}
          {restaurant.bestReviewQuote ? (
            <View style={styles.quoteBox}>
              <Text style={styles.quoteTitle}>Top Review</Text>
              <Text style={styles.quoteText}>
                "{restaurant.bestReviewQuote}"
              </Text>
            </View>
          ) : null}

          {/* Why we picked it */}
          <View style={styles.whyBox}>
            <Text style={styles.whyTitle}>Why we picked it</Text>
            <Text style={styles.whyText}>{restaurant.why}</Text>
          </View>

          {/* Community votes */}
          <View style={styles.voteSection}>
            <Text style={styles.voteTitle}>What do you think?</Text>
            <VoteButtons restaurantId={restaurant.id} />
          </View>
        </View>

        <View style={styles.bottomPad} />
      </ScrollView>

      {/* Action buttons */}
      <View style={styles.actions}>
        <TouchableOpacity
          style={[styles.actionButton, styles.directionsButton]}
          onPress={handleDirections}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel="Get directions"
        >
          <Text style={styles.directionsIcon}>🧭</Text>
          <Text style={styles.directionsLabel}>Directions</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.actionButton, styles.shareButton]}
          onPress={handleShare}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel="Share restaurant"
        >
          <Text style={styles.shareIcon}>↑</Text>
          <Text style={styles.shareLabel}>Share</Text>
        </TouchableOpacity>

        <TouchableOpacity
          style={[styles.actionButton, styles.callButton]}
          onPress={handleCall}
          activeOpacity={0.8}
          accessibilityRole="button"
          accessibilityLabel={`Call ${restaurant.name}`}
        >
          <Text style={styles.callIcon}>📞</Text>
          <Text style={styles.callLabel}>Call</Text>
        </TouchableOpacity>
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: {
    flex: 1,
    backgroundColor: '#F7F8FA',
  },
  notFound: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 32,
  },
  notFoundEmoji: {
    fontSize: 56,
    marginBottom: 16,
  },
  notFoundTitle: {
    fontSize: 20,
    fontWeight: '700',
    color: '#1C1C1E',
    marginBottom: 8,
    textAlign: 'center',
  },
  notFoundSub: {
    fontSize: 14,
    color: '#636366',
    textAlign: 'center',
    lineHeight: 20,
    marginBottom: 28,
  },
  notFoundButton: {
    width: '100%',
    maxWidth: 280,
  },
  floatingBack: {
    position: 'absolute',
    top: 56,
    left: 16,
    zIndex: 10,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.45)',
    alignItems: 'center',
    justifyContent: 'center',
  },
  floatingBackText: {
    color: '#FFFFFF',
    fontSize: 24,
    fontWeight: '400',
    lineHeight: 28,
    marginTop: -2,
  },
  scroll: {
    flex: 1,
  },
  scrollContent: {
    maxWidth: 600,
    width: '100%',
    alignSelf: 'center',
  },
  photo: {
    width: '100%',
    height: 300,
    backgroundColor: '#E5E5EA',
  },
  photoGradient: {
    position: 'absolute',
    bottom: 0,
    left: 0,
    right: 0,
    height: 60,
    backgroundColor: 'rgba(247,248,250,0.6)',
  },
  card: {
    backgroundColor: '#FFFFFF',
    marginHorizontal: 16,
    marginTop: -24,
    borderRadius: 20,
    padding: 20,
    shadowColor: '#000000',
    shadowOffset: { width: 0, height: 4 },
    shadowOpacity: 0.1,
    shadowRadius: 16,
    elevation: 5,
  },
  topRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    marginBottom: 8,
  },
  name: {
    fontSize: 22,
    fontWeight: '800',
    color: '#1C1C1E',
    flex: 1,
    marginRight: 12,
    lineHeight: 28,
  },
  price: {
    fontSize: 18,
    fontWeight: '700',
    color: '#FF6B35',
    paddingTop: 2,
  },
  ratingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    marginBottom: 12,
  },
  star: {
    fontSize: 15,
    color: '#FFCC00',
  },
  rating: {
    fontSize: 15,
    fontWeight: '600',
    color: '#1C1C1E',
    marginLeft: 4,
  },
  reviews: {
    fontSize: 14,
    color: '#8E8E93',
  },
  distanceText: {
    fontSize: 14,
    color: '#636366',
    fontWeight: '500',
  },
  tagsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
    marginBottom: 16,
  },
  tag: {
    backgroundColor: '#FFF5F0',
    borderRadius: 10,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  tagText: {
    fontSize: 13,
    color: '#FF6B35',
    fontWeight: '600',
  },
  infoRow: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    marginBottom: 10,
  },
  infoIcon: {
    fontSize: 16,
    marginRight: 10,
    lineHeight: 22,
  },
  infoText: {
    fontSize: 14,
    color: '#3A3A3C',
    lineHeight: 22,
    flex: 1,
  },
  divider: {
    height: StyleSheet.hairlineWidth,
    backgroundColor: '#E5E5EA',
    marginVertical: 16,
  },
  tagline: {
    fontSize: 16,
    fontStyle: 'italic',
    color: '#636366',
    lineHeight: 24,
    marginBottom: 16,
  },
  quoteBox: {
    backgroundColor: '#F2F2F7',
    borderRadius: 12,
    padding: 16,
    marginBottom: 12,
    borderLeftWidth: 3,
    borderLeftColor: '#FFCC00',
  },
  quoteTitle: {
    fontSize: 12,
    fontWeight: '700',
    color: '#8E8E93',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    marginBottom: 6,
  },
  quoteText: {
    fontSize: 14,
    fontStyle: 'italic',
    color: '#3A3A3C',
    lineHeight: 22,
  },
  whyBox: {
    backgroundColor: '#FFF5F0',
    borderRadius: 12,
    padding: 16,
  },
  whyTitle: {
    fontSize: 13,
    fontWeight: '700',
    color: '#FF6B35',
    letterSpacing: 0.5,
    textTransform: 'uppercase',
    marginBottom: 8,
  },
  whyText: {
    fontSize: 14,
    color: '#3A3A3C',
    lineHeight: 22,
  },
  voteSection: {
    marginTop: 16,
    alignItems: 'center',
    backgroundColor: '#F2F2F7',
    borderRadius: 12,
    paddingVertical: 16,
    paddingHorizontal: 20,
  },
  voteTitle: {
    fontSize: 14,
    fontWeight: '600',
    color: '#636366',
    marginBottom: 10,
  },
  bottomPad: {
    height: 120,
  },
  actions: {
    flexDirection: 'row',
    paddingHorizontal: 20,
    paddingVertical: 16,
    paddingBottom: 20,
    gap: 8,
    backgroundColor: '#FFFFFF',
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: '#E5E5EA',
    maxWidth: 600,
    width: '100%',
    alignSelf: 'center',
  },
  actionButton: {
    flex: 1,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: 14,
    paddingVertical: 14,
    gap: 6,
  },
  directionsButton: {
    backgroundColor: '#4A90D9',
  },
  directionsIcon: {
    fontSize: 16,
  },
  directionsLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
  shareButton: {
    backgroundColor: '#F7F8FA',
    borderWidth: 2,
    borderColor: '#E5E5EA',
  },
  shareIcon: {
    fontSize: 16,
    color: '#1C1C1E',
    fontWeight: '700',
  },
  shareLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: '#1C1C1E',
  },
  callButton: {
    backgroundColor: '#FF6B35',
  },
  callIcon: {
    fontSize: 16,
  },
  callLabel: {
    fontSize: 14,
    fontWeight: '700',
    color: '#FFFFFF',
  },
});
