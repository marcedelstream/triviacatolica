-- ============================================================================
-- Trivia Católica — Migración 018:
-- Moderación de contenido generado por usuarios (App Store, regla 1.2):
--   1. content_reports: denunciar una publicación, una sala o un usuario.
--   2. user_blocks: bloquear a un usuario (sus salas y publicaciones se ocultan).
--   3. El creador de una sala y los admins pueden borrar publicaciones;
--      los admins pueden borrar salas.
--   4. Crear salas ya no exige Plan Pro (el Pro está apagado por ahora).
--
-- 100% idempotente.
-- ============================================================================

-- 1. Denuncias
create table if not exists public.content_reports (
  id uuid primary key default gen_random_uuid(),
  reporter_id uuid references public.profiles(id) on delete set null,
  target_type text not null check (target_type in ('post', 'community', 'user')),
  post_id uuid references public.community_posts(id) on delete set null,
  community_id uuid references public.communities(id) on delete set null,
  reported_user_id uuid references public.profiles(id) on delete set null,
  reported_username text not null default '',
  -- Copia del texto denunciado: queda aunque después se borre la publicación o la sala.
  content_snapshot text not null default '',
  reason text not null check (reason in ('offensive', 'spam', 'harassment', 'other')),
  details text not null default '',
  status text not null default 'open' check (status in ('open', 'resolved', 'dismissed')),
  created_at timestamptz not null default now(),
  resolved_at timestamptz
);

create index if not exists idx_content_reports_status
  on public.content_reports(status, created_at desc);

alter table public.content_reports enable row level security;

drop policy if exists "Usuarios denuncian contenido" on public.content_reports;
create policy "Usuarios denuncian contenido"
  on public.content_reports for insert
  with check (auth.uid() is not null and auth.uid() = reporter_id);

drop policy if exists "Usuarios ven sus denuncias" on public.content_reports;
create policy "Usuarios ven sus denuncias"
  on public.content_reports for select
  using (auth.uid() = reporter_id or public.is_admin());

drop policy if exists "Admins gestionan denuncias" on public.content_reports;
create policy "Admins gestionan denuncias"
  on public.content_reports for update
  using (public.is_admin())
  with check (public.is_admin());

-- 2. Bloqueos entre usuarios
create table if not exists public.user_blocks (
  id uuid primary key default gen_random_uuid(),
  blocker_id uuid not null references public.profiles(id) on delete cascade,
  blocked_id uuid not null references public.profiles(id) on delete cascade,
  blocked_username text not null default '',
  created_at timestamptz not null default now(),
  unique (blocker_id, blocked_id),
  check (blocker_id <> blocked_id)
);

alter table public.user_blocks
  add column if not exists blocked_username text not null default '';

alter table public.user_blocks enable row level security;

drop policy if exists "Usuario ve sus bloqueos" on public.user_blocks;
create policy "Usuario ve sus bloqueos"
  on public.user_blocks for select
  using (auth.uid() = blocker_id or public.is_admin());

drop policy if exists "Usuario bloquea" on public.user_blocks;
create policy "Usuario bloquea"
  on public.user_blocks for insert
  with check (auth.uid() = blocker_id);

drop policy if exists "Usuario desbloquea" on public.user_blocks;
create policy "Usuario desbloquea"
  on public.user_blocks for delete
  using (auth.uid() = blocker_id);

-- 3. Borrar publicaciones y salas
drop policy if exists "Creador o admin borra publicaciones" on public.community_posts;
create policy "Creador o admin borra publicaciones"
  on public.community_posts for delete
  using (
    public.is_admin()
    or auth.uid() = author_id
    or exists (
      select 1 from public.communities c
      where c.id = community_posts.community_id and c.owner_id = auth.uid()
    )
  );

drop policy if exists "Admin borra salas" on public.communities;
create policy "Admin borra salas"
  on public.communities for delete
  using (public.is_admin() or auth.uid() = owner_id);

-- 4. Crear salas sin Plan Pro
drop policy if exists "Usuarios Pro crean salas" on public.communities;
drop policy if exists "Usuarios crean salas" on public.communities;
create policy "Usuarios crean salas"
  on public.communities for insert
  with check (auth.uid() = owner_id);
