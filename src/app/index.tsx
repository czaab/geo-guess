import { router, useFocusEffect } from 'expo-router';
import { useSQLiteContext } from 'expo-sqlite';
import { useCallback, useState } from 'react';
import { FlatList, StyleSheet, Text, View } from 'react-native';
import { Button, Card, Row } from '../components/ui';
import { importHunt, listHunts, saveHunt } from '../lib/db';
import { blankHunt, buildDemoHunt } from '../lib/demo';
import { errorMessage, notify } from '../lib/dialog';
import { pickTextFile } from '../lib/files';
import { getCurrentFix } from '../lib/location';
import { parsePackage } from '../lib/package';
import { colors } from '../lib/theme';
import type { HuntSummary } from '../lib/types';

function statusText(h: HuntSummary) {
  if (h.finishedAt) return '🏆 Ukończona';
  if (h.currentIndex !== null) return `W trakcie: punkt ${Math.min(h.currentIndex + 1, h.pointCount)} z ${h.pointCount}`;
  return 'Nierozpoczęta';
}

const pointsLabel = (n: number) =>
  n === 1 ? '1 punkt' : n % 10 >= 2 && n % 10 <= 4 && (n % 100 < 10 || n % 100 >= 20) ? `${n} punkty` : `${n} punktów`;

export default function HomeScreen() {
  const db = useSQLiteContext();
  const [hunts, setHunts] = useState<HuntSummary[] | null>(null);
  const [busy, setBusy] = useState<string | null>(null);

  const reload = useCallback(() => {
    listHunts(db).then(setHunts).catch((e) => notify('Błąd bazy danych', errorMessage(e)));
  }, [db]);

  useFocusEffect(reload);

  const create = async () => {
    const hunt = blankHunt();
    await saveHunt(db, hunt);
    router.push(`/edit/${hunt.id}`);
  };

  const importPackage = async () => {
    setBusy('import');
    try {
      const text = await pickTextFile();
      if (text === null) return;
      const pkg = parsePackage(text);
      await importHunt(db, pkg.hunt, pkg.media);
      reload();
      notify('Wczytano zagadkę', `„${pkg.hunt.title}” jest gotowa do gry.`);
    } catch (e) {
      notify('Nie udało się wczytać paczki', errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  const createDemo = async () => {
    setBusy('demo');
    try {
      const fix = await getCurrentFix();
      const hunt = buildDemoHunt(fix.lat, fix.lng);
      await saveHunt(db, hunt);
      reload();
    } catch (e) {
      notify('Nie udało się utworzyć przykładu', errorMessage(e));
    } finally {
      setBusy(null);
    }
  };

  return (
    <FlatList
      contentContainerStyle={styles.container}
      data={hunts ?? []}
      keyExtractor={(h) => h.id}
      ListHeaderComponent={
        <View style={styles.header}>
          <Text style={styles.title}>🧭 Podchody</Text>
          <Text style={styles.subtitle}>
            Twórz trasy z podpowiedziami i szukajcie skarbu w terenie.
          </Text>
          <Row>
            <Button title="+ Nowa zagadka" onPress={create} style={styles.flex} />
            <Button
              title="📂 Wczytaj paczkę"
              onPress={importPackage}
              variant="secondary"
              loading={busy === 'import'}
              style={styles.flex}
            />
          </Row>
        </View>
      }
      ListEmptyComponent={
        hunts ? (
          <Card>
            <Text style={styles.emptyTitle}>Nie masz jeszcze żadnej zagadki</Text>
            <Text style={styles.muted}>
              Utwórz nową w edytorze, wczytaj paczkę od znajomego albo wygeneruj krótką trasę testową wokół
              siebie.
            </Text>
            <Button
              title="✨ Utwórz przykład wokół mnie"
              onPress={createDemo}
              variant="secondary"
              loading={busy === 'demo'}
            />
          </Card>
        ) : undefined
      }
      renderItem={({ item }) => (
        <Card style={styles.item}>
          <Text style={styles.itemTitle}>{item.title || 'Bez nazwy'}</Text>
          {item.description ? (
            <Text style={styles.muted} numberOfLines={2}>
              {item.description}
            </Text>
          ) : null}
          <Text style={styles.meta}>
            {pointsLabel(item.pointCount)} · {statusText(item)}
          </Text>
          <Row>
            <Button
              title="▶ Graj"
              onPress={() => router.push(`/play/${item.id}`)}
              disabled={item.pointCount === 0}
              style={styles.flex}
            />
            <Button
              title="✏️ Edytuj"
              onPress={() => router.push(`/edit/${item.id}`)}
              variant="secondary"
              style={styles.flex}
            />
          </Row>
        </Card>
      )}
      ListFooterComponent={
        hunts && hunts.length > 0 ? (
          <Button
            title="✨ Utwórz przykład wokół mnie"
            onPress={createDemo}
            variant="ghost"
            loading={busy === 'demo'}
          />
        ) : undefined
      }
    />
  );
}

const styles = StyleSheet.create({
  container: { padding: 16, gap: 12, maxWidth: 720, width: '100%', alignSelf: 'center' },
  header: { gap: 10, marginBottom: 4 },
  title: { fontSize: 30, fontWeight: '800', color: colors.text },
  subtitle: { fontSize: 15, color: colors.muted },
  flex: { flexGrow: 1 },
  item: { gap: 8 },
  itemTitle: { fontSize: 19, fontWeight: '700', color: colors.text },
  meta: { fontSize: 13, color: colors.primary, fontWeight: '600' },
  muted: { color: colors.muted, fontSize: 14 },
  emptyTitle: { fontSize: 17, fontWeight: '700', color: colors.text },
});
