import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useState } from 'react';
import { getMedia } from '../lib/db';
import type { Media } from '../lib/types';

export function useMedia(id: string | null): Media | null {
  const db = useSQLiteContext();
  const [media, setMedia] = useState<Media | null>(null);
  useEffect(() => {
    let alive = true;
    setMedia(null);
    if (id) {
      getMedia(db, id).then((m) => {
        if (alive) setMedia(m);
      });
    }
    return () => {
      alive = false;
    };
  }, [db, id]);
  return media;
}
