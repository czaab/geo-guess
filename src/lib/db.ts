import type { SQLiteDatabase } from 'expo-sqlite';
import type { Hint, Hunt, HuntSummary, Media, Point, Progress } from './types';

export const DATABASE_NAME = 'podchody.db';
const SCHEMA_VERSION = 1;

export async function initializeDatabase(db: SQLiteDatabase) {
  await db.execAsync('PRAGMA journal_mode = WAL; PRAGMA foreign_keys = ON;');
  const row = await db.getFirstAsync<{ user_version: number }>('PRAGMA user_version');
  const version = row?.user_version ?? 0;
  if (version > SCHEMA_VERSION) {
    throw new Error('Baza danych pochodzi z nowszej wersji aplikacji.');
  }
  if (version === SCHEMA_VERSION) return;

  await db.withTransactionAsync(async () => {
    if (version < 1) {
      await db.execAsync(`
        CREATE TABLE hunts (
          id TEXT PRIMARY KEY NOT NULL,
          title TEXT NOT NULL,
          description TEXT NOT NULL DEFAULT '',
          final_message TEXT NOT NULL DEFAULT '',
          created_at INTEGER NOT NULL,
          updated_at INTEGER NOT NULL
        );
        CREATE TABLE points (
          id TEXT PRIMARY KEY NOT NULL,
          hunt_id TEXT NOT NULL REFERENCES hunts(id) ON DELETE CASCADE,
          position INTEGER NOT NULL,
          title TEXT NOT NULL DEFAULT '',
          lat REAL NOT NULL,
          lng REAL NOT NULL,
          hit_radius REAL NOT NULL,
          warm_radius REAL NOT NULL,
          found_message TEXT NOT NULL DEFAULT ''
        );
        CREATE INDEX points_hunt ON points(hunt_id, position);
        CREATE TABLE hints (
          id TEXT PRIMARY KEY NOT NULL,
          point_id TEXT NOT NULL REFERENCES points(id) ON DELETE CASCADE,
          position INTEGER NOT NULL,
          type TEXT NOT NULL,
          text TEXT NOT NULL DEFAULT '',
          media_id TEXT
        );
        CREATE INDEX hints_point ON hints(point_id, position);
        CREATE TABLE media (
          id TEXT PRIMARY KEY NOT NULL,
          mime TEXT NOT NULL,
          data TEXT NOT NULL,
          created_at INTEGER NOT NULL
        );
        CREATE TABLE progress (
          hunt_id TEXT PRIMARY KEY NOT NULL REFERENCES hunts(id) ON DELETE CASCADE,
          current_index INTEGER NOT NULL,
          found_at TEXT NOT NULL,
          started_at INTEGER NOT NULL,
          finished_at INTEGER
        );
      `);
    }
    await db.execAsync(`PRAGMA user_version = ${SCHEMA_VERSION}`);
  });
}

// ---------- Zagadki ----------

export async function listHunts(db: SQLiteDatabase): Promise<HuntSummary[]> {
  const rows = await db.getAllAsync<{
    id: string;
    title: string;
    description: string;
    updated_at: number;
    point_count: number;
    current_index: number | null;
    finished_at: number | null;
  }>(`
    SELECT h.id, h.title, h.description, h.updated_at,
      (SELECT COUNT(*) FROM points p WHERE p.hunt_id = h.id) AS point_count,
      pr.current_index, pr.finished_at
    FROM hunts h
    LEFT JOIN progress pr ON pr.hunt_id = h.id
    ORDER BY h.updated_at DESC
  `);
  return rows.map((r) => ({
    id: r.id,
    title: r.title,
    description: r.description,
    updatedAt: r.updated_at,
    pointCount: r.point_count,
    currentIndex: r.current_index,
    finishedAt: r.finished_at,
  }));
}

export async function getHunt(db: SQLiteDatabase, id: string): Promise<Hunt | null> {
  const h = await db.getFirstAsync<{
    id: string;
    title: string;
    description: string;
    final_message: string;
    created_at: number;
    updated_at: number;
  }>('SELECT * FROM hunts WHERE id = ?', id);
  if (!h) return null;

  const pointRows = await db.getAllAsync<{
    id: string;
    title: string;
    lat: number;
    lng: number;
    hit_radius: number;
    warm_radius: number;
    found_message: string;
  }>('SELECT * FROM points WHERE hunt_id = ? ORDER BY position', id);

  const hintRows = await db.getAllAsync<{
    id: string;
    point_id: string;
    type: Hint['type'];
    text: string;
    media_id: string | null;
  }>(
    `SELECT hi.* FROM hints hi JOIN points p ON p.id = hi.point_id
     WHERE p.hunt_id = ? ORDER BY hi.position`,
    id,
  );

  const points: Point[] = pointRows.map((p) => ({
    id: p.id,
    title: p.title,
    lat: p.lat,
    lng: p.lng,
    hitRadius: p.hit_radius,
    warmRadius: p.warm_radius,
    foundMessage: p.found_message,
    hints: hintRows
      .filter((x) => x.point_id === p.id)
      .map((x) => ({ id: x.id, type: x.type, text: x.text, mediaId: x.media_id })),
  }));

  return {
    id: h.id,
    title: h.title,
    description: h.description,
    finalMessage: h.final_message,
    createdAt: h.created_at,
    updatedAt: h.updated_at,
    points,
  };
}

