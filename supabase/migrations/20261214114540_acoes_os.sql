alter table nexgarage.ordens_servico
  add column estoque_baixa_manual boolean not null default false;

create table nexgarage.contas_receber (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references nexgarage.empresas (id),
  ordem_servico_id uuid not null,
  cliente_id uuid not null,
  valor numeric(12, 2) not null check (valor > 0),
  vencimento date not null check (isfinite(vencimento)),
  created_at timestamptz not null default now(),
  created_by uuid references nexgarage.profiles (id) on delete set null,
  estornado_em timestamptz,
  estornado_por uuid references nexgarage.profiles (id) on delete set null,
  foreign key (empresa_id, ordem_servico_id) references nexgarage.ordens_servico (empresa_id, id),
  foreign key (empresa_id, cliente_id) references nexgarage.clientes (empresa_id, id)
);

create unique index uq_ng_conta_ativa_os on nexgarage.contas_receber (ordem_servico_id)
  where estornado_em is null;
create index idx_ng_conta_empresa_vencimento on nexgarage.contas_receber (empresa_id, vencimento, id);
create index idx_ng_conta_os on nexgarage.contas_receber (ordem_servico_id);
create index idx_ng_conta_cliente on nexgarage.contas_receber (empresa_id, cliente_id);

alter table nexgarage.contas_receber enable row level security;
revoke all on nexgarage.contas_receber from public, anon, authenticated;
grant select on nexgarage.contas_receber to authenticated;
grant all on nexgarage.contas_receber to service_role;
create policy contas_receber_select on nexgarage.contas_receber for select to authenticated
  using (empresa_id = (select nexgarage.current_empresa_id())
         and (select nexgarage.tem_papel(array['admin', 'financeiro']::nexgarage.papel_usuario[])));

-- O proprietário mantém a escrita da conta em uma operação única, com checagem
-- de papel e bloqueio da OS antes de ler o total ou de estornar.
create function nexgarage.lancar_conta_os(p_os_id uuid, p_vencimento date, p_valor numeric) returns uuid
language plpgsql security definer set search_path = '' as $$
declare
  v_os nexgarage.ordens_servico;
  v_id uuid;
begin
  if not nexgarage.tem_papel(array['admin', 'financeiro']::nexgarage.papel_usuario[]) then
    raise exception 'Seu papel não permite lançar contas a receber.';
  end if;
  select * into v_os from nexgarage.ordens_servico
   where id = p_os_id and empresa_id = nexgarage.current_empresa_id() for update;
  if not found or v_os.status = 'cancelada' then
    raise exception 'OS não encontrada ou cancelada.';
  end if;
  if exists (select 1 from nexgarage.contas_receber where ordem_servico_id = v_os.id and estornado_em is null) then
    raise exception 'Esta OS já tem uma conta a receber lançada.';
  end if;
  if v_os.total <= 0 or exists (
    select 1 from nexgarage.itens where ordem_servico_id = v_os.id and aprovado is null
  ) then
    raise exception 'A OS precisa ter valor positivo e nenhum item aguardando aprovação.';
  end if;
  if p_valor is distinct from v_os.total then
    raise exception 'O valor mudou. Atualize a lista e confira o total antes de lançar.';
  end if;
  if p_vencimento is null or not isfinite(p_vencimento) then
    raise exception 'Informe um vencimento válido.';
  end if;
  insert into nexgarage.contas_receber (empresa_id, ordem_servico_id, cliente_id, valor, vencimento, created_by)
  values (v_os.empresa_id, v_os.id, v_os.cliente_id, v_os.total, p_vencimento, auth.uid())
  returning id into v_id;
  return v_id;
end;
$$;

