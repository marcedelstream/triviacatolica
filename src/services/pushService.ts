import Constants from 'expo-constants';
import * as Device from 'expo-device';
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import type { AppLanguage } from '@/i18n/translations';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';

/**
 * Notificaciones locales (recordatorio del Desafío del Día a las 09:00 y
 * recordatorio de racha a las 21:00 si aún no activó su racha hoy) y push remotas (Expo Push Service).
 * - Nunca dispara el diálogo nativo del sistema por sorpresa: primero se muestra el
 *   popup personalizado Lienzo (`NotificationPromptModal`) y solo si el usuario acepta
 *   se llama a `requestNotificationPermissionAndSetup`.
 * - Guarda el Expo push token en `public.user_push_tokens` para los envíos desde
 *   el panel admin (`send-push-notifications`) y avisos de duelos Versus.
 */

export const ANDROID_CHANNEL_ID = 'default';
const DAILY_REMINDER_ID = 'daily-challenge-reminder';
const STREAK_REMINDER_PREFIX = 'streak-reminder-21h-';
const STREAK_REMINDER_HOUR = 21;
const STREAK_REMINDER_MINUTE = 0;
const STREAK_WINDOW_DAYS = 7;

export interface StreakReminderOptions {
  enabled: boolean;
  lastPlayedDate: string | null; // YYYY-MM-DD
  streakCount: number;
  language?: AppLanguage;
}

if (Platform.OS !== 'web') {
  Notifications.setNotificationHandler({
    handleNotification: async () => ({
      shouldShowBanner: true,
      shouldShowList: true,
      shouldPlaySound: true,
      shouldSetBadge: false,
    }),
  });
}

let lastSaved: { userId: string; token: string } | null = null;

