import type { Hunt, Media } from './types';

/**
 * Format paczki zagadki (plik `.podchody.json`).
 * Ten sam format będzie później pobierany z chmury po kodzie QR.
 */
export const PACKAGE_FORMAT = 'podchody';
export const PACKAGE_VERSION = 1;

export interface HuntPackage {
  format: typeof PACKAGE_FORMAT;
  version: number;
  exportedAt: number;
  hunt: Hunt;
  media: Media[];
}

export function buildPackage(hunt: Hunt, media: Media[]): HuntPackage {
  return {
    format: PACKAGE_FORMAT,
    version: PACKAGE_VERSION,
    exportedAt: Date.now(),
    hunt,
    media,
  };
}

export class PackageError extends Error {}

const isObj = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);
const str = (v: unknown, fallback = '') => (typeof v === 'string' ? v : fallback);
const num = (v: unknown, fallback: number) =>
  typeof v === 'number' && Number.isFinite(v) ? v : fallback;

/** Waliduje i normalizuje zawartość pliku paczki. Rzuca `PackageError`. */
export function parsePackage(json: string): HuntPackage {
  let raw: unknown;
  try {
    raw = JSON.parse(json);
  } catch {
    throw new PackageError('Plik nie jest poprawnym plikiem JSON.');
  }
  if (!isObj(raw) || raw.format !== PACKAGE_FORMAT) {
    throw new PackageError('To nie jest paczka zagadki Podchodów.');
  }
  if (typeof raw.version !== 'number' || raw.version > PACKAGE_VERSION) {
    throw new PackageError('Paczka pochodzi z nowszej wersji aplikacji. Zaktualizuj aplikację.');
  }
  const h = raw.hunt;
  if (!isObj(h) || typeof h.id !== 'string' || !Array.isArray(h.points)) {
    throw new PackageError('Paczka jest uszkodzona (brak danych zagadki).');
  }
  const media: Media[] = (Array.isArray(raw.media) ? raw.media : [])
    .filter(isObj)
    .filter((m) => typeof m.id === 'string' && typeof m.data === 'string')
    .map((m) => ({ id: m.id as string, mime: str(m.mime, 'application/octet-stream'), data: m.data as string }));
  const mediaIds = new Set(media.map((m) => m.id));

  const points = h.points.filter(isObj).map((p, i) => {
    const lat = num(p.lat, NaN);
    const lng = num(p.lng, NaN);
    if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
      throw new PackageError(`Punkt ${i + 1} nie ma poprawnych współrzędnych.`);
    }
    const hints = (Array.isArray(p.hints) ? p.hints : []).filter(isObj).map((hint) => {
      const type = hint.type === 'image' || hint.type === 'audio' ? hint.type : 'text';
      const mediaId = typeof hint.mediaId === 'string' && mediaIds.has(hint.mediaId) ? hint.mediaId : null;
      return { id: str(hint.id), type, text: str(hint.text), mediaId } as const;
    });
    return {
      id: str(p.id),
      title: str(p.title),
      lat,
      lng,
      hitRadius: num(p.hitRadius, 15),
      warmRadius: num(p.warmRadius, 75),
      foundMessage: str(p.foundMessage),
      hints: hints.filter((x) => x.type === 'text' || x.mediaId !== null),
    };
  });

  if (points.some((p) => !p.id) || points.some((p) => p.hints.some((x) => !x.id))) {
    throw new PackageError('Paczka jest uszkodzona (brak identyfikatorów).');
  }

  return {
    format: PACKAGE_FORMAT,
    version: raw.version,
    exportedAt: num(raw.exportedAt, Date.now()),
    hunt: {
      id: h.id,
      title: str(h.title, 'Bez nazwy'),
      description: str(h.description),
      finalMessage: str(h.finalMessage),
      createdAt: num(h.createdAt, Date.now()),
      updatedAt: num(h.updatedAt, Date.now()),
      points,
    },
    media,
  };
}

export function packageFileName(title: string): string {
  const slug =
    title
      .normalize('NFD')
      .replace(/[̀-ͯ]/g, '')
      .replace(/ł/g, 'l')
      .replace(/Ł/g, 'L')
      .replace(/[^a-zA-Z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .toLowerCase() || 'zagadka';
  return `${slug}.podchody.json`;
}
