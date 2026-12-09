import { useEffect, useMemo, useRef, type ComponentType, type Ref } from 'react';
import { StyleSheet, View } from 'react-native';
import { WebView as RNWebView, type WebViewMessageEvent, type WebViewProps } from 'react-native-webview';
import { MAP_CONTROLLER_SOURCE } from './mapController';
import type { MapData, MapViewProps } from './mapTypes';

// Typy react-native-webview 14 dają `props: never` przy domyślnym parametrze generycznym.
interface WebViewHandle {
  injectJavaScript: (script: string) => void;
}
const WebView = RNWebView as unknown as ComponentType<WebViewProps & { ref?: Ref<WebViewHandle> }>;

const HTML = `<!DOCTYPE html>
<html><head>
<meta name="viewport" content="width=device-width, initial-scale=1, maximum-scale=1, user-scalable=no">
<link rel="stylesheet" href="https://unpkg.com/leaflet@1.9.4/dist/leaflet.css">
<script src="https://unpkg.com/leaflet@1.9.4/dist/leaflet.js"></script>
<style>html,body,#map{margin:0;padding:0;width:100%;height:100%;background:#e8e4da}</style>
</head><body><div id="map"></div>
<script>
(function () {
  function emit(msg) { window.ReactNativeWebView.postMessage(JSON.stringify(msg)); }
  var ctl = (function (L, el, emit) { ${MAP_CONTROLLER_SOURCE} })(L, document.getElementById('map'), emit);
  window.__podchodyUpdate = function (data) { ctl.update(data); };
  emit({ type: 'ready' });
})();
</script></body></html>`;

export default function MapView({ markers, route = false, fitKey, onPress, style }: MapViewProps) {
  const ref = useRef<WebViewHandle>(null);
  const ready = useRef(false);
  const data: MapData = useMemo(
    () => ({ markers, route, fitKey: fitKey ?? String(markers.length) }),
    [markers, route, fitKey],
  );
  const latest = useRef(data);
  latest.current = data;
  const onPressRef = useRef(onPress);
  onPressRef.current = onPress;

  const push = (d: MapData) => {
    ref.current?.injectJavaScript(`window.__podchodyUpdate(${JSON.stringify(d)}); true;`);
  };

  useEffect(() => {
    if (ready.current) push(data);
  }, [data]);

  const onMessage = (e: WebViewMessageEvent) => {
    let msg: { type: string; lat?: number; lng?: number };
    try {
      msg = JSON.parse(e.nativeEvent.data);
    } catch {
      return;
    }
    if (msg.type === 'ready') {
      ready.current = true;
      push(latest.current);
    } else if (msg.type === 'press' && msg.lat != null && msg.lng != null) {
      onPressRef.current?.(msg.lat, msg.lng);
    }
  };

  return (
    <View style={[styles.container, style]}>
      <WebView
        ref={ref}
        originWhitelist={['*']}
        source={{ html: HTML, baseUrl: 'https://podchody.app/' }}
        onMessage={onMessage}
        javaScriptEnabled
        scrollEnabled={false}
        nestedScrollEnabled
        style={styles.web}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: { overflow: 'hidden', borderRadius: 12, backgroundColor: '#e8e4da' },
  web: { flex: 1, backgroundColor: 'transparent' },
});
