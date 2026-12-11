import type { CategorySlug } from '@/constants/theme';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import type { CustomCodeQuiz, CustomQuizPodiumEntry, Question } from '@/types/trivia';

/**
 * Cuestionario de demostración local (código: DEMO26) para probar el flujo
 * incluso sin conexión o antes de correr la Migración 015 en Supabase.
 */
const LOCAL_DEMO_QUIZ: CustomCodeQuiz = {
  id: '77777777-7777-4777-8777-777777777701',
  code: 'DEMO26',
  parishName: 'Parroquia San José · Catequesis',
  title: 'Encuentro de Confirmación — Los dones del Espíritu',
  description:
    'Cuestionario de muestra para catequesis y grupos juveniles con podio interno exclusivo de este código.',
  allowMultipleAttempts: true,
  showPodium: true,
  expiresAt: null,
  questions: [
    {
      id: 'demo26-q1',
      topicId: 'custom-code',
      topicSlug: 'sacramentos',
      difficulty: 1,
      prompt:
        '¿Cuántos son los dones del Espíritu Santo que recibimos con plenitud en la Confirmación?',
      options: ['Siete dones', 'Cinco dones', 'Tres dones', 'Doce dones'],
      correctIndex: 0,
      explanation:
        'Los siete dones del Espíritu Santo son sabiduría, entendimiento, consejo, fortaleza, ciencia, piedad y temor de Dios.',
      sourceRef: 'CIC 1831',
    },
    {
      id: 'demo26-q2',
      topicId: 'custom-code',
      topicSlug: 'sacramentos',
      difficulty: 1,
      prompt: '¿Con qué aceite consagrado unge el obispo la frente del confirmando?',
      options: [
        'Óleo de los enfermos',
        'Santo Crisma',
        'Aceite de oliva común',
        'Óleo de los catecúmenos',
      ],
      correctIndex: 1,
      explanation:
        'El Santo Crisma, perfumado y consagrado por el obispo en la Misa Crismal, simboliza la consagración de Cristo.',
      sourceRef: 'CIC 1297',
    },
    {
      id: 'demo26-q3',
      topicId: 'custom-code',
      topicSlug: 'sacramentos',
      difficulty: 1,
      prompt:
        '¿Qué palabras pronuncia el ministro al hacer la señal de la cruz en la frente durante la Confirmación?',
      options: [
        'Yo te bautizo en el nombre del Padre',
        'La paz esté contigo siempre',
        'Recibe por esta señal el Don del Espíritu Santo',
        'Vayan en paz a anunciar el Evangelio',
      ],
      correctIndex: 2,
      explanation:
        'Es la fórmula esencial del sacramento de la Confirmación en el rito latino, acompañada de la unción con el Santo Crisma.',
      sourceRef: 'CIC 1300',
    },
    {
      id: 'demo26-q4',
      topicId: 'custom-code',
      topicSlug: 'nuevo-testamento',
      difficulty: 1,
      prompt:
        '¿En qué gran fiesta descendió el Espíritu Santo sobre los Apóstoles y la Virgen María reunidos en el Cenáculo?',
      options: ['Navidad', 'Cuaresma', 'Ascensión', 'Pentecostés'],
      correctIndex: 3,
      explanation:
        'En Pentecostés el Espíritu Santo descendió como lenguas de fuego y dio valentía a los Apóstoles para anunciar a Cristo.',
      sourceRef: 'Hch 2,1-4 · CIC 731',
    },
    {
      id: 'demo26-q5',
      topicId: 'custom-code',
      topicSlug: 'vida-diaria',
      difficulty: 1,
      prompt:
        '¿Cuál es la misión principal de un joven confirmado en su parroquia y en su vida diaria?',
      options: [
        'Ser testigo alegre de Jesús con sus palabras y su vida',
        'Dejar de participar en la comunidad porque ya terminó catequesis',
        'Guardar su fe solo en secreto sin ayudar a nadie',
        'Aprender fechas de memoria sin practicar la caridad',
      ],
      correctIndex: 0,
      explanation:
        'La Confirmación no es una despedida de la parroquia, sino el envío a vivir y compartir la fe con madurez y alegría.',
      sourceRef: 'Hch 1,8 · CIC 1303',
    },
  ],
};

// Memoria local temporal para el podio demo si no hay conexión a Supabase
const localPodiumFallback: Record<string, CustomQuizPodiumEntry[]> = {
  DEMO26: [
    {
      id: 'demo-att-1',
      playerName: 'Sofía M.',
      correctCount: 5,
      totalQuestions: 5,
      durationMs: 38000,
      createdAt: new Date(Date.now() - 3600_000).toISOString(),
    },
    {
      id: 'demo-att-2',
      playerName: 'Mateo R.',
      correctCount: 4,
      totalQuestions: 5,
      durationMs: 44000,
      createdAt: new Date(Date.now() - 2400_000).toISOString(),
    },
  ],
};

export function normalizeQuizCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '');
}

