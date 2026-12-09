import { randomUUID } from 'expo-crypto';
import { useSQLiteContext } from 'expo-sqlite';
import { useMemo, useState } from 'react';
import { Modal, Platform, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { insertMedia } from '../lib/db';
import { errorMessage, notify } from '../lib/dialog';
import { bearingDegrees, distanceMeters, isValidLatLng, parseCoordinate } from '../lib/geo';
import { getCurrentFix } from '../lib/location';
import { pickImage } from '../lib/media';
import { colors } from '../lib/theme';
import type { Hint, Media, Point } from '../lib/types';
import AudioRecorder from './AudioRecorder';
import HintView from './HintView';
import MapView from './MapView';
import type { MapMarker } from './mapTypes';
import { Button, Card, Field, Row, SectionTitle } from './ui';

interface Props {
  point: Point;
  index: number;
  isTreasure: boolean;
  /** Pozostałe punkty trasy (kontekst na mapie). */
  others: Point[];
  /** Poprzedni punkt (do wyliczenia azymutu). */
  previous: Point | null;
  onDone: (p: Point) => void;
  onCancel: () => void;
}

const fmtCoord = (n: number) => (Number.isFinite(n) ? n.toFixed(6) : '');

export default function PointEditor({ point, index, isTreasure, others, previous, onDone, onCancel }: Props) {
  const db = useSQLiteContext();
  const [p, setP] = useState<Point>(point);
  const [latText, setLatText] = useState(fmtCoord(point.lat));
  const [lngText, setLngText] = useState(fmtCoord(point.lng));
  const [hitText, setHitText] = useState(String(point.hitRadius));
  const [warmText, setWarmText] = useState(String(point.warmRadius));
  const [locating, setLocating] = useState(false);
  const [accuracy, setAccuracy] = useState<number | null>(null);
  const [mapFit, setMapFit] = useState(0);

  const hasLocation = isValidLatLng(p.lat, p.lng);

  const setLocation = (lat: number, lng: number, refit = false) => {
    setP((cur) => ({ ...cur, lat, lng }));
    setLatText(fmtCoord(lat));
    setLngText(fmtCoord(lng));
    if (refit) setMapFit((n) => n + 1);
  };

  const useHere = async () => {
    setLocating(true);
    try {
      const fix = await getCurrentFix();
      setAccuracy(fix.accuracy);
      setLocation(fix.lat, fix.lng, true);
    } catch (e) {
      notify('Nie udało się pobrać pozycji', errorMessage(e));
    } finally {
      setLocating(false);
    }
  };

  const onManualCoord = (which: 'lat' | 'lng', text: string) => {
    if (which === 'lat') setLatText(text);
    else setLngText(text);
    const lat = which === 'lat' ? parseCoordinate(text) : parseCoordinate(latText);
    const lng = which === 'lng' ? parseCoordinate(text) : parseCoordinate(lngText);
    setP((cur) => ({ ...cur, lat, lng }));
  };

  const updateHint = (id: string, patch: Partial<Hint>) =>
    setP((cur) => ({ ...cur, hints: cur.hints.map((h) => (h.id === id ? { ...h, ...patch } : h)) }));
  const removeHint = (id: string) => setP((cur) => ({ ...cur, hints: cur.hints.filter((h) => h.id !== id) }));
  const moveHint = (i: number, dir: -1 | 1) =>
    setP((cur) => {
      const hints = [...cur.hints];
      const j = i + dir;
      if (j < 0 || j >= hints.length) return cur;
      [hints[i], hints[j]] = [hints[j], hints[i]];
      return { ...cur, hints };
    });
  const addHint = (h: Omit<Hint, 'id'>) =>
    setP((cur) => ({ ...cur, hints: [...cur.hints, { id: randomUUID(), ...h }] }));

  const addMedia = async (type: 'image' | 'audio', media: Media) => {
    await insertMedia(db, media);
    addHint({ type, text: '', mediaId: media.id });
  };

  const addImage = async (source: 'library' | 'camera') => {
    try {
      const media = await pickImage(source);
      if (media) await addMedia('image', media);
    } catch (e) {
      notify('Nie udało się dodać zdjęcia', errorMessage(e));
    }
  };

  const addBearingHint = () => {
    if (!previous || !hasLocation) return;
    const b = Math.round(bearingDegrees(previous, p));
    const d = Math.round(distanceMeters(previous, p) / 5) * 5;
    addHint({
      type: 'text',
      text: `Z poprzedniego punktu idź w kierunku azymutu ${b}° przez około ${d} m.`,
      mediaId: null,
    });
  };

  const markers: MapMarker[] = useMemo(() => {
    const list: MapMarker[] = others
      .filter((o) => isValidLatLng(o.lat, o.lng))
      .map((o) => ({ id: o.id, lat: o.lat, lng: o.lng, kind: 'point', label: '·' }));
    if (hasLocation) {
      list.push({
        id: p.id,
        lat: p.lat,
        lng: p.lng,
        kind: isTreasure ? 'treasure' : 'selected',
        label: String(index + 1),
        hitRadius: Number(hitText) || undefined,
        warmRadius: Number(warmText) || undefined,
      });
    }
    return list;
  }, [others, hasLocation, p.id, p.lat, p.lng, isTreasure, index, hitText, warmText]);

  const done = () => {
    const hit = Number(hitText.replace(',', '.'));
    const warm = Number(warmText.replace(',', '.'));
    if (!hasLocation) {
      notify('Brak lokalizacji', 'Ustaw położenie punktu: „Tu jestem”, kliknięcie na mapie albo współrzędne.');
      return;
    }
    if (!(hit > 0) || !(warm > 0)) {
      notify('Niepoprawne promienie', 'Promienie muszą być liczbami większymi od zera.');
      return;
    }
    if (warm < hit) {
      notify('Niepoprawne promienie', 'Promień „ciepło” musi być większy lub równy promieniowi trafienia.');
      return;
    }
    if (p.hints.length === 0) {
      notify('Brak podpowiedzi', 'Dodaj przynajmniej jedną podpowiedź, która doprowadzi gracza do tego punktu.');
      return;
    }
    if (p.hints.some((h) => h.type === 'text' && !h.text.trim())) {
      notify('Pusta podpowiedź', 'Uzupełnij albo usuń puste podpowiedzi tekstowe.');
      return;
    }
    onDone({ ...p, hitRadius: hit, warmRadius: warm, title: p.title.trim() });
  };

  return (
    <Modal visible animationType="slide" onRequestClose={onCancel} presentationStyle="fullScreen">
      <SafeAreaView style={styles.safe} edges={['top', 'bottom']}>
        <View style={styles.topBar}>
          <Button title="Anuluj" onPress={onCancel} variant="ghost" />
          <Text style={styles.topTitle}>{isTreasure ? `Punkt ${index + 1} · Skarb ★` : `Punkt ${index + 1}`}</Text>
          <Button title="Gotowe" onPress={done} />
        </View>
        <ScrollView contentContainerStyle={styles.content} keyboardShouldPersistTaps="handled">
          <Card>
            <Field
              label="Nazwa punktu (widzi ją tylko autor)"
              value={p.title}
              onChangeText={(title) => setP((cur) => ({ ...cur, title }))}
              placeholder="np. Stary dąb przy szkole"
            />
          </Card>

          <SectionTitle>📍 Położenie</SectionTitle>
          <Card>
            <Text style={styles.muted}>Kliknij na mapie, użyj GPS albo wpisz współrzędne.</Text>
            <MapView
              markers={markers}
              fitKey={`fit-${mapFit}`}
              onPress={(lat, lng) => setLocation(lat, lng)}
              style={styles.map}
            />
            <Button title="📍 Tu jestem (użyj GPS)" onPress={useHere} loading={locating} variant="secondary" />
            {accuracy !== null ? (
              <Text style={[styles.muted, accuracy > 20 && { color: colors.warm }]}>
                Dokładność GPS: ±{Math.round(accuracy)} m
                {accuracy > 20 ? '. Poczekaj chwilę i spróbuj ponownie, żeby uzyskać lepszy odczyt.' : ''}
              </Text>
            ) : null}
            <Row>
              <View style={styles.flex}>
                <Field
                  label="Szerokość (lat)"
                  value={latText}
                  onChangeText={(t) => onManualCoord('lat', t)}
                  keyboardType={Platform.OS === 'ios' ? 'numbers-and-punctuation' : 'numeric'}
                  placeholder="52.229700"
                />
              </View>
              <View style={styles.flex}>
                <Field
                  label="Długość (lng)"
                  value={lngText}
                  onChangeText={(t) => onManualCoord('lng', t)}
                  keyboardType={Platform.OS === 'ios' ? 'numbers-and-punctuation' : 'numeric'}
                  placeholder="21.012200"
                />
              </View>
            </Row>
          </Card>

          <SectionTitle>🎯 Ocena odległości</SectionTitle>
          <Card>
            <Row>
              <View style={styles.flex}>
                <Field
                  label="Trafione do (m)"
                  value={hitText}
                  onChangeText={setHitText}
                  keyboardType="numeric"
                />
              </View>
              <View style={styles.flex}>
                <Field label="Ciepło do (m)" value={warmText} onChangeText={setWarmText} keyboardType="numeric" />
              </View>
            </Row>
            <Text style={styles.muted}>
              Dalej niż promień „ciepło” gracz usłyszy „zimno”. GPS w telefonie myli się zwykle o 5–15 m, więc
              trafienie poniżej 10 m może być frustrujące.
            </Text>
          </Card>

          <SectionTitle>💡 Podpowiedzi prowadzące do punktu</SectionTitle>
          {p.hints.map((h, i) => (
            <Card key={h.id}>
              <Row style={styles.hintHeader}>
                <Text style={styles.hintType}>
                  {i + 1}. {h.type === 'text' ? 'Tekst' : h.type === 'image' ? 'Zdjęcie / rysunek' : 'Nagranie'}
                </Text>
                <Row>
                  <Button title="↑" onPress={() => moveHint(i, -1)} variant="ghost" disabled={i === 0} />
                  <Button
                    title="↓"
                    onPress={() => moveHint(i, 1)}
                    variant="ghost"
                    disabled={i === p.hints.length - 1}
                  />
                  <Button title="Usuń" onPress={() => removeHint(h.id)} variant="danger" />
                </Row>
              </Row>
              {h.type === 'text' ? (
                <TextInput
                  value={h.text}
                  onChangeText={(text) => updateHint(h.id, { text })}
                  multiline
                  placeholder="np. Szukaj miejsca, gdzie stary dąb rzuca cień w południe…"
                  placeholderTextColor={colors.muted}
                  style={styles.hintInput}
                />
              ) : (
                <>
                  <HintView hint={{ ...h, text: '' }} />
                  <TextInput
                    value={h.text}
                    onChangeText={(text) => updateHint(h.id, { text })}
                    placeholder="Podpis (opcjonalnie)"
                    placeholderTextColor={colors.muted}
                    style={styles.captionInput}
                  />
                </>
              )}
            </Card>
          ))}
          <Card>
            <Text style={styles.muted}>Dodaj podpowiedź:</Text>
            <Row>
              <Button
                title="✍️ Tekst"
                onPress={() => addHint({ type: 'text', text: '', mediaId: null })}
                variant="secondary"
              />
              <Button title="🖼 Zdjęcie z galerii" onPress={() => addImage('library')} variant="secondary" />
              <Button title="📷 Zrób zdjęcie" onPress={() => addImage('camera')} variant="secondary" />
              <AudioRecorder onRecorded={(m) => addMedia('audio', m)} />
            </Row>
            {previous && hasLocation ? (
              <Button
                title="🧭 Wstaw azymut i odległość od poprzedniego punktu"
                onPress={addBearingHint}
                variant="ghost"
              />
            ) : null}
          </Card>

          <SectionTitle>🎉 Po znalezieniu</SectionTitle>
          <Card>
            <Field
              label={isTreasure ? 'Komunikat przy skarbie (opcjonalnie)' : 'Komunikat po trafieniu (opcjonalnie)'}
              value={p.foundMessage}
              onChangeText={(foundMessage) => setP((cur) => ({ ...cur, foundMessage }))}
              multiline
              placeholder="np. Brawo! Pod kamieniem znajdziesz kolejną wskazówkę."
            />
          </Card>
          <Button title="Gotowe" onPress={done} big />
        </ScrollView>
      </SafeAreaView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: 8,
    paddingVertical: 6,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  topTitle: { fontSize: 17, fontWeight: '700', color: colors.text },
  content: { padding: 16, gap: 12, paddingBottom: 48, maxWidth: 720, width: '100%', alignSelf: 'center' },
  muted: { color: colors.muted, fontSize: 13 },
  map: { height: 280 },
  flex: { flex: 1, minWidth: 140 },
  hintHeader: { justifyContent: 'space-between' },
  hintType: { fontWeight: '700', color: colors.text },
  hintInput: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    padding: 12,
    minHeight: 80,
    fontSize: 16,
    color: colors.text,
    textAlignVertical: 'top',
    backgroundColor: '#FCFBF8',
  },
  captionInput: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: 10,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontSize: 15,
    color: colors.text,
    backgroundColor: '#FCFBF8',
  },
});
