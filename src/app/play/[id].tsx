import { router, Stack, useLocalSearchParams } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useEffect, useMemo, useState } from 'react';
import { ActivityIndicator, ScrollView, StyleSheet, Text, View } from 'react-native';
import HintView from '../../components/HintView';
import MapView from '../../components/MapView';
import type { MapMarker } from '../../components/mapTypes';
import { Button, Card } from '../../components/ui';
import { getHunt, getProgress, resetProgress, saveProgress } from '../../lib/db';
import { confirm, errorMessage, notify } from '../../lib/dialog';
import { distanceMeters, judge, type Feedback } from '../../lib/geo';
import { getCurrentFix, type Fix } from '../../lib/location';
import { colors, feedbackStyle } from '../../lib/theme';
import type { Hunt, Progress } from '../../lib/types';

const WEAK_GPS_METERS = 25;

function formatDuration(ms: number) {
  const min = Math.max(1, Math.round(ms / 60000));
  if (min < 60) return `${min} min`;
  return `${Math.floor(min / 60)} h ${min % 60} min`;
}

export default function PlayScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const db = useSQLiteContext();
  const [hunt, setHunt] = useState<Hunt | null>(null);
  const [progress, setProgress] = useState<Progress | null>(null);
  const [missing, setMissing] = useState(false);
  const [checking, setChecking] = useState(false);
  const [feedback, setFeedback] = useState<{ result: Feedback; accuracy: number | null } | null>(null);
  const [lastFix, setLastFix] = useState<Fix | null>(null);
  const [justFound, setJustFound] = useState(false);

  useEffect(() => {
    (async () => {
      const h = await getHunt(db, id);
      if (!h) {
        setMissing(true);
        return;
      }
      let p = await getProgress(db, id);
      if (!p) {
        p = { huntId: id, currentIndex: 0, foundAt: [], startedAt: Date.now(), finishedAt: null };
        await saveProgress(db, p);
      }
      // Zagadka mogła zostać zmieniona w edytorze: pilnujemy zakresu.
      if (p.currentIndex > h.points.length) p = { ...p, currentIndex: h.points.length };
      if (p.currentIndex >= h.points.length && !p.finishedAt && h.points.length > 0) {
        p = { ...p, finishedAt: Date.now() };
      }
      setHunt(h);
      setProgress(p);
    })().catch((e) => notify('Błąd', errorMessage(e)));
  }, [db, id]);

  const total = hunt?.points.length ?? 0;
  const index = progress?.currentIndex ?? 0;
  const finished = !!progress?.finishedAt;
  // Po trafieniu, zanim gracz przejdzie dalej, pokazujemy znaleziony punkt na mapie.
  const foundCount = justFound ? index + 1 : index;

  const markers: MapMarker[] = useMemo(() => {
    if (!hunt) return [];
    const list: MapMarker[] = hunt.points.slice(0, finished ? total : foundCount).map((p, i) => ({
      id: p.id,
      lat: p.lat,
      lng: p.lng,
      kind: i === total - 1 ? 'treasure' : 'found',
      label: String(i + 1),
    }));
    if (lastFix && !finished) list.push({ id: 'me', lat: lastFix.lat, lng: lastFix.lng, kind: 'me' });
    return list;
  }, [hunt, foundCount, finished, total, lastFix]);

  if (missing) {
    return (
      <View style={styles.center}>
        <Text>Nie znaleziono zagadki.</Text>
        <Button title="Wróć" onPress={() => router.back()} variant="ghost" />
      </View>
    );
  }
  if (!hunt || !progress) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primary} />
      </View>
    );
  }

  const current = hunt.points[index];
  const isTreasure = index === total - 1;

  const check = async () => {
    if (!current) return;
    setChecking(true);
    setFeedback(null);
    try {
      const fix = await getCurrentFix();
      setLastFix(fix);
      const d = distanceMeters(fix, current);
      const result = judge(d, current.hitRadius, current.warmRadius);
      setFeedback({ result, accuracy: fix.accuracy });
      if (result === 'hit') setJustFound(true);
    } catch (e) {
      notify('Nie udało się sprawdzić pozycji', errorMessage(e));
    } finally {
      setChecking(false);
    }
  };

  const advance = async () => {
    const nextIndex = index + 1;
    const done = nextIndex >= total;
    const next: Progress = {
      ...progress,
      currentIndex: nextIndex,
      foundAt: [...progress.foundAt.slice(0, index), Date.now()],
      finishedAt: done ? Date.now() : null,
    };
    await saveProgress(db, next);
    setProgress(next);
    setJustFound(false);
    setFeedback(null);
  };

  const restart = async () => {
    const ok = await confirm('Zacząć od nowa?', 'Postęp w tej zagadce zostanie wyzerowany.', 'Od nowa');
    if (!ok) return;
    await resetProgress(db, hunt.id);
    const p: Progress = { huntId: hunt.id, currentIndex: 0, foundAt: [], startedAt: Date.now(), finishedAt: null };
    await saveProgress(db, p);
    setProgress(p);
    setFeedback(null);
    setJustFound(false);
    setLastFix(null);
  };

  const header = <Stack.Screen options={{ title: hunt.title }} />;

  if (total === 0) {
    return (
      <View style={styles.center}>
        {header}
        <Text>Ta zagadka nie ma jeszcze żadnych punktów.</Text>
      </View>
    );
  }

  if (finished) {
    return (
      <ScrollView contentContainerStyle={styles.content}>
        {header}
        <Card style={styles.finale}>
          <Text style={styles.trophy}>🏆</Text>
          <Text style={styles.finaleTitle}>Gratulacje!</Text>
          <Text style={styles.finaleText}>{hunt.finalMessage || 'Dotarliście do skarbu!'}</Text>
          <Text style={styles.muted}>
            Znalezione punkty: {total} · Czas: {formatDuration((progress.finishedAt ?? Date.now()) - progress.startedAt)}
          </Text>
        </Card>
        <MapView markers={markers} route fitKey="finale" style={styles.map} />
        <Button title="Zagraj od nowa" onPress={restart} variant="secondary" />
        <Button title="Wróć do listy" onPress={() => router.back()} variant="ghost" />
      </ScrollView>
    );
  }

  const fb = feedback ? feedbackStyle[feedback.result] : null;

  return (
    <ScrollView contentContainerStyle={styles.content}>
      {header}
      {index === 0 && hunt.description && !justFound ? (
        <Card>
          <Text style={styles.intro}>{hunt.description}</Text>
        </Card>
      ) : null}

      <View style={styles.progressRow}>
        <Text style={styles.stepLabel}>
          {isTreasure ? '★ Ostatni etap: skarb!' : `Punkt ${index + 1} z ${total}`}
        </Text>
        <View style={styles.dots}>
          {hunt.points.map((p, i) => (
            <View
              key={p.id}
              style={[
                styles.dot,
                i < foundCount && { backgroundColor: colors.hit },
                i === index && !justFound && { borderColor: colors.warm, borderWidth: 2 },
              ]}
            />
          ))}
        </View>
      </View>

      {justFound ? (
        <Card style={[styles.foundCard, { borderColor: colors.hit }]}>
          <Text style={styles.foundEmoji}>{isTreasure ? '💰' : '🎯'}</Text>
          <Text style={[styles.foundTitle, { color: colors.hit }]}>
            {isTreasure ? 'Skarb odnaleziony!' : 'Trafione!'}
          </Text>
          {current.foundMessage ? <Text style={styles.finaleText}>{current.foundMessage}</Text> : null}
          <Button title={isTreasure ? 'Zobacz gratulacje 🎉' : 'Następna podpowiedź →'} onPress={advance} big />
        </Card>
      ) : (
        <>
          <Card>
            <Text style={styles.cardLabel}>💡 Podpowiedź</Text>
            {current.hints.map((h) => (
              <HintView key={h.id} hint={h} />
            ))}
          </Card>

          {fb && feedback ? (
            <View style={[styles.feedback, { backgroundColor: fb.color }]}>
              <Text style={styles.feedbackTitle}>
                {fb.emoji} {fb.label}
              </Text>
              <Text style={styles.feedbackText}>{fb.text}</Text>
              {feedback.accuracy !== null && feedback.accuracy > WEAK_GPS_METERS ? (
                <Text style={styles.feedbackNote}>
                  Słaby sygnał GPS (±{Math.round(feedback.accuracy)} m). Wyjdź na otwartą przestrzeń i sprawdź
                  ponownie.
                </Text>
              ) : null}
            </View>
          ) : null}

          <Button title="📍 Sprawdź, czy to tu" onPress={check} loading={checking} big />
        </>
      )}

      {markers.length > 0 ? (
        <>
          <Text style={styles.cardLabel}>🗺 Odkryte punkty</Text>
          <MapView markers={markers} route fitKey={`play-${foundCount}`} style={styles.map} />
        </>
      ) : (
        <Text style={styles.muted}>Odnalezione punkty będą pojawiać się na mapie.</Text>
      )}

      <Button title="Zacznij od nowa" onPress={restart} variant="ghost" />
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: 12, padding: 24 },
  content: { padding: 16, gap: 14, paddingBottom: 48, maxWidth: 720, width: '100%', alignSelf: 'center' },
  intro: { fontSize: 16, lineHeight: 23, color: colors.text, fontStyle: 'italic' },
  progressRow: { gap: 8 },
  stepLabel: { fontSize: 22, fontWeight: '800', color: colors.text },
  dots: { flexDirection: 'row', gap: 6, flexWrap: 'wrap' },
  dot: { width: 14, height: 14, borderRadius: 7, backgroundColor: colors.border },
  cardLabel: { fontSize: 14, fontWeight: '700', color: colors.muted, textTransform: 'uppercase' },
  feedback: { borderRadius: 14, padding: 18, gap: 4 },
  feedbackTitle: { color: '#fff', fontSize: 26, fontWeight: '800' },
  feedbackText: { color: '#fff', fontSize: 16 },
  feedbackNote: { color: '#fff', fontSize: 13, marginTop: 6, opacity: 0.9 },
  foundCard: { alignItems: 'center', borderWidth: 2, paddingVertical: 24 },
  foundEmoji: { fontSize: 56 },
  foundTitle: { fontSize: 28, fontWeight: '800' },
  map: { height: 300 },
  muted: { color: colors.muted, fontSize: 13, textAlign: 'center' },
  finale: { alignItems: 'center', paddingVertical: 28, borderColor: colors.treasure, borderWidth: 2 },
  trophy: { fontSize: 72 },
  finaleTitle: { fontSize: 32, fontWeight: '800', color: colors.treasure },
  finaleText: { fontSize: 17, textAlign: 'center', color: colors.text, lineHeight: 24 },
});
