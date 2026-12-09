import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { useMemo } from 'react';
import { StyleSheet, Text, View } from 'react-native';
import { playableUri } from '../lib/media';
import { colors } from '../lib/theme';
import type { Media } from '../lib/types';
import { Button } from './ui';

function fmt(sec: number) {
  const s = Math.max(0, Math.round(sec || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

export default function AudioPlayer({ media }: { media: Media }) {
  const uri = useMemo(() => playableUri(media), [media]);
  const player = useAudioPlayer({ uri });
  const status = useAudioPlayerStatus(player);

  const toggle = async () => {
    if (status.playing) {
      player.pause();
      return;
    }
    await setAudioModeAsync({ playsInSilentMode: true }).catch(() => undefined);
    if (status.didJustFinish || (status.duration > 0 && status.currentTime >= status.duration - 0.1)) {
      await player.seekTo(0);
    }
    player.play();
  };

  return (
    <View style={styles.row}>
      <Button title={status.playing ? '⏸ Pauza' : '▶ Odtwórz'} onPress={toggle} variant="secondary" />
      <Text style={styles.time}>
        {fmt(status.currentTime)} / {fmt(status.duration)}
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  time: { color: colors.muted, fontVariant: ['tabular-nums'] },
});
