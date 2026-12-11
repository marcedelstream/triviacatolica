import {
  Check,
  Church,
  Copy,
  Download,
  Edit3,
  KeyRound,
  Plus,
  Printer,
  QrCode,
  RefreshCw,
  Sparkles,
  Trash2,
  Trophy,
  X,
} from 'lucide-react';
import QRCode from 'qrcode';
import { useEffect, useState, type FormEvent } from 'react';

import { supabase } from '../lib/supabase';

interface CustomQuestionDraft {
  id: string;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  explanation: string;
  sourceRef: string;
}

interface CustomQuizRow {
  id: string;
  code: string;
  title: string;
  description: string;
  parish_name: string;
  owner_id: string | null;
  owner_email: string | null;
  questions: CustomQuestionDraft[];
  is_active: boolean;
  show_podium: boolean;
  expires_at: string | null;
  created_at: string;
}

interface AttemptRow {
  id: string;
  quiz_id: string;
  player_name: string;
  correct_count: number;
  total_questions: number;
  duration_ms: number;
  created_at: string;
}

interface ParishAccountRow {
  id: string;
  email: string;
  parish_name: string;
  city: string;
  plan_status: 'trial' | 'active' | 'paused';
  created_at: string;
}

interface CustomQuizzesPageProps {
  isAdmin: boolean;
  defaultParishName?: string;
  userEmail?: string;
}

const APP_BASE_URL = 'https://triviacatolica.com/play/codigo-';

function normalizeCode(raw: string): string {
  return raw
    .trim()
    .toUpperCase()
    .replace(/[^A-Z0-9_-]/g, '')
    .slice(0, 16);
}

function generateRandomCode(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let out = 'CAT';
  for (let i = 0; i < 4; i += 1) {
    out += chars[Math.floor(Math.random() * chars.length)];
  }
  return out;
}

function createEmptyQuestion(index: number): CustomQuestionDraft {
  return {
    id: `q-${Date.now()}-${index}`,
    prompt: '',
    options: ['', '', '', ''],
    correctIndex: 0,
    explanation: '',
    sourceRef: '',
  };
}

function formatDuration(ms: number): string {
  const totalSec = Math.max(1, Math.round(ms / 1000));
  if (totalSec < 60) return `${totalSec}s`;
  const mins = Math.floor(totalSec / 60);
  const secs = totalSec % 60;
  return secs > 0 ? `${mins}m ${secs}s` : `${mins}m`;
}

