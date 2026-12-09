-- ============================================================================
-- Trivia Católica — Migración 015:
-- Desafíos abiertos dentro de salas/comunidades:
--   1. Cualquier miembro (o el creador) de una sala puede lanzar un desafío
--      abierto de 5 preguntas (versus_matches.is_open_challenge = true).
--   2. El desafío aparece en el feed de la sala (community_posts.post_type = 'versus').
--   3. Cualquier otro miembro de la sala puede aceptarlo y jugar las mismas
--      5 preguntas.
--   4. Al finalizar, todos los miembros ven el marcador y el ganador en la sala.
--
-- 100% idempotente.
-- ============================================================================

-- 1. Columnas para desafíos abiertos vinculados a una comunidad
alter table public.versus_matches
  add column if not exists community_id uuid references public.communities(id) on delete cascade;

alter table public.versus_matches
  add column if not exists is_open_challenge boolean not null default false;

create index if not exists idx_versus_matches_community
  on public.versus_matches(community_id, created_at desc)
  where community_id is not null;

-- Actualizar política de UPDATE para permitir que cualquier miembro (distinto al retador)
-- complete un desafío abierto de su sala.
drop policy if exists "Rival completa su turno en versus" on public.versus_matches;
create policy "Rival completa su turno en versus"
  on public.versus_matches for update
  using (
    status = 'waiting_opponent'
    and auth.uid() is not null
    and (
      (
        is_open_challenge = false
        and (
          opponent_id = auth.uid()
          or lower(opponent_username) = lower(
            coalesce((select p.username from public.profiles p where p.id = auth.uid()), '')
          )
        )
      )
      or (
        is_open_challenge = true
        and challenger_id <> auth.uid()
        and (
          community_id is null
          or exists (
            select 1 from public.communities c
            where c.id = versus_matches.community_id
              and (c.is_private = false or c.owner_id = auth.uid())
          )
          or exists (
            select 1 from public.community_members cm
            where cm.community_id = versus_matches.community_id
              and cm.user_id = auth.uid()
          )
        )
      )
    )
  )
  with check (
    status = 'completed'
    and opponent_id = auth.uid()
  );

-- 2. Permitir publicaciones tipo 'versus' en community_posts vinculadas a un duelo
alter table public.community_posts
  add column if not exists versus_match_id uuid references public.versus_matches(id) on delete set null;

create index if not exists idx_community_posts_versus
  on public.community_posts(versus_match_id)
  where versus_match_id is not null;

-- Reemplazar el CHECK constraint de post_type de forma segura e idempotente
do $$
declare
  v_constraint_name text;
begin
  select conname into v_constraint_name
  from pg_constraint
  where conrelid = 'public.community_posts'::regclass
    and contype = 'c'
    and pg_get_constraintdef(oid) like '%post_type%';

  if v_constraint_name is not null then
    execute format('alter table public.community_posts drop constraint %I', v_constraint_name);
  end if;
end $$;

alter table public.community_posts
  add constraint community_posts_post_type_check
  check (post_type in ('message', 'quiz', 'versus'));

-- Política adicional: cualquier miembro puede publicar un post de tipo 'versus'
-- para un desafío abierto que acaba de crear en esa sala.
drop policy if exists "Miembros publican desafíos abiertos en su sala" on public.community_posts;
create policy "Miembros publican desafíos abiertos en su sala"
  on public.community_posts for insert
  with check (
    auth.uid() = author_id
    and post_type = 'versus'
    and versus_match_id is not null
    and exists (
      select 1 from public.versus_matches vm
      where vm.id = versus_match_id
        and vm.challenger_id = auth.uid()
        and vm.community_id = community_posts.community_id
    )
    and (
      exists (
        select 1 from public.communities c
        where c.id = community_posts.community_id
          and (c.owner_id = auth.uid() or c.is_private = false)
      )
      or exists (
        select 1 from public.community_members cm
        where cm.community_id = community_posts.community_id
          and cm.user_id = auth.uid()
      )
    )
  );
