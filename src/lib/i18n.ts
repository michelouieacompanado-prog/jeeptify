export type Language = 'en' | 'ceb';

export const LANG_STORAGE_KEY = 'jeeptify:lang';

export interface Strings {
  routesTab: string;
  findTab: string;
  fareTable: string;
  aboutData: string;
  allRoutes: string;
  allTripOptions: string;
  estimatedFare: string;
  fareNotAvailable: string;
  fareDisclaimer: string;
  walkToRoad: (meters: number, place: string) => string;
  walkTransfer: (meters: number, code: string) => string;
  walkToDest: (meters: number, place: string) => string;
  boardJeep: (code: string, name: string) => string;
  rideAbout: (km: string) => string;
  getOffNear: (place: string) => string;
  stepByStep: string;
  startRideMode: string;
  stopRideMode: string;
  approachingStop: (meters: number) => string;
  distanceToDropOff: (meters: number) => string;
  nearDropOffAlert: string;
  regular: string;
  student: string;
  senior: string;
  pwd: string;
  nearMe: string;
  hidePanel: string;
  menu: string;
}

const EN: Strings = {
  routesTab: 'Routes',
  findTab: 'Find jeepney',
  fareTable: 'Fare table',
  aboutData: 'About & Data',
  allRoutes: 'All routes',
  allTripOptions: 'All trip options',
  estimatedFare: 'Estimated fare',
  fareNotAvailable: 'Fare not available',
  fareDisclaimer:
    "Estimate only. The driver's collected fare and a valid ID decide the final amount.",
  walkToRoad: (m, p) => `Walk ${m} m to the road near ${p}`,
  walkTransfer: (m, code) => `Walk ${m} m to transfer to ${code}`,
  walkToDest: (m, p) => `Walk ${m} m to ${p}`,
  boardJeep: (code, name) => `Board ${code} (${name})`,
  rideAbout: (km) => `Ride about ${km} km`,
  getOffNear: (p) => `Get off near ${p}`,
  stepByStep: 'Step-by-step directions',
  startRideMode: 'Start Ride Mode',
  stopRideMode: 'Stop Ride Mode',
  approachingStop: (m) => `Almost there — ${m} m to drop-off!`,
  distanceToDropOff: (m) => `${m} m to drop-off`,
  nearDropOffAlert: 'Get ready to get off soon!',
  regular: 'Regular',
  student: 'Student',
  senior: 'Senior',
  pwd: 'PWD',
  nearMe: 'Near me',
  hidePanel: 'Hide panel',
  menu: 'Menu',
};

const CEB: Strings = {
  routesTab: 'Mga Ruta',
  findTab: 'Pangita og jeep',
  fareTable: 'Talaan sa plete',
  aboutData: 'Bahin ug Data',
  allRoutes: 'Tanang ruta',
  allTripOptions: 'Tanang opsyon',
  estimatedFare: 'Banabana nga plete',
  fareNotAvailable: 'Walay datos sa plete',
  fareDisclaimer:
    'Banabana lang kini. Ang tinuod nga plete magdepende sa drayber ug balido nga ID.',
  walkToRoad: (m, p) => `Laktaw og ${m} m padulong sa dalan duol sa ${p}`,
  walkTransfer: (m, code) => `Laktaw og ${m} m aron mobalhin sa ${code}`,
  walkToDest: (m, p) => `Laktaw og ${m} m padulong sa ${p}`,
  boardJeep: (code, name) => `Sakay og ${code} (${name})`,
  rideAbout: (km) => `Sakay og mga ${km} km`,
  getOffNear: (p) => `Naog duol sa ${p}`,
  stepByStep: 'Mga lakang sa biyahe',
  startRideMode: 'Sugdi ang Ride Mode',
  stopRideMode: 'Hunonga ang Ride Mode',
  approachingStop: (m) => `Hapit na — ${m} m na lang!`,
  distanceToDropOff: (m) => `${m} m padulong sa naogan`,
  nearDropOffAlert: 'Andam na sa pagnaog!',
  regular: 'Regular',
  student: 'Estudyante',
  senior: 'Senior',
  pwd: 'PWD',
  nearMe: 'Duol nako',
  hidePanel: 'Tagoa',
  menu: 'Menu',
};

export function getStrings(lang: Language): Strings {
  return lang === 'ceb' ? CEB : EN;
}

export function loadLanguage(): Language {
  if (typeof window === 'undefined') return 'en';
  try {
    const val = window.localStorage.getItem(LANG_STORAGE_KEY);
    return val === 'ceb' ? 'ceb' : 'en';
  } catch {
    return 'en';
  }
}

export function saveLanguage(lang: Language): void {
  if (typeof window === 'undefined') return;
  try {
    window.localStorage.setItem(LANG_STORAGE_KEY, lang);
  } catch {
    // Ignore storage errors
  }
}
