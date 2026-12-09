import type { StyleProp, ViewStyle } from 'react-native';

export type MarkerKind = 'point' | 'selected' | 'found' | 'treasure' | 'me';

export interface MapMarker {
  id: string;
  lat: number;
  lng: number;
  kind: MarkerKind;
  /** Krótki tekst w pinezce, np. numer punktu. */
  label?: string;
  /** Promień trafienia (m), rysowany jako koło. */
  hitRadius?: number;
  /** Promień „ciepło” (m), rysowany jako przerywane koło. */
  warmRadius?: number;
}

export interface MapViewProps {
  markers: MapMarker[];
  /** Łączy pinezki (poza „me”) linią w podanej kolejności. */
  route?: boolean;
  /** Mapa dopasowuje widok do pinezek, gdy zmieni się ta wartość. */
  fitKey?: string;
  onPress?: (lat: number, lng: number) => void;
  style?: StyleProp<ViewStyle>;
}

export interface MapData {
  markers: MapMarker[];
  route: boolean;
  fitKey: string;
}
