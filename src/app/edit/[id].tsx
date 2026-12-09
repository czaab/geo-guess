import { randomUUID } from 'expo-crypto';
import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useMemo, useRef, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import MapView from '../../components/MapView';
import type { MapMarker } from '../../components/mapTypes';
import PointEditor from '../../components/PointEditor';
import { Button, Card, Field, Row, SectionTitle } from '../../components/ui';
import { deleteHunt, getHunt, getMediaForHunt, saveHunt } from '../../lib/db';
import { confirm, errorMessage, notify } from '../../lib/dialog';
import { shareTextFile } from '../../lib/files';
import { buildPackage, packageFileName } from '../../lib/package';
import { colors } from '../../lib/theme';
import { DEFAULT_HIT_RADIUS, DEFAULT_WARM_RADIUS, type Hunt, type Point } from '../../lib/types';

type Editing = { point: Point; index: number; isNew: boolean } | null;

export default function EditHuntScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const [hunt, setHunt] = useState<Hunt | null>(null);
  const [missing, setMissing] = useState(false);
  const [editing, setEditing] = useState<Editing>(null);
  const [saveState, setSaveState] = useState<'saved' | 'pending' | 'error'>('saved');
  const [exporting, setExporting] = useState(false);
  const dirty = useRef(false);
  const latest = useRef<Hunt | null>(null);
  latest.current = hunt;

  useEffect(() => {
    getHunt(db, id).then((h) => {
      if (h) setHunt(h);
      else setMissing(true);
    });
  }, [db, id]);

  // Autozapis: 600 ms po ostatniej zmianie.
  useEffect(() => {
    if (!hunt || !dirty.current) return;
    setSaveState('pending');
    const t = setTimeout(() => {
      saveHunt(db, hunt)
        .then(() => {
          dirty.current = false;
          setSaveState('saved');
        })
        .catch(() => setSaveState('error'));
    }, 600);
    return () => clearTimeout(t);
  }, [db, hunt]);

  // Zapis przy wyjściu z ekranu, jeśli autozapis nie zdążył.
  useEffect(
    () => () => {
      if (dirty.current && latest.current) saveHunt(db, latest.current).catch(() => undefined);
    },
    [db],
  );

  const update = (patch: Partial<Hunt> | ((h: Hunt) => Partial<Hunt>)) => {
    dirty.current = true;
    setHunt((cur) => {
      if (!cur) return cur;
      const p = typeof patch === 'function' ? patch(cur) : patch;
      return { ...cur, ...p, updatedAt: Date.now() };
    });
  };

  const markers: MapMarker[] = useMemo(
    () =>
      (hunt?.points ?? []).map((p, i, all) => ({
        id: p.id,
        lat: p.lat,
        lng: p.lng,
        kind: i === all.length - 1 ? 'treasure' : 'point',
        label: String(i + 1),
      })),
    [hunt?.points],
  );

  if (missing) {
    return (
      <View style={styles.center}>
        <Text>Nie znaleziono zagadki.</Text>
        <Button title="Wróć" onPress={() => router.back()} variant="ghost" />
      </View>
    );
  }
  if (!hunt) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  const addPoint = () => {
    const prev = hunt.points[hunt.points.length - 1];
    setEditing({
      isNew: true,
      index: hunt.points.length,
      point: {
        id: randomUUID(),
        title: '',
        lat: NaN,
        lng: NaN,
        hitRadius: prev?.hitRadius ?? DEFAULT_HIT_RADIUS,
        warmRadius: prev?.warmRadius ?? DEFAULT_WARM_RADIUS,
        hints: [],
        foundMessage: '',
      },
    });
  };

  const commitPoint = (p: Point) => {
    if (!editing) return;
    const { index, isNew } = editing;
    update((h) => {
      const points = [...h.points];
      if (isNew) points.push(p);
      else points[index] = p;
      return { points };
    });
    setEditing(null);
  };

  const movePoint = (i: number, dir: -1 | 1) =>
    update((h) => {
      const points = [...h.points];
      const j = i + dir;
      if (j < 0 || j >= points.length) return {};
      [points[i], points[j]] = [points[j], points[i]];
      return { points };
    });

  const removePoint = async (i: number) => {
    const ok = await confirm('Usunąć punkt?', `Punkt ${i + 1} i jego podpowiedzi zostaną usunięte.`, 'Usuń');
    if (ok) update((h) => ({ points: h.points.filter((_, k) => k !== i) }));
  };

  const exportPackage = async () => {
    if (hunt.points.length === 0) {
      notify('Pusta zagadka', 'Dodaj przynajmniej jeden punkt przed eksportem.');
      return;
    }
    setExporting(true);
    try {
      await saveHunt(db, hunt);
      dirty.current = false;
      setSaveState('saved');
      const media = await getMediaForHunt(db, hunt);
      const pkg = buildPackage(hunt, media);
      await shareTextFile(packageFileName(hunt.title), JSON.stringify(pkg));
    } catch (e) {
      notify('Eksport nie powiódł się', errorMessage(e));
    } finally {
      setExporting(false);
    }
  };

  const play = async () => {
    await saveHunt(db, hunt);
    dirty.current = false;
    setSaveState('saved');
    router.push(`/play/${hunt.id}`);
  };

  const remove = async () => {
    const ok = await confirm('Usunąć zagadkę?', `„${hunt.title}” zostanie trwale usunięta z tego urządzenia.`, 'Usuń');
    if (!ok) return;
    dirty.current = false;
    await deleteHunt(db, hunt.id);
    router.back();
  };

  const saveLabel =
    saveState === 'saved' ? '✓ Zapisano' : saveState === 'pending' ? 'Zapisywanie…' : '⚠ Błąd zapisu';

  return (
    <>
      <Stack.Screen
        options={{
          title: hunt.title || 'Edytor zagadki',
          headerRight: () => <Text style={styles.saveState}>{saveLabel}</Text>,
        }}
      />
      <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
        <Card>
          <Field label="Tytuł zagadki" value={hunt.title} onChangeText={(title) => update({ title })} />
          <Field
            label="Opis / wstęp dla graczy"
            value={hunt.description}
            onChangeText={(description) => update({ description })}
            multiline
            placeholder="np. Pirat Rudobrody ukrył skarb w parku. Odnajdź go!"
          />
          <Field
            label="Gratulacje na mecie"
            value={hunt.finalMessage}
            onChangeText={(finalMessage) => update({ finalMessage })}
            multiline
          />
        </Card>

        <SectionTitle>🗺 Trasa</SectionTitle>
        {hunt.points.length > 0 ? (
          <MapView markers={markers} route fitKey={`edit-${hunt.points.length}`} style={styles.map} />
        ) : null}
        <Text style={styles.muted}>
          Gracz dostaje podpowiedzi do punktu 1, po jego znalezieniu do punktu 2 i tak dalej. Ostatni punkt to skarb ★.
        </Text>

        {hunt.points.map((p, i) => {
          const treasure = i === hunt.points.length - 1;
          return (
            <Card key={p.id} style={styles.pointCard}>
              <View style={styles.pointHead}>
                <View style={[styles.badge, { backgroundColor: treasure ? colors.treasure : colors.cold }]}>
                  <Text style={styles.badgeText}>{treasure ? '★' : i + 1}</Text>
                </View>
                <View style={styles.flex}>
                  <Text style={styles.pointTitle}>{p.title || `Punkt ${i + 1}`}</Text>
                  <Text style={styles.muted}>
                    {p.hints.length} podp. · trafione ≤ {p.hitRadius} m · ciepło ≤ {p.warmRadius} m
                  </Text>
                </View>
              </View>
              <Row>
                <Button title="Edytuj" onPress={() => setEditing({ point: p, index: i, isNew: false })} />
                <Button title="↑" onPress={() => movePoint(i, -1)} variant="ghost" disabled={i === 0} />
                <Button
                  title="↓"
                  onPress={() => movePoint(i, 1)}
                  variant="ghost"
                  disabled={i === hunt.points.length - 1}
                />
                <Button title="Usuń" onPress={() => removePoint(i)} variant="danger" />
              </Row>
            </Card>
          );
        })}

        <Button title="+ Dodaj punkt" onPress={addPoint} big />

        <SectionTitle>📤 Udostępnianie i test</SectionTitle>
        <Card>
          <Text style={styles.muted}>
            Paczka to jeden plik ze wszystkimi punktami, zdjęciami i nagraniami. Wyślij ją graczom (np. przez
            komunikator), a oni wczytają ją przyciskiem „Wczytaj paczkę”.
          </Text>
          <Button title="📤 Eksportuj paczkę" onPress={exportPackage} loading={exporting} variant="secondary" />
          <Button title="▶ Przetestuj grę" onPress={play} variant="secondary" disabled={hunt.points.length === 0} />
          <Button title="Usuń zagadkę" onPress={remove} variant="danger" />
        </Card>
      </ScrollView>

      {editing ? (
        <PointEditor
          point={editing.point}
          index={editing.index}
          isTreasure={editing.isNew || editing.index === hunt.points.length - 1}
          others={hunt.points.filter((p) => p.id !== editing.point.id)}
          previous={editing.index > 0 ? hunt.points[editing.index - 1] : null}
          onDone={commitPoint}
          onCancel={() => setEditing(null)}
        />
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12 },
  content: { padding: 16, gap: 12, paddingBottom: 48, maxWidth: 720, width: '100%', alignSelf: 'center' },
  map: { height: 260 },
  muted: { color: colors.muted, fontSize: 13 },
  saveState: { color: colors.muted, fontSize: 13, marginRight: 8 },
  pointCard: { gap: 10 },
  pointHead: { flexDirection: 'row', gap: 12, alignItems: 'center' },
  badge: { width: 34, height: 34, borderRadius: 17, alignItems: 'center', justifyContent: 'center' },
  badgeText: { color: '#fff', fontWeight: '800' },
  pointTitle: { fontSize: 16, fontWeight: '700', color: colors.text },
  flex: { flex: 1 },
});
