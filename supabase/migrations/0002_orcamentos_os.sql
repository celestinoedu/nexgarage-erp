-- =============================================================================
-- NexGarage — Migration 0002: Orçamentos, Ordens de Serviço e itens
--
-- Fluxo: orçamento (aberto) → aprovação por item → OS com os itens aprovados.
-- A OS aceita itens complementares que aguardam aprovação do cliente.
-- Peças da OS baixam o estoque sozinhas, conforme configuracoes.baixa_estoque:
--   ao_aplicar  → assim que a peça está aprovada na OS;
--   ao_entregar → quando a OS é entregue.
-- Cancelar a OS, remover a peça ou reduzir a quantidade devolve ao estoque.
--
-- Reexecutável: sim (create if not exists / or replace / drop if exists).
-- Depende da 0001.
-- =============================================================================

-- -----------------------------------------------------------------------------
-- 1. Tipos
-- -----------------------------------------------------------------------------
do $$
begin
  if not exists (select 1 from pg_type t join pg_namespace n on n.oid = t.typnamespace
                  where n.nspname = 'nexgarage' and t.typname = 'status_orcamento') then
    create type nexgarage.status_orcamento as enum ('aberto', 'aprovado', 'parcial', 'recusado', 'cancelado');
  end if;
  if not exists (select 1 from pg_type t join pg_namespace n on n.oid = t.typnamespace
                  where n.nspname = 'nexgarage' and t.typname = 'status_os') then
    create type nexgarage.status_os as enum (
      'aberta', 'em_diagnostico', 'aguardando_aprovacao', 'aguardando_peca',
      'em_execucao', 'pronta', 'entregue', 'cancelada'
    );
  end if;
  if not exists (select 1 from pg_type t join pg_namespace n on n.oid = t.typnamespace
                  where n.nspname = 'nexgarage' and t.typname = 'tipo_item') then
    create type nexgarage.tipo_item as enum ('produto', 'servico');
  end if;
end $$;

-- -----------------------------------------------------------------------------
-- 2. Tabelas
-- -----------------------------------------------------------------------------
create table if not exists nexgarage.orcamentos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references nexgarage.empresas (id),
  numero bigint not null,
  cliente_id uuid not null,
  veiculo_id uuid,
  km int check (km >= 0),
  status nexgarage.status_orcamento not null default 'aberto',
  validade date,
  relato_cliente text,
  observacoes text,
  desconto numeric(12, 2) not null default 0 check (desconto >= 0),
  -- Totais mantidos pelo banco (itens não recusados).
  total_produtos numeric(12, 2) not null default 0,
  total_servicos numeric(12, 2) not null default 0,
  total numeric(12, 2) generated always as (total_produtos + total_servicos - desconto) stored,
  enviado_em timestamptz,
  decidido_em timestamptz,
  created_by uuid default auth.uid() references nexgarage.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (empresa_id, id),
  unique (empresa_id, numero),
  foreign key (empresa_id, cliente_id) references nexgarage.clientes (empresa_id, id),
  foreign key (empresa_id, veiculo_id) references nexgarage.veiculos (empresa_id, id)
);
create index if not exists idx_ng_orcamentos_empresa_status on nexgarage.orcamentos (empresa_id, status, created_at desc);
create index if not exists idx_ng_orcamentos_cliente on nexgarage.orcamentos (cliente_id);
create index if not exists idx_ng_orcamentos_veiculo on nexgarage.orcamentos (veiculo_id);

