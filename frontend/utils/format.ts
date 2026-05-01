export function formatPriceLevel(level: 1 | 2 | 3): string {
  return '€'.repeat(level);
}

export function formatRating(rating: number): string {
  return rating.toFixed(1);
}

export function formatReviews(count: number): string {
  if (count >= 1000) {
    return `${(count / 1000).toFixed(1)}k`;
  }
  return count.toString();
}

/** Format distance in metres to a human-readable string. */
export function formatDistance(metres: number): string {
  if (metres < 1000) {
    return `${Math.round(metres)}m`;
  }
  return `${(metres / 1000).toFixed(1)}km`;
}
