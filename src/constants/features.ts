/**
 * Flags y límites de producto de Trivia Católica.
 *
 * - PAYWALL_ENABLED = true habilita los límites diarios (3 quizzes/día gratis) y los
 *   puntos de oferta del Plan Pro. La compra va por RevenueCat (App Store / Google Play);
 *   sin la API key de RevenueCat solo se simula en desarrollo (__DEV__), nunca en producción.
 *   Apagado por ahora: el acuerdo de apps pagas de Apple todavía no está activo, así que la
 *   app sale gratis y sin límites. Volver a true cuando RevenueCat tenga las claves reales.
 * - GUEST_FREE_QUIZZES_LIMIT = 1 permite probar 1 quiz completo como visitante y luego
 *   pide crear cuenta o iniciar sesión para seguir jugando y guardar el progreso.
 */
export const PAYWALL_ENABLED = false;
export const DAILY_FREE_QUIZZES_LIMIT = 3;
export const DAILY_FREE_VERSUS_LIMIT = 1;
export const GUEST_FREE_QUIZZES_LIMIT = 1;
export const FREE_PLAY_QUESTIONS_LIMIT = 5;
