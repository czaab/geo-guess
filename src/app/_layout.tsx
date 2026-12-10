import { Stack } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import { DatabaseGate } from '../components/DatabaseGate';
import { colors } from '../lib/theme';

export default function RootLayout() {
  return (
    <DatabaseGate>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerStyle: { backgroundColor: colors.bg },
          headerTintColor: colors.primary,
          headerTitleStyle: { color: colors.text, fontWeight: '700' },
          contentStyle: { backgroundColor: colors.bg },
          headerBackTitle: 'Wróć',
        }}
      >
        <Stack.Screen name="index" options={{ title: 'Podchody' }} />
        <Stack.Screen name="edit/[id]" options={{ title: 'Edytor zagadki' }} />
        <Stack.Screen name="play/[id]" options={{ title: 'Gra' }} />
      </Stack>
    </DatabaseGate>
  );
}
