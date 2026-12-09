import { ActivityIndicator, Image, StyleSheet, Text, View } from 'react-native';
import { dataUri } from '../lib/media';
import { colors } from '../lib/theme';
import type { Hint } from '../lib/types';
import AudioPlayer from './AudioPlayer';
import { useMedia } from './useMedia';

export default function HintView({ hint }: { hint: Hint }) {
  const media = useMedia(hint.type === 'text' ? null : hint.mediaId);

  if (hint.type === 'text') {
    return <Text style={styles.text}>{hint.text}</Text>;
  }

  return (
    <View style={styles.box}>
      {!media ? (
        <ActivityIndicator color={colors.primary} />
      ) : hint.type === 'image' ? (
        <Image source={{ uri: dataUri(media) }} style={styles.image} resizeMode="contain" />
      ) : (
        <AudioPlayer media={media} />
      )}
      {hint.text ? <Text style={styles.caption}>{hint.text}</Text> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  text: { fontSize: 17, lineHeight: 25, color: colors.text },
  box: { gap: 8 },
  image: { width: '100%', aspectRatio: 4 / 3, borderRadius: 10, backgroundColor: '#EEE9DD' },
  caption: { fontSize: 15, color: colors.muted, fontStyle: 'italic' },
});
