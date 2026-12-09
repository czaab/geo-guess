import { Stack } from 'expo-router';
import { SQLiteProvider } from 'expo-sqlite';
import { StatusBar } from 'expo-status-bar';
import { DATABASE_NAME, initializeDatabase } from '../lib/db';
import { colors } from '../lib/theme';

export default function RootLayout() {
  return (
    <SQLiteProvider databaseName={DATABASE_NAME} onInit={initializeDatabase}>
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
    </SQLiteProvider>
  );
}
