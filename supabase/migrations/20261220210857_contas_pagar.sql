create table nexgarage.despesas_mensais (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references nexgarage.empresas (id),
  descricao text not null check (char_length(btrim(descricao)) between 1 and 160),
  valor numeric(12,2) not null check (valor > 0 and valor <> 'NaN'::numeric),
  mes_inicio date not null check (mes_inicio between date '2000-01-01' and date '2100-12-01' and extract(day from mes_inicio) = 1),
  dia_vencimento smallint check (dia_vencimento between 1 and 31),
  referencia text,
  unique (empresa_id, id),
  unique (empresa_id, referencia)
);

create table nexgarage.contas_pagar (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references nexgarage.empresas (id),
  favorecido text not null check (char_length(btrim(favorecido)) between 1 and 160),
  descricao text not null check (char_length(btrim(descricao)) between 1 and 160),
  competencia date not null check (competencia between date '2000-01-01' and date '2100-12-01' and extract(day from competencia) = 1),
  vencimento date,
  valor numeric(12,2) not null check (valor > 0 and valor <> 'NaN'::numeric),
  desconto numeric(12,2) not null default 0 check (desconto >= 0 and desconto < valor),
  observacao text not null default '' check (char_length(observacao) <= 300),
  referencia text,
  despesa_mensal_id uuid,
  pago_em date,
  valor_pago numeric(12,2),
  check (vencimento is not null or despesa_mensal_id is not null),
  check (vencimento is null or (vencimento >= competencia and vencimento < competencia + interval '1 month')),
  check ((pago_em is null) = (valor_pago is null)),
  check (pago_em is null or isfinite(pago_em)),
  check (valor_pago is null or (valor_pago > 0 and valor_pago <> 'NaN'::numeric)),
  unique (empresa_id, referencia),
  unique (empresa_id, despesa_mensal_id, competencia),
  foreign key (empresa_id, despesa_mensal_id) references nexgarage.despesas_mensais (empresa_id, id)
);

create index idx_ng_contas_pagar_empresa_mes on nexgarage.contas_pagar (empresa_id, competencia, vencimento, id);

create trigger trg_despesas_mensais_set_empresa before insert on nexgarage.despesas_mensais
for each row execute function nexgarage.trg_set_empresa_id();
create trigger trg_contas_pagar_set_empresa before insert on nexgarage.contas_pagar
for each row execute function nexgarage.trg_set_empresa_id();

alter table nexgarage.despesas_mensais enable row level security;
alter table nexgarage.contas_pagar enable row level security;
revoke all on nexgarage.despesas_mensais, nexgarage.contas_pagar from public, anon, authenticated;
grant all on nexgarage.despesas_mensais, nexgarage.contas_pagar to service_role;
grant select on nexgarage.despesas_mensais, nexgarage.contas_pagar to authenticated;
grant insert (id, descricao, valor, mes_inicio, dia_vencimento) on nexgarage.despesas_mensais to authenticated;
grant insert (id, favorecido, descricao, competencia, vencimento, valor, desconto, despesa_mensal_id) on nexgarage.contas_pagar to authenticated;
grant update (pago_em, valor_pago) on nexgarage.contas_pagar to authenticated;

create policy despesas_mensais_financeiro on nexgarage.despesas_mensais for all to authenticated
  using (empresa_id = (select nexgarage.current_empresa_id())
         and (select nexgarage.tem_papel(array['admin', 'financeiro']::nexgarage.papel_usuario[])))
  with check (empresa_id = (select nexgarage.current_empresa_id())
              and (select nexgarage.tem_papel(array['admin', 'financeiro']::nexgarage.papel_usuario[])));

create policy contas_pagar_select on nexgarage.contas_pagar for select to authenticated
  using (empresa_id = (select nexgarage.current_empresa_id())
         and (select nexgarage.tem_papel(array['admin', 'financeiro']::nexgarage.papel_usuario[])));

create policy contas_pagar_insert on nexgarage.contas_pagar for insert to authenticated
  with check (empresa_id = (select nexgarage.current_empresa_id())
              and (select nexgarage.tem_papel(array['admin', 'financeiro']::nexgarage.papel_usuario[])));

create policy contas_pagar_registrar_pagamento on nexgarage.contas_pagar for update to authenticated
  using (pago_em is null and empresa_id = (select nexgarage.current_empresa_id())
         and (select nexgarage.tem_papel(array['admin', 'financeiro']::nexgarage.papel_usuario[])))
  with check (pago_em <= (now() at time zone 'America/Sao_Paulo')::date
              and empresa_id = (select nexgarage.current_empresa_id())
              and (select nexgarage.tem_papel(array['admin', 'financeiro']::nexgarage.papel_usuario[])));

-- Materializa os meses já decorridos e a competência selecionada, se futura.
-- A chave única permite abrir a tela em paralelo sem duplicar lançamentos.
create function nexgarage.gerar_contas_mensais(p_mes date) returns void
language plpgsql security invoker set search_path = '' as $$
declare
  mes_atual date := date_trunc('month', now() at time zone 'America/Sao_Paulo')::date;
begin
  if p_mes is null or p_mes < date '2000-01-01' or p_mes > date '2100-12-01' or extract(day from p_mes) <> 1 then
    raise exception 'Selecione um mês válido.';
  end if;

  insert into nexgarage.contas_pagar (favorecido, descricao, valor, competencia, vencimento, despesa_mensal_id)
  select r.descricao, 'Despesa mensal', r.valor, periodo.mes,
         case when r.dia_vencimento is not null then
           least(periodo.mes + (r.dia_vencimento - 1), (periodo.mes + interval '1 month - 1 day')::date)
         end,
         r.id
  from nexgarage.despesas_mensais r
  cross join lateral (
    select g.mes::date from generate_series(r.mes_inicio::timestamp, mes_atual::timestamp, interval '1 month') g(mes)
    union all
    select p_mes where p_mes > mes_atual and p_mes >= r.mes_inicio
  ) periodo
  where r.empresa_id = (select nexgarage.current_empresa_id())
  on conflict (empresa_id, despesa_mensal_id, competencia) do nothing;
end;
$$;

revoke execute on function nexgarage.gerar_contas_mensais(date) from public, anon, authenticated;
grant execute on function nexgarage.gerar_contas_mensais(date) to authenticated;
