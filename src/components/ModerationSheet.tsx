import {
  CheckCircleIcon,
  FlagIcon,
  ProhibitIcon,
  TrashIcon,
  XIcon,
} from 'phosphor-react-native';
import { useState } from 'react';
import { ActivityIndicator, Modal, Pressable, StyleSheet, Text, View } from 'react-native';

import { LIENZO } from '@/constants/theme';
import { CONTENT_REPORT_REASONS, type ContentReportReason } from '@/services/communityService';
import { useGameStore } from '@/store/useGameStore';
import type { Community, CommunityPost } from '@/types/trivia';

/**
 * Menú de moderación de comunidades (App Store, regla 1.2):
 * denunciar una publicación o una sala, bloquear a su autor y, si sos el creador
 * de la sala o el autor, borrar la publicación.
 */
export type ModerationTarget =
  | { kind: 'post'; post: CommunityPost; room: Community }
  | { kind: 'room'; room: Community };

/** Qué pasó al cerrar, para que la pantalla decida (por ejemplo, salir de la sala). */
export type ModerationOutcome = 'reported' | 'blocked' | 'deleted' | 'none';

type Step = 'menu' | 'reasons' | 'confirmBlock' | 'done';

/** Montarlo solo mientras hay un objetivo: así cada apertura arranca en el menú. */
interface Props {
  target: ModerationTarget | null;
  onClose: (outcome: ModerationOutcome) => void;
}

export function ModerationSheet({ target, onClose }: Props) {
  const profile = useGameStore((s) => s.profile);
  const reportCommunityContent = useGameStore((s) => s.reportCommunityContent);
  const setUserBlocked = useGameStore((s) => s.setUserBlocked);
  const deleteCommunityPost = useGameStore((s) => s.deleteCommunityPost);

  const [step, setStep] = useState<Step>('menu');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [outcome, setOutcome] = useState<ModerationOutcome>('none');
  const [doneText, setDoneText] = useState('');

  if (!target) return null;

  const isRoom = target.kind === 'room';
  const authorId = isRoom ? target.room.ownerId : target.post.authorId;
  const authorUsername = isRoom ? target.room.ownerUsername : target.post.authorUsername;
  const isMine = Boolean(authorId && authorId === profile.id);
  const isRoomOwner = Boolean(target.room.ownerId && target.room.ownerId === profile.id);
  const canDelete = !isRoom && (isMine || isRoomOwner);
  const canReport = !isMine;
  const canBlock = Boolean(authorId) && !isMine;

  const close = () => onClose(outcome);

  const handleReport = async (reason: ContentReportReason) => {
    setBusy(true);
    setError(null);
    const ok = await reportCommunityContent(
      target.kind === 'post'
        ? { targetType: 'post', reason, post: target.post }
        : { targetType: 'community', reason, community: target.room }
    );
    setBusy(false);
    if (!ok) {
      setError('No pudimos enviar la denuncia. Revisá tu conexión y probá de nuevo.');
      return;
    }
    setOutcome('reported');
    setDoneText(
      isRoom
        ? 'Gracias. Ocultamos esta sala para vos y el equipo la va a revisar en menos de 24 horas.'
        : 'Gracias. Ocultamos esta publicación para vos y el equipo la va a revisar en menos de 24 horas.'
    );
    setStep('done');
  };

  const handleBlock = async () => {
    if (!authorId) return;
    setBusy(true);
    setError(null);
    const ok = await setUserBlocked(authorId, true, authorUsername);
    setBusy(false);
    if (!ok) {
      setError('No pudimos bloquear a este usuario. Revisá tu conexión y probá de nuevo.');
      return;
    }
    setOutcome('blocked');
    setDoneText(
      `Bloqueaste a @${authorUsername}. Ya no vas a ver sus salas ni sus publicaciones. Podés desbloquearlo desde tu Perfil.`
    );
    setStep('done');
  };

  const handleDelete = async () => {
    if (target.kind !== 'post') return;
    setBusy(true);
    setError(null);
    const ok = await deleteCommunityPost(target.room.id, target.post.id);
    setBusy(false);
    if (!ok) {
      setError('No pudimos borrar la publicación. Probá de nuevo.');
      return;
    }
    onClose('deleted');
  };

  const title =
    step === 'reasons'
      ? '¿Por qué lo denunciás?'
      : step === 'confirmBlock'
        ? `¿Bloquear a @${authorUsername}?`
        : step === 'done'
          ? 'Listo'
          : isRoom
            ? target.room.name
            : `Publicación de @${authorUsername}`;

  return (
    <Modal visible transparent animationType="fade" onRequestClose={close}>
      <Pressable style={styles.backdrop} onPress={busy ? undefined : close}>
        <Pressable style={styles.card} onPress={() => undefined}>
          <View style={styles.head}>
            <Text style={styles.title} numberOfLines={2}>
              {title}
            </Text>
            <Pressable
              onPress={close}
              disabled={busy}
              style={styles.closeBtn}
              accessibilityRole="button"
              accessibilityLabel="Cerrar"
            >
              <XIcon size={20} color={LIENZO.color.ink} weight="regular" />
            </Pressable>
          </View>

          {step === 'menu' ? (
            <View style={styles.list}>
              {canReport ? (
                <Option
                  icon={<FlagIcon size={20} color={LIENZO.color.danger} weight="duotone" />}
                  label={isRoom ? 'Denunciar sala' : 'Denunciar publicación'}
                  danger
                  onPress={() => setStep('reasons')}
                />
              ) : null}
              {canBlock ? (
                <Option
                  icon={<ProhibitIcon size={20} color={LIENZO.color.danger} weight="duotone" />}
                  label={`Bloquear a @${authorUsername}`}
                  danger
                  onPress={() => setStep('confirmBlock')}
                />
              ) : null}
              {canDelete ? (
                <Option
                  icon={<TrashIcon size={20} color={LIENZO.color.danger} weight="duotone" />}
                  label="Borrar publicación"
                  danger
                  disabled={busy}
                  onPress={() => void handleDelete()}
                />
              ) : null}
              {!canReport && !canBlock && !canDelete ? (
                <Text style={styles.sub}>No hay acciones disponibles.</Text>
              ) : null}
            </View>
          ) : null}

          {step === 'reasons' ? (
            <View style={styles.list}>
              {CONTENT_REPORT_REASONS.map((r) => (
                <Option
                  key={r.id}
                  label={r.label}
                  disabled={busy}
                  onPress={() => void handleReport(r.id)}
                />
              ))}
            </View>
          ) : null}

          {step === 'confirmBlock' ? (
            <View style={styles.list}>
              <Text style={styles.sub}>
                No vas a ver sus salas ni sus publicaciones. @{authorUsername} no recibe ningún
                aviso.
              </Text>
              <Pressable
                onPress={() => void handleBlock()}
                disabled={busy}
                style={({ pressed }) => [
                  styles.dangerBtn,
                  busy && styles.disabled,
                  pressed && styles.pressed,
                ]}
                accessibilityRole="button"
              >
                <Text style={styles.dangerBtnText}>Bloquear</Text>
              </Pressable>
            </View>
          ) : null}

          {step === 'done' ? (
            <View style={styles.list}>
              <View style={styles.doneRow}>
                <CheckCircleIcon size={22} color={LIENZO.color.success} weight="duotone" />
                <Text style={[styles.sub, styles.doneText]}>{doneText}</Text>
              </View>
              <Pressable
                onPress={close}
                style={({ pressed }) => [styles.primaryBtn, pressed && styles.pressed]}
                accessibilityRole="button"
              >
                <Text style={styles.primaryBtnText}>Entendido</Text>
              </Pressable>
            </View>
          ) : null}

          {busy ? <ActivityIndicator color={LIENZO.color.primary} /> : null}
          {error ? <Text style={styles.error}>{error}</Text> : null}
        </Pressable>
      </Pressable>
    </Modal>
  );
}

