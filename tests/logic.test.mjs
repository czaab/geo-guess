import assert from 'node:assert/strict';
import { test } from 'node:test';
import { bearingDegrees, distanceMeters, judge, parseCoordinate, isValidLatLng } from '../src/lib/geo.ts';
import { buildPackage, packageFileName, parsePackage, PackageError } from '../src/lib/package.ts';

test('distanceMeters: Warszawa – Kraków ok. 252 km', () => {
  const d = distanceMeters({ lat: 52.2297, lng: 21.0122 }, { lat: 50.0647, lng: 19.945 });
  assert.ok(Math.abs(d - 252_000) < 2_000, `got ${d}`);
});

test('distanceMeters: małe odległości', () => {
  // 0.0001° szerokości ≈ 11.1 m
  const d = distanceMeters({ lat: 52, lng: 21 }, { lat: 52.0001, lng: 21 });
  assert.ok(Math.abs(d - 11.12) < 0.1, `got ${d}`);
  assert.equal(distanceMeters({ lat: 1, lng: 1 }, { lat: 1, lng: 1 }), 0);
});

test('bearingDegrees: kierunki główne', () => {
  const o = { lat: 52, lng: 21 };
  assert.ok(Math.abs(bearingDegrees(o, { lat: 52.01, lng: 21 }) - 0) < 0.5);
  assert.ok(Math.abs(bearingDegrees(o, { lat: 52, lng: 21.01 }) - 90) < 0.5);
  assert.ok(Math.abs(bearingDegrees(o, { lat: 51.99, lng: 21 }) - 180) < 0.5);
  assert.ok(Math.abs(bearingDegrees(o, { lat: 52, lng: 20.99 }) - 270) < 0.5);
});

test('judge: zimno / ciepło / trafione', () => {
  assert.equal(judge(5, 15, 75), 'hit');
  assert.equal(judge(15, 15, 75), 'hit');
  assert.equal(judge(40, 15, 75), 'warm');
  assert.equal(judge(75, 15, 75), 'warm');
  assert.equal(judge(76, 15, 75), 'cold');
  // ciepło mniejsze niż trafienie nie psuje oceny
  assert.equal(judge(12, 15, 10), 'hit');
});

test('parseCoordinate i isValidLatLng', () => {
  assert.equal(parseCoordinate(' 52,2297 '), 52.2297);
  assert.ok(Number.isNaN(parseCoordinate('')));
  assert.ok(isValidLatLng(52, 21));
  assert.ok(!isValidLatLng(NaN, 21));
  assert.ok(!isValidLatLng(91, 0));
});

const hunt = {
  id: 'h1',
  title: 'Skarb Pirata',
  description: 'opis',
  finalMessage: 'brawo',
  createdAt: 1,
  updatedAt: 2,
  points: [
    {
      id: 'p1',
      title: 'Dąb',
      lat: 52.1,
      lng: 21.1,
      hitRadius: 10,
      warmRadius: 50,
      foundMessage: '',
      hints: [
        { id: 'x1', type: 'text', text: 'Idź na północ', mediaId: null },
        { id: 'x2', type: 'image', text: '', mediaId: 'm1' },
        { id: 'x3', type: 'audio', text: '', mediaId: 'missing' },
      ],
    },
  ],
};

test('paczka: eksport i import zachowują dane', () => {
  const pkg = buildPackage(hunt, [{ id: 'm1', mime: 'image/jpeg', data: 'AAAA' }]);
  const parsed = parsePackage(JSON.stringify(pkg));
  assert.equal(parsed.hunt.title, 'Skarb Pirata');
  assert.equal(parsed.hunt.points[0].lat, 52.1);
  assert.equal(parsed.media.length, 1);
  // podpowiedź z brakującym plikiem jest odrzucana
  assert.deepEqual(parsed.hunt.points[0].hints.map((h) => h.id), ['x1', 'x2']);
});

test('paczka: błędne pliki', () => {
  assert.throws(() => parsePackage('nie json'), PackageError);
  assert.throws(() => parsePackage('{"format":"inny"}'), PackageError);
  assert.throws(() => parsePackage(JSON.stringify({ format: 'podchody', version: 99, hunt: hunt })), PackageError);
  const broken = structuredClone(hunt);
  broken.points[0].lat = 'abc';
  assert.throws(() => parsePackage(JSON.stringify(buildPackage(broken, []))), PackageError);
});

test('packageFileName: polskie znaki', () => {
  assert.equal(packageFileName('Żółta Łódź w parku!'), 'zolta-lodz-w-parku.podchody.json');
  assert.equal(packageFileName('   '), 'zagadka.podchody.json');
});
