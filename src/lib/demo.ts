import { randomUUID } from 'expo-crypto';
import { DEFAULT_HIT_RADIUS, DEFAULT_WARM_RADIUS, type Hunt } from './types';

/** Przesuwa punkt o `meters` w kierunku `bearing` (stopnie). */
function offset(lat: number, lng: number, meters: number, bearing: number) {
  const R = 6371008.8;
  const d = meters / R;
  const b = (bearing * Math.PI) / 180;
  const la1 = (lat * Math.PI) / 180;
  const lo1 = (lng * Math.PI) / 180;
  const la2 = Math.asin(Math.sin(la1) * Math.cos(d) + Math.cos(la1) * Math.sin(d) * Math.cos(b));
  const lo2 =
    lo1 + Math.atan2(Math.sin(b) * Math.sin(d) * Math.cos(la1), Math.cos(d) - Math.sin(la1) * Math.sin(la2));
  return { lat: (la2 * 180) / Math.PI, lng: (lo2 * 180) / Math.PI };
}

/** Krótka trasa testowa wokół podanej pozycji (3 punkty, ok. 40–60 m od siebie). */
export function buildDemoHunt(lat: number, lng: number): Hunt {
  const now = Date.now();
  const p1 = offset(lat, lng, 40, 0);
  const p2 = offset(p1.lat, p1.lng, 50, 90);
  const p3 = offset(p2.lat, p2.lng, 60, 200);
  const point = (title: string, pos: { lat: number; lng: number }, hint: string, found: string) => ({
    id: randomUUID(),
    title,
    lat: pos.lat,
    lng: pos.lng,
    hitRadius: DEFAULT_HIT_RADIUS,
    warmRadius: DEFAULT_WARM_RADIUS,
    foundMessage: found,
    hints: [{ id: randomUUID(), type: 'text' as const, text: hint, mediaId: null }],
  });
  return {
    id: randomUUID(),
    title: 'Przykładowe podchody',
    description: 'Krótka trasa testowa wygenerowana wokół miejsca, w którym ją utworzono.',
    finalMessage: 'Skarb odnaleziony! Tak wyglądają podchody: teraz stwórz własną trasę w edytorze.',
    createdAt: now,
    updatedAt: now,
    points: [
      point('Start', p1, 'Idź na północ (azymut 0°) około 40 metrów.', 'Świetnie! Pierwszy punkt zaliczony.'),
      point('Zakręt', p2, 'Teraz skręć na wschód (azymut 90°) i przejdź około 50 metrów.', 'Dobrze Ci idzie!'),
      point('Skarb', p3, 'Ostatni odcinek: azymut 200°, około 60 metrów. Tam czeka skarb!', ''),
    ],
  };
}

export function blankHunt(): Hunt {
  const now = Date.now();
  return {
    id: randomUUID(),
    title: 'Nowa zagadka',
    description: '',
    finalMessage: 'Gratulacje! Dotarliście do skarbu!',
    createdAt: now,
    updatedAt: now,
    points: [],
  };
}