/** Zapisuje całą zagadkę (nadpisuje punkty i podpowiedzi). */
export async function saveHunt(db: SQLiteDatabase, hunt: Hunt): Promise<void> {
  await db.withTransactionAsync(async () => {
    await writeHunt(db, hunt);
  });
}

async function writeHunt(db: SQLiteDatabase, hunt: Hunt) {
  await db.runAsync(
    `INSERT INTO hunts (id, title, description, final_message, created_at, updated_at)
     VALUES ($id, $title, $description, $final, $created, $updated)
     ON CONFLICT(id) DO UPDATE SET title = $title, description = $description,
       final_message = $final, updated_at = $updated`,
    {
      $id: hunt.id,
      $title: hunt.title,
      $description: hunt.description,
      $final: hunt.finalMessage,
      $created: hunt.createdAt,
      $updated: hunt.updatedAt,
    },
  );
  await db.runAsync('DELETE FROM points WHERE hunt_id = ?', hunt.id);
  for (const [pi, p] of hunt.points.entries()) {
    await db.runAsync(
      `INSERT INTO points (id, hunt_id, position, title, lat, lng, hit_radius, warm_radius, found_message)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      p.id,
      hunt.id,
      pi,
      p.title,
      p.lat,
      p.lng,
      p.hitRadius,
      p.warmRadius,
      p.foundMessage,
    );
    for (const [hi, h] of p.hints.entries()) {
      await db.runAsync(
        'INSERT INTO hints (id, point_id, position, type, text, media_id) VALUES (?, ?, ?, ?, ?, ?)',
        h.id,
        p.id,
        hi,
        h.type,
        h.text,
        h.mediaId,
      );
    }
  }
  await deleteOrphanMedia(db);
}

export async function deleteHunt(db: SQLiteDatabase, id: string): Promise<void> {
  await db.withTransactionAsync(async () => {
    await db.runAsync('DELETE FROM hunts WHERE id = ?', id);
    await deleteOrphanMedia(db);
  });
}

/** Usuwa pliki, do których nie odwołuje się żadna podpowiedź (starsze niż godzina). */
async function deleteOrphanMedia(db: SQLiteDatabase) {
  await db.runAsync(
    `DELETE FROM media WHERE created_at < ?
       AND id NOT IN (SELECT media_id FROM hints WHERE media_id IS NOT NULL)`,
    Date.now() - 60 * 60 * 1000,
  );
}

// ---------- Media ----------

export async function insertMedia(db: SQLiteDatabase, media: Media): Promise<void> {
  await db.runAsync(
    'INSERT OR REPLACE INTO media (id, mime, data, created_at) VALUES (?, ?, ?, ?)',
    media.id,
    media.mime,
    media.data,
    Date.now(),
  );
}

export async function getMedia(db: SQLiteDatabase, id: string): Promise<Media | null> {
  return db.getFirstAsync<Media>('SELECT id, mime, data FROM media WHERE id = ?', id);
}

export async function getMediaForHunt(db: SQLiteDatabase, hunt: Hunt): Promise<Media[]> {
  const ids = hunt.points.flatMap((p) => p.hints.map((h) => h.mediaId)).filter((x): x is string => !!x);
  const result: Media[] = [];
  for (const id of new Set(ids)) {
    const m = await getMedia(db, id);
    if (m) result.push(m);
  }
  return result;
}

/** Import paczki: zastępuje zagadkę o tym samym id i zeruje postęp gry. */
export async function importHunt(db: SQLiteDatabase, hunt: Hunt, media: Media[]): Promise<void> {
  await db.withTransactionAsync(async () => {
    for (const m of media) {
      await db.runAsync(
        'INSERT OR REPLACE INTO media (id, mime, data, created_at) VALUES (?, ?, ?, ?)',
        m.id,
        m.mime,
        m.data,
        Date.now(),
      );
    }
    await db.runAsync('DELETE FROM progress WHERE hunt_id = ?', hunt.id);
    await writeHunt(db, hunt);
  });
}

// ---------- Postęp gry ----------

export async function getProgress(db: SQLiteDatabase, huntId: string): Promise<Progress | null> {
  const r = await db.getFirstAsync<{
    hunt_id: string;
    current_index: number;
    found_at: string;
    started_at: number;
    finished_at: number | null;
  }>('SELECT * FROM progress WHERE hunt_id = ?', huntId);
  if (!r) return null;
  let foundAt: number[] = [];
  try {
    const parsed = JSON.parse(r.found_at);
    if (Array.isArray(parsed)) foundAt = parsed.filter((x) => typeof x === 'number');
  } catch {
    // uszkodzony wpis: traktujemy jak brak znalezionych punktów
  }
  return {
    huntId: r.hunt_id,
    currentIndex: r.current_index,
    foundAt,
    startedAt: r.started_at,
    finishedAt: r.finished_at,
  };
}

export async function saveProgress(db: SQLiteDatabase, p: Progress): Promise<void> {
  await db.runAsync(
    `INSERT OR REPLACE INTO progress (hunt_id, current_index, found_at, started_at, finished_at)
     VALUES (?, ?, ?, ?, ?)`,
    p.huntId,
    p.currentIndex,
    JSON.stringify(p.foundAt),
    p.startedAt,
    p.finishedAt,
  );
}

export async function resetProgress(db: SQLiteDatabase, huntId: string): Promise<void> {
  await db.runAsync('DELETE FROM progress WHERE hunt_id = ?', huntId);
}
