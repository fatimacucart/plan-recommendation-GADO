import { Restaurant } from '../types/restaurant';

// ─── Dataset ────────────────────────────────────────────────────────────────
// Coordinates are realistic locations in Valencia, Spain

const RESTAURANTS: Restaurant[] = [
  {
    id: 'r1',
    name: 'Napoli Express',
    priceLevel: 2,
    rating: 4.5,
    reviewsCount: 287,
    address: 'Carrer de Sueca 34, Ruzafa, Valencia',
    phone: '+34 963 12 34 56',
    photoUrl: 'https://picsum.photos/seed/napoli-express/800/600',
    tagline: 'Authentic Neapolitan pizza baked in wood-fired ovens',
    why:
      "Their wood-fired oven has been burning since 1987, giving you that perfect char and authentic Neapolitan flavour. The cozy trattoria vibe makes it a crowd-pleaser for any occasion.",
    tags: ['pizza', 'italian', 'casual', 'date'],
    lat: 39.4629,
    lng: -0.3780,
  },
  {
    id: 'r2',
    name: 'La Piazza Rossa',
    priceLevel: 3,
    rating: 4.8,
    reviewsCount: 512,
    address: 'Plaça del Carme 5, El Carmen, Valencia',
    phone: '+34 963 45 67 89',
    photoUrl: 'https://picsum.photos/seed/piazza-rossa/800/600',
    tagline: 'Premium Italian dining with an award-winning wine cellar',
    why:
      "La Piazza Rossa tops the charts for special nights. Its impeccable service, chef-curated seasonal menu, and sommelier-guided wine pairings make every meal unforgettable.",
    tags: ['pizza', 'italian', 'date', 'celebration'],
    lat: 39.4780,
    lng: -0.3805,
  },
  {
    id: 'r3',
    name: 'Corner Burger Co.',
    priceLevel: 1,
    rating: 4.2,
    reviewsCount: 634,
    address: 'Carrer de la Llibertat 12, Ruzafa, Valencia',
    phone: '+34 961 23 45 67',
    photoUrl: 'https://picsum.photos/seed/corner-burger/800/600',
    tagline: 'Smash burgers made fresh to order, no fuss',
    why:
      "Best value smash burgers in the neighbourhood. Quick counter service and honest portions tick every box when you want a solid burger without the wait.",
    tags: ['hamburger', 'quick', 'casual', 'family'],
    lat: 39.4620,
    lng: -0.3755,
  },
  {
    id: 'r4',
    name: 'Craft & Grill',
    priceLevel: 2,
    rating: 4.4,
    reviewsCount: 198,
    address: "Carrer de l'Arquitecte Alfaro 44, Eixample, Valencia",
    phone: '+34 963 34 56 78',
    photoUrl: 'https://picsum.photos/seed/craft-grill/800/600',
    tagline: 'Gourmet patties with locally sourced beef and craft beers on tap',
    why:
      "Aged-beef patties and a rotating craft-beer list elevate the burger experience without blowing the budget. Relaxed atmosphere, attentive staff.",
    tags: ['hamburger', 'date', 'casual'],
    lat: 39.4652,
    lng: -0.3821,
  },
  {
    id: 'r5',
    name: 'Sakura Garden',
    priceLevel: 3,
    rating: 4.7,
    reviewsCount: 421,
    address: 'Avinguda de Blasco Ibáñez 18, Pla del Real, Valencia',
    phone: '+34 963 56 78 90',
    photoUrl: 'https://picsum.photos/seed/sakura-garden/800/600',
    tagline: 'Omakase-inspired sushi with seasonal Japanese imports',
    why:
      "Consistently rated top-3 for sushi in Valencia. The chef's omakase menu is a celebration in itself — premium fish flown in twice weekly, delivered by a passionate team.",
    tags: ['sushi', 'asian', 'date', 'celebration'],
    lat: 39.4737,
    lng: -0.3649,
  },
  {
    id: 'r6',
    name: 'Sushi Raku',
    priceLevel: 2,
    rating: 4.3,
    reviewsCount: 356,
    address: 'Carrer de Menorca 8, Benimaclet, Valencia',
    phone: '+34 963 67 89 01',
    photoUrl: 'https://picsum.photos/seed/sushi-raku/800/600',
    tagline: 'Modern Japanese rolls and izakaya-style sharing plates',
    why:
      "Raku nails the balance between quality and speed. Dragon rolls and gyoza platters arrive fast, making it ideal for a sushi fix without the long omakase commitment.",
    tags: ['sushi', 'quick', 'asian', 'casual'],
    lat: 39.4840,
    lng: -0.3630,
  },
  {
    id: 'r7',
    name: 'El Paellero',
    priceLevel: 2,
    rating: 4.6,
    reviewsCount: 893,
    address: 'Carrer del Mediterrani 22, Malvarrosa, Valencia',
    phone: '+34 963 78 90 12',
    photoUrl: 'https://picsum.photos/seed/el-paellero/800/600',
    tagline: 'Valencian paella and fideuà cooked over open fire',
    why:
      "El Paellero is a Valencia institution for communal dining. A single pan of seafood paella comfortably feeds six — the definition of a family or celebration centrepiece.",
    tags: ['paella', 'family', 'celebration', 'tapas', 'casual'],
    lat: 39.4693,
    lng: -0.3280,
  },
  {
    id: 'r8',
    name: 'Cantina Azteca',
    priceLevel: 1,
    rating: 4.1,
    reviewsCount: 445,
    address: "Carrer de Cuba 12, Ruzafa, Valencia",
    phone: '+34 961 89 01 23',
    photoUrl: 'https://picsum.photos/seed/cantina-azteca/800/600',
    tagline: 'Street-style tacos and burritos with fresh hand-pressed tortillas',
    why:
      "Cantina Azteca brings vibrant Mexican street food to Valencia. Friendly vibe, generous fillings, and the city's best micheladas — everyone leaves happy.",
    tags: ['tacos', 'casual', 'family', 'quick'],
    lat: 39.4610,
    lng: -0.3762,
  },
  {
    id: 'r9',
    name: 'Green Plate',
    priceLevel: 2,
    rating: 4.4,
    reviewsCount: 276,
    address: "Carrer de Cirilo Amorós 60, Eixample, Valencia",
    phone: '+34 963 01 23 45',
    photoUrl: 'https://picsum.photos/seed/green-plate/800/600',
    tagline: 'Nourishing bowls, seasonal salads and cold-pressed juices',
    why:
      "Green Plate proves healthy eating can be exciting. Seasonal grain bowls are nutrient-packed and genuinely delicious — no compromise on taste whatsoever.",
    tags: ['healthy', 'vegan', 'quick', 'casual'],
    lat: 39.4662,
    lng: -0.3815,
  },
  {
    id: 'r10',
    name: 'The Garden Bistro',
    priceLevel: 2,
    rating: 4.5,
    reviewsCount: 189,
    address: 'Carrer del Doctor Lluch 18, Cabanyal, Valencia',
    phone: '+34 963 12 34 00',
    photoUrl: 'https://picsum.photos/seed/garden-bistro/800/600',
    tagline: 'Plant-based fine dining inside a lush botanical greenhouse',
    why:
      "A hidden gem for plant-based dining. The botanical interior and inventive tasting menu make it an ideal romantic choice — intimate, creative, and completely animal-free.",
    tags: ['vegan', 'healthy', 'date', 'casual'],
    lat: 39.4689,
    lng: -0.3340,
  },
  {
    id: 'r11',
    name: 'Trattoria Centrale',
    priceLevel: 3,
    rating: 4.7,
    reviewsCount: 634,
    address: 'Carrer de Guillem de Castro 65, Extramurs, Valencia',
    phone: '+34 963 23 45 67',
    photoUrl: 'https://picsum.photos/seed/trattoria-centrale/800/600',
    tagline: 'Classic Roman trattoria with handmade pasta and aged Parmigiano',
    why:
      "Trattoria Centrale channels the warmth of a Roman family kitchen. Handmade pasta, imported Barolo, and a host who knows every guest by name.",
    tags: ['italian', 'date', 'celebration', 'casual'],
    lat: 39.4710,
    lng: -0.3845,
  },
  {
    id: 'r12',
    name: 'Dim Sum Club',
    priceLevel: 2,
    rating: 4.6,
    reviewsCount: 567,
    address: 'Carrer de Sagunt 45, Zaidía, Valencia',
    phone: '+34 963 34 56 78',
    photoUrl: 'https://picsum.photos/seed/dim-sum-club/800/600',
    tagline: 'Weekend dim sum brunch and Cantonese sharing plates all day',
    why:
      "Communal tables and a rolling dim sum cart make this perfect for groups who love to share. The XO char siu bao is legendary among regulars.",
    tags: ['asian', 'family', 'casual', 'tapas'],
    lat: 39.4820,
    lng: -0.3757,
  },
  {
    id: 'r13',
    name: 'Bar Pintxos Euskal',
    priceLevel: 1,
    rating: 4.3,
    reviewsCount: 712,
    address: 'Carrer de Russafa 24, Ruzafa, Valencia',
    phone: '+34 961 45 67 89',
    photoUrl: 'https://picsum.photos/seed/pintxos-euskal/800/600',
    tagline: 'Traditional Basque pintxos and natural wines at the bar',
    why:
      "The most authentic pintxos bar in the neighbourhood. Perfect for a spontaneous tapas session or a leisurely evening hopping from one bite to the next.",
    tags: ['tapas', 'casual', 'date', 'quick'],
    lat: 39.4625,
    lng: -0.3748,
  },
  {
    id: 'r14',
    name: 'Ramen Akari',
    priceLevel: 1,
    rating: 4.4,
    reviewsCount: 389,
    address: 'Carrer de la Reina 18, Jesús, Valencia',
    phone: '+34 961 56 78 90',
    photoUrl: 'https://picsum.photos/seed/ramen-akari/800/600',
    tagline: 'Tonkotsu and miso ramen simmered for 18 hours',
    why:
      "When you need something comforting, fast, and deeply satisfying, Ramen Akari delivers every time. The tonkotsu broth is a labour of love — and it shows.",
    tags: ['asian', 'quick', 'casual'],
    lat: 39.4556,
    lng: -0.3820,
  },
  {
    id: 'r15',
    name: 'Bella Vista',
    priceLevel: 2,
    rating: 4.5,
    reviewsCount: 445,
    address: 'Passeig de la Alameda 32, Alameda, Valencia',
    phone: '+34 963 67 89 12',
    photoUrl: 'https://picsum.photos/seed/bella-vista/800/600',
    tagline: 'Modern Italian cuisine with a panoramic rooftop terrace',
    why:
      "Bella Vista combines excellent food with a spectacular city view from its rooftop terrace. It strikes the ideal balance between special and approachable for any group size.",
    tags: ['italian', 'date', 'celebration', 'family'],
    lat: 39.4756,
    lng: -0.3702,
  },
];

