import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  AppleLogoIcon,
  ArrowLeftIcon,
  CheckCircleIcon,
  EnvelopeSimpleIcon,
  GoogleLogoIcon,
  LockKeyIcon,
  ShieldCheckIcon,
  XIcon,
} from 'phosphor-react-native';
import { useState } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { ScreenFrame } from '@/components/ScreenFrame';
import { LIENZO } from '@/constants/theme';
import { sendEmailOtp, updateUserPassword } from '@/services/authService';
import { useGameStore } from '@/store/useGameStore';

type AuthMode = 'choose' | 'signup' | 'login' | 'otp' | 'otp_verify' | 'set_password';

export default function AuthModalScreen() {
  const router = useRouter();
  const { nextLevelId, reason, initialMode } = useLocalSearchParams<{
    nextLevelId?: string;
    reason?: string;
    initialMode?: string;
  }>();
  const profile = useGameStore((s) => s.profile);
  const signInWithPassword = useGameStore((s) => s.signInWithPassword);
  const signUpWithPassword = useGameStore((s) => s.signUpWithPassword);
  const completeEmailOtpLogin = useGameStore((s) => s.completeEmailOtpLogin);
  const dismissSoftAuth = useGameStore((s) => s.dismissSoftAuth);

  const isGuestLimit = reason === 'guest_limit';
  const isOnboarding = reason === 'onboarding';

  const [mode, setMode] = useState<AuthMode>(() => {
    if (initialMode === 'login') return 'login';
    if (initialMode === 'signup') return 'signup';
    return 'choose';
  });
  const [name, setName] = useState(
    profile.displayName === 'Peregrino' ? '' : profile.displayName
  );
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [otpCode, setOtpCode] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [infoMessage, setInfoMessage] = useState<string | null>(null);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [isLoading, setIsLoading] = useState(false);

  const switchMode = (next: AuthMode) => {
    setMode(next);
    setErrorMessage(null);
    setInfoMessage(null);
  };

  const proceedAfterAuthSuccess = () => {
    if (nextLevelId) {
      router.replace({
        pathname: '/play/[levelId]',
        params: { levelId: nextLevelId },
      });
    } else if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)');
    }
  };

  const handleClose = () => {
    if (!isGuestLimit) {
      dismissSoftAuth();
    }
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)');
    }
  };

  const handleBackStep = () => {
    if (mode === 'otp') {
      switchMode('login');
      return;
    }
    if (mode === 'otp_verify') {
      setOtpCode('');
      switchMode(password ? 'signup' : 'otp');
      return;
    }
    switchMode('choose');
  };

  const handlePasswordSubmit = async () => {
    if (isLoading) return;
    setErrorMessage(null);
    setInfoMessage(null);
    setIsLoading(true);

    if (mode === 'login') {
      const res = await signInWithPassword(email, password);
      setIsLoading(false);
      if (res.ok) {
        proceedAfterAuthSuccess();
      } else {
        setErrorMessage(res.message);
      }
      return;
    }

    const res = await signUpWithPassword(email, password, name.trim() || undefined);
    setIsLoading(false);
    if (!res.ok) {
      setErrorMessage(res.message);
      return;
    }
    if (res.needsEmailConfirmation) {
      setMode('otp_verify');
      setInfoMessage(res.message);
      return;
    }
    proceedAfterAuthSuccess();
  };

  const handleSendOtp = async () => {
    if (isLoading) return;
    setErrorMessage(null);
    setInfoMessage(null);
    setIsLoading(true);
    const res = await sendEmailOtp(email);
    setIsLoading(false);
    if (res.ok) {
      setMode('otp_verify');
      setInfoMessage(res.message);
    } else {
      setErrorMessage(res.message);
    }
  };

  const handleVerifyOtp = async () => {
    if (isLoading) return;
    setErrorMessage(null);
    setIsLoading(true);
    const res = await completeEmailOtpLogin(email, otpCode, name.trim() || undefined);
    setIsLoading(false);
    if (!res.ok) {
      setErrorMessage(res.message);
      return;
    }
    if (!password) {
      setInfoMessage(
        '¡Sesión verificada! Si querés, elegí una contraseña para entrar más rápido la próxima vez.'
      );
      setMode('set_password');
      return;
    }
    proceedAfterAuthSuccess();
  };

  const handleSaveNewPassword = async () => {
    if (isLoading) return;
    setErrorMessage(null);
    setIsLoading(true);
    const res = await updateUserPassword(newPassword);
    setIsLoading(false);
    if (res.ok) {
      proceedAfterAuthSuccess();
    } else {
      setErrorMessage(res.message);
    }
  };

  const showBackArrow =
    mode === 'signup' || mode === 'login' || mode === 'otp' || mode === 'otp_verify';

  const topTitle =
    mode === 'signup'
      ? 'Crear cuenta'
      : mode === 'login'
        ? 'Iniciar sesión'
        : mode === 'otp' || mode === 'otp_verify'
          ? 'Código al correo'
          : mode === 'set_password'
            ? 'Tu contraseña'
            : 'Tu cuenta';

  return (
    <ScreenFrame edges={['top', 'bottom']}>
      <View style={styles.topBar}>
        {showBackArrow ? (
          <Pressable
            onPress={handleBackStep}
            style={styles.iconBtn}
            accessibilityRole="button"
            accessibilityLabel="Volver a las opciones de ingreso"
          >
            <ArrowLeftIcon size={24} color={LIENZO.color.ink} weight="regular" />
          </Pressable>
        ) : (
          <View style={styles.topSpacer} />
        )}

        <Text style={styles.topTitle}>{topTitle}</Text>

        <Pressable
          onPress={handleClose}
          style={styles.iconBtn}
          accessibilityRole="button"
          accessibilityLabel="Cerrar"
        >
          <XIcon size={24} color={LIENZO.color.ink} weight="regular" />
        </Pressable>
      </View>

      <KeyboardAvoidingView
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
        style={styles.flex}
      >
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.iconWrap}>
            {mode === 'otp' || mode === 'otp_verify' || mode === 'signup' ? (
              <EnvelopeSimpleIcon size={36} color={LIENZO.color.primary} weight="duotone" />
            ) : mode === 'set_password' || mode === 'login' ? (
              <LockKeyIcon size={36} color={LIENZO.color.primary} weight="duotone" />
            ) : (
              <ShieldCheckIcon size={36} color={LIENZO.color.primary} weight="duotone" />
            )}
          </View>

          <Text style={styles.title}>
            {mode === 'choose'
              ? isGuestLimit
                ? '¡Te gustó tu primer quiz!'
                : isOnboarding
                  ? 'Creá tu cuenta gratis'
                  : 'Guardá tu progreso'
              : mode === 'signup'
                ? 'Registrate con tu correo'
                : mode === 'login'
                  ? 'Iniciá sesión'
                  : mode === 'otp'
                    ? 'Entrar con código al correo'
                    : mode === 'otp_verify'
                      ? 'Ingresá el código de 6 dígitos'
                      : 'Elegí tu contraseña'}
          </Text>

          <Text style={styles.body}>
            {mode === 'choose'
              ? isGuestLimit
                ? `Creá tu cuenta para seguir jugando, conservar tus ${profile.xp} XP y entrar al Ranking.`
                : isOnboarding
                  ? 'Guardá tu racha, tus XP, tu @usuario y participá en desafíos y salas con tu comunidad.'
                  : `Conservá tus ${profile.xp} XP, tu racha y tu lugar en el Ranking en todos tus dispositivos.`
              : mode === 'signup'
                ? 'Completá tu correo y elegí una contraseña para empezar.'
                : mode === 'login'
                  ? 'Ingresá con tu correo y contraseña para recuperar tu racha y tus XP.'
                  : mode === 'otp'
                    ? 'Te enviamos un código de 6 dígitos a tu correo para recuperar acceso o definir contraseña.'
                    : mode === 'otp_verify'
                      ? `Revisá tu correo (${email.trim().toLowerCase()}) y escribí el código.`
                      : 'Así la próxima vez entrás directo con tu correo y contraseña.'}
          </Text>

          {infoMessage ? (
            <View style={styles.infoBox}>
              <CheckCircleIcon size={20} color={LIENZO.color.success} weight="duotone" />
              <Text style={styles.infoText}>{infoMessage}</Text>
            </View>
          ) : null}

          {errorMessage ? (
            <View style={styles.errorBox}>
              <Text style={styles.errorText}>{errorMessage}</Text>
            </View>
          ) : null}

          {mode === 'choose' ? (
            <View style={styles.chooseWrap}>
              {/* Opción #1: Correo electrónico */}
              <Pressable
                onPress={() => switchMode('signup')}
                style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]}
                accessibilityRole="button"
              >
                <EnvelopeSimpleIcon size={22} color={LIENZO.color.onPrimary} weight="duotone" />
                <Text style={styles.primaryBtnText}>Ingresar con correo electrónico</Text>
              </Pressable>

              {/* Google y Apple como Próximamente */}
              <View style={styles.comingSoonGroup}>
                <View
                  style={styles.comingSoonBtn}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: true }}
                  accessibilityLabel="Continuar con Google, próximamente"
                >
                  <GoogleLogoIcon size={21} color={LIENZO.color.ink2} weight="duotone" />
                  <Text style={styles.comingSoonBtnText}>Continuar con Google</Text>
                  <View style={styles.comingSoonPill}>
                    <Text style={styles.comingSoonPillText}>Próximamente</Text>
                  </View>
                </View>

                <View
                  style={styles.comingSoonBtn}
                  accessibilityRole="button"
                  accessibilityState={{ disabled: true }}
                  accessibilityLabel="Continuar con Apple, próximamente"
                >
                  <AppleLogoIcon size={21} color={LIENZO.color.ink2} weight="duotone" />
                  <Text style={styles.comingSoonBtnText}>Continuar con Apple</Text>
                  <View style={styles.comingSoonPill}>
                    <Text style={styles.comingSoonPillText}>Próximamente</Text>
                  </View>
                </View>
              </View>

              {/* Abajo, solo en letras: ¿Ya tenés cuenta? Iniciá sesión */}
              <Pressable
                onPress={() => switchMode('login')}
                style={styles.inlineLinkBtn}
                accessibilityRole="button"
              >
                <Text style={styles.inlineLinkText}>
                  ¿Ya tenés cuenta?{' '}
                  <Text style={styles.inlineLinkAccent}>Iniciá sesión</Text>
                </Text>
              </Pressable>
            </View>
          ) : mode === 'signup' || mode === 'login' ? (
            <View style={styles.form}>
              {mode === 'signup' ? (
                <View style={styles.field}>
                  <Text style={styles.fieldLabel}>Tu nombre</Text>
                  <TextInput
                    value={name}
                    onChangeText={setName}
                    placeholder="Ej.: Marta"
                    placeholderTextColor={LIENZO.color.ink2}
                    style={styles.input}
                  />
                </View>
              ) : null}

              <View style={styles.field}>
                <Text style={styles.fieldLabel}>Correo electrónico</Text>
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  placeholder="tu@correo.com"
                  placeholderTextColor={LIENZO.color.ink2}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoFocus
                  style={styles.input}
                />
              </View>

              <View style={styles.field}>
                <Text style={styles.fieldLabel}>Contraseña</Text>
                <TextInput
                  value={password}
                  onChangeText={setPassword}
                  placeholder={mode === 'signup' ? 'Mínimo 6 caracteres' : 'Tu contraseña'}
                  placeholderTextColor={LIENZO.color.ink2}
                  secureTextEntry
                  autoCapitalize="none"
                  style={styles.input}
                  returnKeyType="done"
                  onSubmitEditing={() => void handlePasswordSubmit()}
                />
              </View>

              <Pressable
                onPress={() => void handlePasswordSubmit()}
                disabled={isLoading || !email.trim() || password.length < 6}
                style={({ pressed }) => [
                  styles.primaryBtn,
                  (isLoading || !email.trim() || password.length < 6) && styles.disabledBtn,
                  pressed && styles.pressed,
                ]}
                accessibilityRole="button"
              >
                <LockKeyIcon size={20} color={LIENZO.color.onPrimary} weight="duotone" />
                <Text style={styles.primaryBtnText}>
                  {isLoading
                    ? 'Procesando…'
                    : mode === 'login'
                      ? 'Iniciar sesión'
                      : 'Crear cuenta'}
                </Text>
              </Pressable>

              {mode === 'login' ? (
                <Pressable
                  onPress={() => switchMode('otp')}
                  style={styles.helperLinkBtn}
                  accessibilityRole="button"
                >
                  <Text style={styles.textLinkPrimary}>
                    ¿Olvidaste tu contraseña? Entrar con código al correo
                  </Text>
                </Pressable>
              ) : null}

              <Pressable
                onPress={() => switchMode(mode === 'signup' ? 'login' : 'signup')}
                style={styles.inlineLinkBtn}
                accessibilityRole="button"
              >
                <Text style={styles.inlineLinkText}>
                  {mode === 'signup' ? '¿Ya tenés cuenta? ' : '¿Todavía no tenés cuenta? '}
                  <Text style={styles.inlineLinkAccent}>
                    {mode === 'signup' ? 'Iniciá sesión' : 'Registrate gratis'}
                  </Text>
                </Text>
              </Pressable>
            </View>
          ) : mode === 'otp' ? (
            <View style={styles.form}>
              <View style={styles.field}>
                <Text style={styles.fieldLabel}>Correo electrónico</Text>
                <TextInput
                  value={email}
                  onChangeText={setEmail}
                  placeholder="tu@correo.com"
                  placeholderTextColor={LIENZO.color.ink2}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoCorrect={false}
                  autoFocus
                  style={styles.input}
                  returnKeyType="send"
                  onSubmitEditing={() => void handleSendOtp()}
                />
              </View>

              <Pressable
                onPress={() => void handleSendOtp()}
                disabled={isLoading || !email.trim()}
                style={({ pressed }) => [
                  styles.primaryBtn,
                  (isLoading || !email.trim()) && styles.disabledBtn,
                  pressed && styles.pressed,
                ]}
                accessibilityRole="button"
              >
                <EnvelopeSimpleIcon size={20} color={LIENZO.color.onPrimary} weight="duotone" />
                <Text style={styles.primaryBtnText}>
                  {isLoading ? 'Enviando…' : 'Enviar código de 6 dígitos'}
                </Text>
              </Pressable>

              <Pressable
                onPress={() => switchMode('login')}
                style={styles.inlineLinkBtn}
                accessibilityRole="button"
              >
                <Text style={styles.inlineLinkText}>Volver a iniciar sesión con contraseña</Text>
              </Pressable>
            </View>
          ) : mode === 'otp_verify' ? (
            <View style={styles.form}>
              <TextInput
                value={otpCode}
                onChangeText={(txt) => setOtpCode(txt.replace(/[^0-9]/g, '').slice(0, 6))}
                placeholder="000000"
                placeholderTextColor={LIENZO.color.line}
                keyboardType="number-pad"
                maxLength={6}
                autoFocus
                style={styles.otpInput}
                returnKeyType="done"
                onSubmitEditing={() => void handleVerifyOtp()}
              />

              <Pressable
                onPress={() => void handleVerifyOtp()}
                disabled={isLoading || otpCode.length < 6}
                style={({ pressed }) => [
                  styles.primaryBtn,
                  (isLoading || otpCode.length < 6) && styles.disabledBtn,
                  pressed && styles.pressed,
                ]}
                accessibilityRole="button"
              >
                <Text style={styles.primaryBtnText}>
                  {isLoading ? 'Verificando…' : 'Verificar e ingresar'}
                </Text>
              </Pressable>

              <View style={styles.otpFooterRow}>
                <Pressable
                  onPress={() => {
                    setOtpCode('');
                    switchMode('otp');
                  }}
                  style={styles.textLinkBtn}
                  accessibilityRole="button"
                >
                  <Text style={styles.textLink}>Cambiar correo</Text>
                </Pressable>

                <Pressable
                  onPress={() => void handleSendOtp()}
                  disabled={isLoading}
                  style={styles.textLinkBtn}
                  accessibilityRole="button"
                >
                  <Text style={styles.textLinkPrimary}>Reenviar código</Text>
                </Pressable>
              </View>
            </View>
          ) : (
            <View style={styles.form}>
              <View style={styles.field}>
                <Text style={styles.fieldLabel}>Nueva contraseña</Text>
                <TextInput
                  value={newPassword}
                  onChangeText={setNewPassword}
                  placeholder="Mínimo 6 caracteres"
                  placeholderTextColor={LIENZO.color.ink2}
                  secureTextEntry
                  autoCapitalize="none"
                  autoFocus
                  style={styles.input}
                  returnKeyType="done"
                  onSubmitEditing={() => void handleSaveNewPassword()}
                />
              </View>

              <Pressable
                onPress={() => void handleSaveNewPassword()}
                disabled={isLoading || newPassword.length < 6}
                style={({ pressed }) => [
                  styles.primaryBtn,
                  (isLoading || newPassword.length < 6) && styles.disabledBtn,
                  pressed && styles.pressed,
                ]}
                accessibilityRole="button"
              >
                <Text style={styles.primaryBtnText}>
                  {isLoading ? 'Guardando…' : 'Guardar contraseña y entrar'}
                </Text>
              </Pressable>

              <Pressable
                onPress={proceedAfterAuthSuccess}
                style={styles.inlineLinkBtn}
                accessibilityRole="button"
              >
                <Text style={styles.inlineLinkText}>Entrar sin cambiarla ahora</Text>
              </Pressable>
            </View>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </ScreenFrame>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: LIENZO.space.md,
    paddingTop: 12,
    paddingBottom: 10,
    borderBottomWidth: LIENZO.borderWidth.hairline,
    borderBottomColor: LIENZO.color.line,
  },
  topSpacer: {
    width: LIENZO.touchMin,
  },
  topTitle: {
    ...LIENZO.type.section,
    color: LIENZO.color.ink,
  },
  iconBtn: {
    width: LIENZO.touchMin,
    height: LIENZO.touchMin,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: LIENZO.radius.icon,
  },
  content: {
    flexGrow: 1,
    justifyContent: 'center',
    paddingHorizontal: LIENZO.space.xl,
    paddingTop: LIENZO.space.lg,
    paddingBottom: LIENZO.space.xxxl,
    gap: LIENZO.space.md,
  },
  iconWrap: {
    width: 68,
    height: 68,
    borderRadius: LIENZO.radius.block,
    backgroundColor: LIENZO.color.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
    alignSelf: 'center',
  },
  title: {
    ...LIENZO.type.display,
    color: LIENZO.color.ink,
    textAlign: 'center',
  },
  body: {
    ...LIENZO.type.body,
    color: LIENZO.color.ink2,
    textAlign: 'center',
  },
  chooseWrap: {
    gap: LIENZO.space.md,
    marginTop: LIENZO.space.xs,
  },
  comingSoonGroup: {
    gap: LIENZO.space.sm,
  },
  comingSoonBtn: {
    width: '100%',
    minHeight: 52,
    borderRadius: LIENZO.radius.icon,
    borderWidth: LIENZO.borderWidth.card,
    borderColor: LIENZO.color.line,
    backgroundColor: LIENZO.color.bg,
    flexDirection: 'row',
    alignItems: 'center',
    gap: LIENZO.space.sm,
    paddingHorizontal: LIENZO.space.md,
    opacity: 0.72,
  },
  comingSoonBtnText: {
    ...LIENZO.type.smallSemiBold,
    color: LIENZO.color.ink2,
    flex: 1,
  },
  comingSoonPill: {
    backgroundColor: LIENZO.color.track,
    borderRadius: LIENZO.radius.chip,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  comingSoonPillText: {
    fontSize: 13,
    lineHeight: 16,
    fontFamily: LIENZO.font.semiBold,
    color: LIENZO.color.ink2,
  },
  inlineLinkBtn: {
    minHeight: LIENZO.touchMin,
    alignItems: 'center',
    justifyContent: 'center',
    paddingVertical: 6,
  },
  inlineLinkText: {
    ...LIENZO.type.small,
    color: LIENZO.color.ink2,
    textAlign: 'center',
  },
  inlineLinkAccent: {
    ...LIENZO.type.smallBold,
    color: LIENZO.color.primary,
  },
  infoBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    backgroundColor: LIENZO.color.successSoft,
    borderRadius: LIENZO.radius.icon,
    padding: LIENZO.space.md,
  },
  infoText: {
    ...LIENZO.type.smallSemiBold,
    color: LIENZO.color.successInk,
    flex: 1,
  },
  errorBox: {
    backgroundColor: LIENZO.color.dangerSoft,
    borderRadius: LIENZO.radius.icon,
    padding: LIENZO.space.md,
  },
  errorText: {
    ...LIENZO.type.smallSemiBold,
    color: LIENZO.color.danger,
    textAlign: 'center',
  },
  form: {
    gap: LIENZO.space.md,
    marginTop: LIENZO.space.xs,
  },
  field: {
    gap: 6,
  },
  fieldLabel: {
    ...LIENZO.type.smallSemiBold,
    color: LIENZO.color.ink,
  },
  input: {
    borderWidth: LIENZO.borderWidth.card,
    borderColor: LIENZO.color.line,
    borderRadius: LIENZO.radius.icon,
    paddingHorizontal: LIENZO.space.md,
    paddingVertical: 12,
    minHeight: 52,
    ...LIENZO.type.body,
    color: LIENZO.color.ink,
    backgroundColor: LIENZO.color.bg,
  },
  otpInput: {
    borderWidth: LIENZO.borderWidth.active,
    borderColor: LIENZO.color.primary,
    borderRadius: LIENZO.radius.card,
    backgroundColor: LIENZO.color.primarySoft,
    minHeight: 64,
    textAlign: 'center',
    fontSize: 30,
    lineHeight: 36,
    letterSpacing: 10,
    fontFamily: LIENZO.font.bold,
    color: LIENZO.color.primaryInk,
    paddingHorizontal: LIENZO.space.lg,
  },
  otpFooterRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
  },
  helperLinkBtn: {
    alignItems: 'center',
    paddingVertical: 4,
  },
  textLinkBtn: {
    minHeight: LIENZO.touchMin,
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  textLink: {
    ...LIENZO.type.smallSemiBold,
    color: LIENZO.color.ink2,
  },
  textLinkPrimary: {
    ...LIENZO.type.smallBold,
    color: LIENZO.color.primary,
    textAlign: 'center',
  },
  primaryBtn: {
    width: '100%',
    minHeight: 54,
    borderRadius: LIENZO.radius.icon,
    backgroundColor: LIENZO.color.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: LIENZO.space.sm,
    paddingHorizontal: LIENZO.space.lg,
  },
  primaryBtnText: {
    ...LIENZO.type.button,
    color: LIENZO.color.onPrimary,
  },
  disabledBtn: {
    opacity: 0.5,
  },
  pressed: {
    opacity: 0.9,
  },
});
