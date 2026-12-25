import { LngLat } from './types';

export type LandmarkCategory = 'mall' | 'school' | 'hospital' | 'civic';

export interface LocalLandmark {
  name: string;
  area: string;
  category: LandmarkCategory;
  coordinates: LngLat;
}

/**
 * Curated major Iligan City landmarks with categories for quick map filtering
 * and disambiguating place search (e.g. MSU-IIT Tibanga campus vs downtown coop).
 */
export const ILIGAN_LANDMARKS: LocalLandmark[] = [
  {
    name: 'Iligan City Hall',
    area: 'Buhanginan Hills',
    category: 'civic',
    coordinates: [124.2518, 8.226],
  },
  {
    name: 'MSU-IIT (Tibanga Campus)',
    area: 'Tibanga',
    category: 'school',
    coordinates: [124.2442, 8.2413],
  },
  {
    name: 'Iligan City Public Plaza',
    area: 'Poblacion',
    category: 'civic',
    coordinates: [124.2415, 8.2285],
  },
  {
    name: 'Gregorio T. Lluch Memorial Hospital',
    area: 'Pala-o',
    category: 'hospital',
    coordinates: [124.2535, 8.2275],
  },
  {
    name: 'Dr. Uy Hospital',
    area: 'Poblacion',
    category: 'hospital',
    coordinates: [124.2401, 8.2266],
  },
  {
    name: 'Iligan Medical Center Hospital',
    area: 'Pala-o',
    category: 'hospital',
    coordinates: [124.2504, 8.2302],
  },
  {
    name: 'Robinsons Place Iligan',
    area: 'Tubod',
    category: 'mall',
    coordinates: [124.2368, 8.2156],
  },
  {
    name: 'Gaisano Mall Iligan',
    area: 'Poblacion',
    category: 'mall',
    coordinates: [124.2403, 8.2268],
  },
  {
    name: "St. Michael's College",
    area: 'Poblacion',
    category: 'school',
    coordinates: [124.2389, 8.2292],
  },
  {
    name: 'Lanao Chung Hua School',
    area: 'Pala-o',
    category: 'school',
    coordinates: [124.2528, 8.2296],
  },
];

export function searchLocalLandmarks(query: string): LocalLandmark[] {
  const q = query.trim().toLowerCase();
  if (q.length < 2) return [];
  return ILIGAN_LANDMARKS.filter(
    (lm) =>
      lm.name.toLowerCase().includes(q) || lm.area.toLowerCase().includes(q)
  ).slice(0, 4);
}
