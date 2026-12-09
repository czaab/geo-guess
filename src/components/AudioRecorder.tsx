import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import { useState } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { errorMessage, notify } from '../lib/dialog';
import { recordingToMedia } from '../lib/media';
import { colors } from '../lib/theme';
import type { Media } from '../lib/types';
import { Button } from './ui';

const MAX_SECONDS = 120;

export default function AudioRecorder({ onRecorded }: { onRecorded: (m: Media) => void }) {
  const recorder = useAudioRecorder(RecordingPresets.LOW_QUALITY);
  const state = useAudioRecorderState(recorder, 250);
  const [busy, setBusy] = useState(false);

  const start = async () => {
    try {
      const perm = await requestRecordingPermissionsAsync();
      if (!perm.granted) throw new Error('Brak zgody na użycie mikrofonu.');
      await setAudioModeAsync({ playsInSilentMode: true, allowsRecording: true });
      await recorder.prepareToRecordAsync();
      recorder.record({ forDuration: MAX_SECONDS });
    } catch (e) {
      notify('Nie można nagrywać', errorMessage(e));
    }
  };

  const stop = async () => {
    setBusy(true);
    try {
      await recorder.stop();
      await setAudioModeAsync({ allowsRecording: false }).catch(() => undefined);
      const uri = recorder.uri;
      if (!uri) throw new Error('Nagranie jest puste.');
      onRecorded(await recordingToMedia(uri));
    } catch (e) {
      notify('Nie udało się zapisać nagrania', errorMessage(e));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={styles.row}>
      {state.isRecording ? (
        <>
          <Button title="⏹ Zatrzymaj" onPress={stop} variant="danger" loading={busy} />
          <Text style={styles.rec}>● {Math.floor((state.durationMillis ?? 0) / 1000)} s</Text>
        </>
      ) : (
        <Button title="🎙 Nagraj audio" onPress={start} variant="secondary" loading={busy} />
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  rec: { color: colors.danger, fontWeight: '700' },
});