create function nexgarage.estornar_conta_os(p_os_id uuid, p_conta_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
begin
  if not nexgarage.tem_papel(array['admin', 'financeiro']::nexgarage.papel_usuario[]) then
    raise exception 'Seu papel não permite estornar contas a receber.';
  end if;
  perform 1 from nexgarage.ordens_servico
   where id = p_os_id and empresa_id = nexgarage.current_empresa_id() for update;
  if not found then raise exception 'OS não encontrada.'; end if;
  update nexgarage.contas_receber set estornado_em = now(), estornado_por = auth.uid()
   where id = p_conta_id and ordem_servico_id = p_os_id and empresa_id = nexgarage.current_empresa_id()
     and estornado_em is null;
  if not found then raise exception 'Conta em aberto não encontrada para esta OS.'; end if;
end;
$$;

create function nexgarage.trg_os_acoes_proteger() returns trigger
language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    new.estoque_baixa_manual := false;
    return new;
  end if;
  if (new.cliente_id is distinct from old.cliente_id
      or new.total_produtos + new.total_servicos - new.desconto is distinct from old.total
      or (new.status = 'cancelada' and old.status <> 'cancelada'))
     and exists (select 1 from nexgarage.contas_receber
                 where ordem_servico_id = old.id and estornado_em is null) then
    raise exception 'Estorne a conta a receber antes de mudar o cliente, o valor ou cancelar a OS.';
  end if;
  if new.status = 'cancelada' then
    new.estoque_baixa_manual := false;
  elsif coalesce(current_setting('nexgarage.baixando_os', true), '') <> new.id::text then
    new.estoque_baixa_manual := old.estoque_baixa_manual;
  end if;
  return new;
end;
$$;

-- Depois de preparar os totais e antes da sincronização do estoque.
create trigger trg_ordens_servico_z_acoes before insert or update on nexgarage.ordens_servico
for each row execute function nexgarage.trg_os_acoes_proteger();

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
  select * into v_os from nexgarage.ordens_servico
   where id = p_item.ordem_servico_id and empresa_id = p_item.empresa_id;
  select * into v_prod from nexgarage.produtos
   where id = p_item.produto_id and empresa_id = p_item.empresa_id for no key update;
  select * into v_cfg from nexgarage.configuracoes where empresa_id = p_item.empresa_id;

  if v_os.id is not null and (v_prod.controla_estoque or p_item.quantidade_baixada > 0)
     and p_item.aprovado is true and v_os.status <> 'cancelada'
     and (v_os.estoque_baixa_manual or v_cfg.baixa_estoque = 'ao_aplicar' or v_os.status = 'entregue') then
    v_desejado := case when v_prod.controla_estoque then p_item.quantidade
                       else least(p_item.quantidade, p_item.quantidade_baixada) end;
  end if;
  v_delta := v_desejado - p_item.quantidade_baixada;
  if v_delta = 0 then return v_desejado; end if;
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
    case when v_delta > 0 then 'Saída para a OS nº ' else 'Devolução da OS nº ' end || v_os.numero::text
  );
  return v_desejado;
end;
$$;

create function nexgarage.baixar_estoque_os(p_os_id uuid) returns void
language plpgsql security definer set search_path = '' as $$
declare
  v_os nexgarage.ordens_servico;
begin
  if not nexgarage.pode_cadastrar() then
    raise exception 'Seu papel não permite dar baixa no estoque.';
  end if;
  select * into v_os from nexgarage.ordens_servico
   where id = p_os_id and empresa_id = nexgarage.current_empresa_id() for update;
  if not found or v_os.status = 'cancelada' then
    raise exception 'OS não encontrada ou cancelada.';
  end if;
  if not exists (
    select 1 from nexgarage.itens i
    join nexgarage.produtos p on (p.empresa_id, p.id) = (i.empresa_id, i.produto_id)
    where i.ordem_servico_id = v_os.id and i.aprovado is true and p.controla_estoque
  ) then
    raise exception 'A OS não tem peças aprovadas com controle de estoque.';
  end if;
  perform set_config('nexgarage.baixando_os', v_os.id::text, true);
  update nexgarage.ordens_servico set estoque_baixa_manual = true where id = v_os.id;
  perform set_config('nexgarage.baixando_os', '', true);
  perform set_config('nexgarage.sistema', '1', true);
  update nexgarage.itens set quantidade_baixada = quantidade_baixada
   where ordem_servico_id = v_os.id and produto_id is not null;
  perform set_config('nexgarage.sistema', '0', true);
end;
$$;

revoke execute on function nexgarage.trg_os_acoes_proteger() from public, anon, authenticated;
revoke execute on function nexgarage.baixar_estoque_os(uuid), nexgarage.lancar_conta_os(uuid, date, numeric),
  nexgarage.estornar_conta_os(uuid, uuid) from public, anon, authenticated;
grant execute on function nexgarage.baixar_estoque_os(uuid), nexgarage.lancar_conta_os(uuid, date, numeric),
  nexgarage.estornar_conta_os(uuid, uuid) to authenticated;