function normalizeCustomQuestions(raw: unknown, code: string): Question[] {
  if (!Array.isArray(raw)) return [];
  return raw
    .filter((item): item is Record<string, unknown> => Boolean(item && typeof item === 'object'))
    .map((q, idx): Question | null => {
      const prompt = typeof q.prompt === 'string' ? q.prompt.trim() : '';
      const rawOptions = Array.isArray(q.options) ? q.options.map(String) : [];
      const correctRaw =
        typeof q.correctIndex === 'number'
          ? q.correctIndex
          : typeof q.correct_index === 'number'
            ? q.correct_index
            : -1;
      const explanation = typeof q.explanation === 'string' ? q.explanation.trim() : '';
      const sourceRef =
        typeof q.sourceRef === 'string'
          ? q.sourceRef.trim()
          : typeof q.source_ref === 'string'
            ? q.source_ref.trim()
            : '';

      if (!prompt || rawOptions.length !== 4 || correctRaw < 0 || correctRaw > 3) {
        return null;
      }

      return {
        id: typeof q.id === 'string' && q.id ? q.id : `code-${code}-q-${idx + 1}`,
        topicId: 'custom-code',
        topicSlug: ((typeof q.topicSlug === 'string'
          ? q.topicSlug
          : 'vida-diaria') as CategorySlug),
        difficulty: 1,
        prompt,
        options: [rawOptions[0], rawOptions[1], rawOptions[2], rawOptions[3]],
        correctIndex: correctRaw as 0 | 1 | 2 | 3,
        explanation,
        sourceRef,
      };
    })
    .filter((q): q is Question => q !== null);
}

export async function fetchCustomQuizByCode(rawCode: string): Promise<CustomCodeQuiz | null> {
  const code = normalizeQuizCode(rawCode);
  if (!code) return null;

  if (isSupabaseConfigured && supabase) {
    try {
      const { data, error } = await supabase.rpc('get_custom_quiz_by_code', {
        p_code: code,
      });
      if (!error && data) {
        const row = Array.isArray(data) ? data[0] : data;
        if (row && row.id) {
          const questions = normalizeCustomQuestions(row.questions, code);
          if (questions.length > 0) {
            return {
              id: row.id,
              code: normalizeQuizCode(row.code || code),
              parishName: row.parish_name || 'Cuestionario con código',
              title: row.title || 'Cuestionario personalizado',
              description: row.description ?? '',
              allowMultipleAttempts: row.allow_multiple_attempts !== false,
              showPodium: row.show_podium !== false,
              expiresAt: row.expires_at ?? null,
              questions,
            };
          }
        }
      }
    } catch {
      // Fallback a DEMO26 si aplica
    }
  }

  if (code === LOCAL_DEMO_QUIZ.code) {
    return LOCAL_DEMO_QUIZ;
  }

  return null;
}

export async function submitCustomQuizAttempt(input: {
  code: string;
  playerName: string;
  correctCount: number;
  totalQuestions: number;
  durationMs: number;
}): Promise<string> {
  const code = normalizeQuizCode(input.code);
  const cleanName = input.playerName.trim().slice(0, 40) || 'Participante';

  if (isSupabaseConfigured && supabase) {
    try {
      const { data, error } = await supabase.rpc('submit_custom_quiz_attempt', {
        p_code: code,
        p_player_name: cleanName,
        p_correct_count: input.correctCount,
        p_total_questions: input.totalQuestions,
        p_duration_ms: Math.max(0, Math.round(input.durationMs)),
      });
      if (!error && typeof data === 'string') {
        return data;
      }
    } catch {
      // Fallback local abajo
    }
  }

  const localId = `local-att-${Date.now()}`;
  const entry: CustomQuizPodiumEntry = {
    id: localId,
    playerName: cleanName,
    correctCount: input.correctCount,
    totalQuestions: input.totalQuestions,
    durationMs: Math.max(0, Math.round(input.durationMs)),
    createdAt: new Date().toISOString(),
  };
  const prev = localPodiumFallback[code] ?? [];
  localPodiumFallback[code] = [...prev, entry].sort((a, b) => {
    if (b.correctCount !== a.correctCount) return b.correctCount - a.correctCount;
    return a.durationMs - b.durationMs;
  });
  return localId;
}

export async function fetchCustomQuizPodium(rawCode: string): Promise<CustomQuizPodiumEntry[]> {
  const code = normalizeQuizCode(rawCode);
  if (!code) return [];

  if (isSupabaseConfigured && supabase) {
    try {
      const { data, error } = await supabase.rpc('get_custom_quiz_podium', {
        p_code: code,
      });
      if (!error && Array.isArray(data)) {
        return data.map((row) => ({
          id: String(row.id),
          playerName: String(row.player_name || 'Participante'),
          correctCount: Number(row.correct_count ?? 0),
          totalQuestions: Number(row.total_questions ?? 5),
          durationMs: Number(row.duration_ms ?? 0),
          createdAt: String(row.created_at || new Date().toISOString()),
        }));
      }
    } catch {
      // Fallback local abajo
    }
  }

  return localPodiumFallback[code] ?? [];
}
