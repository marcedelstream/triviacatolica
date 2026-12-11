-- ============================================================================
-- Trivia Católica — Migración 015:
-- Módulo «Código» para Parroquias y Catequesis
--
-- Incluye:
--   1. Tabla public.parish_accounts (cuentas habilitadas de parroquias/catequistas)
--   2. Tabla public.custom_quizzes (cuestionarios personalizados con código único)
--   3. Tabla public.custom_quiz_attempts (intentos y podio interno exclusivo del código)
--   4. Funciones de rol: public.is_parish_creator() y public.get_portal_role()
--   5. RPCs públicos sin fricción (incluso sin login):
--        - get_custom_quiz_by_code(p_code)
--        - submit_custom_quiz_attempt(p_code, p_player_name, ...)
--        - get_custom_quiz_podium(p_code)
--   6. Cuestionario de demostración inicial (código DEMO26)
--
-- 100% idempotente.
-- ============================================================================

-- 1. Cuentas de Parroquias / Catequistas habilitadas en app.triviacatolica.com
create table if not exists public.parish_accounts (
  id uuid primary key default gen_random_uuid(),
  user_id uuid unique references auth.users(id) on delete set null,
  email text unique not null,
  parish_name text not null,
  city text not null default '',
  plan_status text not null default 'trial'
    check (plan_status in ('trial', 'active', 'paused')),
  created_at timestamptz not null default now()
);

alter table public.parish_accounts enable row level security;

-- Vincular user_id si ya existe en auth.users
update public.parish_accounts pa
set user_id = u.id
from auth.users u
where pa.user_id is null
  and lower(pa.email) = lower(u.email);

-- Helper: verdadero si es admin O tiene cuenta activa/trial en parish_accounts
create or replace function public.is_parish_creator()
returns boolean
language sql
security definer
stable
set search_path = public
as $$
  select
    public.is_admin()
    or exists (
      select 1
      from public.parish_accounts pa
      where pa.plan_status in ('trial', 'active')
        and (
          (auth.uid() is not null and pa.user_id = auth.uid())
          or (
            coalesce(auth.jwt() ->> 'email', '') <> ''
            and lower(pa.email) = lower(auth.jwt() ->> 'email')
          )
        )
    );
$$;

grant execute on function public.is_parish_creator() to authenticated;

-- Helper para el login del portal web (app.triviacatolica.com)
create or replace function public.get_portal_role()
returns table (
  role text,
  parish_name text
)
language sql
security definer
stable
set search_path = public
as $$
  select
    case
      when public.is_admin() then 'admin'
      when exists (
        select 1
        from public.parish_accounts pa
        where pa.plan_status in ('trial', 'active')
          and (
            (auth.uid() is not null and pa.user_id = auth.uid())
            or (
              coalesce(auth.jwt() ->> 'email', '') <> ''
              and lower(pa.email) = lower(auth.jwt() ->> 'email')
            )
          )
      ) then 'parish'
      else 'none'
    end as role,
    coalesce(
      (
        select pa.parish_name
        from public.parish_accounts pa
        where pa.plan_status in ('trial', 'active')
          and (
            (auth.uid() is not null and pa.user_id = auth.uid())
            or (
              coalesce(auth.jwt() ->> 'email', '') <> ''
              and lower(pa.email) = lower(auth.jwt() ->> 'email')
            )
          )
        limit 1
      ),
      'Trivia Católica'
    ) as parish_name;
$$;

grant execute on function public.get_portal_role() to authenticated;

drop policy if exists "Admins gestionan parish_accounts" on public.parish_accounts;
create policy "Admins gestionan parish_accounts"
  on public.parish_accounts for all
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Parroquia lee su propia cuenta" on public.parish_accounts;
create policy "Parroquia lee su propia cuenta"
  on public.parish_accounts for select
  using (
    (auth.uid() is not null and user_id = auth.uid())
    or (
      coalesce(auth.jwt() ->> 'email', '') <> ''
      and lower(email) = lower(auth.jwt() ->> 'email')
    )
  );

