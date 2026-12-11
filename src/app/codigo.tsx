import { useRouter } from 'expo-router';
import {
  ArrowLeftIcon,
  ArrowRightIcon,
  ChurchIcon,
  QrCodeIcon,
  ShieldCheckIcon,
  SparkleIcon,
  XIcon,
} from 'phosphor-react-native';
import { useState } from 'react';
import {
  ActivityIndicator,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { ScreenFrame } from '@/components/ScreenFrame';
import { LIENZO } from '@/constants/theme';
import { fetchCustomQuizByCode, normalizeQuizCode } from '@/services/customQuizService';
import { useGameStore } from '@/store/useGameStore';
import type { CustomCodeQuiz } from '@/types/trivia';

export default function EnterCodeScreen() {
  const router = useRouter();
  const profile = useGameStore((s) => s.profile);

  const defaultName =
    profile.displayName && profile.displayName !== 'Peregrino' ? profile.displayName : '';

  const [rawCode, setRawCode] = useState('');
  const [playerName, setPlayerName] = useState(defaultName);
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [foundQuiz, setFoundQuiz] = useState<CustomCodeQuiz | null>(null);

  const handleSafeBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)');
    }
  };

  const handleLookup = async (overrideCode?: string) => {
    const clean = normalizeQuizCode(overrideCode ?? rawCode);
    if (!clean) {
      setErrorMsg('Escribí el código que te compartió tu parroquia o catequista.');
      return;
    }
    setLoading(true);
    setErrorMsg(null);
    const quiz = await fetchCustomQuizByCode(clean);
    setLoading(false);
    if (!quiz) {
      setFoundQuiz(null);
      setErrorMsg(
        `No encontramos ningún cuestionario activo con el código «${clean}». Revisá las letras y probá de nuevo.`
      );
      return;
    }
    setRawCode(quiz.code);
    setFoundQuiz(quiz);
  };

  const handleStartQuiz = () => {
    if (!foundQuiz) return;
    const cleanName = playerName.trim();
    if (!cleanName) {
      setErrorMsg('Escribí tu nombre para aparecer en el podio de este cuestionario.');
      return;
    }
    router.push({
      pathname: '/play/[levelId]',
      params: {
        levelId: `codigo-${foundQuiz.code}`,
        playerName: cleanName,
      },
    });
  };

  return (
    <ScreenFrame edges={['top', 'bottom']}>
      <View style={styles.topBar}>
        <Pressable
          onPress={handleSafeBack}
          style={styles.backBtn}
          accessibilityRole="button"
          accessibilityLabel="Volver al inicio"
        >
          <ArrowLeftIcon size={24} color={LIENZO.color.ink} weight="regular" />
        </Pressable>
        <Text style={styles.topTitle}>Ingresar código</Text>
        <View style={styles.topSpacer} />
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        keyboardShouldPersistTaps="handled"
      >
        <View style={styles.heroCard}>
          <View style={styles.badge}>
            <ChurchIcon size={15} color={LIENZO.category.liturgia.color} weight="duotone" />
            <Text style={styles.badgeText}>Parroquias · Catequesis · Retiros</Text>
          </View>
          <Text style={styles.heroTitle}>Jugá un cuestionario con código</Text>
          <Text style={styles.heroSub}>
            Ingresá el código que te dio tu catequista o grupo. No hace falta tener cuenta, no
            gasta vidas ni entra en el Ranking global.
          </Text>
        </View>

        {/* Paso 1: Ingresar código */}
        <View style={styles.section}>
          <Text style={styles.label}>Código del cuestionario</Text>
          <View style={styles.codeInputRow}>
            <QrCodeIcon size={20} color={LIENZO.color.ink2} weight="regular" />
            <TextInput
              value={rawCode}
              onChangeText={(txt) => {
                setRawCode(txt.toUpperCase());
                setErrorMsg(null);
                if (foundQuiz) setFoundQuiz(null);
              }}
              onSubmitEditing={() => void handleLookup()}
              placeholder="Ej. DEMO26"
              placeholderTextColor={LIENZO.color.ink2}
              autoCapitalize="characters"
              autoCorrect={false}
              returnKeyType="search"
              style={styles.codeInput}
              maxLength={24}
            />
            {rawCode.length > 0 ? (
              <Pressable
                onPress={() => {
                  setRawCode('');
                  setFoundQuiz(null);
                  setErrorMsg(null);
                }}
                hitSlop={8}
                accessibilityRole="button"
                accessibilityLabel="Limpiar código"
              >
                <XIcon size={17} color={LIENZO.color.ink2} weight="regular" />
              </Pressable>
            ) : null}
            <Pressable
              onPress={() => void handleLookup()}
              disabled={loading || !rawCode.trim()}
              style={({ pressed }) => [
                styles.lookupBtn,
                (loading || !rawCode.trim()) && styles.disabled,
                pressed && styles.pressed,
              ]}
              accessibilityRole="button"
            >
              {loading ? (
                <ActivityIndicator size="small" color={LIENZO.color.primaryInk} />
              ) : (
                <Text style={styles.lookupBtnText}>Buscar</Text>
              )}
            </Pressable>
          </View>

          {!foundQuiz ? (
            <Pressable
              onPress={() => {
                setRawCode('DEMO26');
                void handleLookup('DEMO26');
              }}
              style={styles.demoHintBtn}
              accessibilityRole="button"
            >
              <SparkleIcon size={14} color={LIENZO.color.primaryInk} weight="duotone" />
              <Text style={styles.demoHintText}>¿Querés probar ahora? Tocá para cargar DEMO26</Text>
            </Pressable>
          ) : null}
        </View>

        {errorMsg ? (
          <View style={styles.errorBox}>
            <Text style={styles.errorText}>{errorMsg}</Text>
          </View>
        ) : null}

        {/* Paso 2: Vista previa del cuestionario + nombre del participante */}
        {foundQuiz ? (
          <View style={styles.foundCard}>
            <View style={styles.parishPill}>
              <ChurchIcon size={15} color={LIENZO.color.primaryInk} weight="duotone" />
              <Text style={styles.parishPillText}>{foundQuiz.parishName}</Text>
            </View>

            <Text style={styles.foundTitle}>{foundQuiz.title}</Text>
            {foundQuiz.description ? (
              <Text style={styles.foundDesc}>{foundQuiz.description}</Text>
            ) : null}

            <View style={styles.metaRow}>
              <View style={styles.metaChip}>
                <Text style={styles.metaChipText}>
                  {foundQuiz.questions.length} preguntas
                </Text>
              </View>
              <View style={styles.metaChip}>
                <ShieldCheckIcon size={14} color={LIENZO.color.success} weight="duotone" />
                <Text style={styles.metaChipText}>Sin límite · Podio del grupo</Text>
              </View>
            </View>

            <View style={styles.nameField}>
              <Text style={styles.label}>Tu nombre para el podio</Text>
              <TextInput
                value={playerName}
                onChangeText={(txt) => {
                  setPlayerName(txt);
                  setErrorMsg(null);
                }}
                onSubmitEditing={handleStartQuiz}
                placeholder="Ej. Sofía M."
                placeholderTextColor={LIENZO.color.ink2}
                autoCapitalize="words"
                returnKeyType="go"
                style={styles.nameInput}
                maxLength={40}
              />
            </View>

            <Pressable
              onPress={handleStartQuiz}
              style={({ pressed }) => [styles.startBtn, pressed && styles.pressed]}
              accessibilityRole="button"
            >
              <Text style={styles.startBtnText}>Empezar cuestionario</Text>
              <ArrowRightIcon size={19} color={LIENZO.color.onPrimary} weight="bold" />
            </Pressable>
          </View>
        ) : null}
      </ScrollView>
    </ScreenFrame>
  );
}

