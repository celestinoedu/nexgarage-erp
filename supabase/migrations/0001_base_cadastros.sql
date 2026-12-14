-- =============================================================================
-- NexGarage — Migration 0001: base multiempresa + cadastros
--
-- O NexGarage mora no MESMO projeto Supabase do NexLab, mas num schema
-- próprio (`nexgarage`). Nada aqui cria, altera ou lê objetos do schema
-- `public` (NexLab/OmniX). O único ponto compartilhado é o Supabase Auth
-- (`auth.users`): uma mesma pessoa pode ter login nos dois sistemas, mas só
-- acessa os dados do NexGarage se tiver uma linha em `nexgarage.profiles`.
--
-- Reexecutável: não. Aplicar uma única vez (SQL Editor) e conferir com
-- supabase/diagnostico.sql. Depois, em Project Settings → Data API →
-- Exposed schemas, acrescentar `nexgarage` (ver SETUP.md).
-- =============================================================================

create schema if not exists nexgarage;
comment on schema nexgarage is 'NexGarage — ERP para oficinas mecânicas (Lotus Negócios). Isolado do NexLab (schema public).';

create extension if not exists pgcrypto;
create extension if not exists pg_trgm;

-- -----------------------------------------------------------------------------
-- 1. Tipos
-- -----------------------------------------------------------------------------
create type nexgarage.papel_usuario as enum ('admin', 'consultor', 'mecanico', 'financeiro');
create type nexgarage.tipo_pessoa as enum ('fisica', 'juridica');
create type nexgarage.tipo_movimento_estoque as enum (
  'estoque_inicial', 'entrada', 'saida', 'ajuste', 'devolucao'
);

