import { useFocusEffect, useLocalSearchParams, useRouter } from 'expo-router';
import {
  ArrowLeftIcon,
  ClockIcon,
  DotsThreeIcon,
  EqualsIcon,
  FlameIcon,
  LightningIcon,
  LockIcon,
  PaperPlaneRightIcon,
  ShareNetworkIcon,
  SparkleIcon,
  TrophyIcon,
  UsersThreeIcon,
} from 'phosphor-react-native';
import { useCallback, useMemo, useState } from 'react';
import {
  Platform,
  Pressable,
  RefreshControl,
  ScrollView,
  Share,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import {
  ModerationSheet,
  type ModerationOutcome,
  type ModerationTarget,
} from '@/components/ModerationSheet';
import { ScreenFrame } from '@/components/ScreenFrame';
import { PAYWALL_ENABLED } from '@/constants/features';
import { LIENZO } from '@/constants/theme';
import { COMMUNITY_EMOJIS } from '@/services/communityService';
import { useGameStore } from '@/store/useGameStore';
import type { VersusMatch } from '@/types/trivia';

const QUICK_SHARE_QUIZZES = [
  { slug: 'desafio-del-dia', title: 'Desafío del Día' },
  { slug: 'jugar-libre', title: 'Jugar libre (5 al azar)' },
  { slug: 'vida-diaria-adversidades-ansiedad', title: 'Fe en la vida diaria · Adversidades' },
  { slug: 'completa-frase-palabras-de-jesus', title: 'Completá la frase · Palabras de Jesús' },
  { slug: 'canciones-catolicas-clasicos-misa', title: 'Adiviná la canción · Clásicos de Misa' },
  { slug: 'santos-san-anibal-maria-di-francia', title: 'Especial: San Aníbal María Di Francia' },
];

export default function CommunityRoomScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const router = useRouter();

  const profile = useGameStore((s) => s.profile);
  const communities = useGameStore((s) => s.communities);
  const communityPostsByRoom = useGameStore((s) => s.communityPostsByRoom);
  const versusMatches = useGameStore((s) => s.versusMatches);
  const loadCommunityPosts = useGameStore((s) => s.loadCommunityPosts);
  const publishCommunityPost = useGameStore((s) => s.publishCommunityPost);
  const toggleCommunityReaction = useGameStore((s) => s.toggleCommunityReaction);
  const canStartVersus = useGameStore((s) => s.canStartVersus);
  const refreshHearts = useGameStore((s) => s.refreshHearts);
  const refillHeartsNow = useGameStore((s) => s.refillHeartsNow);
  const blockedUserIds = useGameStore((s) => s.blockedUserIds);
  const hiddenPostIds = useGameStore((s) => s.hiddenPostIds);
  const hiddenCommunityIds = useGameStore((s) => s.hiddenCommunityIds);
  const [moderationTarget, setModerationTarget] = useState<ModerationTarget | null>(null);

  const [draft, setDraft] = useState('');
  const [selectedQuiz, setSelectedQuiz] = useState<{ slug: string; title: string } | null>(null);
  const [showQuizPicker, setShowQuizPicker] = useState(false);
  const [sending, setSending] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [copiedInvite, setCopiedInvite] = useState(false);

  const room = useMemo(() => communities.find((c) => c.id === id) ?? null, [communities, id]);
  // Se ocultan las publicaciones que el usuario denunció y las de usuarios que bloqueó.
  const posts = useMemo(() => {
    const all = id ? communityPostsByRoom[id] ?? [] : [];
    const blocked = new Set(blockedUserIds);
    const hidden = new Set(hiddenPostIds);
    return all.filter((p) => !hidden.has(p.id) && !(p.authorId && blocked.has(p.authorId)));
  }, [communityPostsByRoom, id, blockedUserIds, hiddenPostIds]);
  const versusById = useMemo(() => {
    const map = new Map<string, VersusMatch>();
    for (const m of versusMatches) {
      map.set(m.id, m);
    }
    return map;
  }, [versusMatches]);

  useFocusEffect(
    useCallback(() => {
      if (id) void loadCommunityPosts(id);
    }, [id, loadCommunityPosts])
  );

  const handleRefresh = async () => {
    if (!id) return;
    setRefreshing(true);
    await loadCommunityPosts(id);
    setRefreshing(false);
  };

  const isOwner = Boolean(room && room.ownerId && room.ownerId === profile.id);
  const roomIsHidden = Boolean(
    room &&
      (hiddenCommunityIds.includes(room.id) ||
        (room.ownerId && blockedUserIds.includes(room.ownerId)))
  );
  const selfUsernameLower = profile.username?.trim().toLowerCase() ?? '';

  const handleSafeBack = () => {
    if (router.canGoBack()) {
      router.back();
    } else {
      router.replace('/(tabs)/communities');
    }
  };

  const handleModerationClose = (outcome: ModerationOutcome) => {
    const wasRoom = moderationTarget?.kind === 'room';
    setModerationTarget(null);
    // Si denunció la sala o bloqueó a su creador, la sala deja de mostrarse: volver al listado.
    if (wasRoom && (outcome === 'reported' || outcome === 'blocked')) {
      handleSafeBack();
    }
  };

  const handleShareInvite = async () => {
    if (!room) return;
    const msg = `¡Sumate a mi comunidad «${room.name}» en Trivia Católica! Usá el código ${room.inviteCode} en la pestaña Salas para unirte a nuestra racha grupal.`;
    if (Platform.OS === 'web') {
      try {
        if (typeof navigator !== 'undefined' && navigator.clipboard) {
          await navigator.clipboard.writeText(msg);
          setCopiedInvite(true);
          setTimeout(() => setCopiedInvite(false), 2200);
          return;
        }
      } catch {
        // fallback
      }
    }
    await Share.share({ message: msg });
  };

  const ensureCanPlayRoomChallenge = (nextSlug: string, enforceDailyQuota: boolean): boolean => {
    if (profile.isAnonymous) {
      router.push({
        pathname: '/auth-modal',
        params: { nextLevelId: nextSlug },
      });
      return false;
    }

    if (enforceDailyQuota) {
      const gate = canStartVersus();
      if (gate === 'guest_limit') {
        router.push({
          pathname: '/auth-modal',
          params: { reason: 'guest_limit', nextLevelId: nextSlug },
        });
        return false;
      }
      if (gate === 'daily_limit') {
        router.push('/paywall?reason=daily_limit');
        return false;
      }
    }

    refreshHearts();
    const current = useGameStore.getState().profile;
    if (!current.isPremium && current.hearts <= 0) {
      if (PAYWALL_ENABLED) {
        router.push('/paywall?reason=hearts');
        return false;
      }
      refillHeartsNow();
    }
    return true;
  };

  const handleStartRoomChallenge = () => {
    if (!room) return;
    const targetSlug = `versus-community-${room.id}`;
    if (!ensureCanPlayRoomChallenge(targetSlug, true)) return;
    router.push({
      pathname: '/play/[levelId]',
      params: { levelId: targetSlug, communityId: room.id },
    });
  };

  const handleAcceptRoomChallenge = (match: VersusMatch) => {
    if (!room) return;
    const targetSlug = `versus-match-${match.id}`;
    if (!ensureCanPlayRoomChallenge(targetSlug, false)) return;
    router.push({
      pathname: '/play/[levelId]',
      params: { levelId: targetSlug, communityId: room.id },
    });
  };

  const handlePublish = async () => {
    if (!room || !isOwner) return;
    const body = draft.trim() || (selectedQuiz ? `¡Les comparto este quiz para hoy!` : '');
    if (!body) return;
    setSending(true);
    await publishCommunityPost({
      communityId: room.id,
      postType: selectedQuiz ? 'quiz' : 'message',
      body,
      quizSlug: selectedQuiz?.slug ?? null,
      quizTitle: selectedQuiz?.title ?? null,
    });
    setSending(false);
    setDraft('');
    setSelectedQuiz(null);
    setShowQuizPicker(false);
  };

  if (!room) {
    return (
      <ScreenFrame edges={['top', 'bottom']}>
        <View style={styles.topBar}>
          <Pressable onPress={handleSafeBack} style={styles.backBtn} accessibilityRole="button">
            <ArrowLeftIcon size={24} color={LIENZO.color.ink} weight="regular" />
          </Pressable>
          <Text style={styles.topTitle}>Comunidad</Text>
          <View style={styles.topSpacer} />
        </View>
        <View style={styles.centerEmpty}>
          <Text style={styles.emptyTitle}>No encontramos esta sala</Text>
          <Pressable onPress={handleSafeBack} style={styles.primaryBtn} accessibilityRole="button">
            <Text style={styles.primaryBtnText}>Volver a Comunidades</Text>
          </Pressable>
        </View>
      </ScreenFrame>
    );
  }

  return (
    <ScreenFrame edges={['top', 'bottom']}>
      {/* Cabecera */}
      <View style={styles.topBar}>
        <Pressable
          onPress={handleSafeBack}
          style={styles.backBtn}
          accessibilityRole="button"
          accessibilityLabel="Volver a Comunidades"
        >
          <ArrowLeftIcon size={24} color={LIENZO.color.ink} weight="regular" />
        </Pressable>

        <View style={styles.topCenter}>
          <Text style={styles.topTitle} numberOfLines={1}>
            {room.name}
          </Text>
          <Text style={styles.topMeta} numberOfLines={1}>
            @{room.ownerUsername} · {room.memberCount}{' '}
            {room.memberCount === 1 ? 'miembro' : 'miembros'}
          </Text>
        </View>

        <Pressable
          onPress={() => void handleShareInvite()}
          style={styles.inviteBtn}
          accessibilityRole="button"
          accessibilityLabel="Compartir código de la sala"
        >
          <ShareNetworkIcon size={18} color={LIENZO.color.primaryInk} weight="duotone" />
          <Text style={styles.inviteBtnText}>
            {copiedInvite ? 'Copiado' : room.inviteCode}
          </Text>
        </Pressable>

        {!isOwner ? (
          <Pressable
            onPress={() => setModerationTarget({ kind: 'room', room })}
            style={styles.moreBtn}
            accessibilityRole="button"
            accessibilityLabel="Más opciones: denunciar o bloquear"
          >
            <DotsThreeIcon size={22} color={LIENZO.color.ink} weight="bold" />
          </Pressable>
        ) : null}
      </View>

      {roomIsHidden ? (
        <View style={styles.hiddenNotice}>
          <Text style={styles.hiddenNoticeText}>
            Denunciaste esta sala o bloqueaste a su creador, así que ya no se muestra en tu listado.
          </Text>
        </View>
      ) : null}

      <ScrollView
        style={styles.scroll}
        contentContainerStyle={styles.content}
        showsVerticalScrollIndicator={false}
        refreshControl={
          <RefreshControl
            refreshing={refreshing}
            onRefresh={() => void handleRefresh()}
            tintColor={LIENZO.color.primary}
            colors={[LIENZO.color.primary]}
          />
        }
      >
        {/* Tarjeta de Racha Grupal */}
        <View style={styles.streakBanner}>
          <View style={styles.streakIconBox}>
            <FlameIcon size={24} color={LIENZO.color.gold} weight="duotone" />
          </View>
          <View style={styles.streakBody}>
            <Text style={styles.streakTitle}>
              Racha grupal: {room.groupStreak}{' '}
              {room.groupStreak === 1 ? 'día seguido' : 'días seguidos'}
            </Text>
            <Text style={styles.streakSub}>
              Cada partida que jugás mantiene viva la racha de toda la sala.
            </Text>
          </View>
          {room.isPrivate ? (
            <LockIcon size={16} color={LIENZO.color.goldInk} weight="duotone" />
          ) : (
            <UsersThreeIcon size={18} color={LIENZO.color.goldInk} weight="duotone" />
          )}
        </View>

        {/* Acción para lanzar un desafío abierto a cualquier miembro de la sala */}
        <View style={styles.challengeCtaCard}>
          <View style={styles.challengeCtaIcon}>
            <LightningIcon size={22} color={LIENZO.color.primaryInk} weight="duotone" />
          </View>
          <View style={styles.challengeCtaBody}>
            <Text style={styles.challengeCtaTitle}>Desafiar a la sala</Text>
            <Text style={styles.challengeCtaSub}>
              Jugá 5 preguntas; cualquier miembro puede aceptar y todos ven el resultado.
            </Text>
          </View>
          <Pressable
            onPress={handleStartRoomChallenge}
            accessibilityRole="button"
            accessibilityLabel="Lanzar desafío abierto en esta sala"
            style={({ pressed }) => [styles.challengeCtaBtn, pressed && styles.pressed]}
          >
            <Text style={styles.challengeCtaBtnText}>Desafiar</Text>
          </Pressable>
        </View>

        {/* Feed del foro / canal */}
        {posts.length === 0 ? (
          <View style={styles.emptyFeed}>
            <Text style={styles.emptyTitle}>
              {isOwner
                ? 'Publicá el primer mensaje, quiz o desafío en tu sala'
                : `Todavía no hay publicaciones en ${room.name}`}
            </Text>
            <Text style={styles.emptySub}>
              Podés lanzar un desafío abierto con el botón de arriba para que cualquier miembro lo
              acepte.
            </Text>
          </View>
        ) : (
          <View style={styles.feed}>
            {posts.map((post) => {
              const match =
                post.versusMatch ??
                (post.versusMatchId ? versusById.get(post.versusMatchId) ?? null : null);
              const isChallenger = Boolean(
                match &&
                  (match.challengerId === profile.id ||
                    (selfUsernameLower &&
                      match.challengerUsername.toLowerCase() === selfUsernameLower))
              );

              return (
                <View key={post.id} style={styles.postCard}>
                  <View style={styles.postHeader}>
                    <Text style={styles.postAuthor}>{post.authorName}</Text>
                    <Text style={styles.postHandle}>@{post.authorUsername}</Text>
                    <Pressable
                      onPress={() => setModerationTarget({ kind: 'post', post, room })}
                      style={styles.postMoreBtn}
                      hitSlop={8}
                      accessibilityRole="button"
                      accessibilityLabel={`Opciones de la publicación de @${post.authorUsername}`}
                    >
                      <DotsThreeIcon size={20} color={LIENZO.color.ink2} weight="bold" />
                    </Pressable>
                  </View>

                  <Text style={styles.postBody}>{post.body}</Text>

                  {post.postType === 'quiz' && post.quizSlug ? (
                    <Pressable
                      onPress={() =>
                        router.push({
                          pathname: '/play/[levelId]',
                          params: { levelId: post.quizSlug! },
                        })
                      }
                      accessibilityRole="button"
                      style={({ pressed }) => [styles.quizAttach, pressed && styles.pressed]}
                    >
                      <SparkleIcon size={18} color={LIENZO.color.primaryInk} weight="duotone" />
                      <View style={styles.quizAttachBody}>
                        <Text style={styles.quizAttachTag}>Quiz compartido</Text>
                        <Text style={styles.quizAttachTitle} numberOfLines={1}>
                          {post.quizTitle || post.quizSlug}
                        </Text>
                      </View>
                      <Text style={styles.quizAttachCta}>Jugar</Text>
                    </Pressable>
                  ) : null}

                  {post.postType === 'versus' && match ? (
                    match.status === 'completed' ? (
                      <View style={styles.versusResultBox}>
                        <View style={styles.versusTopRow}>
                          <View
                            style={[
                              styles.versusStatusPill,
                              match.winner === 'tie'
                                ? styles.versusPillTie
                                : styles.versusPillDone,
                            ]}
                          >
                            {match.winner === 'tie' ? (
                              <EqualsIcon size={14} color={LIENZO.color.goldInk} weight="bold" />
                            ) : (
                              <TrophyIcon
                                size={14}
                                color={LIENZO.color.successInk}
                                weight="duotone"
                              />
                            )}
                            <Text
                              style={[
                                styles.versusStatusText,
                                match.winner === 'tie'
                                  ? { color: LIENZO.color.goldInk }
                                  : { color: LIENZO.color.successInk },
                              ]}
                            >
                              {match.winner === 'tie'
                                ? 'Empate en la sala'
                                : match.winner === 'challenger'
                                  ? `Ganó @${match.challengerUsername}`
                                  : `Ganó @${match.opponentUsername}`}
                            </Text>
                          </View>
                          <Text style={styles.versusRoundTag}>
                            {match.totalQuestions} preguntas
                          </Text>
                        </View>

                        <View style={styles.scoreboardRow}>
                          <View style={styles.scoreboardSide}>
                            <Text
                              style={[
                                styles.scoreboardHandle,
                                match.winner === 'challenger' && styles.scoreboardHandleWinner,
                              ]}
                              numberOfLines={1}
                            >
                              @{match.challengerUsername}
                            </Text>
                            <Text style={styles.scoreboardRole}>Retador</Text>
                          </View>

                          <View style={styles.scoreboardCenter}>
                            <Text
                              style={[
                                styles.scoreboardScore,
                                match.winner === 'challenger' && styles.scoreboardScoreWinner,
                              ]}
                            >
                              {match.challengerScore}
                            </Text>
                            <Text style={styles.scoreboardDash}>–</Text>
                            <Text
                              style={[
                                styles.scoreboardScore,
                                match.winner === 'opponent' && styles.scoreboardScoreWinner,
                              ]}
                            >
                              {match.opponentScore ?? 0}
                            </Text>
                          </View>

                          <View style={[styles.scoreboardSide, styles.scoreboardSideRight]}>
                            <Text
                              style={[
                                styles.scoreboardHandle,
                                styles.scoreboardRightText,
                                match.winner === 'opponent' && styles.scoreboardHandleWinner,
                              ]}
                              numberOfLines={1}
                            >
                              @{match.opponentUsername}
                            </Text>
                            <Text style={[styles.scoreboardRole, styles.scoreboardRightText]}>
                              Aceptó
                            </Text>
                          </View>
                        </View>
                      </View>
                    ) : (
                      <View style={styles.versusOpenBox}>
                        <View style={styles.versusTopRow}>
                          <View style={styles.versusPillOpen}>
                            <LightningIcon
                              size={14}
                              color={LIENZO.color.primaryInk}
                              weight="duotone"
                            />
                            <Text
                              style={[styles.versusStatusText, { color: LIENZO.color.primaryInk }]}
                            >
                              Desafío abierto
                            </Text>
                          </View>
                          <Text style={styles.versusRoundTag}>
                            {match.totalQuestions} preguntas
                          </Text>
                        </View>

                        {isChallenger ? (
                          <View style={styles.versusWaitingRow}>
                            <ClockIcon size={16} color={LIENZO.color.ink2} weight="regular" />
                            <Text style={styles.versusWaitingText}>
                              Tu puntaje: {match.challengerScore}/{match.totalQuestions} · Esperando
                              que un miembro acepte
                            </Text>
                          </View>
                        ) : (
                          <View style={styles.versusAcceptRow}>
                            <Text style={styles.versusAcceptHint}>
                              Respondé las mismas {match.totalQuestions} preguntas para definir el
                              duelo.
                            </Text>
                            <Pressable
                              onPress={() => handleAcceptRoomChallenge(match)}
                              accessibilityRole="button"
                              accessibilityLabel={`Aceptar desafío de @${match.challengerUsername}`}
                              style={({ pressed }) => [
                                styles.acceptBtn,
                                pressed && styles.pressed,
                              ]}
                            >
                              <LightningIcon
                                size={16}
                                color={LIENZO.color.onPrimary}
                                weight="duotone"
                              />
                              <Text style={styles.acceptBtnText}>Aceptar desafío</Text>
                            </Pressable>
                          </View>
                        )}
                      </View>
                    )
                  ) : null}

                  {/* Reacciones tipo WhatsApp */}
                  <View style={styles.reactionsRow}>
                    {COMMUNITY_EMOJIS.map((emoji) => {
                      const count = post.reactionCounts[emoji] ?? 0;
                      const active = post.myReactions.includes(emoji);
                      return (
                        <Pressable
                          key={emoji}
                          onPress={() => toggleCommunityReaction(room.id, post.id, emoji)}
                          accessibilityRole="button"
                          accessibilityLabel={`Reaccionar con ${emoji}, ${count} reacciones`}
                          style={({ pressed }) => [
                            styles.reactChip,
                            active && styles.reactChipActive,
                            pressed && styles.pressed,
                          ]}
                        >
                          <Text style={styles.reactEmoji}>{emoji}</Text>
                          {count > 0 ? (
                            <Text
                              style={[
                                styles.reactCount,
                                active && { color: LIENZO.color.primaryInk },
                              ]}
                            >
                              {count}
                            </Text>
                          ) : null}
                        </Pressable>
                      );
                    })}
                  </View>
                </View>
              );
            })}
          </View>
        )}
      </ScrollView>

      {/* Pie: el creador escribe avisos/quizzes; cualquier miembro puede desafiar y reaccionar */}
      {isOwner ? (
        <View style={styles.composerWrap}>
          {showQuizPicker ? (
            <ScrollView
              horizontal
              showsHorizontalScrollIndicator={false}
              contentContainerStyle={styles.pickerRow}
            >
              {QUICK_SHARE_QUIZZES.map((q) => {
                const active = selectedQuiz?.slug === q.slug;
                return (
                  <Pressable
                    key={q.slug}
                    onPress={() => setSelectedQuiz(active ? null : q)}
                    style={[styles.quizPickChip, active && styles.quizPickChipActive]}
                    accessibilityRole="button"
                  >
                    <Text
                      style={[
                        styles.quizPickText,
                        active && { color: LIENZO.color.primaryInk },
                      ]}
                    >
                      {q.title}
                    </Text>
                  </Pressable>
                );
              })}
            </ScrollView>
          ) : null}

          <View style={styles.composerRow}>
            <Pressable
              onPress={() => setShowQuizPicker((v) => !v)}
              style={[
                styles.attachBtn,
                (showQuizPicker || selectedQuiz) && styles.attachBtnActive,
              ]}
              accessibilityRole="button"
              accessibilityLabel="Adjuntar un quiz"
            >
              <SparkleIcon
                size={20}
                color={
                  showQuizPicker || selectedQuiz ? LIENZO.color.primaryInk : LIENZO.color.ink2
                }
                weight="duotone"
              />
            </Pressable>

            <TextInput
              value={draft}
              onChangeText={setDraft}
              placeholder={
                selectedQuiz
                  ? `Mensaje para «${selectedQuiz.title}»…`
                  : 'Escribí un mensaje para tu comunidad…'
              }
              placeholderTextColor={LIENZO.color.ink2}
              style={styles.composerInput}
            />

            <Pressable
              onPress={() => void handlePublish()}
              disabled={sending || (!draft.trim() && !selectedQuiz)}
              style={({ pressed }) => [
                styles.sendBtn,
                (sending || (!draft.trim() && !selectedQuiz)) && styles.disabled,
                pressed && styles.pressed,
              ]}
              accessibilityRole="button"
              accessibilityLabel="Publicar en la sala"
            >
              <PaperPlaneRightIcon size={19} color={LIENZO.color.onPrimary} weight="fill" />
            </Pressable>
          </View>
        </View>
      ) : (
        <View style={styles.readOnlyBar}>
          <Text style={styles.readOnlyText}>
            Solo @{room.ownerUsername} publica avisos · Vos podés lanzar desafíos y reaccionar con
            emojis
          </Text>
        </View>
      )}
      {moderationTarget ? (
        <ModerationSheet target={moderationTarget} onClose={handleModerationClose} />
      ) : null}
    </ScreenFrame>
  );
}

