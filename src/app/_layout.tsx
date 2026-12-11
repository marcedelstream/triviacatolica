import {
  SourceSans3_400Regular,
  SourceSans3_600SemiBold,
  SourceSans3_700Bold,
  useFonts,
} from '@expo-google-fonts/source-sans-3';
import { Stack } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useEffect } from 'react';
import { StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { LIENZO } from '@/constants/theme';
import { usePushNotifications } from '@/hooks/usePushNotifications';
import { useGameStore } from '@/store/useGameStore';

SplashScreen.preventAutoHideAsync().catch(() => {
  // Ignorar si ya fue ocultada
});

export default function RootLayout() {
  const [fontsLoaded, fontError] = useFonts({
    SourceSans3_400Regular,
    SourceSans3_600SemiBold,
    SourceSans3_700Bold,
  });

  const bootstrap = useGameStore((s) => s.bootstrap);

  // Guarda el push token y abre la pantalla de la notificación tocada.
  usePushNotifications(Boolean(fontsLoaded || fontError));

  useEffect(() => {
    void bootstrap();
  }, [bootstrap]);

  useEffect(() => {
    if (fontsLoaded || fontError) {
      SplashScreen.hideAsync().catch(() => {});
    }
  }, [fontsLoaded, fontError]);

  if (!fontsLoaded && !fontError) {
    return <View style={styles.loading} />;
  }

  return (
    <SafeAreaProvider>
      <StatusBar style="dark" />
      <Stack
        screenOptions={{
          headerShown: false,
          contentStyle: { backgroundColor: LIENZO.color.bg },
          animation: 'fade',
        }}
      >
        <Stack.Screen name="(tabs)" />
        <Stack.Screen name="onboarding" options={{ presentation: 'modal' }} />
        <Stack.Screen name="categories" />
        <Stack.Screen name="category/[slug]" />
        <Stack.Screen name="saint/[slug]" />
        <Stack.Screen name="play/[levelId]" />
        <Stack.Screen name="versus" />
        <Stack.Screen name="codigo" />
        <Stack.Screen name="community/[id]" />
        <Stack.Screen name="u/[username]" />
        <Stack.Screen name="auth-modal" options={{ presentation: 'modal' }} />
        <Stack.Screen name="paywall" options={{ presentation: 'modal' }} />
      </Stack>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  loading: {
    flex: 1,
    backgroundColor: LIENZO.color.bg,
  },
});
