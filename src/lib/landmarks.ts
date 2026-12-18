import { LngLat } from './types';

export interface LocalLandmark {
  name: string;
  area: string;
  coordinates: LngLat;
}

/**
 * Curated major Iligan City landmarks to prevent geocoder ambiguity
 * (e.g. MSU-IIT Tibanga campus vs downtown cooperative).
 */
export const ILIGAN_LANDMARKS: LocalLandmark[] = [
  {
    name: 'Iligan City Hall',
    area: 'Buhanginan Hills',
    coordinates: [124.2518, 8.2260],
  },
  {
    name: 'MSU-IIT (Tibanga Campus)',
    area: 'Tibanga',
    coordinates: [124.2442, 8.2413],
  },
  {
    name: 'Iligan City Public Plaza',
    area: 'Poblacion',
    coordinates: [124.2415, 8.2285],
  },
  {
    name: 'Gregorio T. Lluch Memorial Hospital',
    area: 'Pala-o',
    coordinates: [124.2535, 8.2275],
  },
  {
    name: 'Robinsons Place Iligan',
    area: 'Tubod',
    coordinates: [124.2368, 8.2156],
  },
  {
    name: 'Gaisano Mall Iligan',
    area: 'Poblacion',
    coordinates: [124.2403, 8.2268],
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
