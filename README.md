# 🧭 Podchody

Aplikacja do gry terenowej (podchodów) na iPhone'a, Androida i przeglądarkę.
Autor układa trasę z punktów i podpowiedzi, gracz wczytuje zagadkę i szuka kolejnych punktów.
Po naciśnięciu „Sprawdź” aplikacja mówi **zimno**, **ciepło** albo **trafione**.
Znalezione punkty pojawiają się na mapie, a na końcu trasy czeka skarb i gratulacje.

Zbudowana w **Expo (React Native)**, więc jeden kod działa na iOS, Androidzie i w przeglądarce.
Dane trzyma lokalnie w **SQLite** (bez serwera i bez kont).

## Uruchomienie

```bash
npm install
npx expo start
```

- **Telefon:** zainstaluj aplikację **Expo Go** i zeskanuj kod QR z terminala.
  Telefon i komputer muszą być w tej samej sieci; jeśli nie są, użyj `npx expo start --tunnel`.
- **Przeglądarka:** naciśnij `w` w terminalu albo uruchom `npm run web`.
  Lokalizacja w przeglądarce działa tylko przez HTTPS albo na `localhost`.

Na start możesz użyć przycisku **„✨ Utwórz przykład wokół mnie”**.
Tworzy on 3-punktową trasę testową (około 40–60 m między punktami) wokół Twojej pozycji.

### Sprawdzanie kodu

```bash
npm run typecheck   # TypeScript
npm test            # testy logiki: odległości, ocena zimno/ciepło, format paczki
```

## Jak to działa

### Edytor (autor)
1. **Nowa zagadka**: tytuł, wstęp dla graczy i gratulacje na mecie.
2. **Dodaj punkt**: położenie ustawia się na trzy sposoby:
   - **📍 Tu jestem**: bieżąca pozycja GPS (najlepiej chodzić po trasie z telefonem),
   - **kliknięcie na mapie**,
   - **ręczne współrzędne** (lat/lng, przecinek albo kropka).
3. **Ocena odległości dla każdego punktu**: „trafione do” (domyślnie 15 m) i „ciepło do” (domyślnie 75 m). Dalej jest „zimno”.
4. **Podpowiedzi prowadzące do punktu** (dowolna liczba, w ustalonej kolejności):
   - ✍️ tekst (także azymut i odległość; przycisk 🧭 wylicza je od poprzedniego punktu),
   - 🖼 zdjęcie lub rysunek z galerii albo 📷 z aparatu (zmniejszane do 1280 px),
   - 🎙 nagranie audio (do 2 minut).
5. Opcjonalny komunikat po znalezieniu punktu.
6. **Ostatni punkt to skarb ★.**

Zmiany zapisują się automatycznie.

### Gra (gracz)
- Widzi podpowiedzi do bieżącego punktu i przycisk **„📍 Sprawdź, czy to tu”**.
- Dostaje tylko **zimno / ciepło / trafione**, bez dokładnej odległości.
  Przy słabym sygnale GPS (±25 m i więcej) pojawia się ostrzeżenie.
- Po trafieniu punkt pojawia się na mapie i odblokowuje się następna podpowiedź.
- Na mecie wyświetlają się gratulacje, cała trasa na mapie i czas przejścia.
- Postęp jest zapisywany, więc można zamknąć aplikację i wrócić później.

### Przekazywanie zagadki: paczka
W edytorze **📤 Eksportuj paczkę** tworzy jeden plik `nazwa.podchody.json` ze wszystkimi punktami, zdjęciami i nagraniami.
Na telefonie otwiera się systemowe „Udostępnij” (np. WhatsApp, mail), a w przeglądarce plik się pobiera.
Gracz wczytuje go przyciskiem **📂 Wczytaj paczkę**.

> ⚠️ Plik paczki zawiera współrzędne punktów. Sprytny gracz mógłby go podejrzeć.

## Struktura

```
src/
  app/                    ekrany (Expo Router)
    index.tsx             lista zagadek, import paczki, przykład
    edit/[id].tsx         edytor zagadki
    play/[id].tsx         gra
  components/
    PointEditor.tsx       edytor punktu (położenie, promienie, podpowiedzi)
    MapView.tsx           mapa na telefonie (Leaflet w WebView)
    MapView.web.tsx       mapa w przeglądarce (Leaflet bezpośrednio)
    mapController.ts      wspólny kod mapy dla obu platform
    HintView, AudioPlayer, AudioRecorder, ui.tsx
  lib/
    db.ts                 schemat SQLite i zapytania
    geo.ts                odległość (haversine), azymut, ocena zimno/ciepło
    package.ts            format paczki (wersjonowany) + walidacja importu
    media.ts, files.ts, location.ts, dialog.ts, demo.ts, types.ts, theme.ts
tests/logic.test.mjs      testy jednostkowe
```

Mapa korzysta z kafelków **OpenStreetMap** (bez klucza API), więc do jej wyświetlenia potrzebny jest internet.
Samo sprawdzanie pozycji działa bez sieci.

