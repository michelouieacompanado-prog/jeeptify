import { LngLat } from './types';

export type LandmarkCategory = 'mall' | 'school' | 'hospital' | 'civic';

export interface LocalLandmark {
  name: string;
  area: string;
  category: LandmarkCategory;
  coordinates: LngLat;
}

/**
 * Curated major Iligan City landmarks using exact verified OpenStreetMap coordinates.
 */
export const ILIGAN_LANDMARKS: LocalLandmark[] = [
  {
    name: 'Iligan City Hall',
    area: 'Buhanginan Hills',
    category: 'civic',
    coordinates: [124.251805, 8.226042],
  },
  {
    name: 'Iligan Public Plaza',
    area: 'Poblacion',
    category: 'civic',
    coordinates: [124.237167, 8.228532],
  },
  {
    name: 'MSU-IIT (Tibanga Campus)',
    area: 'Tibanga',
    category: 'school',
    coordinates: [124.243514, 8.241576],
  },
  {
    name: "Saint Michael's College",
    area: 'Tibanga',
    category: 'school',
    coordinates: [124.249751, 8.23931],
  },
  {
    name: 'Iligan City National High School',
    area: 'Mahayahay',
    category: 'school',
    coordinates: [124.239447, 8.225281],
  },
  {
    name: 'Lanao Chung Hua School',
    area: 'Pala-o',
    category: 'school',
    coordinates: [124.254075, 8.230336],
  },
  {
    name: 'Robinsons Place Iligan',
    area: 'Tubod',
    category: 'mall',
    coordinates: [124.23867, 8.218691],
  },
  {
    name: 'Gaisano Mall Iligan',
    area: 'Villaverde / Roxas Ave',
    category: 'mall',
    coordinates: [124.241392, 8.230753],
  },
  {
    name: 'Gregorio T. Lluch Memorial Hospital',
    area: 'Pala-o',
    category: 'hospital',
    coordinates: [124.254552, 8.225999],
  },
  {
    name: 'Dr. Uy Hospital',
    area: 'Poblacion',
    category: 'hospital',
    coordinates: [124.240532, 8.227282],
  },
  {
    name: 'Iligan Medical Center Hospital',
    area: 'Pala-o',
    category: 'hospital',
    coordinates: [124.249168, 8.230806],
  },
  {
    name: 'Adventist Medical Center',
    area: 'San Miguel',
    category: 'hospital',
    coordinates: [124.247376, 8.240753],
  },
  {
    name: 'Mercy Community Hospital',
    area: 'Camague',
    category: 'hospital',
    coordinates: [124.230886, 8.215024],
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