function formatLocalDateKey(d: Date): string {
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const day = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${day}`;
}

function getStreakReminderCopy(
  streakCount: number,
  language: AppLanguage = 'es'
): { title: string; body: string } {
  if (language === 'en') {
    return streakCount > 0
      ? {
          title: `Keep your ${streakCount}-day streak alive!`,
          body: 'You still have time today. Play a quick quiz in Trivia Católica before midnight.',
        }
      : {
          title: 'Start your daily streak today',
          body: 'You haven’t played yet today. Answer 5 quick questions in Trivia Católica.',
        };
  }

  if (language === 'pt') {
    return streakCount > 0
      ? {
          title: `Não perca sua sequência de ${streakCount} ${streakCount === 1 ? 'dia' : 'dias'}!`,
          body: 'Ainda dá tempo hoje. Jogue uma rodada rápida no Trivia Católica para manter sua sequência.',
        }
      : {
          title: 'Ative sua sequência de hoje',
          body: 'Você ainda não jogou hoje. Responda a um quiz rápido de 2 minutos no Trivia Católica.',
        };
  }

  // Español (default)
  return streakCount > 0
    ? {
        title: `¡No pierdas tu racha de ${streakCount} ${streakCount === 1 ? 'día' : 'días'}!`,
        body: 'Todavía estás a tiempo hoy. Jugá una partida rápida en Trivia Católica para activar tu racha.',
      }
    : {
        title: 'Activá tu racha de hoy',
        body: 'Todavía no jugaste hoy. Completá un cuestionario rápido de 2 minutos en Trivia Católica.',
      };
}

async function ensureAndroidChannel(): Promise<void> {
  if (Platform.OS !== 'android') return;
  await Notifications.setNotificationChannelAsync(ANDROID_CHANNEL_ID, {
    name: 'Trivia Católica',
    // eslint-disable-next-line import/namespace -- se reexporta con `export *`; tsc lo resuelve
    importance: Notifications.AndroidImportance.HIGH,
    vibrationPattern: [0, 250, 250, 250],
    lightColor: '#2F5BD3',
  });
}

async function fetchAndStoreExpoPushToken(userId: string): Promise<void> {
  if (Platform.OS === 'web' || !Device.isDevice) return;
  if (!isSupabaseConfigured || !supabase) return;

  const projectId =
    Constants.expoConfig?.extra?.eas?.projectId ?? Constants.easConfig?.projectId;
  if (!projectId) return;

  const token = (await Notifications.getExpoPushTokenAsync({ projectId })).data;
  if (!token) return;
  if (lastSaved && lastSaved.userId === userId && lastSaved.token === token) return;

  const { error } = await supabase.from('user_push_tokens').upsert(
    {
      user_id: userId,
      expo_push_token: token,
      platform: Platform.OS === 'ios' ? 'ios' : 'android',
      is_active: true,
      updated_at: new Date().toISOString(),
    },
    { onConflict: 'user_id,expo_push_token' }
  );
  if (!error) {
    lastSaved = { userId, token };
  }
}

/** Programa un recordatorio amable todos los días a las 09:00 hs locales para el Desafío del Día. */
export async function scheduleDailyChallengeReminder(hour = 9, minute = 0): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    await ensureAndroidChannel();
    await Notifications.cancelScheduledNotificationAsync(DAILY_REMINDER_ID).catch(() => {});
    await Notifications.scheduleNotificationAsync({
      identifier: DAILY_REMINDER_ID,
      content: {
        title: 'Nuevo Desafío del Día',
        body: 'Leé el Evangelio de hoy, respondé 5 preguntas y mantené viva tu racha.',
        sound: 'default',
        data: { url: '/play/desafio-del-dia' },
      },
      trigger: {
        type: Notifications.SchedulableTriggerInputTypes.DAILY,
        hour,
        minute,
        channelId: Platform.OS === 'android' ? ANDROID_CHANNEL_ID : undefined,
      },
    });
  } catch {
    // Silencioso en emuladores o si el SO restringe alarmas exactas
  }
}

/** Cancela todos los recordatorios pendientes de racha de las 21:00 hs. */
export async function cancelStreakReminders(): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    const scheduled = await Notifications.getAllScheduledNotificationsAsync();
    await Promise.all(
      scheduled
        .filter((item) => item.identifier.startsWith(STREAK_REMINDER_PREFIX))
        .map((item) =>
          Notifications.cancelScheduledNotificationAsync(item.identifier).catch(() => {})
        )
    );
  } catch {
    // Silencioso si no hay permisos
  }
}

/**
 * Sincroniza una ventana móvil de 7 días de recordatorios locales a las 21:00 hs:
 * - Si el usuario YA activó su racha hoy (`lastPlayedDate === today`), omite hoy
 *   y agenda desde mañana a las 21:00 hs para no molestarle esta noche.
 * - Si aún NO jugó hoy (y todavía no son las 21:00), agenda hoy a las 21:00 hs
 *   más los próximos días.
 */
export async function syncStreakReminder(opts: StreakReminderOptions): Promise<void> {
  if (Platform.OS === 'web') return;
  try {
    await cancelStreakReminders();
    if (!opts.enabled) return;

    const perm = await Notifications.getPermissionsAsync();
    if (!perm.granted) return;

    await ensureAndroidChannel();

    const now = new Date();
    const todayStr = formatLocalDateKey(now);
    const alreadyPlayedToday = opts.lastPlayedDate === todayStr;
    const startOffset = alreadyPlayedToday ? 1 : 0;

    for (let offset = startOffset; offset < startOffset + STREAK_WINDOW_DAYS; offset += 1) {
      const target = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + offset,
        STREAK_REMINDER_HOUR,
        STREAK_REMINDER_MINUTE,
        0,
        0
      );

      // Si hoy ya pasaron las 21:00 hs, saltamos hoy y seguimos con mañana
      if (target.getTime() <= now.getTime() + 15_000) continue;

      const dateKey = formatLocalDateKey(target);
      // Para hoy usamos la racha actual; para días futuros si hoy no jugó, recordamos activar la racha
      const projectedStreak =
        offset === 0
          ? opts.streakCount
          : alreadyPlayedToday && offset === 1
            ? opts.streakCount
            : 0;
      const copy = getStreakReminderCopy(projectedStreak, opts.language ?? 'es');

      await Notifications.scheduleNotificationAsync({
        identifier: `${STREAK_REMINDER_PREFIX}${dateKey}`,
        content: {
          title: copy.title,
          body: copy.body,
          sound: 'default',
          data: { url: '/play/desafio-del-dia' },
        },
        trigger: {
          type: Notifications.SchedulableTriggerInputTypes.DATE,
          date: target,
          channelId: Platform.OS === 'android' ? ANDROID_CHANNEL_ID : undefined,
        },
      });
    }
  } catch {
    // Silencioso en emuladores o si el SO restringe alarmas exactas
  }
}

export async function cancelDailyChallengeReminder(userId?: string): Promise<void> {
  if (Platform.OS !== 'web') {
    await Notifications.cancelScheduledNotificationAsync(DAILY_REMINDER_ID).catch(() => {});
    await cancelStreakReminders();
  }
  if (userId && isSupabaseConfigured && supabase) {
    await supabase
      .from('user_push_tokens')
      .update({ is_active: false, updated_at: new Date().toISOString() })
      .eq('user_id', userId);
  }
}

/**
 * Solicita permiso nativo (solo tras aceptar el popup personalizado Lienzo),
 * programa el recordatorio diario (09:00), el recordatorio de racha (21:00)
 * y registra el Expo push token en Supabase.
 */
export async function requestNotificationPermissionAndSetup(
  userId: string,
  streakOpts?: Omit<StreakReminderOptions, 'enabled'>
): Promise<boolean> {
  try {
    if (Platform.OS === 'web') {
      if (typeof window !== 'undefined' && 'Notification' in window) {
        const perm = await window.Notification.requestPermission();
        return perm === 'granted';
      }
      return true;
    }

    await ensureAndroidChannel();
    const current = await Notifications.getPermissionsAsync();
    let granted = current.granted;
    if (!granted) {
      granted = (await Notifications.requestPermissionsAsync()).granted;
    }
    if (!granted) return false;

    await scheduleDailyChallengeReminder();
    await syncStreakReminder({
      enabled: true,
      lastPlayedDate: streakOpts?.lastPlayedDate ?? null,
      streakCount: streakOpts?.streakCount ?? 0,
      language: streakOpts?.language ?? 'es',
    });
    await fetchAndStoreExpoPushToken(userId);
    return true;
  } catch {
    return false;
  }
}

/** Refresca el token silenciosamente solo si el usuario YA otorgó permiso anteriormente. */
export async function registerPushTokenForUser(userId: string): Promise<void> {
  if (Platform.OS === 'web' || !Device.isDevice) return;
  try {
    const current = await Notifications.getPermissionsAsync();
    if (!current.granted) return;
    await ensureAndroidChannel();
    await fetchAndStoreExpoPushToken(userId);
  } catch {
    // Sin red o sin FCM: se reintenta en la próxima sesión.
  }
}
