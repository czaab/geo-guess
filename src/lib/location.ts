import * as Location from 'expo-location';
import { Platform } from 'react-native';

export interface Fix {
  lat: number;
  lng: number;
  /** Dokładność w metrach (jeśli znana). */
  accuracy: number | null;
}

/**
 * Na webie expo-location wywołuje getCurrentPosition z `maximumAge: Infinity`,
 * czyli zwraca zapamiętaną pozycję. Do gry potrzebna jest świeża, więc pytamy przeglądarkę wprost.
 */
function getWebFix(): Promise<Fix> {
  return new Promise((resolve, reject) => {
    if (!('geolocation' in navigator)) {
      reject(new Error('Ta przeglądarka nie udostępnia lokalizacji.'));
      return;
    }
    navigator.geolocation.getCurrentPosition(
      (pos) =>
        resolve({ lat: pos.coords.latitude, lng: pos.coords.longitude, accuracy: pos.coords.accuracy ?? null }),
      (err) =>
        reject(
          new Error(
            err.code === err.PERMISSION_DENIED
              ? 'Aplikacja potrzebuje dostępu do lokalizacji. Zezwól na nią w ustawieniach przeglądarki.'
              : 'Nie udało się ustalić pozycji. Spróbuj ponownie na otwartej przestrzeni.',
          ),
        ),
      { enableHighAccuracy: true, maximumAge: 0, timeout: 20000 },
    );
  });
}

export async function getCurrentFix(): Promise<Fix> {
  if (Platform.OS === 'web') return getWebFix();
  const perm = await Location.requestForegroundPermissionsAsync();
  if (!perm.granted) {
    throw new Error('Aplikacja potrzebuje dostępu do lokalizacji. Włącz go w ustawieniach.');
  }
  const pos = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Highest });
  return {
    lat: pos.coords.latitude,
    lng: pos.coords.longitude,
    accuracy: pos.coords.accuracy ?? null,
  };
}