create table if not exists nexgarage.ordens_servico (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references nexgarage.empresas (id),
  numero bigint not null,
  cliente_id uuid not null,
  veiculo_id uuid,
  orcamento_id uuid,
  status nexgarage.status_os not null default 'aberta',
  km_entrada int check (km_entrada >= 0),
  -- Nível de combustível na entrada, em % (0, 25, 50, 75, 100).
  nivel_combustivel smallint check (nivel_combustivel between 0 and 100),
  -- [{ "item": "Estepe", "ok": true, "obs": "" }, ...]
  checklist jsonb not null default '[]'::jsonb check (jsonb_typeof(checklist) = 'array'),
  avarias text,
  relato_cliente text,
  diagnostico text,
  observacoes text,
  responsavel_id uuid,
  previsao_entrega timestamptz,
  data_entrada timestamptz not null default now(),
  data_conclusao timestamptz,
  data_entrega timestamptz,
  desconto numeric(12, 2) not null default 0 check (desconto >= 0),
  -- Totais mantidos pelo banco: aprovados e pendentes de aprovação.
  total_produtos numeric(12, 2) not null default 0,
  total_servicos numeric(12, 2) not null default 0,
  total_pendente numeric(12, 2) not null default 0,
  total numeric(12, 2) generated always as (total_produtos + total_servicos - desconto) stored,
  created_by uuid default auth.uid() references nexgarage.profiles (id) on delete set null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  unique (empresa_id, id),
  unique (empresa_id, numero),
  foreign key (empresa_id, cliente_id) references nexgarage.clientes (empresa_id, id),
  foreign key (empresa_id, veiculo_id) references nexgarage.veiculos (empresa_id, id),
  foreign key (empresa_id, orcamento_id) references nexgarage.orcamentos (empresa_id, id),
  foreign key (empresa_id, responsavel_id) references nexgarage.colaboradores (empresa_id, id)
);
create index if not exists idx_ng_os_empresa_status on nexgarage.ordens_servico (empresa_id, status, data_entrada desc);
create index if not exists idx_ng_os_cliente on nexgarage.ordens_servico (cliente_id);
create index if not exists idx_ng_os_veiculo on nexgarage.ordens_servico (veiculo_id, data_entrada desc);
create unique index if not exists uq_ng_os_orcamento on nexgarage.ordens_servico (orcamento_id) where orcamento_id is not null;

-- Itens de orçamento e de OS na mesma tabela (produto ou serviço), com os
-- valores copiados no momento (snapshot): mudar o preço do cadastro depois
-- não altera documentos já feitos.
create table if not exists nexgarage.itens (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references nexgarage.empresas (id),
  orcamento_id uuid,
  ordem_servico_id uuid,
  tipo nexgarage.tipo_item not null,
  produto_id uuid,
  servico_id uuid,
  descricao text not null check (btrim(descricao) <> ''),
  quantidade numeric(12, 3) not null default 1 check (quantidade > 0),
  valor_unitario numeric(12, 2) not null default 0 check (valor_unitario >= 0),
  custo_unitario numeric(12, 2) check (custo_unitario >= 0),
  desconto numeric(12, 2) not null default 0 check (desconto >= 0),
  total numeric(12, 2) generated always as (round(quantidade * valor_unitario, 2) - desconto) stored,
  -- Quem executa (mecânico) — base da comissão.
  colaborador_id uuid,
  comissao_percentual numeric(5, 2) check (comissao_percentual between 0 and 100),
  garantia_dias int check (garantia_dias >= 0),
  -- null = aguardando o cliente; true = aprovado; false = recusado.
  aprovado boolean,
  -- Quanto desta peça já saiu do estoque (controlado pelo banco).
  quantidade_baixada numeric(12, 3) not null default 0,
  origem_item_id uuid,
  posicao int not null default 0,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  check (num_nonnulls(orcamento_id, ordem_servico_id) = 1),
  check ((tipo = 'produto' and servico_id is null) or (tipo = 'servico' and produto_id is null)),
  check (desconto <= round(quantidade * valor_unitario, 2)),
  foreign key (empresa_id, orcamento_id) references nexgarage.orcamentos (empresa_id, id) on delete cascade,
  foreign key (empresa_id, ordem_servico_id) references nexgarage.ordens_servico (empresa_id, id) on delete cascade,
  foreign key (empresa_id, produto_id) references nexgarage.produtos (empresa_id, id),
  foreign key (empresa_id, servico_id) references nexgarage.servicos (empresa_id, id),
  foreign key (empresa_id, colaborador_id) references nexgarage.colaboradores (empresa_id, id)
);
create index if not exists idx_ng_itens_orcamento on nexgarage.itens (orcamento_id, posicao) where orcamento_id is not null;
create index if not exists idx_ng_itens_os on nexgarage.itens (ordem_servico_id, posicao) where ordem_servico_id is not null;
create index if not exists idx_ng_itens_produto on nexgarage.itens (produto_id) where produto_id is not null;
create index if not exists idx_ng_itens_servico on nexgarage.itens (servico_id) where servico_id is not null;
create index if not exists idx_ng_itens_colaborador on nexgarage.itens (colaborador_id) where colaborador_id is not null;

