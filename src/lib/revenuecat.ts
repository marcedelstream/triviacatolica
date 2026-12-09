import { Platform } from 'react-native';

export type SubscriptionPlan = 'monthly' | 'annual';

/** Entitlement de RevenueCat que habilita el Plan Pro. */
export const PRO_ENTITLEMENT = 'pro';

const ANDROID_KEY = process.env.EXPO_PUBLIC_REVENUECAT_ANDROID_KEY?.trim() ?? '';
const IOS_KEY = process.env.EXPO_PUBLIC_REVENUECAT_IOS_KEY?.trim() ?? '';

export const isRevenueCatConfigured =
  Platform.OS !== 'web' &&
  ((Platform.OS === 'android' && Boolean(ANDROID_KEY)) ||
    (Platform.OS === 'ios' && Boolean(IOS_KEY)));

let configured = false;
let currentUserId: string | null = null;

async function getPurchasesSdk() {
  if (Platform.OS === 'web') return null;
  try {
    const mod = await import('react-native-purchases');
    return mod.default;
  } catch {
    return null;
  }
}

/**
 * Configura RevenueCat con el id de Supabase del usuario. Si después cambia la cuenta
 * (por ejemplo, inicia sesión con otra), lo vincula con logIn para que la compra
 * quede asociada a la cuenta correcta.
 */
export async function initRevenueCat(userId: string): Promise<void> {
  if (!isRevenueCatConfigured) return;
  const Purchases = await getPurchasesSdk();
  if (!Purchases) return;

  try {
    if (!configured) {
      const apiKey = Platform.OS === 'ios' ? IOS_KEY : ANDROID_KEY;
      Purchases.configure({ apiKey, appUserID: userId });
      configured = true;
      currentUserId = userId;
    } else if (currentUserId !== userId) {
      await Purchases.logIn(userId);
      currentUserId = userId;
    }
  } catch {
    // Continúa sin bloquear la app si corre en Expo Go sin el módulo nativo.
  }
}

export async function getActiveEntitlement(): Promise<boolean> {
  if (!isRevenueCatConfigured || !configured) return false;
  const Purchases = await getPurchasesSdk();
  if (!Purchases) return false;

  try {
    const info = await Purchases.getCustomerInfo();
    return Boolean(info.entitlements.active[PRO_ENTITLEMENT]);
  } catch {
    return false;
  }
}

export interface PlanPrice {
  /** Precio con moneda, formateado por la tienda para el país del usuario (ej. "US$ 2,99"). */
  priceString: string;
  price: number;
  currencyCode: string;
  /** Texto de la prueba gratis si la tienda la ofrece (ej. "7 días gratis"). */
  freeTrial: string | null;
}

const UNIT_ES: Record<string, [string, string]> = {
  DAY: ['día', 'días'],
  WEEK: ['semana', 'semanas'],
  MONTH: ['mes', 'meses'],
  YEAR: ['año', 'años'],
};

/** Precios reales de la oferta actual de RevenueCat. Devuelve null si todavía no hay tienda conectada. */
export async function getPlanPrices(): Promise<Partial<Record<SubscriptionPlan, PlanPrice>> | null> {
  if (!isRevenueCatConfigured || !configured) return null;
  const Purchases = await getPurchasesSdk();
  if (!Purchases) return null;

  try {
    const offerings = await Purchases.getOfferings();
    const current = offerings.current;
    if (!current) return null;
    const out: Partial<Record<SubscriptionPlan, PlanPrice>> = {};
    for (const plan of ['monthly', 'annual'] as const) {
      const pkg = plan === 'annual' ? current.annual : current.monthly;
      if (!pkg) continue;
      const p = pkg.product;
      const intro = p.introPrice;
      let freeTrial: string | null = null;
      if (intro && intro.price === 0) {
        const n = intro.periodNumberOfUnits * (intro.cycles || 1);
        const unit = UNIT_ES[intro.periodUnit];
        // "1 semana" se muestra como "7 días", que es como la gente lo entiende.
        freeTrial =
          intro.periodUnit === 'WEEK' && n === 1
            ? '7 días gratis'
            : unit
              ? `${n} ${n === 1 ? unit[0] : unit[1]} gratis`
              : 'Prueba gratis';
      }
      out[plan] = { priceString: p.priceString, price: p.price, currencyCode: p.currencyCode, freeTrial };
    }
    return out;
  } catch {
    return null;
  }
}

export async function purchasePlan(plan: SubscriptionPlan): Promise<{
  success: boolean;
  cancelled?: boolean;
  isSandboxDemo: boolean;
  message: string;
}> {
  if (isRevenueCatConfigured && configured) {
    const Purchases = await getPurchasesSdk();
    if (Purchases) {
      try {
        const offerings = await Purchases.getOfferings();
        const pkg = plan === 'annual' ? offerings.current?.annual : offerings.current?.monthly;
        if (!pkg) {
          return {
            success: false,
            isSandboxDemo: false,
            message: 'Este plan no está disponible en este momento. Probá de nuevo más tarde.',
          };
        }
        const res = await Purchases.purchasePackage(pkg);
        const active = Boolean(res.customerInfo.entitlements.active[PRO_ENTITLEMENT]);
        return {
          success: active,
          isSandboxDemo: false,
          message: active ? '¡Suscripción Pro activada!' : 'No se completó la suscripción.',
        };
      } catch (err) {
        if ((err as { userCancelled?: boolean | null })?.userCancelled) {
          return { success: false, cancelled: true, isSandboxDemo: false, message: '' };
        }
        return {
          success: false,
          isSandboxDemo: false,
          message: err instanceof Error ? err.message : 'No se pudo iniciar la compra.',
        };
      }
    }
  }

  // Sin tienda conectada: solo en desarrollo se simula la compra. En una build de
  // producción NUNCA se regala el Plan Pro.
  if (__DEV__) {
    return {
      success: true,
      isSandboxDemo: true,
      message: 'Compra simulada (solo en desarrollo).',
    };
  }
  return {
    success: false,
    isSandboxDemo: false,
    message: 'Las suscripciones todavía no están disponibles en este dispositivo.',
  };
}

export async function restorePurchases(): Promise<{ restored: boolean; message: string }> {
  if (isRevenueCatConfigured && configured) {
    const Purchases = await getPurchasesSdk();
    if (Purchases) {
      try {
        const info = await Purchases.restorePurchases();
        const active = Boolean(info.entitlements.active[PRO_ENTITLEMENT]);
        return {
          restored: active,
          message: active
            ? 'Compras restauradas: tu Plan Pro está activo.'
            : 'No encontramos suscripciones activas en esta cuenta de la tienda.',
        };
      } catch {
        return { restored: false, message: 'No se pudieron restaurar las compras. Probá de nuevo.' };
      }
    }
  }

  return {
    restored: false,
    message: 'No encontramos suscripciones activas en esta cuenta de la tienda.',
  };
}
