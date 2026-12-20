begin;

-- O perfil continua identificando o usuário. Os vínculos dão acesso por oficina.
create table nexgarage.oficina_usuarios (
  empresa_id uuid not null references nexgarage.empresas (id) on delete cascade,
  usuario_id uuid not null references nexgarage.profiles (id) on delete cascade,
  role nexgarage.papel_usuario not null,
  ativo boolean not null default true,
  primary key (empresa_id, usuario_id)
);
create index idx_ng_oficina_usuarios_usuario on nexgarage.oficina_usuarios (usuario_id, empresa_id);

alter table nexgarage.oficina_usuarios enable row level security;
revoke all on nexgarage.oficina_usuarios from public, anon, authenticated;
grant select, insert, update, delete on nexgarage.oficina_usuarios to service_role;

insert into nexgarage.oficina_usuarios (empresa_id, usuario_id, role, ativo)
select empresa_id, id, role, ativo from nexgarage.profiles;

-- Mantém o provisionamento e os clientes antigos compatíveis na oficina principal.
create function nexgarage.trg_sincronizar_oficina_principal() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into nexgarage.oficina_usuarios (empresa_id, usuario_id, role, ativo)
  values (new.empresa_id, new.id, new.role, new.ativo)
  on conflict (empresa_id, usuario_id) do update set role = excluded.role, ativo = excluded.ativo;
  return new;
end;
$$;
create trigger trg_profiles_oficina_principal
  after insert or update of role, ativo on nexgarage.profiles
  for each row execute function nexgarage.trg_sincronizar_oficina_principal();

alter table nexgarage.empresas add column matriz_id uuid references nexgarage.empresas (id);
create unique index uq_ng_nome_oficina_na_rede
  on nexgarage.empresas (coalesce(matriz_id, id), lower(btrim(nome_fantasia)));

-- O administrador edita os dados comerciais. A rede, os contadores e o
-- status de demonstração são definidos pelas rotinas internas.
revoke update on nexgarage.empresas from authenticated;
grant update (nome_fantasia, razao_social, documento, inscricao_estadual, inscricao_municipal,
  telefone, whatsapp, email, endereco, logo_url, mostrar_endereco, mostrar_telefone,
  mostrar_email, mostrar_logo) on nexgarage.empresas to authenticated;

-- A unidade é fixada por requisição. Um código explícito sem vínculo ativo
-- dá acesso vazio, inclusive quando o usuário tem uma oficina principal.
create or replace function nexgarage.current_empresa_id() returns uuid
language sql stable security definer set search_path = '' as $$
  with contexto as (
    select (select auth.uid()) as usuario,
           nullif(current_setting('request.headers', true), '')::jsonb ->> 'x-nexgarage-oficina' as oficina
  )
  select v.empresa_id
    from contexto c
    join nexgarage.profiles p on p.id = c.usuario
    join nexgarage.oficina_usuarios v on v.usuario_id = p.id and v.ativo
   where (c.oficina is null and v.empresa_id = p.empresa_id)
      or (c.oficina is not null and v.empresa_id::text = c.oficina);
$$;

create or replace function nexgarage.is_active_user() returns boolean
language sql stable security definer set search_path = '' as $$
  select nexgarage.current_empresa_id() is not null;
$$;

