export type Feedback = 'cold' | 'warm' | 'hit';

const EARTH_RADIUS_M = 6371008.8;
const toRad = (deg: number) => (deg * Math.PI) / 180;

/** Odległość po kole wielkim (wzór haversine) w metrach. */
export function distanceMeters(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const dLat = toRad(b.lat - a.lat);
  const dLng = toRad(b.lng - a.lng);
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)));
}

/** Azymut (0–360°, od północy zgodnie z ruchem wskazówek) z punktu a do b. */
export function bearingDegrees(
  a: { lat: number; lng: number },
  b: { lat: number; lng: number },
): number {
  const y = Math.sin(toRad(b.lng - a.lng)) * Math.cos(toRad(b.lat));
  const x =
    Math.cos(toRad(a.lat)) * Math.sin(toRad(b.lat)) -
    Math.sin(toRad(a.lat)) * Math.cos(toRad(b.lat)) * Math.cos(toRad(b.lng - a.lng));
  return ((Math.atan2(y, x) * 180) / Math.PI + 360) % 360;
}

export function judge(distance: number, hitRadius: number, warmRadius: number): Feedback {
  if (distance <= hitRadius) return 'hit';
  if (distance <= Math.max(warmRadius, hitRadius)) return 'warm';
  return 'cold';
}

export function isValidLatLng(lat: number, lng: number): boolean {
  return (
    Number.isFinite(lat) && Number.isFinite(lng) && Math.abs(lat) <= 90 && Math.abs(lng) <= 180
  );
}

/** Parsuje liczbę z przecinkiem albo kropką dziesiętną. */
export function parseCoordinate(text: string): number {
  const normalized = text.trim().replace(',', '.');
  if (normalized === '') return NaN;
  return Number(normalized);
}
