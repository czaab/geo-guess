import { SQLiteProvider } from 'expo-sqlite';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { ActivityIndicator, Platform, StyleSheet, Text, View } from 'react-native';
import { DATABASE_NAME, initializeDatabase } from '../lib/db';
import { colors } from '../lib/theme';
import { Button } from './ui';

// Na webie baza leży w OPFS i tylko jedno okno naraz może mieć ją otwartą.
// Gdy aplikacja jest otwarta np. w karcie Chrome i jednocześnie jako zainstalowana
// PWA, druga kopia nie dostałaby dostępu do pliku (wcześniej: biały ekran).
// Dlatego okna umawiają się przez Web Locks + BroadcastChannel: nowo otwarte okno
// przejmuje bazę, a poprzednie przeładowuje się w tryb „otwarte w innym oknie”.

const LOCK_NAME = 'podchody-db';
const CHANNEL_NAME = 'podchody-instance';
const INACTIVE_KEY = 'podchody-inactive';
const MAX_RETRIES = 6;

type Phase = 'waiting' | 'active' | 'inactive';

const webLocks =
  Platform.OS === 'web' && typeof navigator !== 'undefined' && navigator.locks && typeof BroadcastChannel !== 'undefined'
    ? navigator.locks
    : null;

function isBusyError(e: unknown) {
  const msg = String((e as Error)?.message ?? e);
  return /access handle|createSyncAccessHandle|NoModificationAllowed|locked/i.test(msg);
}

export function DatabaseGate({ children }: { children: ReactNode }) {
  const [phase, setPhase] = useState<Phase>(() => {
    if (!webLocks) return 'active';
    try {
      if (sessionStorage.getItem(INACTIVE_KEY)) return 'inactive';
    } catch {}
    return 'waiting';
  });
  const [slow, setSlow] = useState(false);

  useEffect(() => {
    if (!webLocks || phase === 'inactive') return;
    const channel = new BroadcastChannel(CHANNEL_NAME);
    let active = false;
    let disposed = false;
    const hold = () => new Promise<void>(() => {}); // blokada trzymana do zamknięcia okna

    channel.onmessage = (ev) => {
      if (ev.data === 'takeover' && active) {
        // Inne okno chce bazy: oddajemy ją, przeładowując stronę (zamyka to worker z plikiem).
        try {
          sessionStorage.setItem(INACTIVE_KEY, '1');
        } catch {}
        location.reload();
      }
    };

    const acquired = () => {
      if (disposed) return hold();
      active = true;
      setPhase('active');
      return hold();
    };

    webLocks
      .request(LOCK_NAME, { ifAvailable: true }, (lock) => {
        if (lock) return acquired();
        channel.postMessage('takeover');
        webLocks.request(LOCK_NAME, acquired).catch(() => {});
        return undefined;
      })
      .catch(() => setPhase('active'));

    const timer = setTimeout(() => setSlow(true), 4000);
    return () => {
      disposed = true;
      clearTimeout(timer);
      channel.close();
    };
  }, [phase === 'inactive']); // eslint-disable-line react-hooks/exhaustive-deps

  if (phase === 'inactive') {
    return (
      <Message
        title="Podchody są otwarte w innym oknie"
        text="Dane gry może używać tylko jedno okno naraz (np. karta przeglądarki albo zainstalowana aplikacja). Zamknij to okno albo przejmij dane tutaj."
        action="Używaj tutaj"
        onAction={() => {
          try {
            sessionStorage.removeItem(INACTIVE_KEY);
          } catch {}
          location.reload();
        }}
      />
    );
  }

  if (phase === 'waiting') {
    return (
      <Message
        loading
        title="Wczytywanie…"
        text={slow ? 'Czekam, aż inne okno Podchodów zwolni dane. Jeśli to trwa, zamknij pozostałe okna lub karty z aplikacją.' : undefined}
      />
    );
  }

  return <ProviderWithRetry>{children}</ProviderWithRetry>;
}

function ProviderWithRetry({ children }: { children: ReactNode }) {
  const [attempt, setAttempt] = useState(0);
  const [error, setError] = useState<unknown>(null);
  const reported = useRef(-1);

  // onError jest wołane w trakcie renderowania, więc stan zmieniamy asynchronicznie.
  const onError = useCallback(
    (e: Error) => {
      if (reported.current === attempt) return;
      reported.current = attempt;
      setTimeout(() => {
        // Poprzednie okno mogło jeszcze nie zamknąć pliku bazy: chwilę czekamy i próbujemy znowu.
        if (isBusyError(e) && attempt < MAX_RETRIES) setAttempt((a) => a + 1);
        else setError(e);
      }, 500);
    },
    [attempt]
  );

  if (error) {
    const busy = isBusyError(error);
    return (
      <Message
        title={busy ? 'Podchody są otwarte w innym oknie' : 'Nie udało się otworzyć danych'}
        text={
          busy
            ? 'Zamknij inne karty lub okna z Podchodami (także w przeglądarce) i spróbuj ponownie.'
            : String((error as Error)?.message ?? error)
        }
        action="Spróbuj ponownie"
        onAction={() => {
          if (Platform.OS === 'web') location.reload();
          else {
            setError(null);
            setAttempt((a) => a + 1);
          }
        }}
      />
    );
  }

  return (
    <SQLiteProvider key={attempt} databaseName={DATABASE_NAME} onInit={initializeDatabase} onError={onError}>
      {children}
    </SQLiteProvider>
  );
}

function Message({
  title,
  text,
  action,
  onAction,
  loading,
}: {
  title: string;
  text?: string;
  action?: string;
  onAction?: () => void;
  loading?: boolean;
}) {
  return (
    <View style={styles.wrap}>
      {loading && <ActivityIndicator color={colors.primary} size="large" />}
      <Text style={styles.title}>{title}</Text>
      {text ? <Text style={styles.text}>{text}</Text> : null}
      {action && onAction ? <Button title={action} onPress={onAction} style={styles.button} /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: {
    flex: 1,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
    padding: 24,
    gap: 12,
  },
  title: { fontSize: 20, fontWeight: '700', color: colors.text, textAlign: 'center' },
  text: { fontSize: 15, color: colors.muted, textAlign: 'center', maxWidth: 420, lineHeight: 21 },
  button: { marginTop: 8, alignSelf: 'stretch', maxWidth: 320, width: '100%' },
});