create or replace function nexgarage.tem_papel(p_papeis nexgarage.papel_usuario[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from nexgarage.oficina_usuarios
     where usuario_id = (select auth.uid()) and empresa_id = (select nexgarage.current_empresa_id())
       and ativo and role = any(p_papeis)
  );
$$;

create function nexgarage.minhas_oficinas()
returns table (id uuid, nome_fantasia text, papel nexgarage.papel_usuario, principal boolean)
language sql stable security definer set search_path = '' as $$
  select e.id, e.nome_fantasia, v.role, p.empresa_id = e.id
    from nexgarage.profiles p
    join nexgarage.oficina_usuarios v on v.usuario_id = p.id and v.ativo
    join nexgarage.empresas e on e.id = v.empresa_id
   where p.id = (select auth.uid())
   order by (p.empresa_id = e.id) desc, e.nome_fantasia, e.id;
$$;

create function nexgarage.meu_perfil_na_oficina()
returns table (id uuid, nome text, documento_fiscal text, role nexgarage.papel_usuario, ativo boolean)
language sql stable security definer set search_path = '' as $$
  select p.id, p.nome, p.documento_fiscal, coalesce(v.role, p.role), coalesce(v.ativo, false)
    from nexgarage.profiles p
    left join nexgarage.oficina_usuarios v on v.usuario_id = p.id
      and v.empresa_id = (select nexgarage.current_empresa_id())
   where p.id = (select auth.uid());
$$;

create function nexgarage.usuarios_da_oficina()
returns table (id uuid, nome text, role nexgarage.papel_usuario, ativo boolean, nome_editavel boolean)
language sql stable security definer set search_path = '' as $$
  select p.id, p.nome, v.role, v.ativo, p.empresa_id = v.empresa_id or p.id = (select auth.uid())
    from nexgarage.oficina_usuarios v
    join nexgarage.profiles p on p.id = v.usuario_id
   where v.empresa_id = (select nexgarage.current_empresa_id())
     and (v.usuario_id = (select auth.uid()) or (select nexgarage.is_admin_user()))
   order by p.nome, p.id;
$$;

create function nexgarage.editar_usuario_da_oficina(
  p_usuario uuid, p_nome text, p_role nexgarage.papel_usuario, p_ativo boolean
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_empresa uuid := nexgarage.current_empresa_id();
  v_vinculo nexgarage.oficina_usuarios;
  v_principal uuid;
begin
  if not nexgarage.is_admin_user() or exists (select 1 from nexgarage.empresas where id = v_empresa and is_demo) then
    raise exception 'Somente administradores da oficina podem editar acessos.';
  end if;

  select empresa_id into v_principal from nexgarage.profiles where id = p_usuario for update;
  select * into v_vinculo from nexgarage.oficina_usuarios
   where empresa_id = v_empresa and usuario_id = p_usuario for update;
  if not found then raise exception 'Usuário não vinculado a esta oficina.'; end if;
  if p_usuario = (select auth.uid())
    and (p_role is distinct from v_vinculo.role or p_ativo is distinct from v_vinculo.ativo) then
    raise exception 'Não é possível alterar seu próprio acesso.';
  end if;

  if v_principal = v_empresa then
    update nexgarage.profiles set nome = coalesce(nullif(btrim(p_nome), ''), nome), role = p_role, ativo = p_ativo
     where id = p_usuario;
  else
    update nexgarage.oficina_usuarios set role = p_role, ativo = p_ativo
     where empresa_id = v_empresa and usuario_id = p_usuario;
    if p_usuario = (select auth.uid()) and nullif(btrim(p_nome), '') is not null then
      update nexgarage.profiles set nome = btrim(p_nome) where id = p_usuario;
    end if;
  end if;
end;
$$;

create function nexgarage.vincular_usuario_oficina(
  p_admin uuid, p_empresa uuid, p_usuario uuid, p_nome text, p_role nexgarage.papel_usuario
) returns boolean
language plpgsql set search_path = '' as $$
begin
  perform 1 from nexgarage.oficina_usuarios v
    join nexgarage.empresas e on e.id = v.empresa_id
    where v.empresa_id = p_empresa and v.usuario_id = p_admin and v.role = 'admin' and v.ativo and not e.is_demo
    for share of v;
  if not found then
    raise exception 'Somente administradores da oficina podem vincular usuários.';
  end if;
  insert into nexgarage.profiles (id, empresa_id, nome, role)
  values (p_usuario, p_empresa, btrim(p_nome), p_role)
  on conflict (id) do nothing;
  if found then return true; end if;

  insert into nexgarage.oficina_usuarios (empresa_id, usuario_id, role)
  values (p_empresa, p_usuario, p_role)
  on conflict (empresa_id, usuario_id) do nothing;
  return found;
end;
$$;

create function nexgarage.criar_filial(p_id uuid, p_nome text) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_matriz nexgarage.empresas;
  v_usuario uuid := (select auth.uid());
begin
  if not nexgarage.is_admin_user() then
    raise exception 'Somente administradores da oficina podem cadastrar uma filial.';
  end if;
  if p_id is null or char_length(coalesce(btrim(p_nome), '')) not between 2 and 100 then
    raise exception 'Informe um nome de 2 a 100 caracteres.';
  end if;
  select matriz.* into v_matriz from nexgarage.empresas atual
    join nexgarage.empresas matriz on matriz.id = coalesce(atual.matriz_id, atual.id)
   where atual.id = nexgarage.current_empresa_id() and not atual.is_demo and atual.onboarding_concluido;
  if not found or v_matriz.is_demo then
    raise exception 'A oficina atual precisa estar configurada para cadastrar uma filial.';
  end if;

  insert into nexgarage.empresas (id, nome_fantasia, matriz_id, plano_assinatura, status_assinatura)
  values (p_id, btrim(p_nome), v_matriz.id, v_matriz.plano_assinatura, v_matriz.status_assinatura)
  on conflict (id) do nothing;
  if found then
    insert into nexgarage.oficina_usuarios (empresa_id, usuario_id, role)
    values (p_id, v_usuario, 'admin');
  elsif not exists (
    select 1 from nexgarage.empresas e
    join nexgarage.oficina_usuarios v on v.empresa_id = e.id
    where e.id = p_id and e.matriz_id = v_matriz.id and e.nome_fantasia = btrim(p_nome)
      and v.usuario_id = v_usuario and v.role = 'admin' and v.ativo
  ) then
    raise exception 'Não foi possível identificar a filial criada.';
  end if;
  return p_id;
end;
$$;

create or replace function nexgarage.update_my_profile(p_nome text, p_documento_fiscal text) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_documento text := nexgarage.somente_digitos(p_documento_fiscal);
begin
  if nullif(btrim(p_nome), '') is null then
    raise exception 'Informe o seu nome.';
  end if;
  if v_documento is null or length(v_documento) not in (11, 14) then
    raise exception 'Informe um CPF ou CNPJ válido.';
  end if;
  if not nexgarage.is_active_user() then raise exception 'Perfil ativo não encontrado.'; end if;

  update nexgarage.profiles set nome = btrim(p_nome), documento_fiscal = v_documento
   where id = (select auth.uid());
end;
$$;

create or replace function nexgarage.complete_my_onboarding(
  p_nome_responsavel text,
  p_nome_fantasia text,
  p_telefone text,
  p_email text,
  p_endereco text default null,
  p_documento text default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_empresa_id uuid := nexgarage.current_empresa_id();
  v_documento text := nexgarage.somente_digitos(p_documento);
begin
  if nullif(btrim(p_nome_responsavel), '') is null
     or nullif(btrim(p_nome_fantasia), '') is null
     or nullif(btrim(p_telefone), '') is null
     or nullif(btrim(p_email), '') is null then
    raise exception 'Preencha os campos obrigatórios.';
  end if;
  if v_documento is not null and length(v_documento) not in (11, 14) then
    raise exception 'Informe um CPF ou CNPJ válido.';
  end if;
  if not nexgarage.is_admin_user() then
    raise exception 'Somente o administrador pode concluir esta configuração.';
  end if;

  update nexgarage.empresas set nome_fantasia = btrim(p_nome_fantasia), telefone = btrim(p_telefone),
    email = lower(btrim(p_email)), endereco = nullif(btrim(p_endereco), ''),
    documento = v_documento, onboarding_concluido = true
   where id = v_empresa_id and not onboarding_concluido;
  if not found then raise exception 'Esta oficina já está configurada.'; end if;

  update nexgarage.profiles set nome = btrim(p_nome_responsavel) where id = (select auth.uid());
end;
$$;

-- O mesmo usuário pode ser colaborador em mais de uma unidade.
drop index nexgarage.uq_ng_colaboradores_profile;
create unique index uq_ng_colaboradores_oficina_profile on nexgarage.colaboradores (empresa_id, profile_id)
  where profile_id is not null;
alter table nexgarage.colaboradores
  add constraint colaboradores_vinculo_oficina_fkey foreign key (empresa_id, profile_id)
  references nexgarage.oficina_usuarios (empresa_id, usuario_id) on delete set null (profile_id);

-- Storage autoriza pelo dono da pasta, sem depender de cabeçalhos do PostgREST.
create function nexgarage.pode_gerir_logo(p_pasta text) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from nexgarage.oficina_usuarios v
    join nexgarage.empresas e on e.id = v.empresa_id
    where v.usuario_id = (select auth.uid()) and v.empresa_id::text = p_pasta
      and v.ativo and v.role = 'admin' and not e.is_demo
  );
$$;
alter policy nexgarage_logos_insert on storage.objects
  with check (bucket_id = 'nexgarage-logos' and nexgarage.pode_gerir_logo((storage.foldername(name))[1]));
alter policy nexgarage_logos_update on storage.objects
  using (bucket_id = 'nexgarage-logos' and nexgarage.pode_gerir_logo((storage.foldername(name))[1]))
  with check (bucket_id = 'nexgarage-logos' and nexgarage.pode_gerir_logo((storage.foldername(name))[1]));
alter policy nexgarage_logos_delete on storage.objects
  using (bucket_id = 'nexgarage-logos' and nexgarage.pode_gerir_logo((storage.foldername(name))[1]));
create policy nexgarage_logos_gerenciar on storage.objects for select to authenticated
  using (bucket_id = 'nexgarage-logos' and nexgarage.pode_gerir_logo((storage.foldername(name))[1]));

revoke all on function nexgarage.trg_sincronizar_oficina_principal(),
  nexgarage.minhas_oficinas(), nexgarage.meu_perfil_na_oficina(), nexgarage.usuarios_da_oficina(),
  nexgarage.editar_usuario_da_oficina(uuid, text, nexgarage.papel_usuario, boolean),
  nexgarage.criar_filial(uuid, text), nexgarage.vincular_usuario_oficina(uuid, uuid, uuid, text, nexgarage.papel_usuario),
  nexgarage.pode_gerir_logo(text) from public, anon, authenticated;
grant execute on function nexgarage.minhas_oficinas(), nexgarage.meu_perfil_na_oficina(),
  nexgarage.usuarios_da_oficina(), nexgarage.editar_usuario_da_oficina(uuid, text, nexgarage.papel_usuario, boolean),
  nexgarage.criar_filial(uuid, text), nexgarage.pode_gerir_logo(text) to authenticated;
grant execute on function nexgarage.vincular_usuario_oficina(uuid, uuid, uuid, text, nexgarage.papel_usuario) to service_role;

commit;
