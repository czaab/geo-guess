export type HintType = 'text' | 'image' | 'audio';

export interface Hint {
  id: string;
  type: HintType;
  /** Treść tekstowa (dla typu `text`) albo podpis (dla obrazka / audio). */
  text: string;
  /** Identyfikator pliku w tabeli `media` (dla `image` i `audio`). */
  mediaId: string | null;
}

export interface Point {
  id: string;
  title: string;
  lat: number;
  lng: number;
  /** Promień (m), w którym punkt uznaje się za znaleziony. */
  hitRadius: number;
  /** Promień (m), w którym gracz dostaje komunikat „ciepło”. */
  warmRadius: number;
  /** Podpowiedzi prowadzące DO tego punktu. */
  hints: Hint[];
  /** Komunikat po znalezieniu punktu (opcjonalny). */
  foundMessage: string;
}

export interface Hunt {
  id: string;
  title: string;
  description: string;
  /** Gratulacje wyświetlane po dotarciu do skarbu (ostatniego punktu). */
  finalMessage: string;
  points: Point[];
  createdAt: number;
  updatedAt: number;
}

export interface HuntSummary {
  id: string;
  title: string;
  description: string;
  pointCount: number;
  updatedAt: number;
  currentIndex: number | null;
  finishedAt: number | null;
}

export interface Media {
  id: string;
  mime: string;
  /** Zawartość pliku w base64 (bez prefiksu `data:`). */
  data: string;
}

export interface Progress {
  huntId: string;
  currentIndex: number;
  foundAt: number[];
  startedAt: number;
  finishedAt: number | null;
}

export const DEFAULT_HIT_RADIUS = 15;
export const DEFAULT_WARM_RADIUS = 75;
