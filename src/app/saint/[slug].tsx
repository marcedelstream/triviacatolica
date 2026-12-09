import { Image } from 'expo-image';
import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  ArrowLeftIcon,
  CalendarBlankIcon,
  CaretRightIcon,
  HandsPrayingIcon,
  HeartIcon,
  InfinityIcon,
  LockIcon,
  XIcon,
} from 'phosphor-react-native';
import { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { LevelNode } from '@/components/LevelNode';
import { ScreenFrame } from '@/components/ScreenFrame';
import { PAYWALL_ENABLED } from '@/constants/features';
import { LIENZO } from '@/constants/theme';
import { getAvatarById } from '@/data/avatars';
import { MAX_HEARTS } from '@/data/localSeed';
import {
  FEATURED_SAINTS,
  getFeaturedSaintBySlug,
} from '@/data/questions/part11SaintProfiles';
import { useGameStore } from '@/store/useGameStore';
import type { Level } from '@/types/trivia';

export default function SaintDetailScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const router = useRouter();

  const levels = useGameStore((s) => s.levels);
  const levelProgress = useGameStore((s) => s.levelProgress);
  const profile = useGameStore((s) => s.profile);
  const refreshHearts = useGameStore((s) => s.refreshHearts);
  const refillHeartsNow = useGameStore((s) => s.refillHeartsNow);
  const canStartQuiz = useGameStore((s) => s.canStartQuiz);

  const [lockedModal, setLockedModal] = useState<{
    target: Level;
    targetDisplayNum: number;
    previous: Level | null;
    previousDisplayNum: number;
    previousUnlocked: boolean;
  } | null>(null);

  const saint = useMemo(
    () => getFeaturedSaintBySlug(slug) ?? FEATURED_SAINTS[0],
    [slug]
  );

  const saintLevels = useMemo(() => {
    const bySlugOrder = saint.levelSlugs
      .map((lvlSlug) => levels.find((l) => l.slug === lvlSlug))
      .filter((l): l is Level => Boolean(l));

    if (bySlugOrder.length > 0) return bySlugOrder;

    return levels
      .filter((l) => l.bookSlug === saint.slug)
      .sort(
        (a, b) => (a.bookLevelNumber ?? a.levelNumber) - (b.bookLevelNumber ?? b.levelNumber)
      );
  }, [levels, saint]);

  const avatar = getAvatarById(saint.avatarId);
  const totalCount = Math.max(saintLevels.length, 1);
  const doneCount = saintLevels.filter((l) => Boolean(levelProgress[l.id]?.stars)).length;
  const pct = Math.min(100, Math.round((doneCount / totalCount) * 100));

  const nextRecommendedId =
    saintLevels.find((lvl) => {
      const done = Boolean(levelProgress[lvl.id]?.stars);
      return !done && (!PAYWALL_ENABLED || !lvl.isPremium || profile.isPremium);
    })?.id ?? saintLevels[0]?.id;

  const launchLevel = (level: Level) => {
    const gate = canStartQuiz();
    if (gate === 'guest_limit') {
      router.push({
        pathname: '/auth-modal',
        params: { reason: 'guest_limit', nextLevelId: level.slug },
      });
      return;
    }
    if (gate === 'daily_limit') {
      router.push('/paywall?reason=daily_limit');
      return;
    }

    refreshHearts();
    const currentProfile = useGameStore.getState().profile;

    if (!currentProfile.isPremium && currentProfile.hearts <= 0) {
      if (PAYWALL_ENABLED) {
        router.push('/paywall?reason=hearts');
        return;
      }
      refillHeartsNow();
    }

    router.push({
      pathname: '/play/[levelId]',
      params: { levelId: level.slug },
    });
  };

  const handleOpenLevel = (
    level: Level,
    index: number,
    isLockedByOrder: boolean,
    prevLevel: Level | null
  ) => {
    refreshHearts();
    const currentProfile = useGameStore.getState().profile;

    if (PAYWALL_ENABLED && level.isPremium && !currentProfile.isPremium) {
      router.push('/paywall?reason=level');
      return;
    }

    if (isLockedByOrder) {
      const prevPrev = index >= 2 ? saintLevels[index - 2] : null;
      const previousUnlocked = !prevPrev || Boolean(levelProgress[prevPrev.id]?.stars);
      setLockedModal({
        target: level,
        targetDisplayNum: index + 1,
        previous: prevLevel,
        previousDisplayNum: index,
        previousUnlocked,
      });
      return;
    }

    launchLevel(level);
  };

  return (
    <ScreenFrame edges={['top', 'bottom']}>
      {/* Barra superior */}
      <View style={styles.topBar}>
        <Pressable
          onPress={() => {
            if (router.canGoBack()) {
              router.back();
            } else {
              router.replace('/(tabs)');
            }
          }}
          style={styles.backBtn}
          accessibilityRole="button"
          accessibilityLabel="Volver"
        >
          <ArrowLeftIcon size={24} color={LIENZO.color.ink} weight="regular" />
        </Pressable>

        <Text style={styles.topTitle} numberOfLines={1}>
          {saint.name}
        </Text>

        <Pressable
          onPress={() => {
            if (PAYWALL_ENABLED) {
              router.push('/paywall?reason=hearts');
            } else if (profile.hearts < MAX_HEARTS) {
              refillHeartsNow();
            }
          }}
          style={styles.heartsPill}
          accessibilityRole="button"
          accessibilityLabel={
            profile.isPremium
              ? 'Vidas infinitas'
              : `${profile.hearts} de ${MAX_HEARTS} vidas`
          }
        >
          <HeartIcon size={18} color={LIENZO.color.danger} weight="duotone" />
          {profile.isPremium ? (
            <InfinityIcon size={18} color={LIENZO.color.danger} weight="regular" />
          ) : (
            <Text style={styles.heartsText}>
              {profile.hearts}/{MAX_HEARTS}
            </Text>
          )}
        </Pressable>
      </View>

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
      >
        {/* Cabecera circular del santo */}
        <View
          style={[
            styles.hero,
            { backgroundColor: saint.soft, borderColor: `${saint.color}40` },
          ]}
        >
          <View style={[styles.portraitRing, { borderColor: saint.color }]}>
            <Image
              source={avatar.source}
              style={styles.portrait}
              contentFit="cover"
              accessibilityLabel={`Retrato de ${saint.name}`}
            />
          </View>

          <View style={styles.heroBody}>
            <View style={styles.feastChip}>
              <CalendarBlankIcon size={14} color={saint.color} weight="duotone" />
              <Text style={[styles.feastText, { color: saint.color }]}>
                Fiesta: {saint.feastDay}
              </Text>
            </View>
            <Text style={styles.heroTitle}>{saint.name}</Text>
            <Text style={[styles.heroSubtitle, { color: saint.color }]}>
              {saint.shortTitle}
            </Text>
            <Text style={styles.heroBio}>{saint.bio}</Text>

            <View style={styles.progressRow}>
              <View style={styles.progressTrack}>
                <View
                  style={[
                    styles.progressFill,
                    { width: `${pct}%`, backgroundColor: saint.color },
                  ]}
                />
              </View>
              <Text style={[styles.progressLabel, { color: saint.color }]}>
                {doneCount}/{saintLevels.length}
              </Text>
            </View>
          </View>
        </View>

        <Text style={styles.sectionTitle}>
          Cuestionarios de {saint.name} ({saintLevels.length})
        </Text>

        <View style={styles.path}>
          {saintLevels.map((level, index) => {
            const prevLevel = index > 0 ? saintLevels[index - 1] : null;
            const prevCompleted = prevLevel
              ? Boolean(levelProgress[prevLevel.id]?.stars)
              : true;
            const isLockedByPremium =
              PAYWALL_ENABLED && level.isPremium && !profile.isPremium;
            const isLockedByOrder = index > 0 && !prevCompleted && !isLockedByPremium;

            return (
              <View key={level.id} style={styles.nodeWrapper}>
                {index > 0 ? (
                  <View
                    style={[
                      styles.connector,
                      {
                        backgroundColor: prevCompleted ? saint.color : LIENZO.color.line,
                      },
                    ]}
                  />
                ) : null}

                <LevelNode
                  level={level}
                  displayNumber={index + 1}
                  unitLabel="Cuestionario"
                  progress={levelProgress[level.id]}
                  isLockedByOrder={isLockedByOrder}
                  isLockedByPremium={isLockedByPremium}
                  isNextRecommended={level.id === nextRecommendedId}
                  onPress={() => handleOpenLevel(level, index, isLockedByOrder, prevLevel)}
                />
              </View>
            );
          })}
        </View>

        <Text style={styles.hint}>
          Completá cada cuestionario con al menos 1 estrella para desbloquear el siguiente.
        </Text>

        {/* Acceso rápido a la categoría completa de Santos */}
        <Pressable
          onPress={() =>
            router.push({
              pathname: '/category/[slug]',
              params: { slug: 'santos' },
            })
          }
          accessibilityRole="button"
          style={({ pressed }) => [styles.allSaintsCard, pressed && styles.pressed]}
        >
          <View style={styles.allSaintsIcon}>
            <HandsPrayingIcon
              size={22}
              color={LIENZO.category.santos.color}
              weight="duotone"
            />
          </View>
          <View style={styles.allSaintsBody}>
            <Text style={styles.allSaintsTitle}>Explorar toda la categoría Santos</Text>
            <Text style={styles.allSaintsSub}>
              Doctores de la Iglesia, santos jóvenes, mártires y más.
            </Text>
          </View>
          <CaretRightIcon size={20} color={LIENZO.color.ink2} weight="regular" />
        </Pressable>
      </ScrollView>

      {/* Popup amable al tocar un cuestionario bloqueado */}
      <Modal
        visible={Boolean(lockedModal)}
        transparent
        animationType="fade"
        onRequestClose={() => setLockedModal(null)}
      >
        {lockedModal ? (
          <View style={styles.modalBackdrop}>
            <View style={styles.modalCard}>
              <View style={styles.modalTop}>
                <View style={styles.lockIconBox}>
                  <LockIcon size={28} color={LIENZO.color.primaryInk} weight="duotone" />
                </View>
                <Pressable
                  onPress={() => setLockedModal(null)}
                  style={styles.modalCloseBtn}
                  accessibilityRole="button"
                  accessibilityLabel="Cerrar aviso"
                >
                  <XIcon size={22} color={LIENZO.color.ink} weight="regular" />
                </Pressable>
              </View>

              <Text style={styles.modalTitle}>
                Cuestionario {lockedModal.targetDisplayNum} bloqueado
              </Text>
              <Text style={styles.modalText}>
                Para desbloquear «{lockedModal.target.title}», primero tenés que completar el{' '}
                {lockedModal.previous
                  ? `Cuestionario ${lockedModal.previousDisplayNum} («${lockedModal.previous.title}»)`
                  : 'cuestionario anterior'}{' '}
                con al menos 1 estrella.
              </Text>

              {lockedModal.previous && lockedModal.previousUnlocked ? (
                <Pressable
                  onPress={() => {
                    const prev = lockedModal.previous!;
                    setLockedModal(null);
                    launchLevel(prev);
                  }}
                  style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]}
                  accessibilityRole="button"
                >
                  <Text style={styles.primaryBtnText}>
                    Jugar Cuestionario {lockedModal.previousDisplayNum} ahora
                  </Text>
                </Pressable>
              ) : null}

              <Pressable
                onPress={() => setLockedModal(null)}
                style={({ pressed }) => [styles.secondaryBtn, pressed && styles.pressed]}
                accessibilityRole="button"
              >
                <Text style={styles.secondaryBtnText}>Entendido</Text>
              </Pressable>
            </View>
          </View>
        ) : null}
      </Modal>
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
  heartsPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    backgroundColor: LIENZO.color.dangerSoft,
    borderRadius: LIENZO.radius.chip,
    paddingHorizontal: 10,
    paddingVertical: 6,
    minHeight: 36,
  },
  heartsText: {
    ...LIENZO.type.smallBold,
    color: LIENZO.color.danger,
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingHorizontal: LIENZO.space.xl,
    paddingTop: LIENZO.space.xl,
    paddingBottom: LIENZO.space.xxxl,
  },
  hero: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: LIENZO.space.md,
    borderRadius: LIENZO.radius.block,
    borderWidth: LIENZO.borderWidth.card,
    padding: LIENZO.space.lg,
  },
  portraitRing: {
    width: 82,
    height: 82,
    borderRadius: 41,
    borderWidth: 2,
    padding: 3,
    backgroundColor: LIENZO.color.bg,
    overflow: 'hidden',
  },
  portrait: {
    width: '100%',
    height: '100%',
    borderRadius: 38,
  },
  heroBody: {
    flex: 1,
  },
  feastChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    alignSelf: 'flex-start',
    backgroundColor: LIENZO.color.bg,
    borderRadius: LIENZO.radius.chip,
    paddingHorizontal: 8,
    paddingVertical: 3,
    marginBottom: 6,
  },
  feastText: {
    ...LIENZO.type.smallBold,
  },
  heroTitle: {
    ...LIENZO.type.title,
    color: LIENZO.color.ink,
  },
  heroSubtitle: {
    ...LIENZO.type.smallBold,
    marginTop: 2,
  },
  heroBio: {
    ...LIENZO.type.small,
    color: LIENZO.color.ink2,
    marginTop: 6,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: LIENZO.space.sm,
    marginTop: LIENZO.space.md,
  },
  progressTrack: {
    flex: 1,
    height: 8,
    borderRadius: 99,
    backgroundColor: LIENZO.color.bg,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 99,
  },
  progressLabel: {
    ...LIENZO.type.smallBold,
  },
  sectionTitle: {
    ...LIENZO.type.section,
    color: LIENZO.color.ink,
    marginTop: LIENZO.space.xxl,
    marginBottom: LIENZO.space.md,
  },
  path: {
    gap: 0,
  },
  nodeWrapper: {
    alignItems: 'stretch',
  },
  connector: {
    width: 3,
    height: 18,
    alignSelf: 'center',
    borderRadius: 99,
    marginVertical: 4,
  },
  hint: {
    ...LIENZO.type.small,
    color: LIENZO.color.ink2,
    textAlign: 'center',
    marginTop: LIENZO.space.lg,
  },
  allSaintsCard: {
    marginTop: LIENZO.space.xl,
    flexDirection: 'row',
    alignItems: 'center',
    gap: LIENZO.space.md,
    borderWidth: LIENZO.borderWidth.card,
    borderColor: LIENZO.color.line,
    borderRadius: LIENZO.radius.card,
    backgroundColor: LIENZO.color.bg,
    padding: LIENZO.space.md,
    minHeight: 68,
  },
  allSaintsIcon: {
    width: 44,
    height: 44,
    borderRadius: LIENZO.radius.icon,
    backgroundColor: LIENZO.category.santos.soft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  allSaintsBody: {
    flex: 1,
  },
  allSaintsTitle: {
    ...LIENZO.type.item,
    color: LIENZO.color.ink,
  },
  allSaintsSub: {
    ...LIENZO.type.small,
    color: LIENZO.color.ink2,
    marginTop: 2,
  },
  pressed: {
    opacity: 0.85,
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(20, 24, 31, 0.45)',
    justifyContent: 'center',
    padding: LIENZO.space.xl,
  },
  modalCard: {
    backgroundColor: LIENZO.color.bg,
    borderRadius: LIENZO.radius.block,
    padding: LIENZO.space.xl,
    borderWidth: LIENZO.borderWidth.card,
    borderColor: LIENZO.color.line,
  },
  modalTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: LIENZO.space.md,
  },
  lockIconBox: {
    width: 48,
    height: 48,
    borderRadius: LIENZO.radius.icon,
    backgroundColor: LIENZO.color.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalCloseBtn: {
    width: LIENZO.touchMin,
    height: LIENZO.touchMin,
    alignItems: 'center',
    justifyContent: 'center',
  },
  modalTitle: {
    ...LIENZO.type.title,
    color: LIENZO.color.ink,
    marginBottom: LIENZO.space.sm,
  },
  modalText: {
    ...LIENZO.type.body,
    color: LIENZO.color.ink2,
    marginBottom: LIENZO.space.xl,
  },
  primaryBtn: {
    backgroundColor: LIENZO.color.primary,
    borderRadius: LIENZO.radius.icon,
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: LIENZO.space.lg,
    marginBottom: LIENZO.space.sm,
  },
  primaryBtnText: {
    ...LIENZO.type.button,
    color: LIENZO.color.onPrimary,
  },
  secondaryBtn: {
    backgroundColor: LIENZO.color.track,
    borderRadius: LIENZO.radius.icon,
    minHeight: 48,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: LIENZO.space.lg,
  },
  secondaryBtnText: {
    ...LIENZO.type.smallBold,
    color: LIENZO.color.ink,
  },
});
