import { describe, it, expect } from 'vitest';
import {
  speakableRouteCode,
  formatPlaceForSpeech,
  formatWalkForSpeech,
  formatRideKmForSpeech,
  buildSpokenDirections,
  pickBestVoice,
  rankVoices,
  formatVoiceLabel,
  VoiceOption,
} from '@/lib/voice';
import { TripResult } from '@/lib/find-rides';

const SAMPLE_TRIP: TripResult = {
  id: '6C->7A',
  passengerType: 'student',
  transfers: 1,
  totalFare: 26,
  totalRideKm: 3.4,
  totalWalkMeters: 310,
  walkAfterLastMeters: 95,
  legs: [
    {
      routeCode: '6C',
      routeName: 'Noria - Ubaldo Laya',
      routeColor: '#F97316',
      boardPoint: [124.24, 8.22],
      alightPoint: [124.245, 8.23],
      rideKm: 1.4,
      fare: 13,
      walkBeforeMeters: 87,
      rideCoords: [
        [124.24, 8.22],
        [124.245, 8.23],
      ],
    },
    {
      routeCode: '7A',
      routeName: 'Tambo Gerona',
      routeColor: '#10B981',
      boardPoint: [124.246, 8.231],
      alightPoint: [124.244, 8.242],
      rideKm: 2.0,
      fare: 13,
      walkBeforeMeters: 128,
      rideCoords: [
        [124.246, 8.231],
        [124.244, 8.242],
      ],
    },
  ],
};

describe('Natural Voice Readout', () => {
  it('formats route codes, acronyms, and dashes into natural speech', () => {
    expect(speakableRouteCode('6C')).toBe('6 C');
    expect(speakableRouteCode('1b')).toBe('1 B');
    expect(formatPlaceForSpeech('MSU-IIT Main Gate', 'en')).toBe(
      'M S U, I I T Main Gate'
    );
    expect(formatPlaceForSpeech('Noria - Ubaldo Laya', 'en')).toBe(
      'Noria to Ubaldo Laya'
    );
    expect(formatPlaceForSpeech('Noria - Ubaldo Laya', 'ceb')).toBe(
      'Noria padulong Ubaldo Laya'
    );
    expect(formatPlaceForSpeech('Brgy. Tibanga, St. Michael Ave.', 'en')).toBe(
      'Barangay Tibanga, Saint Michael Avenue'
    );
  });

  it('rounds walking and riding distances naturally', () => {
    expect(formatWalkForSpeech(87, 'en')).toBe('about 90 meters');
    expect(formatWalkForSpeech(87, 'ceb')).toBe('mga 90 metros');
    expect(formatRideKmForSpeech(0.42, 'en')).toBe('about 400 meters');
    expect(formatRideKmForSpeech(1.0, 'en')).toBe('about 1 kilometer');
    expect(formatRideKmForSpeech(2.4, 'en')).toBe('about 2.4 kilometers');
  });

  it('builds conversational English and Bisaya step-by-step segments', () => {
    const enSegs = buildSpokenDirections(
      SAMPLE_TRIP,
      'Iligan City Hall',
      'MSU-IIT',
      'en',
      '14–20 min'
    );
    expect(enSegs).toHaveLength(6); // intro + (walk + ride) * 2 + final walk
    expect(enSegs[0].text).toContain('M S U, I I T');
    expect(enSegs[0].text).toContain('26 pesos');
    expect(enSegs[2].text).toContain('jeepney 6 C, Noria to Ubaldo Laya');
    expect(enSegs[5].text).toContain('Have a safe trip');

    const cebSegs = buildSpokenDirections(
      SAMPLE_TRIP,
      'Iligan City Hall',
      'MSU-IIT',
      'ceb'
    );
    expect(cebSegs).toHaveLength(6);
    expect(cebSegs[0].text).toContain('26 pesos');
    expect(cebSegs[4].text).toContain('lugar lang');
    expect(cebSegs[5].text).toContain('Amping sa biyahe');
  });

  it('ranks Neural/Natural/Google voices ahead of robotic legacy system voices', () => {
    const voices: VoiceOption[] = [
      { name: 'Microsoft David - English (United States)', lang: 'en-US' },
      { name: 'Google US English', lang: 'en-US' },
      { name: 'Microsoft Aria Online (Natural) - English (United States)', lang: 'en-US' },
      { name: 'Microsoft Rosa Online (Natural) - Filipino (Philippines)', lang: 'fil-PH' },
    ];

    const bestEn = pickBestVoice(voices, 'en');
    expect(bestEn?.name).toContain('Aria');

    const bestCeb = pickBestVoice(voices, 'ceb');
    expect(bestCeb?.name).toContain('Rosa');

    const rankedEn = rankVoices(voices, 'en');
    expect(rankedEn[0].name).toContain('Aria');
    expect(rankedEn[rankedEn.length - 1].name).toContain('David');

    expect(formatVoiceLabel(voices[2])).toBe('Aria (Natural)');
  });
});