export function CustomQuizzesPage({
  isAdmin,
  defaultParishName = '',
  userEmail = '',
}: CustomQuizzesPageProps) {
  const [subTab, setSubTab] = useState<'quizzes' | 'parishes'>('quizzes');
  const [quizzes, setQuizzes] = useState<CustomQuizRow[]>([]);
  const [attemptCounts, setAttemptCounts] = useState<Record<string, number>>({});
  const [parishes, setParishes] = useState<ParishAccountRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(
    null
  );

  // Editor modal state
  const [editorOpen, setEditorOpen] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [formCode, setFormCode] = useState('');
  const [formParish, setFormParish] = useState(defaultParishName);
  const [formTitle, setFormTitle] = useState('');
  const [formDesc, setFormDesc] = useState('');
  const [formExpiresAt, setFormExpiresAt] = useState('');
  const [formShowPodium, setFormShowPodium] = useState(true);
  const [formIsActive, setFormIsActive] = useState(true);
  const [formQuestions, setFormQuestions] = useState<CustomQuestionDraft[]>([
    createEmptyQuestion(1),
  ]);
  const [savingQuiz, setSavingQuiz] = useState(false);

  // AI Catechist generator state inside editor
  const [aiTopic, setAiTopic] = useState('');
  const [aiAgeGroup, setAiAgeGroup] = useState('Adolescentes / Confirmación');
  const [aiCount, setAiCount] = useState(8);
  const [generatingAi, setGeneratingAi] = useState(false);
  const [aiError, setAiError] = useState<string | null>(null);

  // QR modal state
  const [qrQuiz, setQrQuiz] = useState<CustomQuizRow | null>(null);
  const [qrDataUrl, setQrDataUrl] = useState<string>('');
  const [copiedType, setCopiedType] = useState<'link' | 'code' | null>(null);

  // Podium modal state
  const [podiumQuiz, setPodiumQuiz] = useState<CustomQuizRow | null>(null);
  const [podiumRows, setPodiumRows] = useState<AttemptRow[]>([]);
  const [loadingPodium, setLoadingPodium] = useState(false);

  // Parish account form (admin only)
  const [newParishEmail, setNewParishEmail] = useState('');
  const [newParishName, setNewParishName] = useState('');
  const [newParishCity, setNewParishCity] = useState('');
  const [newParishStatus, setNewParishStatus] = useState<'trial' | 'active' | 'paused'>('active');
  const [savingParish, setSavingParish] = useState(false);

  const loadQuizzes = async () => {
    if (!supabase) return;
    setLoading(true);
    const { data, error } = await supabase
      .from('custom_quizzes')
      .select('*')
      .order('created_at', { ascending: false });

    if (error) {
      setNotice({
        type: 'error',
        text: `No se pudieron cargar los cuestionarios (${error.message}). Ejecutá la Migración 015 en Supabase.`,
      });
      setLoading(false);
      return;
    }

    const list = (data ?? []) as CustomQuizRow[];
    setQuizzes(list);

    if (list.length > 0) {
      const ids = list.map((q) => q.id);
      const { data: attemptsData } = await supabase
        .from('custom_quiz_attempts')
        .select('quiz_id')
        .in('quiz_id', ids);
      const counts: Record<string, number> = {};
      for (const row of (attemptsData ?? []) as { quiz_id: string }[]) {
        counts[row.quiz_id] = (counts[row.quiz_id] ?? 0) + 1;
      }
      setAttemptCounts(counts);
    } else {
      setAttemptCounts({});
    }
    setLoading(false);
  };

  const loadParishes = async () => {
    if (!supabase || !isAdmin) return;
    const { data } = await supabase
      .from('parish_accounts')
      .select('*')
      .order('created_at', { ascending: false });
    setParishes((data ?? []) as ParishAccountRow[]);
  };

  useEffect(() => {
    void loadQuizzes();
    if (isAdmin) {
      void loadParishes();
    }
  }, [isAdmin]);

  const openCreateModal = () => {
    setEditingId(null);
    setFormCode(generateRandomCode());
    setFormParish(defaultParishName || 'Mi Parroquia');
    setFormTitle('');
    setFormDesc('');
    setFormExpiresAt('');
    setFormShowPodium(true);
    setFormIsActive(true);
    setFormQuestions([createEmptyQuestion(1), createEmptyQuestion(2), createEmptyQuestion(3)]);
    setAiTopic('');
    setAiError(null);
    setEditorOpen(true);
  };

  const openEditModal = (quiz: CustomQuizRow) => {
    setEditingId(quiz.id);
    setFormCode(quiz.code);
    setFormParish(quiz.parish_name);
    setFormTitle(quiz.title);
    setFormDesc(quiz.description ?? '');
    setFormExpiresAt(quiz.expires_at ? quiz.expires_at.slice(0, 10) : '');
    setFormShowPodium(quiz.show_podium);
    setFormIsActive(quiz.is_active);
    const parsedQuestions =
      Array.isArray(quiz.questions) && quiz.questions.length > 0
        ? quiz.questions.map((q, idx) => ({
            id: q.id || `q-${idx + 1}`,
            prompt: q.prompt || '',
            options: [
              q.options?.[0] ?? '',
              q.options?.[1] ?? '',
              q.options?.[2] ?? '',
              q.options?.[3] ?? '',
            ] as [string, string, string, string],
            correctIndex: ([0, 1, 2, 3].includes(Number(q.correctIndex))
              ? Number(q.correctIndex)
              : 0) as 0 | 1 | 2 | 3,
            explanation: q.explanation || '',
            sourceRef: q.sourceRef || '',
          }))
        : [createEmptyQuestion(1)];
    setFormQuestions(parsedQuestions);
    setAiError(null);
    setEditorOpen(true);
  };

  const handleGenerateWithAi = async () => {
    if (!supabase) return;
    if (!aiTopic.trim()) {
      setAiError('Escribí el tema de catequesis o encuentro (ej. "Los Sacramentos").');
      return;
    }
    setGeneratingAi(true);
    setAiError(null);

    const { data, error } = await supabase.functions.invoke('generate-custom-quiz', {
      body: {
        topic: aiTopic.trim(),
        ageGroup: aiAgeGroup,
        count: aiCount,
        parishName: formParish.trim() || defaultParishName || 'Mi Parroquia',
      },
    });

    setGeneratingAi(false);
    if (error) {
      setAiError(
        `No se pudo invocar generate-custom-quiz (${error.message}). Desplegá la Edge Function con GEMINI_API_KEY en Supabase.`
      );
      return;
    }

    const payload = data as {
      title?: string;
      description?: string;
      questions?: CustomQuestionDraft[];
      error?: string;
    };

    if (payload?.error || !Array.isArray(payload?.questions) || payload.questions.length === 0) {
      setAiError(payload?.error || 'La IA no devolvió preguntas válidas. Probá con otro tema.');
      return;
    }

    if (payload.title) setFormTitle(payload.title);
    if (payload.description) setFormDesc(payload.description);
    setFormQuestions(
      payload.questions.map((q, idx) => ({
        id: q.id || `ai-${Date.now()}-${idx + 1}`,
        prompt: q.prompt || '',
        options: [
          q.options?.[0] ?? '',
          q.options?.[1] ?? '',
          q.options?.[2] ?? '',
          q.options?.[3] ?? '',
        ] as [string, string, string, string],
        correctIndex: ([0, 1, 2, 3].includes(Number(q.correctIndex))
          ? Number(q.correctIndex)
          : 0) as 0 | 1 | 2 | 3,
        explanation: q.explanation || '',
        sourceRef: q.sourceRef || '',
      }))
    );
  };

  const handleSaveQuiz = async (e: FormEvent) => {
    e.preventDefault();
    if (!supabase) return;

    const cleanCode = normalizeCode(formCode);
    if (cleanCode.length < 3) {
      setNotice({ type: 'error', text: 'El código debe tener al menos 3 letras o números.' });
      return;
    }
    if (!formTitle.trim() || !formParish.trim()) {
      setNotice({ type: 'error', text: 'Completá el título y el nombre de la parroquia.' });
      return;
    }

    const cleanedQuestions = formQuestions
      .map((q, idx) => ({
        id: q.id || `q-${idx + 1}`,
        prompt: q.prompt.trim(),
        options: q.options.map((o) => o.trim()) as [string, string, string, string],
        correctIndex: q.correctIndex,
        explanation: q.explanation.trim() || 'Respuesta correcta según la enseñanza de la Iglesia.',
        sourceRef: q.sourceRef.trim() || 'Catequesis parroquial',
      }))
      .filter((q) => q.prompt.length > 0);

    if (cleanedQuestions.length === 0) {
      setNotice({ type: 'error', text: 'Agregá al menos una pregunta completa.' });
      return;
    }

    const hasIncompleteOption = cleanedQuestions.some((q) =>
      q.options.some((opt) => opt.length === 0)
    );
    if (hasIncompleteOption) {
      setNotice({
        type: 'error',
        text: 'Todas las preguntas deben tener las 4 opciones (A, B, C y D) completas.',
      });
      return;
    }

    setSavingQuiz(true);
    setNotice(null);

    const { data: authData } = await supabase.auth.getUser();
    const expiresIso = formExpiresAt ? new Date(`${formExpiresAt}T23:59:59Z`).toISOString() : null;

    const payload = {
      code: cleanCode,
      title: formTitle.trim(),
      description: formDesc.trim(),
      parish_name: formParish.trim(),
      questions: cleanedQuestions,
      is_active: formIsActive,
      show_podium: formShowPodium,
      expires_at: expiresIso,
      updated_at: new Date().toISOString(),
      ...(editingId
        ? {}
        : {
            owner_id: authData.user?.id ?? null,
            owner_email: userEmail || authData.user?.email || null,
          }),
    };

    const { error } = editingId
      ? await supabase.from('custom_quizzes').update(payload).eq('id', editingId)
      : await supabase.from('custom_quizzes').insert(payload);

    setSavingQuiz(false);

    if (error) {
      setNotice({
        type: 'error',
        text: error.message.includes('unique')
          ? `El código ${cleanCode} ya está en uso. Elegí otro código.`
          : `Error al guardar: ${error.message}`,
      });
      return;
    }

    setEditorOpen(false);
    setNotice({
      type: 'success',
      text: editingId
        ? `Cuestionario ${cleanCode} actualizado.`
        : `Cuestionario ${cleanCode} creado. ¡Ya podés proyectar el QR!`,
    });
    await loadQuizzes();
  };

  const handleToggleQuizActive = async (quiz: CustomQuizRow) => {
    if (!supabase) return;
    await supabase
      .from('custom_quizzes')
      .update({ is_active: !quiz.is_active })
      .eq('id', quiz.id);
    await loadQuizzes();
  };

  const handleDeleteQuiz = async (quiz: CustomQuizRow) => {
    if (!supabase) return;
    if (!window.confirm(`¿Eliminar el cuestionario ${quiz.code} (${quiz.title}) y su podio?`)) {
      return;
    }
    await supabase.from('custom_quizzes').delete().eq('id', quiz.id);
    setNotice({ type: 'info', text: `Se eliminó el cuestionario ${quiz.code}.` });
    await loadQuizzes();
  };

  const handleOpenQr = async (quiz: CustomQuizRow) => {
    setQrQuiz(quiz);
    setCopiedType(null);
    const url = `${APP_BASE_URL}${quiz.code}`;
    try {
      const dataUrl = await QRCode.toDataURL(url, {
        width: 320,
        margin: 2,
        color: { dark: '#1B1F2A', light: '#FFFFFF' },
      });
      setQrDataUrl(dataUrl);
    } catch {
      setQrDataUrl('');
    }
  };

  const handleCopyText = async (text: string, type: 'link' | 'code') => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedType(type);
      setTimeout(() => setCopiedType(null), 2200);
    } catch {
      // ignore clipboard error
    }
  };

  const loadPodiumForQuiz = async (quiz: CustomQuizRow) => {
    if (!supabase) return;
    setLoadingPodium(true);
    const { data } = await supabase
      .from('custom_quiz_attempts')
      .select('*')
      .eq('quiz_id', quiz.id)
      .order('correct_count', { ascending: false })
      .order('duration_ms', { ascending: true })
      .order('created_at', { ascending: true })
      .limit(100);
    setPodiumRows((data ?? []) as AttemptRow[]);
    setLoadingPodium(false);
  };

  const handleOpenPodium = async (quiz: CustomQuizRow) => {
    setPodiumQuiz(quiz);
    await loadPodiumForQuiz(quiz);
  };

  const handleResetPodium = async () => {
    if (!supabase || !podiumQuiz) return;
    if (
      !window.confirm(
        `¿Reiniciar el podio de ${podiumQuiz.code}? Se borrarán todas las respuestas registradas para iniciar un nuevo grupo.`
      )
    ) {
      return;
    }
    await supabase.from('custom_quiz_attempts').delete().eq('quiz_id', podiumQuiz.id);
    await loadPodiumForQuiz(podiumQuiz);
    await loadQuizzes();
  };

  const handleCreateParish = async (e: FormEvent) => {
    e.preventDefault();
    if (!supabase || !isAdmin) return;
    if (!newParishEmail.trim() || !newParishName.trim()) return;

    setSavingParish(true);
    setNotice(null);
    const { error } = await supabase.from('parish_accounts').insert({
      email: newParishEmail.trim().toLowerCase(),
      parish_name: newParishName.trim(),
      city: newParishCity.trim(),
      plan_status: newParishStatus,
    });
    setSavingParish(false);

    if (error) {
      setNotice({ type: 'error', text: `No se pudo crear la cuenta: ${error.message}` });
      return;
    }

    setNewParishEmail('');
    setNewParishName('');
    setNewParishCity('');
    setNotice({
      type: 'success',
      text: 'Parroquia habilitada. Creá su usuario/contraseña en Supabase Auth (o enviale invitación) para que ingrese en app.triviacatolica.com.',
    });
    await loadParishes();
  };

  const handleUpdateParishStatus = async (
    row: ParishAccountRow,
    nextStatus: ParishAccountRow['plan_status']
  ) => {
    if (!supabase) return;
    await supabase.from('parish_accounts').update({ plan_status: nextStatus }).eq('id', row.id);
    await loadParishes();
  };

  const handleDeleteParish = async (row: ParishAccountRow) => {
    if (!supabase) return;
    if (!window.confirm(`¿Revocar el acceso de ${row.parish_name} (${row.email})?`)) return;
    await supabase.from('parish_accounts').delete().eq('id', row.id);
    await loadParishes();
  };

  const updateQuestionField = (
    index: number,
    patch: Partial<CustomQuestionDraft>
  ) => {
    setFormQuestions((prev) =>
      prev.map((q, i) => (i === index ? { ...q, ...patch } : q))
    );
  };

  const updateQuestionOption = (qIndex: number, optIndex: 0 | 1 | 2 | 3, value: string) => {
    setFormQuestions((prev) =>
      prev.map((q, i) => {
        if (i !== qIndex) return q;
        const nextOpts = [...q.options] as [string, string, string, string];
        nextOpts[optIndex] = value;
        return { ...q, options: nextOpts };
      })
    );
  };

  return (
    <div>
      <div className="page-header no-print">
        <div>
          <h1 className="page-title">
            {isAdmin ? 'Códigos y Parroquias' : 'Mis Cuestionarios de Catequesis'}
          </h1>
          <p className="page-sub">
            Creá cuestionarios personalizados con código único, proyectá el QR en clase y seguí el
            podio del grupo en vivo.
          </p>
        </div>
        {subTab === 'quizzes' ? (
          <button type="button" className="btn btn-primary" onClick={openCreateModal}>
            <Plus size={18} /> Nuevo cuestionario
          </button>
        ) : null}
      </div>

      {isAdmin ? (
        <div className="subtabs no-print">
          <button
            type="button"
            className={`btn btn-sm ${subTab === 'quizzes' ? 'btn-primary' : ''}`}
            onClick={() => setSubTab('quizzes')}
          >
            <KeyRound size={15} /> Cuestionarios ({quizzes.length})
          </button>
          <button
            type="button"
            className={`btn btn-sm ${subTab === 'parishes' ? 'btn-primary' : ''}`}
            onClick={() => setSubTab('parishes')}
          >
            <Church size={15} /> Parroquias habilitadas ({parishes.length})
          </button>
        </div>
      ) : null}

      {notice ? <div className={`alert ${notice.type} no-print`}>{notice.text}</div> : null}

      {subTab === 'quizzes' ? (
        <div className="table-wrap no-print">
          <table>
            <thead>
              <tr>
                <th>Código</th>
                <th>Cuestionario y Parroquia</th>
                <th>Preguntas</th>
                <th>Participantes</th>
                <th>Estado</th>
                <th>Acciones</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan={6}>Cargando cuestionarios…</td>
                </tr>
              ) : quizzes.length === 0 ? (
                <tr>
                  <td colSpan={6}>
                    Todavía no creaste cuestionarios con código. Hacé clic en{' '}
                    <strong>Nuevo cuestionario</strong> para armar el primero.
                  </td>
                </tr>
              ) : (
                quizzes.map((quiz) => {
                  const expired = Boolean(
                    quiz.expires_at && new Date(quiz.expires_at).getTime() < Date.now()
                  );
                  return (
                    <tr key={quiz.id}>
                      <td>
                        <span className="code-badge">{quiz.code}</span>
                      </td>
                      <td>
                        <strong>{quiz.title}</strong>
                        <div style={{ fontSize: 13, color: 'var(--ink2)' }}>
                          {quiz.parish_name}
                          {quiz.expires_at
                            ? ` · Vence ${quiz.expires_at.slice(0, 10)}`
                            : ''}
                        </div>
                      </td>
                      <td>{Array.isArray(quiz.questions) ? quiz.questions.length : 0}</td>
                      <td>
                        <span className="chip blue">{attemptCounts[quiz.id] ?? 0}</span>
                      </td>
                      <td>
                        {expired ? (
                          <span className="chip red">Vencido</span>
                        ) : quiz.is_active ? (
                          <span className="chip green">Activo</span>
                        ) : (
                          <span className="chip">Pausado</span>
                        )}
                      </td>
                      <td>
                        <div className="row-actions">
                          <button
                            type="button"
                            className="btn btn-sm btn-soft"
                            onClick={() => void handleOpenQr(quiz)}
                          >
                            <QrCode size={15} /> QR
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => void handleOpenPodium(quiz)}
                          >
                            <Trophy size={15} /> Podio
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => openEditModal(quiz)}
                          >
                            <Edit3 size={15} /> Editar
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm"
                            onClick={() => void handleToggleQuizActive(quiz)}
                          >
                            {quiz.is_active ? 'Pausar' : 'Activar'}
                          </button>
                          <button
                            type="button"
                            className="btn btn-sm btn-danger"
                            onClick={() => void handleDeleteQuiz(quiz)}
                            aria-label="Eliminar cuestionario"
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      ) : (
        <div className="no-print">
          <form className="card" onSubmit={(e) => void handleCreateParish(e)}>
            <h2 className="card-title">Habilitar nueva Parroquia o Catequista</h2>
            <p style={{ marginTop: 0, color: 'var(--ink2)', fontSize: 14 }}>
              Al agregar su correo acá (y crear su contraseña en Supabase Auth), esa parroquia podrá
              ingresar a <code>app.triviacatolica.com</code> y ver únicamente sus propios
              cuestionarios, códigos QR y podios.
            </p>
            <div className="form-grid">
              <div className="field">
                <label className="label">Correo de acceso</label>
                <input
                  type="email"
                  required
                  className="input"
                  placeholder="catequesis@parroquiasanjose.org"
                  value={newParishEmail}
                  onChange={(e) => setNewParishEmail(e.target.value)}
                />
              </div>
              <div className="field">
                <label className="label">Nombre de la parroquia / colegio</label>
                <input
                  required
                  className="input"
                  placeholder="Parroquia San José Obrero"
                  value={newParishName}
                  onChange={(e) => setNewParishName(e.target.value)}
                />
              </div>
              <div className="field">
                <label className="label">Ciudad / Diócesis</label>
                <input
                  className="input"
                  placeholder="Asunción, Paraguay"
                  value={newParishCity}
                  onChange={(e) => setNewParishCity(e.target.value)}
                />
              </div>
              <div className="field">
                <label className="label">Estado del plan</label>
                <select
                  className="select"
                  value={newParishStatus}
                  onChange={(e) =>
                    setNewParishStatus(e.target.value as 'trial' | 'active' | 'paused')
                  }
                >
                  <option value="trial">Prueba gratuita (Trial)</option>
                  <option value="active">Activa (Suscripción al día)</option>
                  <option value="paused">Pausada (Sin acceso)</option>
                </select>
              </div>
            </div>
            <div style={{ marginTop: 14 }}>
              <button type="submit" className="btn btn-primary" disabled={savingParish}>
                <Plus size={16} /> {savingParish ? 'Guardando…' : 'Habilitar parroquia'}
              </button>
            </div>
          </form>

          <div className="table-wrap" style={{ marginTop: 16 }}>
            <table>
              <thead>
                <tr>
                  <th>Parroquia</th>
                  <th>Correo</th>
                  <th>Ciudad</th>
                  <th>Estado</th>
                  <th>Acciones</th>
                </tr>
              </thead>
              <tbody>
                {parishes.length === 0 ? (
                  <tr>
                    <td colSpan={5}>Todavía no hay parroquias registradas.</td>
                  </tr>
                ) : (
                  parishes.map((row) => (
                    <tr key={row.id}>
                      <td>
                        <strong>{row.parish_name}</strong>
                      </td>
                      <td>{row.email}</td>
                      <td>{row.city || '—'}</td>
                      <td>
                        <span
                          className={`chip ${
                            row.plan_status === 'active'
                              ? 'green'
                              : row.plan_status === 'trial'
                                ? 'gold'
                                : 'red'
                          }`}
                        >
                          {row.plan_status === 'active'
                            ? 'Activa'
                            : row.plan_status === 'trial'
                              ? 'Prueba'
                              : 'Pausada'}
                        </span>
                      </td>
                      <td>
                        <div className="row-actions">
                          {row.plan_status !== 'active' ? (
                            <button
                              type="button"
                              className="btn btn-sm btn-soft"
                              onClick={() => void handleUpdateParishStatus(row, 'active')}
                            >
                              Activar
                            </button>
                          ) : null}
                          {row.plan_status !== 'paused' ? (
                            <button
                              type="button"
                              className="btn btn-sm"
                              onClick={() => void handleUpdateParishStatus(row, 'paused')}
                            >
                              Pausar
                            </button>
                          ) : null}
                          <button
                            type="button"
                            className="btn btn-sm btn-danger"
                            onClick={() => void handleDeleteParish(row)}
                          >
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Modal Crear / Editar Cuestionario */}
      {editorOpen ? (
        <div className="modal-backdrop no-print">
          <form
            className="modal-panel"
            style={{ maxWidth: 860 }}
            onSubmit={(e) => void handleSaveQuiz(e)}
          >
            <div className="modal-head">
              <h2>{editingId ? `Editar código ${formCode}` : 'Nuevo cuestionario por código'}</h2>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setEditorOpen(false)}
                aria-label="Cerrar"
              >
                <X size={16} />
              </button>
            </div>

            {/* Asistente IA para catequistas */}
            <div className="ai-box">
              <div className="ai-box-head">
                <Sparkles size={18} />
                <span>Asistente IA para catequistas (generá un borrador editable al instante)</span>
              </div>
              {aiError ? <div className="alert error">{aiError}</div> : null}
              <div className="form-grid">
                <div className="field full">
                  <label className="label">Tema del encuentro o cita bíblica</label>
                  <input
                    className="input"
                    placeholder="Ej. Los 7 Sacramentos, Parábola del Hijo Pródigo, Preparación para Confirmación…"
                    value={aiTopic}
                    onChange={(e) => setAiTopic(e.target.value)}
                  />
                </div>
                <div className="field">
                  <label className="label">Público / Edad</label>
                  <select
                    className="select"
                    value={aiAgeGroup}
                    onChange={(e) => setAiAgeGroup(e.target.value)}
                  >
                    <option value="Niños de Primera Comunión (8 a 11 años)">
                      Niños · Primera Comunión (8-11)
                    </option>
                    <option value="Adolescentes / Confirmación">
                      Adolescentes · Confirmación
                    </option>
                    <option value="Jóvenes universitarios / Pastoral juvenil">
                      Jóvenes · Pastoral juvenil
                    </option>
                    <option value="Adultos y matrimonios">Adultos y matrimonios</option>
                    <option value="Toda la comunidad parroquial">Toda la comunidad</option>
                  </select>
                </div>
                <div className="field">
                  <label className="label">Cantidad de preguntas</label>
                  <select
                    className="select"
                    value={aiCount}
                    onChange={(e) => setAiCount(Number(e.target.value))}
                  >
                    <option value={5}>5 preguntas</option>
                    <option value={8}>8 preguntas</option>
                    <option value={10}>10 preguntas</option>
                    <option value={12}>12 preguntas</option>
                    <option value={15}>15 preguntas</option>
                  </select>
                </div>
              </div>
              <div style={{ marginTop: 12 }}>
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  disabled={generatingAi}
                  onClick={() => void handleGenerateWithAi()}
                >
                  <Sparkles size={15} />{' '}
                  {generatingAi ? 'Generando preguntas con IA…' : 'Generar borrador con IA'}
                </button>
              </div>
            </div>

            <div className="form-grid">
              <div className="field">
                <label className="label">Código de acceso</label>
                <div style={{ display: 'flex', gap: 8 }}>
                  <input
                    required
                    className="input"
                    style={{ textTransform: 'uppercase', fontWeight: 700, letterSpacing: '0.08em' }}
                    value={formCode}
                    onChange={(e) => setFormCode(normalizeCode(e.target.value))}
                    placeholder="EJ: CONFIRMA26"
                  />
                  <button
                    type="button"
                    className="btn btn-sm"
                    onClick={() => setFormCode(generateRandomCode())}
                  >
                    Al azar
                  </button>
                </div>
              </div>

              <div className="field">
                <label className="label">Nombre de la parroquia o grupo</label>
                <input
                  required
                  className="input"
                  value={formParish}
                  onChange={(e) => setFormParish(e.target.value)}
                  placeholder="Parroquia San José · Grupo 2"
                />
              </div>

              <div className="field full">
                <label className="label">Título del cuestionario</label>
                <input
                  required
                  className="input"
                  value={formTitle}
                  onChange={(e) => setFormTitle(e.target.value)}
                  placeholder="Repaso de los Sacramentos"
                />
              </div>

              <div className="field full">
                <label className="label">Descripción breve (opcional)</label>
                <input
                  className="input"
                  value={formDesc}
                  onChange={(e) => setFormDesc(e.target.value)}
                  placeholder="Encuentro del sábado · Primera Comunión"
                />
              </div>

              <div className="field">
                <label className="label">Vencimiento opcional (vacío = sin límite)</label>
                <input
                  type="date"
                  className="input"
                  value={formExpiresAt}
                  onChange={(e) => setFormExpiresAt(e.target.value)}
                />
              </div>

              <div className="field" style={{ justifyContent: 'center', gap: 10 }}>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={formShowPodium}
                    onChange={(e) => setFormShowPodium(e.target.checked)}
                  />
                  <span>Mostrar podio interno al terminar</span>
                </label>
                <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
                  <input
                    type="checkbox"
                    checked={formIsActive}
                    onChange={(e) => setFormIsActive(e.target.checked)}
                  />
                  <span>Cuestionario activo (disponible para jugar)</span>
                </label>
              </div>
            </div>

            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                margin: '20px 0 12px',
              }}
            >
              <h3 style={{ margin: 0 }}>Preguntas ({formQuestions.length}/20)</h3>
              {formQuestions.length < 20 ? (
                <button
                  type="button"
                  className="btn btn-sm btn-soft"
                  onClick={() =>
                    setFormQuestions((prev) => [...prev, createEmptyQuestion(prev.length + 1)])
                  }
                >
                  <Plus size={15} /> Agregar pregunta
                </button>
              ) : null}
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
              {formQuestions.map((q, qIdx) => (
                <div key={q.id} className="question-editor-card">
                  <div className="question-editor-head">
                    <strong>Pregunta {qIdx + 1}</strong>
                    {formQuestions.length > 1 ? (
                      <button
                        type="button"
                        className="btn btn-sm btn-danger"
                        onClick={() =>
                          setFormQuestions((prev) => prev.filter((_, idx) => idx !== qIdx))
                        }
                      >
                        <Trash2 size={14} /> Quitar
                      </button>
                    ) : null}
                  </div>

                  <input
                    required
                    className="input"
                    placeholder="Escribí la consigna de la pregunta…"
                    value={q.prompt}
                    onChange={(e) => updateQuestionField(qIdx, { prompt: e.target.value })}
                  />

                  <div style={{ fontSize: 13, color: 'var(--ink2)' }}>
                    Marcá el círculo de la respuesta correcta (la app mezcla el orden al jugar):
                  </div>

                  {([0, 1, 2, 3] as const).map((optIdx) => (
                    <div key={optIdx} className="option-row">
                      <input
                        type="radio"
                        name={`correct-${q.id}`}
                        className="option-radio"
                        checked={q.correctIndex === optIdx}
                        onChange={() => updateQuestionField(qIdx, { correctIndex: optIdx })}
                        title="Marcar como respuesta correcta"
                      />
                      <input
                        required
                        className="input"
                        placeholder={`Opción ${['A', 'B', 'C', 'D'][optIdx]}`}
                        value={q.options[optIdx]}
                        onChange={(e) => updateQuestionOption(qIdx, optIdx, e.target.value)}
                      />
                    </div>
                  ))}

                  <div className="form-grid">
                    <div className="field">
                      <label className="label">Explicación breve</label>
                      <input
                        className="input"
                        placeholder="Por qué es correcta…"
                        value={q.explanation}
                        onChange={(e) => updateQuestionField(qIdx, { explanation: e.target.value })}
                      />
                    </div>
                    <div className="field">
                      <label className="label">Cita Bíblica o CIC (opcional)</label>
                      <input
                        className="input"
                        placeholder="Ej. CIC 1213 · Mt 28,19"
                        value={q.sourceRef}
                        onChange={(e) => updateQuestionField(qIdx, { sourceRef: e.target.value })}
                      />
                    </div>
                  </div>
                </div>
              ))}
            </div>

            <div
              style={{
                display: 'flex',
                justifyContent: 'flex-end',
                gap: 10,
                marginTop: 20,
              }}
            >
              <button
                type="button"
                className="btn"
                onClick={() => setEditorOpen(false)}
              >
                Cancelar
              </button>
              <button type="submit" className="btn btn-primary" disabled={savingQuiz}>
                {savingQuiz ? 'Guardando…' : 'Guardar cuestionario'}
              </button>
            </div>
          </form>
        </div>
      ) : null}

      {/* Modal QR Proyectable */}
      {qrQuiz ? (
        <div className="modal-backdrop">
          <div className="modal-panel" style={{ maxWidth: 520 }}>
            <div className="modal-head no-print">
              <h2>Proyectar QR y Código</h2>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setQrQuiz(null)}
                aria-label="Cerrar"
              >
                <X size={16} />
              </button>
            </div>

            <div className="qr-stage">
              <span className="chip gold">{qrQuiz.parish_name}</span>
              <h2 style={{ margin: 0 }}>{qrQuiz.title}</h2>
              <div style={{ fontSize: 15, color: 'var(--ink2)' }}>
                Escaneá el QR o entrá a <strong>Trivia Católica → Código</strong> e ingresá:
              </div>

              <div className="qr-code-giant">{qrQuiz.code}</div>

              {qrDataUrl ? (
                <div className="qr-frame">
                  <img
                    src={qrDataUrl}
                    alt={`Código QR para ${qrQuiz.code}`}
                    width={260}
                    height={260}
                    style={{ display: 'block' }}
                  />
                </div>
              ) : null}

              <div className="qr-link-box">{`${APP_BASE_URL}${qrQuiz.code}`}</div>

              <div
                className="row-actions no-print"
                style={{ justifyContent: 'center', marginTop: 8 }}
              >
                <button
                  type="button"
                  className="btn btn-primary btn-sm"
                  onClick={() => void handleCopyText(`${APP_BASE_URL}${qrQuiz.code}`, 'link')}
                >
                  {copiedType === 'link' ? <Check size={15} /> : <Copy size={15} />}{' '}
                  {copiedType === 'link' ? '¡Enlace copiado!' : 'Copiar enlace'}
                </button>
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => void handleCopyText(qrQuiz.code, 'code')}
                >
                  {copiedType === 'code' ? <Check size={15} /> : <Copy size={15} />}{' '}
                  {copiedType === 'code' ? '¡Copiado!' : 'Copiar código'}
                </button>
                {qrDataUrl ? (
                  <a
                    href={qrDataUrl}
                    download={`QR-${qrQuiz.code}.png`}
                    className="btn btn-sm"
                    style={{ textDecoration: 'none' }}
                  >
                    <Download size={15} /> Descargar PNG
                  </a>
                ) : null}
                <button
                  type="button"
                  className="btn btn-sm"
                  onClick={() => window.print()}
                >
                  <Printer size={15} /> Imprimir / Proyectar
                </button>
              </div>
            </div>
          </div>
        </div>
      ) : null}

      {/* Modal Podio en Vivo */}
      {podiumQuiz ? (
        <div className="modal-backdrop no-print">
          <div className="modal-panel" style={{ maxWidth: 680 }}>
            <div className="modal-head">
              <div>
                <h2>Podio en vivo · {podiumQuiz.code}</h2>
                <div style={{ fontSize: 14, color: 'var(--ink2)' }}>
                  {podiumQuiz.parish_name} · {podiumQuiz.title}
                </div>
              </div>
              <button
                type="button"
                className="btn btn-sm"
                onClick={() => setPodiumQuiz(null)}
                aria-label="Cerrar"
              >
                <X size={16} />
              </button>
            </div>

            <div className="toolbar">
              <button
                type="button"
                className="btn btn-primary btn-sm"
                disabled={loadingPodium}
                onClick={() => void loadPodiumForQuiz(podiumQuiz)}
              >
                <RefreshCw size={15} />{' '}
                {loadingPodium ? 'Actualizando…' : 'Actualizar podio'}
              </button>
              <button
                type="button"
                className="btn btn-danger btn-sm"
                disabled={podiumRows.length === 0}
                onClick={() => void handleResetPodium()}
              >
                <Trash2 size={15} /> Reiniciar podio
              </button>
              <span className="chip blue" style={{ marginLeft: 'auto' }}>
                {podiumRows.length} participantes
              </span>
            </div>

            <div className="table-wrap">
              <table>
                <thead>
                  <tr>
                    <th>#</th>
                    <th>Participante</th>
                    <th>Aciertos</th>
                    <th>Tiempo</th>
                  </tr>
                </thead>
                <tbody>
                  {loadingPodium && podiumRows.length === 0 ? (
                    <tr>
                      <td colSpan={4}>Cargando podio…</td>
                    </tr>
                  ) : podiumRows.length === 0 ? (
                    <tr>
                      <td colSpan={4}>
                        Todavía nadie completó este cuestionario. Compartí el código{' '}
                        <strong>{podiumQuiz.code}</strong> o proyectá el QR.
                      </td>
                    </tr>
                  ) : (
                    podiumRows.map((row, idx) => (
                      <tr key={row.id}>
                        <td>
                          <strong>
                            {idx === 0
                              ? '🥇 1'
                              : idx === 1
                                ? '🥈 2'
                                : idx === 2
                                  ? '🥉 3'
                                  : `#${idx + 1}`}
                          </strong>
                        </td>
                        <td>
                          <strong>{row.player_name}</strong>
                        </td>
                        <td>
                          <span className="chip green">
                            {row.correct_count}/{row.total_questions}
                          </span>
                        </td>
                        <td>{formatDuration(row.duration_ms)}</td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      ) : null}
    </div>
  );
}