-- -----------------------------------------------------------------------------
-- 3. Numeração, validações e totais
-- -----------------------------------------------------------------------------

-- Número sequencial por oficina. Roda depois de trg_*_set_empresa (ordem
-- alfabética dos triggers: "t_numerar" > "set_empresa").
create or replace function nexgarage.trg_numerar_documento() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_table_name = 'orcamentos' then
    update nexgarage.empresas set proximo_numero_orcamento = proximo_numero_orcamento + 1
     where id = new.empresa_id returning proximo_numero_orcamento - 1 into new.numero;
  else
    update nexgarage.empresas set proximo_numero_os = proximo_numero_os + 1
     where id = new.empresa_id returning proximo_numero_os - 1 into new.numero;
  end if;
  return new;
end;
$$;

-- Veículo precisa ser do cliente; totais só mudam pelo banco; padrões.
create or replace function nexgarage.trg_documento_preparar() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_cfg nexgarage.configuracoes;
  v_orc nexgarage.orcamentos;
begin
  if new.veiculo_id is not null and not exists (
    select 1 from nexgarage.veiculos where id = new.veiculo_id and cliente_id = new.cliente_id
  ) then
    raise exception 'O veículo escolhido não pertence a este cliente.';
  end if;

  select * into v_cfg from nexgarage.configuracoes where empresa_id = new.empresa_id;

  if tg_op = 'INSERT' then
    new.total_produtos := 0;
    new.total_servicos := 0;
    if tg_table_name = 'ordens_servico' then
      new.total_pendente := 0;
      new.data_conclusao := null;
      new.data_entrega := null;
      if new.status in ('entregue', 'cancelada') then
        new.status := 'aberta';
      end if;
      if new.orcamento_id is null then
        if coalesce(v_cfg.exige_orcamento_aprovado, false) then
          raise exception 'Esta oficina exige orçamento aprovado para abrir uma OS. Aprove um orçamento para gerar a OS.';
        end if;
      else
        select * into v_orc from nexgarage.orcamentos where id = new.orcamento_id;
        if v_orc.status not in ('aprovado', 'parcial') then
          raise exception 'Só um orçamento aprovado pode gerar OS.';
        end if;
      end if;
      if jsonb_array_length(new.checklist) = 0 and v_cfg.checklist_entrada is not null then
        select coalesce(jsonb_agg(jsonb_build_object('item', x, 'ok', null, 'obs', '')), '[]'::jsonb)
          into new.checklist
          from jsonb_array_elements_text(v_cfg.checklist_entrada) as x;
      end if;
    else
      new.validade := coalesce(new.validade, current_date + coalesce(v_cfg.validade_orcamento_dias, 7));
      if new.status <> 'aberto' then
        new.status := 'aberto';
      end if;
    end if;
  elsif coalesce(current_setting('nexgarage.via_totais', true), '0') <> '1' then
    new.total_produtos := old.total_produtos;
    new.total_servicos := old.total_servicos;
    if tg_table_name = 'ordens_servico' then
      new.total_pendente := old.total_pendente;
    end if;
  end if;

  if tg_op = 'UPDATE' then
    new.numero := old.numero;
    if tg_table_name = 'ordens_servico' then
      new.orcamento_id := old.orcamento_id;
    elsif new.status is distinct from old.status
          and coalesce(current_setting('nexgarage.sistema', true), '0') <> '1' then
      -- Aprovação só pela RPC aprovar_orcamento (que gera a OS).
      if old.status in ('aprovado', 'parcial') then
        raise exception 'Este orçamento já virou OS e não pode mudar de situação.';
      end if;
      if new.status in ('aprovado', 'parcial') then
        raise exception 'Para aprovar, use a opção "Aprovar" do orçamento (ela abre a OS).';
      end if;
      new.decidido_em := case when new.status = 'aberto' then null else now() end;
    end if;
  end if;
  return new;
