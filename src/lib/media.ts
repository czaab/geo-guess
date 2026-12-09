import { File, Paths } from 'expo-file-system';
import { ImageManipulator, SaveFormat } from 'expo-image-manipulator';
import * as ImagePicker from 'expo-image-picker';
import { randomUUID } from 'expo-crypto';
import { Platform } from 'react-native';
import type { Media } from './types';

const MAX_IMAGE_SIDE = 1280;

export const dataUri = (m: Pick<Media, 'mime' | 'data'>) => `data:${m.mime};base64,${m.data}`;

async function blobUrlToBase64(url: string): Promise<{ data: string; mime: string }> {
  const blob = await (await fetch(url)).blob();
  const result = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result));
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
  const comma = result.indexOf(',');
  return { data: result.slice(comma + 1), mime: blob.type || 'application/octet-stream' };
}

/** Wybór zdjęcia z galerii lub aparatu, zmniejszonego do rozsądnego rozmiaru. */
export async function pickImage(source: 'library' | 'camera'): Promise<Media | null> {
  if (source === 'camera') {
    const perm = await ImagePicker.requestCameraPermissionsAsync();
    if (!perm.granted) throw new Error('Brak zgody na użycie aparatu.');
  }
  const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1 };
  const result =
    source === 'camera'
      ? await ImagePicker.launchCameraAsync(options)
      : await ImagePicker.launchImageLibraryAsync(options);
  if (result.canceled || !result.assets?.length) return null;
  const asset = result.assets[0];

  const ctx = ImageManipulator.manipulate(asset.uri);
  const longest = Math.max(asset.width ?? 0, asset.height ?? 0);
  if (longest > MAX_IMAGE_SIDE) {
    ctx.resize(
      (asset.width ?? 0) >= (asset.height ?? 0) ? { width: MAX_IMAGE_SIDE } : { height: MAX_IMAGE_SIDE },
    );
  }
  const image = await ctx.renderAsync();
  const saved = await image.saveAsync({ base64: true, compress: 0.7, format: SaveFormat.JPEG });
  if (!saved.base64) throw new Error('Nie udało się odczytać zdjęcia.');
  return { id: randomUUID(), mime: 'image/jpeg', data: saved.base64 };
}

/** Zamienia nagranie (plik na telefonie albo blob w przeglądarce) na Media. */
export async function recordingToMedia(uri: string): Promise<Media> {
  if (Platform.OS === 'web') {
    const { data, mime } = await blobUrlToBase64(uri);
    return { id: randomUUID(), mime: mime.split(';')[0] || 'audio/webm', data };
  }
  const file = new File(uri);
  const data = await file.base64();
  const ext = uri.split('.').pop()?.toLowerCase();
  const mime = ext === '3gp' ? 'audio/3gpp' : ext === 'webm' ? 'audio/webm' : 'audio/mp4';
  return { id: randomUUID(), mime, data };
}

const EXT_BY_MIME: Record<string, string> = {
  'audio/mp4': 'm4a',
  'audio/m4a': 'm4a',
  'audio/x-m4a': 'm4a',
  'audio/3gpp': '3gp',
  'audio/webm': 'webm',
  'audio/ogg': 'ogg',
  'audio/mpeg': 'mp3',
  'audio/wav': 'wav',
};

/**
 * Zwraca URI, które da się odtworzyć: w przeglądarce data URI,
 * na telefonie plik w katalogu cache (odtwarzacze natywne nie lubią data URI).
 */
export function playableUri(m: Media): string {
  if (Platform.OS === 'web') return dataUri(m);
  const ext = EXT_BY_MIME[m.mime] ?? 'bin';
  const file = new File(Paths.cache, `media-${m.id}.${ext}`);
  if (!file.exists) {
    file.create({ intermediates: true });
    file.write(m.data, { encoding: 'base64' });
  }
  return file.uri;
}