// ─── Scoring ─────────────────────────────────────────────────────────────────

interface RecommendInput {
  category: string;
  mood: string;
  priceLevel: 1 | 2 | 3;
}

function score(r: Restaurant, input: RecommendInput): number {
  const tags = r.tags;
  let s = 0;

  // Category match: biggest signal
  if (tags.includes(input.category)) s += 10;

  // Mood match: significant signal
  if (tags.includes(input.mood)) s += 8;

  // Price proximity
  const diff = Math.abs(r.priceLevel - input.priceLevel);
  if (diff === 0) s += 5;
  else if (diff === 1) s += 2;
  // diff === 2 → no bonus

  return s;
}

// ─── Public API ───────────────────────────────────────────────────────────────

export async function recommendRestaurants(
  input: RecommendInput
): Promise<{ top: Restaurant[] }> {
  // Simulate realistic network latency (deterministic results, random delay)
  const latency = 700 + Math.floor(Math.random() * 501); // 700–1200 ms
  await new Promise<void>((resolve) => setTimeout(resolve, latency));

  const sorted = [...RESTAURANTS]
    .map((r) => ({ r, s: score(r, input) }))
    .sort((a, b) => {
      if (b.s !== a.s) return b.s - a.s;
      if (b.r.rating !== a.r.rating) return b.r.rating - a.r.rating;
      return b.r.reviewsCount - a.r.reviewsCount;
    })
    .map(({ r }) => r);

  return { top: sorted.slice(0, 5) };
}