const styles = StyleSheet.create({
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: LIENZO.space.sm,
    paddingHorizontal: LIENZO.space.md,
    paddingTop: 12,
    paddingBottom: 10,
    borderBottomWidth: LIENZO.borderWidth.hairline,
    borderBottomColor: LIENZO.color.line,
  },
  backBtn: {
    width: LIENZO.touchMin,
    height: LIENZO.touchMin,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: LIENZO.radius.icon,
  },
  topTitle: {
    ...LIENZO.type.section,
    color: LIENZO.color.ink,
    flex: 1,
    textAlign: 'center',
  },
  topSpacer: {
    width: LIENZO.touchMin,
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingHorizontal: LIENZO.space.xl,
    paddingTop: LIENZO.space.xl,
    paddingBottom: LIENZO.space.xxxl,
    gap: LIENZO.space.lg,
  },
  heroCard: {
    backgroundColor: LIENZO.category.liturgia.soft,
    borderRadius: LIENZO.radius.block,
    padding: LIENZO.space.lg,
    gap: 6,
  },
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  badgeText: {
    ...LIENZO.type.captionBold,
    color: LIENZO.category.liturgia.color,
  },
  heroTitle: {
    ...LIENZO.type.title,
    color: LIENZO.color.ink,
  },
  heroSub: {
    ...LIENZO.type.small,
    color: LIENZO.color.ink2,
  },
  section: {
    gap: 8,
  },
  label: {
    ...LIENZO.type.captionBold,
    color: LIENZO.color.ink2,
  },
  codeInputRow: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
    borderWidth: LIENZO.borderWidth.card,
    borderColor: LIENZO.color.line,
    borderRadius: LIENZO.radius.card,
    backgroundColor: LIENZO.color.bg,
    paddingLeft: 12,
    paddingRight: 6,
  },
  codeInput: {
    flex: 1,
    fontSize: 16,
    fontFamily: LIENZO.font.bold,
    color: LIENZO.color.ink,
    letterSpacing: 1,
    paddingVertical: 10,
  },
  lookupBtn: {
    minHeight: 40,
    paddingHorizontal: 14,
    borderRadius: 10,
    backgroundColor: LIENZO.color.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  lookupBtnText: {
    ...LIENZO.type.captionBold,
    color: LIENZO.color.primaryInk,
  },
  demoHintBtn: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 4,
  },
  demoHintText: {
    ...LIENZO.type.captionBold,
    color: LIENZO.color.primaryInk,
  },
  errorBox: {
    backgroundColor: LIENZO.color.dangerSoft,
    borderRadius: LIENZO.radius.icon,
    padding: 12,
  },
  errorText: {
    ...LIENZO.type.captionBold,
    color: LIENZO.color.danger,
  },
  foundCard: {
    borderWidth: LIENZO.borderWidth.card,
    borderColor: LIENZO.color.primary,
    borderRadius: LIENZO.radius.block,
    backgroundColor: LIENZO.color.bg,
    padding: LIENZO.space.lg,
    gap: 12,
  },
  parishPill: {
    alignSelf: 'flex-start',
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    backgroundColor: LIENZO.color.primarySoft,
    borderRadius: LIENZO.radius.chip,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  parishPillText: {
    ...LIENZO.type.captionBold,
    color: LIENZO.color.primaryInk,
  },
  foundTitle: {
    ...LIENZO.type.title,
    color: LIENZO.color.ink,
  },
  foundDesc: {
    ...LIENZO.type.small,
    color: LIENZO.color.ink2,
  },
  metaRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  metaChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: LIENZO.color.track,
    borderRadius: LIENZO.radius.chip,
    paddingHorizontal: 10,
    paddingVertical: 5,
  },
  metaChipText: {
    ...LIENZO.type.captionBold,
    color: LIENZO.color.ink2,
  },
  nameField: {
    gap: 6,
    marginTop: 2,
  },
  nameInput: {
    minHeight: 48,
    borderWidth: LIENZO.borderWidth.card,
    borderColor: LIENZO.color.line,
    borderRadius: LIENZO.radius.icon,
    paddingHorizontal: 14,
    fontSize: 16,
    fontFamily: LIENZO.font.semiBold,
    color: LIENZO.color.ink,
    backgroundColor: LIENZO.color.bg,
  },
  startBtn: {
    minHeight: LIENZO.buttonMinHeight,
    borderRadius: LIENZO.radius.icon,
    backgroundColor: LIENZO.color.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 8,
    marginTop: 4,
  },
  startBtnText: {
    ...LIENZO.type.button,
    color: LIENZO.color.onPrimary,
  },
  disabled: {
    opacity: 0.45,
  },
  pressed: {
    opacity: 0.88,
  },
});
