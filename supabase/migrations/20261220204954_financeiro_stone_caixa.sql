create table nexgarage.recebiveis_stone (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references nexgarage.empresas (id),
  referencia text not null,
  transacao text not null,
  captura_em timestamp not null check (isfinite(captura_em)),
  vencimento date not null check (isfinite(vencimento)),
  bandeira text not null,
  parcela smallint not null,
  total_parcelas smallint not null,
  valor_bruto numeric(12,2) not null check (valor_bruto > 0 and valor_bruto <> 'NaN'::numeric),
  valor_liquido numeric(12,2) not null check (valor_liquido > 0 and valor_liquido <= valor_bruto),
  importado_em timestamptz not null default now(),
  check (parcela between 1 and total_parcelas),
  unique (empresa_id, referencia)
);

create index idx_ng_stone_empresa_vencimento on nexgarage.recebiveis_stone (empresa_id, vencimento, id);

create table nexgarage.caixa_movimentos (
  id uuid primary key default gen_random_uuid(),
  empresa_id uuid not null references nexgarage.empresas (id),
  tipo text not null check (tipo in ('saldo_inicial', 'entrada', 'saida')),
  valor numeric(12,2) not null check (
    valor <> 'NaN'::numeric and (valor > 0 or (tipo = 'saldo_inicial' and valor = 0))
  ),
  descricao text not null check (char_length(btrim(descricao)) between 1 and 160),
  data date not null default (now() at time zone 'America/Sao_Paulo')::date check (isfinite(data)),
  created_at timestamptz not null default now(),
  created_by uuid default auth.uid() references nexgarage.profiles (id) on delete set null
);

create unique index uq_ng_caixa_saldo_inicial on nexgarage.caixa_movimentos (empresa_id)
  where tipo = 'saldo_inicial';
create index idx_ng_caixa_empresa_data on nexgarage.caixa_movimentos (empresa_id, data desc, created_at desc, id);

create trigger trg_caixa_movimentos_set_empresa before insert on nexgarage.caixa_movimentos
for each row execute function nexgarage.trg_set_empresa_id();

alter table nexgarage.recebiveis_stone enable row level security;
alter table nexgarage.caixa_movimentos enable row level security;
revoke all on nexgarage.recebiveis_stone, nexgarage.caixa_movimentos from public, anon, authenticated;
grant select on nexgarage.recebiveis_stone, nexgarage.caixa_movimentos to authenticated;
grant insert (id, tipo, valor, descricao) on nexgarage.caixa_movimentos to authenticated;
grant all on nexgarage.recebiveis_stone, nexgarage.caixa_movimentos to service_role;

create policy recebiveis_stone_select on nexgarage.recebiveis_stone for select to authenticated
  using (empresa_id = (select nexgarage.current_empresa_id())
         and (select nexgarage.tem_papel(array['admin', 'financeiro']::nexgarage.papel_usuario[])));

create policy caixa_movimentos_select on nexgarage.caixa_movimentos for select to authenticated
  using (empresa_id = (select nexgarage.current_empresa_id())
         and (select nexgarage.tem_papel(array['admin', 'financeiro']::nexgarage.papel_usuario[])));

create policy caixa_movimentos_insert on nexgarage.caixa_movimentos for insert to authenticated
  with check (empresa_id = (select nexgarage.current_empresa_id())
              and (select nexgarage.tem_papel(array['admin', 'financeiro']::nexgarage.papel_usuario[])));
