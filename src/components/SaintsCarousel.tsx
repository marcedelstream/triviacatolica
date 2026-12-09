import { Image } from 'expo-image';
import { CheckCircleIcon } from 'phosphor-react-native';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { LIENZO } from '@/constants/theme';
import { getAvatarById } from '@/data/avatars';
import { FEATURED_SAINTS, type FeaturedSaint } from '@/data/questions/part11SaintProfiles';
import type { Level, LevelProgress } from '@/types/trivia';

interface SaintsCarouselProps {
  levels: Level[];
  levelProgress: Record<string, LevelProgress>;
  onSelectSaint: (saint: FeaturedSaint) => void;
  onSeeAll: () => void;
}

export function SaintsCarousel({
  levels,
  levelProgress,
  onSelectSaint,
  onSeeAll,
}: SaintsCarouselProps) {
  return (
    <View style={styles.wrapper}>
      <View style={styles.header}>
        <Text style={styles.title}>Santos</Text>
        <Pressable
          onPress={onSeeAll}
          hitSlop={10}
          accessibilityRole="button"
          accessibilityLabel="Ver todos los cuestionarios de Santos"
        >
          <Text style={styles.link}>Ver todos</Text>
        </Pressable>
      </View>

      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        decelerationRate="fast"
        style={styles.slide}
        contentContainerStyle={styles.slideContent}
      >
        {FEATURED_SAINTS.map((saint) => {
          const avatar = getAvatarById(saint.avatarId);
          const saintLevels = saint.levelSlugs
            .map((slug) => levels.find((l) => l.slug === slug))
            .filter((l): l is Level => Boolean(l));
          const totalQuizzes = Math.max(saintLevels.length, saint.levelSlugs.length);
          const doneQuizzes = saintLevels.filter((l) =>
            Boolean(levelProgress[l.id]?.stars)
          ).length;
          const allDone = totalQuizzes > 0 && doneQuizzes >= totalQuizzes;

          return (
            <Pressable
              key={saint.slug}
              onPress={() => onSelectSaint(saint)}
              accessibilityRole="button"
              accessibilityLabel={`${saint.name}, ${doneQuizzes} de ${totalQuizzes} cuestionarios completados`}
              style={({ pressed }) => [styles.item, pressed && styles.pressed]}
            >
              <View style={styles.circleWrap}>
                <View
                  style={[
                    styles.ring,
                    {
                      borderColor: allDone ? LIENZO.color.success : saint.color,
                      backgroundColor: saint.soft,
                    },
                  ]}
                >
                  <Image
                    source={avatar.source}
                    style={styles.portrait}
                    contentFit="cover"
                    accessibilityLabel={`Retrato de ${saint.name}`}
                  />
                </View>

                {allDone ? (
                  <View style={styles.doneBadge}>
                    <CheckCircleIcon
                      size={20}
                      color={LIENZO.color.success}
                      weight="fill"
                    />
                  </View>
                ) : (
                  <View
                    style={[
                      styles.countPill,
                      {
                        backgroundColor: saint.soft,
                        borderColor: saint.color,
                      },
                    ]}
                  >
                    <Text style={[styles.countText, { color: saint.color }]}>
                      {doneQuizzes}/{totalQuizzes}
                    </Text>
                  </View>
                )}
              </View>

              <Text style={styles.name} numberOfLines={1}>
                {saint.name}
              </Text>
              <Text style={styles.meta} numberOfLines={1}>
                {allDone ? 'Completado' : `${totalQuizzes} quizzes`}
              </Text>
            </Pressable>
          );
        })}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: {
    marginTop: LIENZO.space.xxl,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: LIENZO.space.md,
  },
  title: {
    ...LIENZO.type.section,
    color: LIENZO.color.ink,
  },
  link: {
    ...LIENZO.type.smallSemiBold,
    color: LIENZO.color.primaryInk,
  },
  slide: {
    marginHorizontal: -LIENZO.space.xl,
  },
  slideContent: {
    paddingHorizontal: LIENZO.space.xl,
    gap: 14,
  },
  item: {
    width: 110,
    alignItems: 'center',
    paddingVertical: 4,
  },
  pressed: {
    opacity: 0.82,
  },
  circleWrap: {
    position: 'relative',
    marginBottom: 10,
  },
  ring: {
    width: 88,
    height: 88,
    borderRadius: 44,
    borderWidth: 2,
    padding: 3,
    overflow: 'hidden',
  },
  portrait: {
    width: '100%',
    height: '100%',
    borderRadius: 40,
  },
  countPill: {
    position: 'absolute',
    bottom: -6,
    alignSelf: 'center',
    borderRadius: LIENZO.radius.chip,
    borderWidth: LIENZO.borderWidth.hairline,
    paddingHorizontal: 8,
    paddingVertical: 1,
  },
  countText: {
    fontFamily: LIENZO.font.bold,
    fontSize: 13,
    lineHeight: 16,
  },
  doneBadge: {
    position: 'absolute',
    right: -2,
    bottom: -2,
    backgroundColor: LIENZO.color.bg,
    borderRadius: 12,
    padding: 1,
  },
  name: {
    ...LIENZO.type.smallBold,
    color: LIENZO.color.ink,
    textAlign: 'center',
    marginTop: 2,
  },
  meta: {
    ...LIENZO.type.small,
    color: LIENZO.color.ink2,
    textAlign: 'center',
    marginTop: 1,
  },
});
