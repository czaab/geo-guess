import 'leaflet/dist/leaflet.css';
import L from 'leaflet';
import { useEffect, useMemo, useRef } from 'react';
import { StyleSheet, View } from 'react-native';
import { MAP_CONTROLLER_SOURCE } from './mapController';
import type { MapData, MapViewProps } from './mapTypes';

interface Controller {
  update(data: MapData): void;
  resize(): void;
  destroy(): void;
}

// eslint-disable-next-line no-new-func
const createController = new Function('L', 'el', 'emit', MAP_CONTROLLER_SOURCE) as (
  l: typeof L,
  el: HTMLElement,
  emit: (msg: { type: string; lat: number; lng: number }) => void,
) => Controller;

export default function MapView({ markers, route = false, fitKey, onPress, style }: MapViewProps) {
  // Na webie ref widoku RN to element DOM.
  const el = useRef<any>(null);
  const ctl = useRef<Controller | null>(null);
  const onPressRef = useRef(onPress);
  onPressRef.current = onPress;
  const data: MapData = useMemo(
    () => ({ markers, route, fitKey: fitKey ?? String(markers.length) }),
    [markers, route, fitKey],
  );
  const latest = useRef(data);
  latest.current = data;

  useEffect(() => {
    const node = el.current as HTMLElement | null;
    if (!node) return;
    const c = createController(L, node, (msg) => {
      if (msg.type === 'press') onPressRef.current?.(msg.lat, msg.lng);
    });
    ctl.current = c;
    c.update(latest.current);
    const observer = new ResizeObserver(() => c.resize());
    observer.observe(node);
    return () => {
      observer.disconnect();
      c.destroy();
      ctl.current = null;
    };
  }, []);

  useEffect(() => {
    ctl.current?.update(data);
  }, [data]);

  return (
    <View style={[styles.container, style]}>
      <View ref={el} style={styles.map} />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { overflow: 'hidden', borderRadius: 12, backgroundColor: '#e8e4da' },
  map: { flex: 1, zIndex: 0 },
});
