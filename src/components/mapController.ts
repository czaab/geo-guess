/**
 * Kod sterujący mapą Leaflet. Trzymany jako tekst, bo na telefonie
 * jest wstrzykiwany do WebView, a w przeglądarce uruchamiany przez `new Function`.
 * Dzięki temu obie platformy rysują mapę identycznie.
 */
export const MAP_CONTROLLER_SOURCE = String.raw`
var COLORS = { point: '#2D6CDF', selected: '#E07A1F', found: '#2E9E4F', treasure: '#C8961E', me: '#1A73E8' };
var map = L.map(el, { zoomControl: true, attributionControl: true }).setView([52.07, 19.48], 6);
L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
  maxZoom: 19,
  attribution: '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a>'
}).addTo(map);
var layer = L.layerGroup().addTo(map);
var lastFit = null;
map.on('click', function (e) { emit({ type: 'press', lat: e.latlng.lat, lng: e.latlng.lng }); });

function esc(s) {
  return String(s).replace(/[&<>"']/g, function (c) {
    return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c];
  });
}

function update(data) {
  layer.clearLayers();
  var all = [];
  var route = [];
  data.markers.forEach(function (m) {
    var c = COLORS[m.kind] || COLORS.point;
    var ll = [m.lat, m.lng];
    all.push(ll);
    if (m.kind !== 'me') route.push(ll);
    if (m.warmRadius) {
      L.circle(ll, { radius: m.warmRadius, color: c, weight: 1, dashArray: '4 6', fillOpacity: 0.05 }).addTo(layer);
    }
    if (m.hitRadius) {
      L.circle(ll, { radius: m.hitRadius, color: c, weight: 1, fillOpacity: 0.18 }).addTo(layer);
    }
    var html;
    var size;
    if (m.kind === 'me') {
      size = 18;
      html = '<div style="width:18px;height:18px;border-radius:9px;background:' + c +
        ';border:3px solid #fff;box-shadow:0 0 0 2px ' + c + '55"></div>';
    } else {
      size = 30;
      var text = m.kind === 'treasure' ? '★' : esc(m.label || '');
      html = '<div style="width:30px;height:30px;border-radius:15px;background:' + c +
        ';color:#fff;font:bold 13px sans-serif;display:flex;align-items:center;justify-content:center;' +
        'border:2px solid #fff;box-shadow:0 1px 4px rgba(0,0,0,.4)">' + text + '</div>';
    }
    L.marker(ll, {
      icon: L.divIcon({ className: '', html: html, iconSize: [size, size], iconAnchor: [size / 2, size / 2] }),
      interactive: false,
      keyboard: false
    }).addTo(layer);
  });
  if (data.route && route.length > 1) {
    L.polyline(route, { color: '#2E9E4F', weight: 3, dashArray: '6 8', opacity: 0.8 }).addTo(layer);
  }
  if (data.fitKey !== lastFit) {
    lastFit = data.fitKey;
    if (all.length === 1) map.setView(all[0], 17);
    else if (all.length > 1) map.fitBounds(all, { padding: [40, 40], maxZoom: 18 });
  }
}

return { update: update, resize: function () { map.invalidateSize(); }, destroy: function () { map.remove(); } };
`;