-- -----------------------------------------------------------------------------
-- 2. Empresas (tenant), configurações e perfis
-- -----------------------------------------------------------------------------
create table nexgarage.empresas (
  id uuid primary key default gen_random_uuid(),
  nome_fantasia text not null,
  razao_social text,
  documento text check (documento is null or documento ~ '^([0-9]{11}|[0-9]{14})$'),
  inscricao_estadual text,
  inscricao_municipal text,
  telefone text,
  whatsapp text,
  email text,
  endereco text,
  logo_url text,
  mostrar_endereco boolean not null default true,
  mostrar_telefone boolean not null default true,
  mostrar_email boolean not null default true,
  mostrar_logo boolean not null default true,
  proximo_numero_os bigint not null default 1,
  proximo_numero_orcamento bigint not null default 1,
  status_assinatura text not null default 'ativa'
    check (status_assinatura in ('trial', 'ativa', 'suspensa', 'cancelada')),
  plano_assinatura text not null default 'Standard',
  is_demo boolean not null default false,
  onboarding_concluido boolean not null default false,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
comment on table nexgarage.empresas is 'Uma oficina cliente (tenant) do NexGarage. Raiz do isolamento: toda tabela de negócio tem empresa_id.';

-- Preferências de operação de cada oficina (1:1 com empresas, criada por trigger).
create table nexgarage.configuracoes (
  empresa_id uuid primary key references nexgarage.empresas (id) on delete cascade,
  validade_orcamento_dias int not null default 7 check (validade_orcamento_dias between 1 and 180),
  garantia_servicos_dias int not null default 90 check (garantia_servicos_dias between 0 and 3650),
  garantia_produtos_dias int not null default 90 check (garantia_produtos_dias between 0 and 3650),
  -- Quando a peça sai do estoque: ao aplicar o item na OS ou ao entregar o veículo.
  baixa_estoque text not null default 'ao_entregar' check (baixa_estoque in ('ao_aplicar', 'ao_entregar')),
  exige_orcamento_aprovado boolean not null default false,
  permite_estoque_negativo boolean not null default true,
  margem_padrao_produtos numeric(6, 2) not null default 0 check (margem_padrao_produtos >= 0),
  comissao_servicos_padrao numeric(5, 2) not null default 0 check (comissao_servicos_padrao between 0 and 100),
  comissao_produtos_padrao numeric(5, 2) not null default 0 check (comissao_produtos_padrao between 0 and 100),
  texto_orcamento text,
  texto_os text,
  termo_garantia text,
  -- Itens do checklist de entrada do veículo (lista de textos), editáveis.
  checklist_entrada jsonb not null default '["Painel sem luzes de alerta","Estepe","Macaco e chave de roda","Triângulo","Documento do veículo","Rádio/multimídia","Tapetes","Objetos de valor no veículo"]'::jsonb
    check (jsonb_typeof(checklist_entrada) = 'array'),
  updated_at timestamptz not null default now()
);
comment on table nexgarage.configuracoes is 'Preferências operacionais por oficina (orçamento, garantia, estoque, comissão, textos impressos, checklist).';

create table nexgarage.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  empresa_id uuid not null references nexgarage.empresas (id),
  nome text,
  documento_fiscal text check (documento_fiscal is null or documento_fiscal ~ '^([0-9]{11}|[0-9]{14})$'),
  role nexgarage.papel_usuario not null default 'consultor',
  ativo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index idx_ng_profiles_empresa on nexgarage.profiles (empresa_id);
comment on table nexgarage.profiles is 'Acesso ao NexGarage. Ter login no Supabase Auth (ex.: usuário do NexLab) não dá acesso: é preciso uma linha aqui.';

-- -----------------------------------------------------------------------------
-- 3. Funções de acesso (security definer: evitam recursão de RLS)
--    Policies devem chamá-las como `(select nexgarage.fn())` — avaliadas uma
--    vez por consulta, não por linha (mesmo padrão da migration 0030 do NexLab).
-- -----------------------------------------------------------------------------
create function nexgarage.current_empresa_id() returns uuid
language sql stable security definer set search_path = '' as $$
  select empresa_id from nexgarage.profiles where id = (select auth.uid()) and ativo;
$$;

create function nexgarage.is_active_user() returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (select 1 from nexgarage.profiles where id = (select auth.uid()) and ativo);
$$;

create function nexgarage.tem_papel(p_papeis nexgarage.papel_usuario[]) returns boolean
language sql stable security definer set search_path = '' as $$
  select exists (
    select 1 from nexgarage.profiles
     where id = (select auth.uid()) and ativo and role = any (p_papeis)
  );
$$;

create function nexgarage.is_admin_user() returns boolean
language sql stable security definer set search_path = '' as $$
  select nexgarage.tem_papel(array['admin']::nexgarage.papel_usuario[]);
$$;

-- Papéis que operam cadastros do dia a dia (o mecânico só consulta).
create function nexgarage.pode_cadastrar() returns boolean
language sql stable security definer set search_path = '' as $$
  select nexgarage.tem_papel(array['admin', 'consultor', 'financeiro']::nexgarage.papel_usuario[]);
$$;

-- -----------------------------------------------------------------------------
-- 4. Triggers genéricos
-- -----------------------------------------------------------------------------
create function nexgarage.trg_set_updated_at() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.updated_at := now();
  return new;
end;
$$;

-- empresa_id nunca vem do frontend: é o da pessoa logada. Sem usuário
-- (service_role/SQL Editor, usado no provisionamento) respeita o valor dado.
create function nexgarage.trg_set_empresa_id() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if (select auth.uid()) is not null then
    new.empresa_id := nexgarage.current_empresa_id();
  end if;
  if new.empresa_id is null then
    raise exception 'Não foi possível identificar a oficina deste registro.';
  end if;
  return new;
end;
$$;

create function nexgarage.trg_lock_empresa_id() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.empresa_id := old.empresa_id;
  return new;
end;
$$;

-- Toda empresa nasce com suas configurações padrão.
create function nexgarage.trg_empresa_criar_configuracoes() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  insert into nexgarage.configuracoes (empresa_id) values (new.id) on conflict do nothing;
  return new;
end;
$$;

create trigger trg_empresas_updated_at before update on nexgarage.empresas
  for each row execute function nexgarage.trg_set_updated_at();
create trigger trg_empresas_configuracoes after insert on nexgarage.empresas
  for each row execute function nexgarage.trg_empresa_criar_configuracoes();
create trigger trg_configuracoes_updated_at before update on nexgarage.configuracoes
  for each row execute function nexgarage.trg_set_updated_at();
create trigger trg_configuracoes_lock before update on nexgarage.configuracoes
  for each row execute function nexgarage.trg_lock_empresa_id();
create trigger trg_profiles_updated_at before update on nexgarage.profiles
  for each row execute function nexgarage.trg_set_updated_at();
create trigger trg_profiles_lock before update on nexgarage.profiles
  for each row execute function nexgarage.trg_lock_empresa_id();

-- Normalizadores: documentos só com dígitos, placa em maiúsculas sem traço.
create function nexgarage.somente_digitos(p text) returns text
language sql immutable set search_path = '' as $$
  select nullif(regexp_replace(coalesce(p, ''), '[^0-9]', '', 'g'), '');
$$;

-- -----------------------------------------------------------------------------
-- 5. Cadastros
-- -----------------------------------------------------------------------------

-- 5.1 Clientes ----------------------------------------------------------------
create table nexgarage.clientes (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references nexgarage.empresas (id),
  tipo_pessoa nexgarage.tipo_pessoa not null default 'fisica',
  nome text not null check (btrim(nome) <> ''),
  nome_fantasia text,
  documento text check (documento is null or documento ~ '^([0-9]{11}|[0-9]{14})$'),
  rg_ie text,
  data_nascimento date,
  telefone text,
  whatsapp text,
  email text,
  cep text,
  logradouro text,
  numero text,
  complemento text,
  bairro text,
  cidade text,
  uf char(2),
  -- LGPD: só recebe lembrete de revisão/promoção quem autorizou.
  aceita_contato boolean not null default true,
  observacoes text,
  ativo boolean not null default true,
  created_by uuid default auth.uid() references nexgarage.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (empresa_id, id)
);
create index idx_ng_clientes_empresa_nome on nexgarage.clientes (empresa_id, nome);
create index idx_ng_clientes_nome_trgm on nexgarage.clientes using gin (nome gin_trgm_ops);
create unique index uq_ng_clientes_documento on nexgarage.clientes (empresa_id, documento) where documento is not null;

-- 5.2 Veículos (1 cliente : N veículos) --------------------------------------
create table nexgarage.veiculos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references nexgarage.empresas (id),
  cliente_id uuid not null,
  placa text check (placa is null or placa ~ '^[A-Z]{3}[0-9][A-Z0-9][0-9]{2}$'),
  tipo text not null default 'carro' check (tipo in ('carro', 'moto', 'utilitario', 'caminhao', 'outro')),
  marca text,
  modelo text not null check (btrim(modelo) <> ''),
  versao text,
  ano_fabricacao int check (ano_fabricacao between 1900 and 2100),
  ano_modelo int check (ano_modelo between 1900 and 2100),
  cor text,
  combustivel text check (combustivel in ('gasolina', 'etanol', 'flex', 'diesel', 'gnv', 'eletrico', 'hibrido', 'outro')),
  motor text,
  chassi text,
  renavam text,
  km_atual int check (km_atual >= 0),
  observacoes text,
  ativo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (empresa_id, id),
  -- FK composta: o dono precisa ser cliente da MESMA oficina.
  foreign key (empresa_id, cliente_id) references nexgarage.clientes (empresa_id, id)
);
create index idx_ng_veiculos_cliente on nexgarage.veiculos (cliente_id);
create unique index uq_ng_veiculos_placa on nexgarage.veiculos (empresa_id, placa) where placa is not null;
create index idx_ng_veiculos_modelo_trgm on nexgarage.veiculos using gin (modelo gin_trgm_ops);