## Instalacja na telefonie i publikacja

### Plik APK (Android): GitHub Actions, bez konta Expo
Każdy push na gałąź `claude/tender-goodall-xuly1j`, `main` lub `master` uruchamia workflow
`.github/workflows/android-apk.yml`. Można go też włączyć ręcznie: **Actions → Android APK → Run workflow**.
1. Wejdź w **Actions** w repozytorium na GitHubie i otwórz ostatnie uruchomienie „Android APK”.
2. Na dole, w sekcji **Artifacts**, pobierz `podchody-apk` (ZIP z plikiem `.apk`).
3. Wyślij plik `.apk` na telefon i otwórz go. Android zapyta o zgodę na instalację z nieznanego źródła.

APK jest podpisany kluczem debug, co wystarcza do instalacji poza sklepem.
Do Google Play potrzebny jest własny klucz albo build EAS (poniżej).

### Plik APK przez EAS (chmura Expo, alternatywa)
Wymaga darmowego konta na expo.dev. Uruchom na swoim komputerze:
```bash
npx eas-cli@latest login
npx eas-cli@latest build --platform android --profile preview   # APK (profil w eas.json)
npx eas-cli@latest build --platform android --profile production # AAB do Google Play
npx eas-cli@latest build --platform ios --profile preview        # iPhone (wymaga konta Apple Developer)
```
Po zakończeniu buildu EAS poda link i kod QR do pobrania pliku.

### Aplikacja PWA (instalacja z przeglądarki)
Wersja web to **PWA**: można ją zainstalować na ekranie głównym telefonu i działa bez internetu
(poza kafelkami mapy). Na iPhonie: Safari → **Udostępnij → Do ekranu początkowego**.
Na Androidzie: Chrome → menu **⋮ → Zainstaluj aplikację** (albo baner instalacji).

Budowanie: `npm run build:web`. Robi to `expo export --platform web`, a potem `scripts/pwa.mjs`:
- wstawia podścieżkę hostingu (`PODCHODY_BASE_URL`) w `public/index.html` i `public/manifest.webmanifest`,
- generuje service worker (`dist/sw.js`, Workbox), który zapisuje całą aplikację do pamięci offline.

Ikony PWA są w `public/icons/`. Po wdrożeniu nowej wersji service worker podmienia ją przy następnym otwarciu aplikacji.
W trybie `npx expo start` service worker się nie rejestruje.

### Wersja web: GitHub Pages
Workflow `.github/workflows/web-pages.yml` buduje stronę i publikuje ją pod `https://czaab.github.io/geo-guess/`.
Jednorazowo włącz Pages: **Settings → Pages → Source: GitHub Actions**, a potem uruchom workflow ponownie.
Lokalizacja w przeglądarce wymaga HTTPS, a GitHub Pages je zapewnia.

### Wersja web: Railway
Repozytorium zawiera `Dockerfile`, `Caddyfile` i `railway.json`. Railway buduje PWA (`npm run build:web`),
a Caddy serwuje go na porcie z `$PORT` z nagłówkami COOP/COEP (wymaganymi przez SQLite w przeglądarce)
i z przekierowaniem podstron na `index.html`.
1. Na [railway.com](https://railway.com) wybierz **New Project → Deploy from GitHub repo** i wskaż `geo-guess`.
2. W ustawieniach serwisu wybierz gałąź do deployu (**Settings → Source → Branch**).
   Railway sam znajdzie `railway.json` i zbuduje obraz z `Dockerfile`.
3. W **Settings → Networking** kliknij **Generate Domain**, żeby dostać adres `https://…up.railway.app` (HTTPS jest wymagany do GPS).

Każdy push na wybraną gałąź automatycznie robi nowy deploy. Lokalny test obrazu:
```bash
docker build -t podchody-web . && docker run --rm -p 8080:8080 podchody-web   # http://localhost:8080
```

Inne hostingi: `npm run build:web` tworzy statyczną stronę w katalogu `dist/`
(np. dla Netlify/Vercel; tam też skopiuj `index.html` do `404.html` albo ustaw przekierowanie SPA).
Jeśli strona ma działać w podkatalogu, ustaw zmienną `PODCHODY_BASE_URL`, np. `/geo-guess`.

## Dalsze kroki (roadmapa)

- **Pobieranie z chmury po kodzie QR.** Format paczki (`src/lib/package.ts`, pole `version`) jest gotowy do tego,
  żeby serwer zwracał dokładnie ten sam JSON. QR zawierałby tylko link lub krótki kod
  (np. `podchody://hunt/ABC123`; schemat `podchody` jest już ustawiony w `app.json`).
  Do dodania: backend (np. Supabase/Firebase), ekran skanera (`expo-camera`) i pobieranie paczki do lokalnej bazy.
- **Ukrywanie współrzędnych przed graczem**, np. sprawdzanie trafienia po stronie serwera albo zaszyfrowane punkty.
- **Publikacja w sklepach** (Google Play / App Store) przez `eas build` i `eas submit`.