const styles = StyleSheet.create({
  moreBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: LIENZO.radius.icon,
  },
  hiddenNotice: {
    backgroundColor: LIENZO.color.dangerSoft,
    paddingHorizontal: LIENZO.space.xl,
    paddingVertical: 10,
  },
  hiddenNoticeText: {
    ...LIENZO.type.caption,
    color: LIENZO.color.danger,
  },
  postMoreBtn: {
    marginLeft: 'auto',
    width: 32,
    height: 28,
    alignItems: 'center',
    justifyContent: 'center',
  },
  topBar: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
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
  topCenter: {
    flex: 1,
    minWidth: 0,
  },
  topTitle: {
    ...LIENZO.type.item,
    color: LIENZO.color.ink,
  },
  topMeta: {
    fontSize: 13,
    lineHeight: 16,
    fontFamily: LIENZO.font.regular,
    color: LIENZO.color.ink2,
  },
  topSpacer: {
    width: LIENZO.touchMin,
  },
  inviteBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: LIENZO.color.primarySoft,
    borderRadius: LIENZO.radius.chip,
    paddingHorizontal: 10,
    paddingVertical: 7,
  },
  inviteBtnText: {
    fontSize: 13,
    lineHeight: 16,
    fontFamily: LIENZO.font.bold,
    color: LIENZO.color.primaryInk,
  },
  scroll: {
    flex: 1,
  },
  content: {
    paddingHorizontal: LIENZO.space.xl,
    paddingTop: LIENZO.space.lg,
    paddingBottom: LIENZO.space.xxl,
    gap: 14,
  },
  streakBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    backgroundColor: LIENZO.color.goldSoft,
    borderRadius: LIENZO.radius.card,
    padding: 14,
  },
  streakIconBox: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: LIENZO.color.bg,
    alignItems: 'center',
    justifyContent: 'center',
  },
  streakBody: {
    flex: 1,
    gap: 2,
  },
  streakTitle: {
    ...LIENZO.type.smallBold,
    color: LIENZO.color.goldInk,
  },
  streakSub: {
    ...LIENZO.type.caption,
    color: LIENZO.color.ink2,
  },
  challengeCtaCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
    borderWidth: LIENZO.borderWidth.card,
    borderColor: LIENZO.color.line,
    borderRadius: LIENZO.radius.card,
    backgroundColor: LIENZO.color.bg,
    padding: 14,
  },
  challengeCtaIcon: {
    width: 42,
    height: 42,
    borderRadius: 12,
    backgroundColor: LIENZO.color.primarySoft,
    alignItems: 'center',
    justifyContent: 'center',
  },
  challengeCtaBody: {
    flex: 1,
    gap: 2,
  },
  challengeCtaTitle: {
    ...LIENZO.type.smallBold,
    color: LIENZO.color.ink,
  },
  challengeCtaSub: {
    ...LIENZO.type.caption,
    color: LIENZO.color.ink2,
  },
  challengeCtaBtn: {
    minHeight: 42,
    paddingHorizontal: 14,
    borderRadius: LIENZO.radius.icon,
    backgroundColor: LIENZO.color.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  challengeCtaBtnText: {
    ...LIENZO.type.captionBold,
    color: LIENZO.color.onPrimary,
  },
  feed: {
    gap: 12,
  },
  postCard: {
    borderWidth: LIENZO.borderWidth.card,
    borderColor: LIENZO.color.line,
    borderRadius: LIENZO.radius.card,
    backgroundColor: LIENZO.color.bg,
    padding: 14,
    gap: 10,
  },
  postHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  postAuthor: {
    ...LIENZO.type.smallBold,
    color: LIENZO.color.ink,
  },
  postHandle: {
    ...LIENZO.type.caption,
    color: LIENZO.color.primaryInk,
  },
  postBody: {
    ...LIENZO.type.body,
    color: LIENZO.color.ink,
  },
  quizAttach: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: LIENZO.color.primarySoft,
    borderRadius: LIENZO.radius.icon,
    padding: 12,
  },
  quizAttachBody: {
    flex: 1,
    minWidth: 0,
  },
  quizAttachTag: {
    fontSize: 13,
    lineHeight: 16,
    fontFamily: LIENZO.font.bold,
    color: LIENZO.color.primaryInk,
  },
  quizAttachTitle: {
    ...LIENZO.type.smallBold,
    color: LIENZO.color.ink,
  },
  quizAttachCta: {
    ...LIENZO.type.captionBold,
    color: LIENZO.color.primaryInk,
    backgroundColor: LIENZO.color.bg,
    borderRadius: LIENZO.radius.chip,
    paddingHorizontal: 11,
    paddingVertical: 5,
    overflow: 'hidden',
  },
  versusOpenBox: {
    backgroundColor: LIENZO.color.primarySoft,
    borderRadius: LIENZO.radius.icon,
    padding: 12,
    gap: 10,
  },
  versusResultBox: {
    backgroundColor: LIENZO.color.track,
    borderRadius: LIENZO.radius.icon,
    padding: 12,
    gap: 10,
  },
  versusTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  versusStatusPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    borderRadius: LIENZO.radius.chip,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  versusPillOpen: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    backgroundColor: LIENZO.color.bg,
    borderRadius: LIENZO.radius.chip,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  versusPillDone: {
    backgroundColor: LIENZO.color.successSoft,
  },
  versusPillTie: {
    backgroundColor: LIENZO.color.goldSoft,
  },
  versusStatusText: {
    ...LIENZO.type.captionBold,
  },
  versusRoundTag: {
    ...LIENZO.type.caption,
    color: LIENZO.color.ink2,
  },
  versusWaitingRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
  },
  versusWaitingText: {
    ...LIENZO.type.caption,
    color: LIENZO.color.ink2,
    flex: 1,
  },
  versusAcceptRow: {
    gap: 10,
  },
  versusAcceptHint: {
    ...LIENZO.type.caption,
    color: LIENZO.color.primaryInk,
  },
  acceptBtn: {
    minHeight: 46,
    borderRadius: LIENZO.radius.icon,
    backgroundColor: LIENZO.color.primary,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: 6,
    paddingHorizontal: 16,
  },
  acceptBtnText: {
    ...LIENZO.type.smallBold,
    color: LIENZO.color.onPrimary,
  },
  scoreboardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: LIENZO.color.bg,
    borderRadius: LIENZO.radius.icon,
    borderWidth: LIENZO.borderWidth.hairline,
    borderColor: LIENZO.color.line,
    paddingHorizontal: 12,
    paddingVertical: 10,
    gap: 8,
  },
  scoreboardSide: {
    flex: 1,
    minWidth: 0,
    gap: 2,
  },
  scoreboardSideRight: {
    alignItems: 'flex-end',
  },
  scoreboardHandle: {
    ...LIENZO.type.captionBold,
    color: LIENZO.color.ink,
  },
  scoreboardHandleWinner: {
    color: LIENZO.color.successInk,
  },
  scoreboardRole: {
    fontSize: 13,
    lineHeight: 16,
    fontFamily: LIENZO.font.regular,
    color: LIENZO.color.ink2,
  },
  scoreboardRightText: {
    textAlign: 'right',
  },
  scoreboardCenter: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingHorizontal: 6,
  },
  scoreboardScore: {
    fontSize: 22,
    lineHeight: 26,
    fontFamily: LIENZO.font.bold,
    color: LIENZO.color.ink2,
  },
  scoreboardScoreWinner: {
    color: LIENZO.color.successInk,
  },
  scoreboardDash: {
    fontSize: 18,
    lineHeight: 22,
    fontFamily: LIENZO.font.bold,
    color: LIENZO.color.ink2,
  },
  reactionsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 6,
  },
  reactChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    minHeight: 36,
    paddingHorizontal: 10,
    borderRadius: LIENZO.radius.chip,
    borderWidth: LIENZO.borderWidth.hairline,
    borderColor: LIENZO.color.line,
    backgroundColor: LIENZO.color.bg,
  },
  reactChipActive: {
    backgroundColor: LIENZO.color.primarySoft,
    borderColor: LIENZO.color.primary,
  },
  reactEmoji: {
    fontSize: 15,
  },
  reactCount: {
    fontSize: 13,
    lineHeight: 16,
    fontFamily: LIENZO.font.bold,
    color: LIENZO.color.ink2,
  },
  emptyFeed: {
    borderWidth: LIENZO.borderWidth.card,
    borderColor: LIENZO.color.line,
    borderRadius: LIENZO.radius.card,
    padding: LIENZO.space.xl,
    alignItems: 'center',
    gap: 6,
  },
  centerEmpty: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    padding: LIENZO.space.xl,
    gap: 12,
  },
  emptyTitle: {
    ...LIENZO.type.item,
    color: LIENZO.color.ink,
    textAlign: 'center',
  },
  emptySub: {
    ...LIENZO.type.caption,
    color: LIENZO.color.ink2,
    textAlign: 'center',
  },
  composerWrap: {
    borderTopWidth: LIENZO.borderWidth.hairline,
    borderTopColor: LIENZO.color.line,
    backgroundColor: LIENZO.color.bg,
    paddingHorizontal: LIENZO.space.md,
    paddingVertical: 10,
    gap: 8,
  },
  pickerRow: {
    gap: 6,
    paddingBottom: 2,
  },
  quizPickChip: {
    borderWidth: LIENZO.borderWidth.hairline,
    borderColor: LIENZO.color.line,
    borderRadius: LIENZO.radius.chip,
    paddingHorizontal: 11,
    paddingVertical: 6,
    backgroundColor: LIENZO.color.bg,
  },
  quizPickChipActive: {
    backgroundColor: LIENZO.color.primarySoft,
    borderColor: LIENZO.color.primary,
  },
  quizPickText: {
    fontSize: 13,
    lineHeight: 16,
    fontFamily: LIENZO.font.semiBold,
    color: LIENZO.color.ink2,
  },
  composerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 8,
  },
  attachBtn: {
    width: 48,
    height: 48,
    borderRadius: LIENZO.radius.icon,
    borderWidth: LIENZO.borderWidth.card,
    borderColor: LIENZO.color.line,
    alignItems: 'center',
    justifyContent: 'center',
  },
  attachBtnActive: {
    backgroundColor: LIENZO.color.primarySoft,
    borderColor: LIENZO.color.primary,
  },
  composerInput: {
    flex: 1,
    minHeight: 48,
    borderWidth: LIENZO.borderWidth.card,
    borderColor: LIENZO.color.line,
    borderRadius: LIENZO.radius.icon,
    paddingHorizontal: 12,
    fontSize: 15,
    fontFamily: LIENZO.font.regular,
    color: LIENZO.color.ink,
  },
  sendBtn: {
    width: 48,
    height: 48,
    borderRadius: LIENZO.radius.icon,
    backgroundColor: LIENZO.color.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  readOnlyBar: {
    borderTopWidth: LIENZO.borderWidth.hairline,
    borderTopColor: LIENZO.color.line,
    backgroundColor: LIENZO.color.track,
    paddingHorizontal: LIENZO.space.xl,
    paddingVertical: 12,
    alignItems: 'center',
  },
  readOnlyText: {
    ...LIENZO.type.caption,
    color: LIENZO.color.ink2,
    textAlign: 'center',
  },
  primaryBtn: {
    minHeight: LIENZO.buttonMinHeight,
    borderRadius: LIENZO.radius.icon,
    backgroundColor: LIENZO.color.primary,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 20,
  },
  primaryBtnText: {
    ...LIENZO.type.button,
    color: LIENZO.color.onPrimary,
  },
  disabled: {
    opacity: 0.45,
  },
  pressed: {
    opacity: 0.85,
  },
});