create function nexgarage.trg_veiculo_normalizar() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.placa := nullif(upper(regexp_replace(coalesce(new.placa, ''), '[^A-Za-z0-9]', '', 'g')), '');
  new.chassi := nullif(upper(btrim(coalesce(new.chassi, ''))), '');
  new.renavam := nexgarage.somente_digitos(new.renavam);
  return new;
end;
$$;

-- 5.3 Produtos (peças, fluidos, acessórios) ----------------------------------
create table nexgarage.produtos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references nexgarage.empresas (id),
  codigo text,
  referencia text,
  codigo_barras text,
  descricao text not null check (btrim(descricao) <> ''),
  marca text,
  categoria text,
  unidade text not null default 'UN',
  preco_custo numeric(12, 2) not null default 0 check (preco_custo >= 0),
  preco_venda numeric(12, 2) not null default 0 check (preco_venda >= 0),
  -- Saldo mantido SOMENTE por nexgarage.estoque_movimentos (ver trigger).
  estoque_atual numeric(12, 3) not null default 0,
  estoque_minimo numeric(12, 3) not null default 0 check (estoque_minimo >= 0),
  controla_estoque boolean not null default true,
  localizacao text,
  aplicacao text,
  ncm text check (ncm is null or ncm ~ '^[0-9]{8}$'),
  observacoes text,
  ativo boolean not null default true,
  created_by uuid default auth.uid() references nexgarage.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (empresa_id, id)
);
create unique index uq_ng_produtos_codigo on nexgarage.produtos (empresa_id, codigo) where codigo is not null;
create index idx_ng_produtos_empresa_descricao on nexgarage.produtos (empresa_id, descricao);
create index idx_ng_produtos_descricao_trgm on nexgarage.produtos using gin (descricao gin_trgm_ops);
create index idx_ng_produtos_referencia on nexgarage.produtos (empresa_id, referencia) where referencia is not null;
create index idx_ng_produtos_barras on nexgarage.produtos (empresa_id, codigo_barras) where codigo_barras is not null;

