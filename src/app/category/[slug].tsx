import { useLocalSearchParams, useRouter } from 'expo-router';
import {
  ArrowLeftIcon,
  BookOpenTextIcon,
  CheckCircleIcon,
  HeartIcon,
  InfinityIcon,
  LockIcon,
  XIcon,
} from 'phosphor-react-native';
import { useMemo, useState } from 'react';
import { Modal, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { CategoryIcon } from '@/components/CategoryIcon';
import { LevelNode } from '@/components/LevelNode';
import { ScreenFrame } from '@/components/ScreenFrame';
import { PAYWALL_ENABLED } from '@/constants/features';
import { LIENZO, getCategoryTheme } from '@/constants/theme';
import { MAX_HEARTS } from '@/data/localSeed';
import { useGameStore } from '@/store/useGameStore';
import type { Level } from '@/types/trivia';

const GENERAL_BOOK_SLUG = '__general__';

interface BookBucket {
  slug: string;
  name: string;
  group: string;
  levels: Level[];
}

export default function CategoryDetailScreen() {
  const { slug } = useLocalSearchParams<{ slug: string }>();
  const router = useRouter();

  const topics = useGameStore((s) => s.topics);
  const levels = useGameStore((s) => s.levels);
  const questions = useGameStore((s) => s.questions);
  const levelProgress = useGameStore((s) => s.levelProgress);
  const answeredCorrectByTopic = useGameStore((s) => s.answeredCorrectByTopic);
  const profile = useGameStore((s) => s.profile);
  const refreshHearts = useGameStore((s) => s.refreshHearts);
  const refillHeartsNow = useGameStore((s) => s.refillHeartsNow);
  const canStartQuiz = useGameStore((s) => s.canStartQuiz);

  const [selectedBookSlug, setSelectedBookSlug] = useState<string | null>(null);
  const [lockedModal, setLockedModal] = useState<{
    target: Level;
    targetDisplayNum: number;
    previous: Level | null;
    previousDisplayNum: number;
    previousUnlocked: boolean;
  } | null>(null);

  const topic = useMemo(
    () => topics.find((t) => t.slug === slug) ?? topics[0],
    [slug, topics]
  );

  const topicLevels = useMemo(
    () =>
      levels
        .filter((l) => l.topicSlug === topic?.slug || l.topicId === topic?.id)
        .sort((a, b) => a.levelNumber - b.levelNumber),
    [levels, topic]
  );

  const bookGroups = useMemo(() => {
    const hasBooks = topicLevels.some((l) => Boolean(l.bookSlug));
    if (!hasBooks) return null;

    const bucketMap = new Map<string, BookBucket>();

    for (const lvl of topicLevels) {
      if (!lvl.bookSlug) continue;
      const existing = bucketMap.get(lvl.bookSlug);
      if (existing) {
        existing.levels.push(lvl);
      } else {
        bucketMap.set(lvl.bookSlug, {
          slug: lvl.bookSlug,
          name: lvl.bookName ?? lvl.bookSlug,
          group: lvl.bookGroup ?? 'Libros',
          levels: [lvl],
        });
      }
    }

    const generalLevels = topicLevels.filter((l) => !l.bookSlug);
    if (generalLevels.length > 0) {
      bucketMap.set(GENERAL_BOOK_SLUG, {
        slug: GENERAL_BOOK_SLUG,
        name: 'Recorrido general',
        group: 'Panorámica',
        levels: generalLevels,
      });
    }

    const grouped = new Map<string, BookBucket[]>();
    for (const bucket of bucketMap.values()) {
      bucket.levels.sort(
        (a, b) => (a.bookLevelNumber ?? a.levelNumber) - (b.bookLevelNumber ?? b.levelNumber)
      );
      const list = grouped.get(bucket.group) ?? [];
      list.push(bucket);
      grouped.set(bucket.group, list);
    }

    return Array.from(grouped.entries()).map(([groupName, books]) => ({
      groupName,
      books,
    }));
  }, [topicLevels]);

  const allBooks = useMemo(
    () => (bookGroups ? bookGroups.flatMap((g) => g.books) : []),
    [bookGroups]
  );

  const activeBook = useMemo(() => {
    if (!allBooks.length) return null;
    if (selectedBookSlug) {
      const exact = allBooks.find((b) => b.slug === selectedBookSlug);
      if (exact) return exact;
    }
    return allBooks[0];
  }, [allBooks, selectedBookSlug]);

  if (!topic) {
    return null;
  }

  const theme = getCategoryTheme(topic.slug);
  const isNovenario = topic.slug === 'novenario-caacupe';
  const unitLabel = isNovenario ? 'Día' : 'Nivel';
  const visibleLevels = activeBook ? activeBook.levels : topicLevels;

  const totalQuestions = Math.max(
    questions.filter((q) => q.topicId === topic.id || q.topicSlug === topic.slug).length,
    1
  );
  const completedQuestions = (answeredCorrectByTopic[topic.slug] ?? []).length;
  const pct = Math.min(100, Math.round((completedQuestions / totalQuestions) * 100));

  const nextRecommendedId =
    visibleLevels.find((lvl) => {
      const done = Boolean(levelProgress[lvl.id]?.stars);
      return !done && (!PAYWALL_ENABLED || !lvl.isPremium || profile.isPremium);
    })?.id ?? visibleLevels[0]?.id;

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
      const prevPrev = index >= 2 ? visibleLevels[index - 2] : null;
      const previousUnlocked = !prevPrev || Boolean(levelProgress[prevPrev.id]?.stars);
      setLockedModal({
        target: level,
        targetDisplayNum: activeBook ? index + 1 : level.levelNumber,
        previous: prevLevel,
        previousDisplayNum: prevLevel ? (activeBook ? index : prevLevel.levelNumber) : 1,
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
          {topic.title}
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
        {/* Cabecera de categoría */}
        <View
          style={[
            styles.hero,
            { backgroundColor: theme.soft },
            isNovenario && { borderWidth: LIENZO.borderWidth.card, borderColor: '#7DD3FC' },
          ]}
        >
          <View style={styles.heroIcon}>
            <CategoryIcon name={topic.icon} color={theme.color} size={30} />
          </View>
          <View style={styles.heroBody}>
            {isNovenario ? (
              <View style={styles.specialTag}>
                <Text style={[styles.specialTagText, { color: theme.color }]}>
                  Especial · 9 días de oración y fe
                </Text>
              </View>
            ) : null}
            <Text style={styles.heroTitle}>{topic.title}</Text>
            <Text style={styles.heroDesc}>{topic.description}</Text>
            <View style={styles.progressRow}>
              <View style={styles.progressTrack}>
                <View
                  style={[
                    styles.progressFill,
                    { width: `${pct}%`, backgroundColor: theme.color },
                  ]}
                />
              </View>
              <Text style={[styles.progressLabel, { color: theme.color }]}>
                {completedQuestions}/{totalQuestions}
              </Text>
            </View>
          </View>
        </View>

        {/* Desglose por libros bíblicos (cuando la categoría tiene libros) */}
        {bookGroups ? (
          <View style={styles.booksSection}>
            <View style={styles.booksHeader}>
              <BookOpenTextIcon size={20} color={theme.color} weight="duotone" />
              <Text style={styles.booksHeading}>
                {topic.slug === 'santos' ? 'Elegí un santo o recorrido' : 'Elegí un libro'}
              </Text>
            </View>

            {bookGroups.map((group) => (
              <View key={group.groupName} style={styles.bookGroupBlock}>
                <Text style={styles.bookGroupLabel}>{group.groupName}</Text>
                <View style={styles.booksGrid}>
                  {group.books.map((book) => {
                    const isSelected = activeBook?.slug === book.slug;
                    const doneInBook = book.levels.filter((l) =>
                      Boolean(levelProgress[l.id]?.stars)
                    ).length;
                    const allBookDone = doneInBook === book.levels.length && book.levels.length > 0;

                    return (
                      <Pressable
                        key={book.slug}
                        onPress={() => setSelectedBookSlug(book.slug)}
                        accessibilityRole="button"
                        accessibilityState={{ selected: isSelected }}
                        accessibilityLabel={`${book.name}, ${doneInBook} de ${book.levels.length} niveles completados`}
                        style={({ pressed }) => [
                          styles.bookCard,
                          isSelected && {
                            borderColor: theme.color,
                            borderWidth: 2,
                            backgroundColor: theme.soft,
                          },
                          pressed && styles.pressed,
                        ]}
                      >
                        <View style={styles.bookCardTop}>
                          <Text
                            style={[
                              styles.bookCardName,
                              isSelected && { color: theme.color },
                            ]}
                            numberOfLines={1}
                          >
                            {book.name}
                          </Text>
                          {allBookDone ? (
                            <CheckCircleIcon
                              size={16}
                              color={LIENZO.color.success}
                              weight="duotone"
                            />
                          ) : null}
                        </View>
                        <Text style={styles.bookCardMeta}>
                          {doneInBook}/{book.levels.length}{' '}
                          {book.levels.length === 1 ? 'nivel' : 'niveles'}
                        </Text>
                      </Pressable>
                    );
                  })}
                </View>
              </View>
            ))}
          </View>
        ) : null}

        <Text style={styles.sectionTitle}>
          {activeBook
            ? activeBook.slug === GENERAL_BOOK_SLUG
              ? 'Recorrido general'
              : `Niveles de ${activeBook.name}`
            : isNovenario
              ? 'Camino del novenario (9 días)'
              : 'Camino de niveles'}
        </Text>

        <View style={styles.path}>
          {visibleLevels.map((level, index) => {
            const prevLevel = index > 0 ? visibleLevels[index - 1] : null;
            const prevCompleted = prevLevel
              ? Boolean(levelProgress[prevLevel.id]?.stars)
              : true;
            const isLockedByPremium =
              PAYWALL_ENABLED && level.isPremium && !profile.isPremium;
            const isLockedByOrder = index > 0 && !prevCompleted && !isLockedByPremium;
            const displayNumber = activeBook ? index + 1 : level.levelNumber;

            return (
              <View key={level.id} style={styles.nodeWrapper}>
                {index > 0 ? (
                  <View
                    style={[
                      styles.connector,
                      {
                        backgroundColor: prevCompleted
                          ? theme.color
                          : LIENZO.color.line,
                      },
                    ]}
                  />
                ) : null}

                <LevelNode
                  level={level}
                  displayNumber={displayNumber}
                  unitLabel={unitLabel}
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
          {isNovenario
            ? 'Completá un día con al menos 1 estrella para desbloquear el siguiente.'
            : activeBook
              ? topic.slug === 'santos'
                ? 'Cada santo tiene su propio camino: completá un nivel con al menos 1 estrella para desbloquear el siguiente.'
                : 'Cada libro tiene su propio camino: completá un nivel con al menos 1 estrella para desbloquear el siguiente.'
              : 'Completá un nivel con al menos 1 estrella para desbloquear el siguiente.'}
        </Text>
      </ScrollView>

      {/* Popup amable al tocar un nivel bloqueado */}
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
                {unitLabel} {lockedModal.targetDisplayNum} bloqueado
              </Text>
              <Text style={styles.modalText}>
                Para desbloquear «{lockedModal.target.title}», primero tenés que completar el{' '}
                {lockedModal.previous
                  ? `${unitLabel} ${lockedModal.previousDisplayNum} («${lockedModal.previous.title}»)`
                  : `${unitLabel.toLowerCase()} anterior`}{' '}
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
                    Jugar {unitLabel} {lockedModal.previousDisplayNum} ahora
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
    alignItems: 'center',
    gap: LIENZO.space.ms,
    borderRadius: LIENZO.radius.block,
    padding: LIENZO.space.lg,
  },
  heroIcon: {
    width: 54,
    height: 54,
    borderRadius: LIENZO.radius.icon,
    backgroundColor: LIENZO.color.bg,
    alignItems: 'center',
    justifyContent: 'center',
    flexShrink: 0,
  },
  heroBody: {
    flex: 1,
    minWidth: 0,
    gap: 4,
  },
  specialTag: {
    alignSelf: 'flex-start',
    backgroundColor: LIENZO.color.bg,
    borderRadius: LIENZO.radius.chip,
    paddingHorizontal: 9,
    paddingVertical: 2,
    marginBottom: 2,
  },
  specialTagText: {
    fontSize: 13,
    lineHeight: 16,
    fontFamily: LIENZO.font.bold,
  },
  heroTitle: {
    ...LIENZO.type.title,
    color: LIENZO.color.ink,
  },
  heroDesc: {
    ...LIENZO.type.small,
    color: LIENZO.color.ink2,
  },
  progressRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: LIENZO.space.sm,
    marginTop: 6,
  },
  progressTrack: {
    flex: 1,
    height: 6,
    backgroundColor: LIENZO.color.bg,
    borderRadius: 3,
    overflow: 'hidden',
  },
  progressFill: {
    height: '100%',
    borderRadius: 3,
  },
  progressLabel: {
    ...LIENZO.type.captionBold,
  },
  booksSection: {
    marginTop: LIENZO.space.xl,
    gap: LIENZO.space.md,
  },
  booksHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: LIENZO.space.sm,
  },
  booksHeading: {
    ...LIENZO.type.section,
    color: LIENZO.color.ink,
  },
  bookGroupBlock: {
    gap: LIENZO.space.sm,
  },
  bookGroupLabel: {
    ...LIENZO.type.captionBold,
    color: LIENZO.color.ink2,
    textTransform: 'uppercase',
    letterSpacing: 0.4,
  },
  booksGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  bookCard: {
    minWidth: '47%',
    flexGrow: 1,
    flexBasis: '47%',
    minHeight: 60,
    borderWidth: LIENZO.borderWidth.card,
    borderColor: LIENZO.color.line,
    borderRadius: LIENZO.radius.icon,
    backgroundColor: LIENZO.color.bg,
    paddingHorizontal: 12,
    paddingVertical: 10,
    justifyContent: 'center',
    gap: 2,
  },
  bookCardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 6,
  },
  bookCardName: {
    ...LIENZO.type.smallBold,
    color: LIENZO.color.ink,
    flex: 1,
  },
  bookCardMeta: {
    ...LIENZO.type.caption,
    color: LIENZO.color.ink2,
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
    width: 2,
    height: 18,
    marginLeft: 37,
  },
  hint: {
    ...LIENZO.type.caption,
    color: LIENZO.color.ink2,
    marginTop: LIENZO.space.lg,
    textAlign: 'center',
  },
  modalBackdrop: {
    flex: 1,
    backgroundColor: 'rgba(20, 22, 28, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: LIENZO.space.xl,
  },
  modalCard: {
    width: '100%',
    maxWidth: 390,
    backgroundColor: LIENZO.color.bg,
    borderRadius: LIENZO.radius.block,
    borderWidth: LIENZO.borderWidth.card,
    borderColor: LIENZO.color.line,
    padding: LIENZO.space.xl,
    gap: LIENZO.space.md,
  },
  modalTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  lockIconBox: {
    width: 52,
    height: 52,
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
  },
  modalText: {
    ...LIENZO.type.body,
    color: LIENZO.color.ink2,
  },
  primaryBtn: {
    width: '100%',
    minHeight: LIENZO.buttonMinHeight,
    borderRadius: LIENZO.radius.icon,
    backgroundColor: LIENZO.color.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: LIENZO.space.lg,
  },
  primaryBtnText: {
    ...LIENZO.type.button,
    color: LIENZO.color.onPrimary,
  },
  secondaryBtn: {
    width: '100%',
    minHeight: LIENZO.buttonMinHeight,
    borderRadius: LIENZO.radius.icon,
    borderWidth: LIENZO.borderWidth.card,
    borderColor: LIENZO.color.line,
    backgroundColor: LIENZO.color.bg,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: LIENZO.space.lg,
  },
  secondaryBtnText: {
    ...LIENZO.type.button,
    color: LIENZO.color.ink,
  },
  pressed: {
    opacity: 0.9,
  },
});