end;
$$;

create or replace function nexgarage.recalcular_totais(p_orcamento uuid, p_os uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  perform set_config('nexgarage.via_totais', '1', true);
  if p_orcamento is not null then
    update nexgarage.orcamentos o set
      total_produtos = coalesce((select sum(total) from nexgarage.itens
                                  where orcamento_id = o.id and tipo = 'produto' and aprovado is distinct from false), 0),
      total_servicos = coalesce((select sum(total) from nexgarage.itens
                                  where orcamento_id = o.id and tipo = 'servico' and aprovado is distinct from false), 0)
     where o.id = p_orcamento;
  end if;
  if p_os is not null then
    update nexgarage.ordens_servico o set
      total_produtos = coalesce((select sum(total) from nexgarage.itens
                                  where ordem_servico_id = o.id and tipo = 'produto' and aprovado), 0),
      total_servicos = coalesce((select sum(total) from nexgarage.itens
                                  where ordem_servico_id = o.id and tipo = 'servico' and aprovado), 0),
      total_pendente = coalesce((select sum(total) from nexgarage.itens
                                  where ordem_servico_id = o.id and aprovado is null), 0)
     where o.id = p_os;
  end if;
  perform set_config('nexgarage.via_totais', '0', true);
end;
$$;

-- -----------------------------------------------------------------------------
-- 4. Itens: snapshot, travas e estoque
-- -----------------------------------------------------------------------------

-- Lança no estoque a diferença entre o que a peça deveria ter baixado e o
-- que já baixou. Devolve a nova quantidade baixada.
create or replace function nexgarage.ajustar_estoque_item(p_item nexgarage.itens) returns numeric
language plpgsql security definer set search_path = '' as $$
declare
  v_os nexgarage.ordens_servico;
  v_cfg nexgarage.configuracoes;
  v_prod nexgarage.produtos;
  v_desejado numeric := 0;
  v_delta numeric;
begin
  if p_item.ordem_servico_id is null or p_item.produto_id is null then
    return 0;
  end if;
  select * into v_os from nexgarage.ordens_servico where id = p_item.ordem_servico_id;
  select * into v_prod from nexgarage.produtos where id = p_item.produto_id;
  select * into v_cfg from nexgarage.configuracoes where empresa_id = p_item.empresa_id;

  if v_os.id is not null and v_prod.controla_estoque and p_item.aprovado is true and v_os.status <> 'cancelada'
     and (v_cfg.baixa_estoque = 'ao_aplicar' or v_os.status = 'entregue') then
    v_desejado := p_item.quantidade;
  end if;

  v_delta := v_desejado - p_item.quantidade_baixada;
  if v_delta = 0 then
    return v_desejado;
  end if;

  if v_delta > 0 and not v_cfg.permite_estoque_negativo and v_prod.estoque_atual < v_delta then
    raise exception 'Estoque insuficiente de "%": saldo %, necessário %.',
      v_prod.descricao, trim_scale(v_prod.estoque_atual), trim_scale(v_delta);
  end if;

  insert into nexgarage.estoque_movimentos
    (empresa_id, produto_id, tipo, quantidade, custo_unitario, origem_tipo, origem_id, observacao)
  values (
    p_item.empresa_id, p_item.produto_id,
    case when v_delta > 0 then 'saida' else 'devolucao' end::nexgarage.tipo_movimento_estoque,
    -v_delta, p_item.custo_unitario, 'os', p_item.ordem_servico_id,
    case when v_delta > 0 then 'Saída para a OS nº ' else 'Devolução da OS nº ' end || coalesce(v_os.numero::text, '?')
  );
  return v_desejado;
end;
$$;

create or replace function nexgarage.trg_item_preparar() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_sistema boolean := coalesce(current_setting('nexgarage.sistema', true), '0') = '1';
  v_status_orc nexgarage.status_orcamento;
  v_status_os nexgarage.status_os;
  v_prod nexgarage.produtos;
  v_serv nexgarage.servicos;
  v_cfg nexgarage.configuracoes;
begin
  if tg_op = 'UPDATE' then
    -- Vínculos e origem não mudam; para trocar a peça, remova e inclua outra.
    new.orcamento_id := old.orcamento_id;
    new.ordem_servico_id := old.ordem_servico_id;
    new.tipo := old.tipo;
    new.produto_id := old.produto_id;
    new.servico_id := old.servico_id;
    if not v_sistema then
      new.quantidade_baixada := old.quantidade_baixada;
    end if;
  else
    new.quantidade_baixada := 0;
  end if;

  if not v_sistema then
    if new.orcamento_id is not null then
      select status into v_status_orc from nexgarage.orcamentos where id = new.orcamento_id;
      if v_status_orc <> 'aberto' then
        raise exception 'Este orçamento já foi decidido e não pode mais ser alterado.';
      end if;
    else
      select status into v_status_os from nexgarage.ordens_servico where id = new.ordem_servico_id;
      if v_status_os in ('entregue', 'cancelada') then
        raise exception 'Esta OS está encerrada e não pode mais ser alterada.';
      end if;
    end if;
  end if;

  if tg_op = 'INSERT' then
    select * into v_cfg from nexgarage.configuracoes where empresa_id = new.empresa_id;
    if new.produto_id is not null then
      select * into v_prod from nexgarage.produtos where id = new.produto_id;
      new.descricao := coalesce(nullif(btrim(new.descricao), ''), v_prod.descricao);
      new.custo_unitario := coalesce(new.custo_unitario, v_prod.preco_custo);
      new.garantia_dias := coalesce(new.garantia_dias, v_cfg.garantia_produtos_dias);
      new.comissao_percentual := coalesce(new.comissao_percentual, v_cfg.comissao_produtos_padrao);
    elsif new.servico_id is not null then
      select * into v_serv from nexgarage.servicos where id = new.servico_id;
      new.descricao := coalesce(nullif(btrim(new.descricao), ''), v_serv.descricao);
      new.garantia_dias := coalesce(new.garantia_dias, v_serv.garantia_dias, v_cfg.garantia_servicos_dias);
      new.comissao_percentual := coalesce(new.comissao_percentual, v_serv.comissao_percentual, v_cfg.comissao_servicos_padrao);
    else
      new.garantia_dias := coalesce(new.garantia_dias,
        case when new.tipo = 'produto' then v_cfg.garantia_produtos_dias else v_cfg.garantia_servicos_dias end);
    end if;
  end if;

  new.quantidade_baixada := nexgarage.ajustar_estoque_item(new);
  return new;
end;
$$;

create or replace function nexgarage.trg_item_antes_excluir() returns trigger
language plpgsql security definer set search_path = '' as $$
declare
  v_os nexgarage.ordens_servico;
  v_orc nexgarage.orcamentos;
begin
  if coalesce(current_setting('nexgarage.sistema', true), '0') <> '1' then
    if old.orcamento_id is not null then
      select * into v_orc from nexgarage.orcamentos where id = old.orcamento_id;
      -- Sem o orçamento = exclusão em cascata do próprio orçamento.
      if v_orc.id is not null and v_orc.status <> 'aberto' then
        raise exception 'Este orçamento já foi decidido e não pode mais ser alterado.';
      end if;
    else
      select * into v_os from nexgarage.ordens_servico where id = old.ordem_servico_id;
      if v_os.id is not null and v_os.status in ('entregue', 'cancelada') then
        raise exception 'Esta OS está encerrada e não pode mais ser alterada.';
      end if;
    end if;
  end if;

  if old.quantidade_baixada > 0 then
    insert into nexgarage.estoque_movimentos
      (empresa_id, produto_id, tipo, quantidade, custo_unitario, origem_tipo, origem_id, observacao)
    select old.empresa_id, old.produto_id, 'devolucao', old.quantidade_baixada, old.custo_unitario,
           'os', old.ordem_servico_id, 'Item removido da OS nº ' || coalesce(
             (select numero::text from nexgarage.ordens_servico where id = old.ordem_servico_id), 'excluída');
  end if;
  return old;
end;
$$;

create or replace function nexgarage.trg_item_totais() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'DELETE' then
    perform nexgarage.recalcular_totais(old.orcamento_id, old.ordem_servico_id);
    return old;
  end if;
  if tg_op = 'UPDATE' and (old.total, old.aprovado) is not distinct from (new.total, new.aprovado) then
    return new;
  end if;
  perform nexgarage.recalcular_totais(new.orcamento_id, new.ordem_servico_id);
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- 5. OS: datas, permissões de status, estoque e km do veículo
-- -----------------------------------------------------------------------------
create or replace function nexgarage.trg_os_status() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if new.status is distinct from old.status then
    if old.status in ('entregue', 'cancelada') and auth.uid() is not null and not nexgarage.is_admin_user() then
      raise exception 'Só o administrador pode reabrir uma OS entregue ou cancelada.';
    end if;
    if new.status = 'pronta' then
      new.data_conclusao := coalesce(new.data_conclusao, now());
    end if;
    if new.status = 'entregue' then
      new.data_conclusao := coalesce(new.data_conclusao, now());
      new.data_entrega := coalesce(new.data_entrega, now());
    elsif old.status = 'entregue' then
      new.data_entrega := null;
    end if;
  end if;
  return new;
end;
$$;

create or replace function nexgarage.trg_os_depois() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' or new.km_entrada is distinct from old.km_entrada then
    if new.veiculo_id is not null and new.km_entrada is not null then
      update nexgarage.veiculos set km_atual = new.km_entrada
       where id = new.veiculo_id and coalesce(km_atual, 0) < new.km_entrada;
    end if;
  end if;
  if tg_op = 'UPDATE' and new.status is distinct from old.status then
    perform set_config('nexgarage.sistema', '1', true);
    update nexgarage.itens set quantidade_baixada = quantidade_baixada
     where ordem_servico_id = new.id and produto_id is not null;
    perform set_config('nexgarage.sistema', '0', true);
  end if;
  return new;
end;
$$;

-- -----------------------------------------------------------------------------
-- 6. Triggers
-- -----------------------------------------------------------------------------
do $$
declare
  t text;
begin
  foreach t in array array['orcamentos', 'ordens_servico', 'itens'] loop
    execute format('drop trigger if exists trg_%1$s_set_empresa on nexgarage.%1$I', t);
    execute format('create trigger trg_%1$s_set_empresa before insert on nexgarage.%1$I
                    for each row execute function nexgarage.trg_set_empresa_id()', t);
    execute format('drop trigger if exists trg_%1$s_lock_empresa on nexgarage.%1$I', t);
    execute format('create trigger trg_%1$s_lock_empresa before update on nexgarage.%1$I
                    for each row execute function nexgarage.trg_lock_empresa_id()', t);
    execute format('drop trigger if exists trg_%1$s_updated_at on nexgarage.%1$I', t);
    execute format('create trigger trg_%1$s_updated_at before update on nexgarage.%1$I
                    for each row execute function nexgarage.trg_set_updated_at()', t);
  end loop;
  foreach t in array array['orcamentos', 'ordens_servico'] loop
    execute format('drop trigger if exists trg_%1$s_t_numerar on nexgarage.%1$I', t);
    execute format('create trigger trg_%1$s_t_numerar before insert on nexgarage.%1$I
                    for each row execute function nexgarage.trg_numerar_documento()', t);
    execute format('drop trigger if exists trg_%1$s_u_preparar on nexgarage.%1$I', t);
    execute format('create trigger trg_%1$s_u_preparar before insert or update on nexgarage.%1$I
                    for each row execute function nexgarage.trg_documento_preparar()', t);
  end loop;
end $$;

drop trigger if exists trg_ordens_servico_v_status on nexgarage.ordens_servico;
create trigger trg_ordens_servico_v_status before update on nexgarage.ordens_servico
  for each row execute function nexgarage.trg_os_status();
drop trigger if exists trg_ordens_servico_depois on nexgarage.ordens_servico;
create trigger trg_ordens_servico_depois after insert or update on nexgarage.ordens_servico
  for each row execute function nexgarage.trg_os_depois();

drop trigger if exists trg_itens_t_preparar on nexgarage.itens;
create trigger trg_itens_t_preparar before insert or update on nexgarage.itens
  for each row execute function nexgarage.trg_item_preparar();
drop trigger if exists trg_itens_antes_excluir on nexgarage.itens;
create trigger trg_itens_antes_excluir before delete on nexgarage.itens
  for each row execute function nexgarage.trg_item_antes_excluir();
drop trigger if exists trg_itens_totais on nexgarage.itens;
create trigger trg_itens_totais after insert or update or delete on nexgarage.itens
  for each row execute function nexgarage.trg_item_totais();

-- -----------------------------------------------------------------------------
-- 7. RPCs
-- -----------------------------------------------------------------------------

-- Aprova os itens escolhidos pelo cliente e abre a OS com eles.
create or replace function nexgarage.aprovar_orcamento(p_orcamento_id uuid, p_itens uuid[]) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_orc nexgarage.orcamentos;
  v_total_itens int;
  v_aprovados int;
  v_os_id uuid;
begin
  if not nexgarage.pode_cadastrar() then
    raise exception 'Seu papel não permite aprovar orçamentos.';
  end if;
  select * into v_orc from nexgarage.orcamentos
   where id = p_orcamento_id and empresa_id = nexgarage.current_empresa_id()
   for update;
  if v_orc.id is null then
    raise exception 'Orçamento não encontrado.';
  end if;
  if v_orc.status <> 'aberto' then
    raise exception 'Este orçamento já foi decidido.';
  end if;

  select count(*), count(*) filter (where id = any (coalesce(p_itens, '{}')))
    into v_total_itens, v_aprovados
    from nexgarage.itens where orcamento_id = v_orc.id;
  if v_aprovados = 0 then
    raise exception 'Escolha ao menos um item aprovado pelo cliente. Se ele recusou tudo, use "Recusar".';
  end if;

  perform set_config('nexgarage.sistema', '1', true);
  update nexgarage.itens set aprovado = (id = any (p_itens)) where orcamento_id = v_orc.id;
  perform set_config('nexgarage.sistema', '0', true);

  perform set_config('nexgarage.sistema', '1', true);
  update nexgarage.orcamentos
     set status = case when v_aprovados = v_total_itens then 'aprovado' else 'parcial' end::nexgarage.status_orcamento,
         decidido_em = now()
   where id = v_orc.id;
  perform set_config('nexgarage.sistema', '0', true);

  insert into nexgarage.ordens_servico
    (empresa_id, cliente_id, veiculo_id, orcamento_id, km_entrada, relato_cliente, observacoes, desconto)
  values (
    v_orc.empresa_id, v_orc.cliente_id, v_orc.veiculo_id, v_orc.id, v_orc.km, v_orc.relato_cliente, v_orc.observacoes,
    -- Desconto do orçamento só vale se o cliente aprovou tudo.
    case when v_aprovados = v_total_itens then v_orc.desconto else 0 end
  )
  returning id into v_os_id;

  insert into nexgarage.itens
    (empresa_id, ordem_servico_id, tipo, produto_id, servico_id, descricao, quantidade, valor_unitario,
     custo_unitario, desconto, colaborador_id, comissao_percentual, garantia_dias, aprovado, origem_item_id, posicao)
  select empresa_id, v_os_id, tipo, produto_id, servico_id, descricao, quantidade, valor_unitario,
         custo_unitario, desconto, colaborador_id, comissao_percentual, garantia_dias, true, id, posicao
    from nexgarage.itens
   where orcamento_id = v_orc.id and aprovado
   order by posicao, created_at;

  return v_os_id;
end;
$$;

-- Muda a etapa da OS. Mecânico move pelas etapas de trabalho; entregar e
-- cancelar ficam com quem atende (admin, consultor, financeiro).
create or replace function nexgarage.mudar_status_os(
  p_os_id uuid, p_status nexgarage.status_os, p_data_entrega timestamptz default null
) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_os nexgarage.ordens_servico;
begin
  select * into v_os from nexgarage.ordens_servico
   where id = p_os_id and empresa_id = nexgarage.current_empresa_id();
  if v_os.id is null or not nexgarage.is_active_user() then
    raise exception 'OS não encontrada.';
  end if;
  if p_status in ('entregue', 'cancelada') and not nexgarage.pode_cadastrar() then
    raise exception 'Seu papel não permite entregar ou cancelar a OS.';
  end if;
  update nexgarage.ordens_servico
     set status = p_status,
         data_entrega = case when p_status = 'entregue' then coalesce(p_data_entrega, data_entrega) else data_entrega end
   where id = v_os.id;
end;
$$;

-- Diagnóstico técnico: qualquer usuário ativo da oficina (inclusive mecânico).
create or replace function nexgarage.salvar_diagnostico_os(p_os_id uuid, p_diagnostico text) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not nexgarage.is_active_user() then
    raise exception 'Acesso negado.';
  end if;
  update nexgarage.ordens_servico set diagnostico = nullif(btrim(p_diagnostico), '')
   where id = p_os_id and empresa_id = nexgarage.current_empresa_id()
     and status not in ('entregue', 'cancelada');
  if not found then
    raise exception 'OS não encontrada ou já encerrada.';
  end if;
end;
$$;

-- -----------------------------------------------------------------------------
-- 8. RLS
-- -----------------------------------------------------------------------------
alter table nexgarage.orcamentos enable row level security;
alter table nexgarage.ordens_servico enable row level security;
alter table nexgarage.itens enable row level security;

do $$
declare
  t text;
begin
  foreach t in array array['orcamentos', 'ordens_servico', 'itens'] loop
    execute format('drop policy if exists %1$s_select on nexgarage.%1$I', t);
    execute format('drop policy if exists %1$s_insert on nexgarage.%1$I', t);
    execute format('drop policy if exists %1$s_update on nexgarage.%1$I', t);
    execute format('drop policy if exists %1$s_delete on nexgarage.%1$I', t);
    execute format($f$
      create policy %1$s_select on nexgarage.%1$I for select to authenticated
        using (empresa_id = (select nexgarage.current_empresa_id()));
      create policy %1$s_insert on nexgarage.%1$I for insert to authenticated
        with check (empresa_id = (select nexgarage.current_empresa_id()) and (select nexgarage.pode_cadastrar()));
      create policy %1$s_update on nexgarage.%1$I for update to authenticated
        using (empresa_id = (select nexgarage.current_empresa_id()) and (select nexgarage.pode_cadastrar()))
        with check (empresa_id = (select nexgarage.current_empresa_id()) and (select nexgarage.pode_cadastrar()));
    $f$, t);
  end loop;
end $$;

-- Excluir orçamento/OS: só admin. Remover item de um documento em aberto:
-- quem cadastra (as travas de status ficam nos triggers).
create policy orcamentos_delete on nexgarage.orcamentos for delete to authenticated
  using (empresa_id = (select nexgarage.current_empresa_id()) and (select nexgarage.is_admin_user()));
create policy ordens_servico_delete on nexgarage.ordens_servico for delete to authenticated
  using (empresa_id = (select nexgarage.current_empresa_id()) and (select nexgarage.is_admin_user()));
create policy itens_delete on nexgarage.itens for delete to authenticated
  using (empresa_id = (select nexgarage.current_empresa_id()) and (select nexgarage.pode_cadastrar()));

-- -----------------------------------------------------------------------------
-- 9. Permissões
-- -----------------------------------------------------------------------------
grant select, insert, update, delete on nexgarage.orcamentos, nexgarage.ordens_servico, nexgarage.itens to authenticated;
grant all on nexgarage.orcamentos, nexgarage.ordens_servico, nexgarage.itens to service_role;
revoke execute on all functions in schema nexgarage from public, anon, authenticated;
grant execute on all functions in schema nexgarage to service_role;
grant execute on function
  nexgarage.current_empresa_id(),
  nexgarage.is_active_user(),
  nexgarage.tem_papel(nexgarage.papel_usuario[]),
  nexgarage.is_admin_user(),
  nexgarage.pode_cadastrar(),
  nexgarage.somente_digitos(text),
  nexgarage.update_my_profile(text, text),
  nexgarage.complete_my_onboarding(text, text, text, text, text, text),
  nexgarage.aprovar_orcamento(uuid, uuid[]),
  nexgarage.mudar_status_os(uuid, nexgarage.status_os, timestamptz),
  nexgarage.salvar_diagnostico_os(uuid, text)
to authenticated;