-- 5.4 Serviços (mão de obra) ------------------------------------------------
create table nexgarage.servicos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references nexgarage.empresas (id),
  codigo text,
  descricao text not null check (btrim(descricao) <> ''),
  categoria text,
  preco numeric(12, 2) not null default 0 check (preco >= 0),
  tempo_padrao_horas numeric(6, 2) check (tempo_padrao_horas >= 0),
  -- Vazios = usa o padrão de Configurações.
  garantia_dias int check (garantia_dias between 0 and 3650),
  comissao_percentual numeric(5, 2) check (comissao_percentual between 0 and 100),
  observacoes text,
  ativo boolean not null default true,
  created_by uuid default auth.uid() references nexgarage.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (empresa_id, id)
);
create unique index uq_ng_servicos_codigo on nexgarage.servicos (empresa_id, codigo) where codigo is not null;
create index idx_ng_servicos_empresa_descricao on nexgarage.servicos (empresa_id, descricao);
create index idx_ng_servicos_descricao_trgm on nexgarage.servicos using gin (descricao gin_trgm_ops);

-- 5.5 Colaboradores ---------------------------------------------------------
create table nexgarage.colaboradores (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references nexgarage.empresas (id),
  nome text not null check (btrim(nome) <> ''),
  funcao text not null default 'mecanico' check (funcao in (
    'mecanico', 'eletricista', 'funileiro', 'pintor', 'lavador', 'consultor', 'gerente', 'administrativo', 'outro'
  )),
  telefone text,
  email text,
  data_admissao date,
  data_desligamento date,
  -- Usuário do sistema ligado a este colaborador (ex.: mecânico que acessa as próprias OS).
  profile_id uuid references nexgarage.profiles (id) on delete set null,
  observacoes text,
  ativo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (empresa_id, id)
);
create index idx_ng_colaboradores_empresa on nexgarage.colaboradores (empresa_id, nome);
create unique index uq_ng_colaboradores_profile on nexgarage.colaboradores (profile_id) where profile_id is not null;