-- 2. Cuestionarios personalizados con código
create table if not exists public.custom_quizzes (
  id uuid primary key default gen_random_uuid(),
  code text unique not null,
  owner_id uuid references auth.users(id) on delete set null,
  owner_email text,
  parish_name text not null,
  title text not null,
  description text not null default '',
  questions jsonb not null,
  allow_multiple_attempts boolean not null default true,
  show_podium boolean not null default true,
  expires_at timestamptz,
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create unique index if not exists idx_custom_quizzes_code_upper
  on public.custom_quizzes (upper(trim(code)));

create index if not exists idx_custom_quizzes_owner
  on public.custom_quizzes (owner_id, created_at desc);

alter table public.custom_quizzes enable row level security;

drop policy if exists "Admins gestionan todos los custom_quizzes" on public.custom_quizzes;
create policy "Admins gestionan todos los custom_quizzes"
  on public.custom_quizzes for all
  using (public.is_admin())
  with check (public.is_admin());

drop policy if exists "Creador parroquia gestiona sus custom_quizzes" on public.custom_quizzes;
create policy "Creador parroquia gestiona sus custom_quizzes"
  on public.custom_quizzes for all
  using (
    public.is_parish_creator()
    and (
      owner_id = auth.uid()
      or (
        coalesce(auth.jwt() ->> 'email', '') <> ''
        and lower(coalesce(owner_email, '')) = lower(auth.jwt() ->> 'email')
      )
    )
  )
  with check (
    public.is_parish_creator()
    and owner_id = auth.uid()
  );

-- 3. Intentos y podio interno por código (totalmente aislado del Ranking global)
create table if not exists public.custom_quiz_attempts (
  id uuid primary key default gen_random_uuid(),
  quiz_id uuid not null references public.custom_quizzes(id) on delete cascade,
  player_name text not null,
  user_id uuid references auth.users(id) on delete set null,
  correct_count int not null default 0,
  total_questions int not null default 5,
  duration_ms int not null default 0,
  created_at timestamptz not null default now()
);

create index if not exists idx_custom_quiz_attempts_podium
  on public.custom_quiz_attempts (quiz_id, correct_count desc, duration_ms asc, created_at asc);

alter table public.custom_quiz_attempts enable row level security;

drop policy if exists "Admins y creadores leen intentos de sus cuestionarios" on public.custom_quiz_attempts;
create policy "Admins y creadores leen intentos de sus cuestionarios"
  on public.custom_quiz_attempts for select
  using (
    public.is_admin()
    or exists (
      select 1 from public.custom_quizzes q
      where q.id = quiz_id
        and (
          q.owner_id = auth.uid()
          or (
            coalesce(auth.jwt() ->> 'email', '') <> ''
            and lower(coalesce(q.owner_email, '')) = lower(auth.jwt() ->> 'email')
          )
        )
    )
  );

drop policy if exists "Admins y creadores limpian intentos de sus cuestionarios" on public.custom_quiz_attempts;
create policy "Admins y creadores limpian intentos de sus cuestionarios"
  on public.custom_quiz_attempts for delete
  using (
    public.is_admin()
    or exists (
      select 1 from public.custom_quizzes q
      where q.id = quiz_id and q.owner_id = auth.uid()
    )
  );

-- 4. RPC público: buscar cuestionario solo por su código exacto (no lista códigos ajenos)
create or replace function public.get_custom_quiz_by_code(p_code text)
returns table (
  id uuid,
  code text,
  parish_name text,
  title text,
  description text,
  questions jsonb,
  allow_multiple_attempts boolean,
  show_podium boolean,
  expires_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select
    q.id,
    upper(trim(q.code)) as code,
    q.parish_name,
    q.title,
    q.description,
    q.questions,
    q.allow_multiple_attempts,
    q.show_podium,
    q.expires_at
  from public.custom_quizzes q
  where q.is_active = true
    and upper(trim(q.code)) = upper(trim(coalesce(p_code, '')))
    and (q.expires_at is null or q.expires_at >= now())
  limit 1;
$$;

grant execute on function public.get_custom_quiz_by_code(text) to anon, authenticated;

-- 5. RPC público: registrar intento de alumno (funciona incluso sin cuenta)
create or replace function public.submit_custom_quiz_attempt(
  p_code text,
  p_player_name text,
  p_correct_count int,
  p_total_questions int,
  p_duration_ms int
)
returns uuid
language plpgsql
security definer
set search_path = public
as $$
declare
  v_quiz_id uuid;
  v_attempt_id uuid;
  v_clean_name text;
begin
  select q.id into v_quiz_id
  from public.custom_quizzes q
  where q.is_active = true
    and upper(trim(q.code)) = upper(trim(coalesce(p_code, '')))
    and (q.expires_at is null or q.expires_at >= now())
  limit 1;

  if v_quiz_id is null then
    raise exception 'Código de cuestionario no encontrado o vencido.';
  end if;

  v_clean_name := coalesce(nullif(left(trim(p_player_name), 40), ''), 'Participante');

  insert into public.custom_quiz_attempts (
    quiz_id,
    player_name,
    user_id,
    correct_count,
    total_questions,
    duration_ms
  )
  values (
    v_quiz_id,
    v_clean_name,
    auth.uid(),
    greatest(0, least(coalesce(p_correct_count, 0), greatest(1, coalesce(p_total_questions, 1)))),
    greatest(1, coalesce(p_total_questions, 1)),
    greatest(0, coalesce(p_duration_ms, 0))
  )
  returning id into v_attempt_id;

  return v_attempt_id;
end;
$$;

grant execute on function public.submit_custom_quiz_attempt(text, text, int, int, int) to anon, authenticated;

-- 6. RPC público: leer el podio interno de un código (top 30)
create or replace function public.get_custom_quiz_podium(p_code text)
returns table (
  id uuid,
  player_name text,
  correct_count int,
  total_questions int,
  duration_ms int,
  created_at timestamptz
)
language sql
stable
security definer
set search_path = public
as $$
  select
    a.id,
    a.player_name,
    a.correct_count,
    a.total_questions,
    a.duration_ms,
    a.created_at
  from public.custom_quiz_attempts a
  join public.custom_quizzes q on q.id = a.quiz_id
  where q.is_active = true
    and q.show_podium = true
    and upper(trim(q.code)) = upper(trim(coalesce(p_code, '')))
  order by a.correct_count desc, a.duration_ms asc, a.created_at asc
  limit 30;
$$;

grant execute on function public.get_custom_quiz_podium(text) to anon, authenticated;

-- 7. Cuestionario de demostración listo para probar (código: DEMO26)
insert into public.custom_quizzes (
  id,
  code,
  owner_email,
  parish_name,
  title,
  description,
  questions,
  allow_multiple_attempts,
  show_podium,
  is_active
)
values (
  '77777777-7777-4777-8777-777777777701',
  'DEMO26',
  'marce.escobar22@gmail.com',
  'Parroquia San José · Catequesis',
  'Encuentro de Confirmación — Los dones del Espíritu',
  'Cuestionario de prueba para mostrar a parroquias y catequistas cómo funciona el Modo Código con podio interno.',
  '[
    {
      "id": "demo26-q1",
      "prompt": "¿Cuántos son los dones del Espíritu Santo que recibimos con plenitud en la Confirmación?",
      "options": ["Siete dones", "Cinco dones", "Tres dones", "Doce dones"],
      "correctIndex": 0,
      "explanation": "Los siete dones del Espíritu Santo son sabiduría, entendimiento, consejo, fortaleza, ciencia, piedad y temor de Dios.",
      "sourceRef": "Is 11,2 · CIC 1831"
    },
    {
      "id": "demo26-q2",
      "prompt": "¿Con qué aceite consagrado unge el obispo la frente del confirmando?",
      "options": ["Óleo de los enfermos", "Santo Crisma", "Aceite de oliva común", "Óleo de los catecúmenos"],
      "correctIndex": 1,
      "explanation": "El Santo Crisma, perfumado y consagrado por el obispo en la Misa Crismal, simboliza la consagración de Cristo.",
      "sourceRef": "CIC 1297"
    },
    {
      "id": "demo26-q3",
      "prompt": "¿Qué palabras pronuncia el ministro al hacer la señal de la cruz en la frente durante la Confirmación?",
      "options": [
        "Yo te bautizo en el nombre del Padre",
        "La paz esté contigo siempre",
        "Recibe por esta señal el Don del Espíritu Santo",
        "Vayan en paz a anunciar el Evangelio"
      ],
      "correctIndex": 2,
      "explanation": "Es la fórmula esencial del sacramento de la Confirmación en el rito latino, acompañada de la unción con el Santo Crisma.",
      "sourceRef": "CIC 1300"
    },
    {
      "id": "demo26-q4",
      "prompt": "¿En qué gran fiesta descendió el Espíritu Santo sobre los Apóstoles y la Virgen María reunidos en el Cenáculo?",
      "options": ["Navidad", "Cuaresma", "Ascensión", "Pentecostés"],
      "correctIndex": 3,
      "explanation": "En Pentecostés el Espíritu Santo descendió como lenguas de fuego y dio valentía a los Apóstoles para anunciar a Cristo.",
      "sourceRef": "Hch 2,1-4 · CIC 731"
    },
    {
      "id": "demo26-q5",
      "prompt": "¿Cuál es la misión principal de un joven confirmado en su parroquia y en su vida diaria?",
      "options": [
        "Ser testigo alegre de Jesús con sus palabras y su vida",
        "Dejar de participar en la comunidad porque ya terminó catequesis",
        "Guardar su fe solo en secreto sin ayudar a nadie",
        "Aprender fechas de memoria sin practicar la caridad"
      ],
      "correctIndex": 0,
      "explanation": "La Confirmación no es una despedida de la parroquia, sino el envío a vivir y compartir la fe con madurez y alegría.",
      "sourceRef": "Hch 1,8 · CIC 1303"
    }
  ]'::jsonb,
  true,
  true,
  true
)
on conflict (code) do nothing;