function Option({
  icon,
  label,
  danger,
  disabled,
  onPress,
}: {
  icon?: React.ReactNode;
  label: string;
  danger?: boolean;
  disabled?: boolean;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      style={({ pressed }) => [styles.option, disabled && styles.disabled, pressed && styles.optionPressed]}
      accessibilityRole="button"
    >
      {icon}
      <Text style={[styles.optionText, danger && { color: LIENZO.color.danger }]}>{label}</Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  backdrop: {
    flex: 1,
    backgroundColor: 'rgba(20, 22, 28, 0.45)',
    justifyContent: 'center',
    alignItems: 'center',
    padding: LIENZO.space.xl,
  },
  card: {
    width: '100%',
    maxWidth: 400,
    backgroundColor: LIENZO.color.bg,
    borderRadius: LIENZO.radius.block,
    borderWidth: LIENZO.borderWidth.card,
    borderColor: LIENZO.color.line,
    padding: LIENZO.space.xl,
    gap: 12,
  },
  head: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 8,
  },
  title: {
    ...LIENZO.type.item,
    color: LIENZO.color.ink,
    flex: 1,
  },
  closeBtn: {
    width: 40,
    height: 40,
    alignItems: 'center',
    justifyContent: 'center',
  },
  list: {
    gap: 8,
  },
  option: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    minHeight: LIENZO.touchMin,
    paddingHorizontal: 12,
    borderRadius: LIENZO.radius.icon,
    borderWidth: LIENZO.borderWidth.card,
    borderColor: LIENZO.color.line,
  },
  optionPressed: {
    backgroundColor: LIENZO.color.track,
  },
  optionText: {
    ...LIENZO.type.smallSemiBold,
    color: LIENZO.color.ink,
    flex: 1,
  },
  sub: {
    ...LIENZO.type.small,
    color: LIENZO.color.ink2,
  },
  doneRow: {
    flexDirection: 'row',
    gap: 10,
    alignItems: 'flex-start',
  },
  doneText: {
    flex: 1,
    color: LIENZO.color.ink,
  },
  dangerBtn: {
    minHeight: LIENZO.buttonMinHeight,
    borderRadius: LIENZO.radius.icon,
    backgroundColor: LIENZO.color.danger,
    alignItems: 'center',
    justifyContent: 'center',
  },
  dangerBtnText: {
    ...LIENZO.type.button,
    color: LIENZO.color.onPrimary,
  },
  primaryBtn: {
    minHeight: LIENZO.buttonMinHeight,
    borderRadius: LIENZO.radius.icon,
    backgroundColor: LIENZO.color.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  primaryBtnText: {
    ...LIENZO.type.button,
    color: LIENZO.color.onPrimary,
  },
  error: {
    ...LIENZO.type.small,
    color: LIENZO.color.danger,
  },
  disabled: {
    opacity: 0.45,
  },
  pressed: {
    opacity: 0.88,
  },
});