-- Dados sensíveis (CPF, salário, comissão, dados bancários) separados:
-- só admin/financeiro leem.
create table nexgarage.colaboradores_privado (
  colaborador_id uuid primary key,
  empresa_id uuid not null references nexgarage.empresas (id),
  documento text check (documento is null or documento ~ '^[0-9]{11}$'),
  salario numeric(12, 2) check (salario >= 0),
  -- Vazios = usa o padrão de Configurações.
  comissao_servicos_pct numeric(5, 2) check (comissao_servicos_pct between 0 and 100),
  comissao_produtos_pct numeric(5, 2) check (comissao_produtos_pct between 0 and 100),
  chave_pix text,
  dados_bancarios text,
  updated_at timestamptz not null default now(),
  foreign key (empresa_id, colaborador_id) references nexgarage.colaboradores (empresa_id, id) on delete cascade
);

-- 5.6 Fornecedores ----------------------------------------------------------
create table nexgarage.fornecedores (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references nexgarage.empresas (id),
  tipo_pessoa nexgarage.tipo_pessoa not null default 'juridica',
  nome text not null check (btrim(nome) <> ''),
  nome_fantasia text,
  documento text check (documento is null or documento ~ '^([0-9]{11}|[0-9]{14})$'),
  inscricao_estadual text,
  categoria text,
  contato_nome text,
  telefone text,
  whatsapp text,
  email text,
  cep text,
  logradouro text,
  numero text,
  complemento text,
  bairro text,
  cidade text,
  uf char(2),
  prazo_pagamento_dias int check (prazo_pagamento_dias >= 0),
  observacoes text,
  ativo boolean not null default true,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (empresa_id, id)
);
create index idx_ng_fornecedores_empresa_nome on nexgarage.fornecedores (empresa_id, nome);
create index idx_ng_fornecedores_nome_trgm on nexgarage.fornecedores using gin (nome gin_trgm_ops);
create unique index uq_ng_fornecedores_documento on nexgarage.fornecedores (empresa_id, documento) where documento is not null;

-- 5.7 Movimentos de estoque -------------------------------------------------
-- Toda mudança de saldo é um movimento (auditável). Não há edição nem
-- exclusão: corrige-se com um novo movimento de ajuste.
create table nexgarage.estoque_movimentos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references nexgarage.empresas (id),
  produto_id uuid not null,
  tipo nexgarage.tipo_movimento_estoque not null,
  -- Positivo entra, negativo sai.
  quantidade numeric(12, 3) not null check (quantidade <> 0),
  custo_unitario numeric(12, 2) check (custo_unitario >= 0),
  -- Origem futura (OS, compra) — preenchida pelas próximas fases.
  origem_tipo text check (origem_tipo in ('os', 'compra', 'manual')),
  origem_id uuid,
  observacao text,
  created_by uuid default auth.uid() references nexgarage.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  foreign key (empresa_id, produto_id) references nexgarage.produtos (empresa_id, id),
  check (
    (tipo in ('estoque_inicial', 'entrada', 'devolucao') and quantidade > 0)
    or (tipo = 'saida' and quantidade < 0)
    or tipo = 'ajuste'
  )
);
create index idx_ng_estoque_mov_produto on nexgarage.estoque_movimentos (produto_id, created_at desc);
create index idx_ng_estoque_mov_empresa_data on nexgarage.estoque_movimentos (empresa_id, created_at desc);

-- O saldo do produto só muda através de movimento. A flag de sessão
-- `nexgarage.via_movimento` libera o update feito pelo próprio trigger.
create function nexgarage.trg_estoque_movimento_aplicar() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if current_setting('nexgarage.saldo_ja_aplicado', true) = '1' then
    perform set_config('nexgarage.saldo_ja_aplicado', '0', true);
    return new;
  end if;
  perform set_config('nexgarage.via_movimento', '1', true);
  update nexgarage.produtos
     set estoque_atual = estoque_atual + new.quantidade
   where id = new.produto_id;
  perform set_config('nexgarage.via_movimento', '0', true);
  return new;
end;
$$;

create function nexgarage.trg_produto_proteger_saldo() returns trigger
language plpgsql set search_path = '' as $$
begin
  if new.estoque_atual is distinct from old.estoque_atual
     and coalesce(current_setting('nexgarage.via_movimento', true), '0') <> '1' then
    new.estoque_atual := old.estoque_atual;
  end if;
  return new;
