// ============================================================================
// Supabase Edge Function: generate-custom-quiz
// Asistente IA para catequistas y parroquias en app.triviacatolica.com
//
// Genera un borrador editable de cuestionario católico fiel al Catecismo (CIC)
// y a las Sagradas Escrituras usando Gemini Structured Outputs.
//
// Seguridad:
//   - Requiere JWT de un usuario autenticado que pase public.is_parish_creator()
//     (administradores en admin_users o parroquias activas/trial en parish_accounts).
//
// Secretos requeridos en Supabase:
//   - GEMINI_API_KEY
//   - GEMINI_MODEL (opcional, por defecto: gemini-2.5-flash)
// ============================================================================

import { createClient } from 'https://esm.sh/@supabase/supabase-js@2';

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
};

function jsonResponse(payload: unknown, status = 200): Response {
  return new Response(JSON.stringify(payload), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });
}

interface GeneratedQuestion {
  id: string;
  prompt: string;
  options: [string, string, string, string];
  correctIndex: 0 | 1 | 2 | 3;
  explanation: string;
  sourceRef: string;
}

interface GeneratedQuizResponse {
  title: string;
  description: string;
  questions: GeneratedQuestion[];
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }

  if (req.method !== 'POST') {
    return jsonResponse({ error: 'Método no permitido' }, 405);
  }

  try {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) {
      return jsonResponse({ error: 'Falta encabezado de autorización.' }, 401);
    }

    const supabaseUrl = Deno.env.get('SUPABASE_URL') ?? '';
    const supabaseAnonKey = Deno.env.get('SUPABASE_ANON_KEY') ?? '';
    if (!supabaseUrl || !supabaseAnonKey) {
      return jsonResponse({ error: 'Configuración de Supabase incompleta.' }, 500);
    }

    const userClient = createClient(supabaseUrl, supabaseAnonKey, {
      global: { headers: { Authorization: authHeader } },
    });

    const { data: canCreate, error: roleError } = await userClient.rpc('is_parish_creator');
    if (roleError || !canCreate) {
      return jsonResponse(
        { error: 'Tu cuenta no tiene permiso para generar cuestionarios de parroquia.' },
        403
      );
    }

    const body = (await req.json()) as {
      topic?: string;
      ageGroup?: string;
      count?: number;
      parishName?: string;
    };

    const topic = (body.topic ?? '').trim();
    const ageGroup = (body.ageGroup ?? 'Toda la comunidad parroquial').trim();
    const parishName = (body.parishName ?? 'Mi Parroquia').trim();
    const count = Math.min(20, Math.max(3, Number(body.count ?? 8) || 8));

    if (topic.length < 3) {
      return jsonResponse({ error: 'Indicá un tema de al menos 3 caracteres.' }, 400);
    }

    const geminiApiKey = Deno.env.get('GEMINI_API_KEY') ?? '';
    const geminiModel = Deno.env.get('GEMINI_MODEL') ?? 'gemini-2.5-flash';
    if (!geminiApiKey) {
      return jsonResponse(
        {
          error:
            'Falta configurar el secreto GEMINI_API_KEY en Supabase Edge Functions para activar el asistente IA.',
        },
        503
      );
    }

    const systemPrompt = [
      'Sos un catequista católico experto en Sagrada Escritura, Liturgia y el Catecismo de la Iglesia Católica (CIC).',
      'Tu tarea es redactar un cuestionario de opción múltiple en español latinoamericano claro, cálido y preciso doctrinalmente.',
      'Reglas estrictas:',
      '- Exactamente 4 opciones breves por pregunta, con UNA sola respuesta claramente correcta.',
      '- Variá el índice de la respuesta correcta (0, 1, 2, 3) de forma equilibrada.',
      '- Cada pregunta debe incluir una explicación pastoral clara (1 o 2 frases) y una cita real y verificable de la Biblia o del CIC (ej. "CIC 1213 · Mt 28,19"). Nunca inventes números de CIC ni versículos inexistentes.',
      '- Adaptá el vocabulario y la dificultad al público indicado.',
    ].join('\n');

    const userPrompt = `Creá un cuestionario de exactamente ${count} preguntas para "${parishName}" sobre el tema: "${topic}". Público objetivo: ${ageGroup}.`;

    const geminiUrl = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(
      geminiModel
    )}:generateContent?key=${encodeURIComponent(geminiApiKey)}`;

    const aiRes = await fetch(geminiUrl, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: AbortSignal.timeout(45000),
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: systemPrompt }] },
        contents: [{ role: 'user', parts: [{ text: userPrompt }] }],
        generationConfig: {
          temperature: 0.5,
          responseMimeType: 'application/json',
          responseSchema: {
            type: 'OBJECT',
            properties: {
              title: { type: 'STRING' },
              description: { type: 'STRING' },
              questions: {
                type: 'ARRAY',
                items: {
                  type: 'OBJECT',
                  properties: {
                    prompt: { type: 'STRING' },
                    options: {
                      type: 'ARRAY',
                      items: { type: 'STRING' },
                    },
                    correctIndex: { type: 'INTEGER' },
                    explanation: { type: 'STRING' },
                    sourceRef: { type: 'STRING' },
                  },
                  required: ['prompt', 'options', 'correctIndex', 'explanation', 'sourceRef'],
                },
              },
            },
            required: ['title', 'description', 'questions'],
          },
        },
      }),
    });

    if (!aiRes.ok) {
      const errText = await aiRes.text();
      console.error('Gemini API error:', aiRes.status, errText);
      return jsonResponse(
        { error: `El proveedor de IA respondió con error (${aiRes.status}). Intentá nuevamente.` },
        502
      );
    }

    const aiJson = (await aiRes.json()) as {
      candidates?: Array<{ content?: { parts?: Array<{ text?: string }> } }>;
    };
    const rawText = aiJson.candidates?.[0]?.content?.parts?.[0]?.text ?? '';
    if (!rawText) {
      return jsonResponse({ error: 'La IA devolvió una respuesta vacía.' }, 502);
    }

    const parsed = JSON.parse(rawText) as Partial<GeneratedQuizResponse>;
    const normalizedQuestions: GeneratedQuestion[] = (parsed.questions ?? [])
      .slice(0, 20)
      .filter((q) => q && typeof q.prompt === 'string' && Array.isArray(q.options) && q.options.length >= 4)
      .map((q, idx) => {
        const opts = q.options.slice(0, 4).map((o) => String(o).trim()) as [
          string,
          string,
          string,
          string,
        ];
        const ci = [0, 1, 2, 3].includes(Number(q.correctIndex))
          ? (Number(q.correctIndex) as 0 | 1 | 2 | 3)
          : 0;
        return {
          id: `ai-${Date.now()}-${idx + 1}`,
          prompt: String(q.prompt).trim(),
          options: opts,
          correctIndex: ci,
          explanation: String(q.explanation ?? '').trim(),
          sourceRef: String(q.sourceRef ?? '').trim(),
        };
      });

    if (normalizedQuestions.length === 0) {
      return jsonResponse({ error: 'No se pudieron estructurar las preguntas generadas.' }, 502);
    }

    return jsonResponse({
      title: String(parsed.title ?? topic).trim(),
      description: String(parsed.description ?? `Cuestionario para ${ageGroup}`).trim(),
      questions: normalizedQuestions,
    });
  } catch (err) {
    console.error('generate-custom-quiz error:', err);
    return jsonResponse(
      { error: err instanceof Error ? err.message : 'Error interno generando el cuestionario.' },
      500
    );
  }
});