end;
$$;

-- Produto criado com saldo informado: registra o movimento "estoque_inicial"
-- (o saldo já está na linha, então o movimento não soma de novo).
create function nexgarage.trg_produto_estoque_inicial() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.estoque_atual <> 0 then
    perform set_config('nexgarage.saldo_ja_aplicado', '1', true);
    insert into nexgarage.estoque_movimentos (empresa_id, produto_id, tipo, quantidade, custo_unitario, origem_tipo, observacao, created_by)
    values (
      new.empresa_id, new.id,
      case when new.estoque_atual > 0 then 'estoque_inicial' else 'ajuste' end::nexgarage.tipo_movimento_estoque,
      new.estoque_atual, new.preco_custo, 'manual', 'Saldo informado no cadastro', new.created_by
    );
  end if;
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- 6. Triggers das tabelas de cadastro
-- -----------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['clientes', 'veiculos', 'produtos', 'servicos', 'colaboradores',
                           'colaboradores_privado', 'fornecedores', 'estoque_movimentos'] loop
    execute format('create trigger trg_%1$s_set_empresa before insert on nexgarage.%1$I
                    for each row execute function nexgarage.trg_set_empresa_id()', t);
    execute format('create trigger trg_%1$s_lock_empresa before update on nexgarage.%1$I
                    for each row execute function nexgarage.trg_lock_empresa_id()', t);
  end loop;
  foreach t in array array['clientes', 'veiculos', 'produtos', 'servicos', 'colaboradores',
                           'colaboradores_privado', 'fornecedores'] loop
    execute format('create trigger trg_%1$s_updated_at before update on nexgarage.%1$I
                    for each row execute function nexgarage.trg_set_updated_at()', t);
  end loop;
end $$;

create function nexgarage.trg_documento_normalizar() returns trigger
language plpgsql set search_path = '' as $$
begin
  new.documento := nexgarage.somente_digitos(new.documento);
  return new;
end;
$$;

create trigger trg_clientes_documento before insert or update on nexgarage.clientes
  for each row execute function nexgarage.trg_documento_normalizar();
create trigger trg_fornecedores_documento before insert or update on nexgarage.fornecedores
  for each row execute function nexgarage.trg_documento_normalizar();
create trigger trg_colaboradores_privado_documento before insert or update on nexgarage.colaboradores_privado
  for each row execute function nexgarage.trg_documento_normalizar();
create trigger trg_veiculos_normalizar before insert or update on nexgarage.veiculos
  for each row execute function nexgarage.trg_veiculo_normalizar();

create trigger trg_produtos_proteger_saldo before update on nexgarage.produtos
  for each row execute function nexgarage.trg_produto_proteger_saldo();
create trigger trg_produtos_estoque_inicial after insert on nexgarage.produtos
  for each row execute function nexgarage.trg_produto_estoque_inicial();
create trigger trg_estoque_movimentos_aplicar after insert on nexgarage.estoque_movimentos
  for each row execute function nexgarage.trg_estoque_movimento_aplicar();

-- -----------------------------------------------------------------------------
-- 7. RPCs do próprio usuário
-- -----------------------------------------------------------------------------
create function nexgarage.update_my_profile(p_nome text, p_documento_fiscal text) returns void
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
  update nexgarage.profiles
     set nome = btrim(p_nome), documento_fiscal = v_documento
   where id = (select auth.uid()) and ativo;
  if not found then
    raise exception 'Perfil ativo não encontrado.';
  end if;
end;
$$;

create function nexgarage.complete_my_onboarding(
  p_nome_responsavel text,
  p_nome_fantasia text,
  p_telefone text,
  p_email text,
  p_endereco text default null,
  p_documento text default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_empresa_id uuid;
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

  select empresa_id into v_empresa_id
    from nexgarage.profiles
   where id = (select auth.uid()) and ativo and role = 'admin';
  if v_empresa_id is null then
    raise exception 'Somente o administrador pode concluir esta configuração.';
  end if;

  update nexgarage.profiles set nome = btrim(p_nome_responsavel) where id = (select auth.uid());
  update nexgarage.empresas
     set nome_fantasia = btrim(p_nome_fantasia),
         telefone = btrim(p_telefone),
         email = lower(btrim(p_email)),
         endereco = nullif(btrim(p_endereco), ''),
         documento = v_documento,
         onboarding_concluido = true
   where id = v_empresa_id;
end;
$$;

-- Usada só pelas Edge Functions (service_role): o login é compartilhado com o
-- NexLab, então quem já tem conta lá é vinculado sem novo convite por e-mail.
create function nexgarage.buscar_usuario_auth(p_email text) returns uuid
language sql stable security definer set search_path = '' as $$
  select id from auth.users where lower(email) = lower(btrim(p_email)) limit 1;
$$;

-- -----------------------------------------------------------------------------
-- 8. Row Level Security
-- -----------------------------------------------------------------------------
alter table nexgarage.empresas enable row level security;
alter table nexgarage.configuracoes enable row level security;
alter table nexgarage.profiles enable row level security;
alter table nexgarage.clientes enable row level security;
alter table nexgarage.veiculos enable row level security;
alter table nexgarage.produtos enable row level security;
alter table nexgarage.servicos enable row level security;
alter table nexgarage.colaboradores enable row level security;
alter table nexgarage.colaboradores_privado enable row level security;
alter table nexgarage.fornecedores enable row level security;
alter table nexgarage.estoque_movimentos enable row level security;

-- empresas / configuracoes: todos leem a própria; só admin altera.
create policy empresas_select on nexgarage.empresas for select to authenticated
  using (id = (select nexgarage.current_empresa_id()));
create policy empresas_update on nexgarage.empresas for update to authenticated
  using (id = (select nexgarage.current_empresa_id()) and (select nexgarage.is_admin_user()))
  with check (id = (select nexgarage.current_empresa_id()) and (select nexgarage.is_admin_user()));

create policy configuracoes_select on nexgarage.configuracoes for select to authenticated
  using (empresa_id = (select nexgarage.current_empresa_id()));
create policy configuracoes_update on nexgarage.configuracoes for update to authenticated
  using (empresa_id = (select nexgarage.current_empresa_id()) and (select nexgarage.is_admin_user()))
  with check (empresa_id = (select nexgarage.current_empresa_id()) and (select nexgarage.is_admin_user()));

-- profiles: cada um vê o próprio; admin vê e altera (papel/ativo) os da sua
-- oficina. Nomes de quem executa serviços vêm de colaboradores. Inclusão só
-- pelas Edge Functions (service_role).
create policy profiles_select on nexgarage.profiles for select to authenticated
  using (id = (select auth.uid())
         or (empresa_id = (select nexgarage.current_empresa_id()) and (select nexgarage.is_admin_user())));
create policy profiles_admin_update on nexgarage.profiles for update to authenticated
  using (empresa_id = (select nexgarage.current_empresa_id()) and (select nexgarage.is_admin_user()))
  with check (empresa_id = (select nexgarage.current_empresa_id()) and (select nexgarage.is_admin_user()));

-- Cadastros do dia a dia: leitura para todos da oficina; escrita para
-- admin/consultor/financeiro; exclusão só admin.
do $$
declare
  t text;
begin
  foreach t in array array['clientes', 'veiculos', 'produtos', 'servicos', 'fornecedores'] loop
    execute format($f$
      create policy %1$s_select on nexgarage.%1$I for select to authenticated
        using (empresa_id = (select nexgarage.current_empresa_id()));
      create policy %1$s_insert on nexgarage.%1$I for insert to authenticated
        with check (empresa_id = (select nexgarage.current_empresa_id()) and (select nexgarage.pode_cadastrar()));
      create policy %1$s_update on nexgarage.%1$I for update to authenticated
        using (empresa_id = (select nexgarage.current_empresa_id()) and (select nexgarage.pode_cadastrar()))
        with check (empresa_id = (select nexgarage.current_empresa_id()) and (select nexgarage.pode_cadastrar()));
      create policy %1$s_delete on nexgarage.%1$I for delete to authenticated
        using (empresa_id = (select nexgarage.current_empresa_id()) and (select nexgarage.is_admin_user()));
    $f$, t);
  end loop;
end $$;

-- Colaboradores: todos leem (para atribuir serviços); só admin mantém.
create policy colaboradores_select on nexgarage.colaboradores for select to authenticated
  using (empresa_id = (select nexgarage.current_empresa_id()));
create policy colaboradores_write on nexgarage.colaboradores for all to authenticated
  using (empresa_id = (select nexgarage.current_empresa_id()) and (select nexgarage.is_admin_user()))
  with check (empresa_id = (select nexgarage.current_empresa_id()) and (select nexgarage.is_admin_user()));

-- Dados privados: admin e financeiro.
create policy colaboradores_privado_all on nexgarage.colaboradores_privado for all to authenticated
  using (empresa_id = (select nexgarage.current_empresa_id())
         and (select nexgarage.tem_papel(array['admin', 'financeiro']::nexgarage.papel_usuario[])))
  with check (empresa_id = (select nexgarage.current_empresa_id())
         and (select nexgarage.tem_papel(array['admin', 'financeiro']::nexgarage.papel_usuario[])));

-- Movimentos: leitura para todos; lançamento manual para quem cadastra;
-- sem update/delete (histórico imutável).
create policy estoque_mov_select on nexgarage.estoque_movimentos for select to authenticated
  using (empresa_id = (select nexgarage.current_empresa_id()));
create policy estoque_mov_insert on nexgarage.estoque_movimentos for insert to authenticated
  with check (empresa_id = (select nexgarage.current_empresa_id()) and (select nexgarage.pode_cadastrar()));

-- -----------------------------------------------------------------------------
-- 9. Permissões do schema (a proteção por linha vem da RLS acima)
-- -----------------------------------------------------------------------------
grant usage on schema nexgarage to anon, authenticated, service_role;
grant select, insert, update, delete on all tables in schema nexgarage to authenticated;
grant all on all tables in schema nexgarage to service_role;
alter default privileges in schema nexgarage grant select, insert, update, delete on tables to authenticated;
alter default privileges in schema nexgarage grant all on tables to service_role;

-- Funções: nada exposto por padrão; libera só o necessário.
revoke execute on all functions in schema nexgarage from public, anon, authenticated;
alter default privileges in schema nexgarage revoke execute on functions from public;
grant execute on all functions in schema nexgarage to service_role;
grant execute on function
  nexgarage.current_empresa_id(),
  nexgarage.is_active_user(),
  nexgarage.tem_papel(nexgarage.papel_usuario[]),
  nexgarage.is_admin_user(),
  nexgarage.pode_cadastrar(),
  nexgarage.somente_digitos(text),
  nexgarage.update_my_profile(text, text),
  nexgarage.complete_my_onboarding(text, text, text, text, text, text)
to authenticated;
revoke execute on function nexgarage.buscar_usuario_auth(text) from authenticated;

-- -----------------------------------------------------------------------------
-- 10. Storage: bucket próprio para logos (o NexLab usa "logos")
-- -----------------------------------------------------------------------------
insert into storage.buckets (id, name, public)
values ('nexgarage-logos', 'nexgarage-logos', true)
on conflict (id) do nothing;

create policy nexgarage_logos_insert on storage.objects for insert to authenticated
  with check (bucket_id = 'nexgarage-logos' and (select nexgarage.is_admin_user())
              and (storage.foldername(name))[1] = (select nexgarage.current_empresa_id())::text);
create policy nexgarage_logos_update on storage.objects for update to authenticated
  using (bucket_id = 'nexgarage-logos' and (select nexgarage.is_admin_user())
         and (storage.foldername(name))[1] = (select nexgarage.current_empresa_id())::text);
create policy nexgarage_logos_delete on storage.objects for delete to authenticated
  using (bucket_id = 'nexgarage-logos' and (select nexgarage.is_admin_user())
         and (storage.foldername(name))[1] = (select nexgarage.current_empresa_id())::text);
