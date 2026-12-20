-- Testes de banco do NexGarage: isolamento entre oficinas (RLS), isolamento
-- em relação ao NexLab (mesmo projeto Supabase), papéis, privilégios e regras
-- de cadastro/estoque. Cada verificação grava PASS/FAIL em teste_ng.resultado.
\set ON_ERROR_STOP 0
\set QUIET 1
set client_min_messages = warning;

create schema teste_ng;
create table teste_ng.resultado (n serial, nome text, ok boolean, detalhe text);
grant usage on schema teste_ng to anon, authenticated;
create function teste_ng.ok(p_nome text, p_ok boolean, p_detalhe text default null) returns void
language sql security definer set search_path = '' as
$$ insert into teste_ng.resultado (nome, ok, detalhe) values (p_nome, coalesce(p_ok, false), p_detalhe) $$;
grant execute on function teste_ng.ok(text, boolean, text) to anon, authenticated;

create function teste_ng.erro(p_sql text) returns text language plpgsql as $$
begin
  execute p_sql;
  return null;
exception when others then
  return sqlerrm;
end $$;
grant execute on function teste_ng.erro(text) to anon, authenticated;

create function teste_ng.como(p_user uuid) returns void language sql as
$$ select set_config('request.jwt.claim.sub', coalesce(p_user::text, ''), false) $$;
grant execute on function teste_ng.como(uuid) to anon, authenticated;

-- ---------------------------------------------------------------- dados
-- Oficina A: admin, consultor, mecânico, financeiro, inativo.
-- Oficina B: admin. Mais um usuário que só existe no NexLab.
insert into auth.users (id, email) values
  ('1a000000-0000-4000-8000-0000000000a1', 'ng-admin-a@teste'),
  ('1a000000-0000-4000-8000-0000000000c1', 'ng-consultor-a@teste'),
  ('1a000000-0000-4000-8000-0000000000e1', 'ng-mecanico-a@teste'),
  ('1a000000-0000-4000-8000-0000000000f1', 'ng-financeiro-a@teste'),
  ('1a000000-0000-4000-8000-0000000000d1', 'ng-inativo-a@teste'),
  ('1b000000-0000-4000-8000-0000000000a1', 'ng-admin-b@teste'),
  ('1c000000-0000-4000-8000-0000000000aa', 'so-nexlab@teste');

insert into nexgarage.empresas (id, nome_fantasia, onboarding_concluido) values
  ('a1111111-0000-4000-8000-000000000000', 'Oficina A', true),
  ('b2222222-0000-4000-8000-000000000000', 'Oficina B', true);

insert into nexgarage.profiles (id, empresa_id, nome, role, ativo) values
  ('1a000000-0000-4000-8000-0000000000a1', 'a1111111-0000-4000-8000-000000000000', 'Admin A', 'admin', true),
  ('1a000000-0000-4000-8000-0000000000c1', 'a1111111-0000-4000-8000-000000000000', 'Consultor A', 'consultor', true),
  ('1a000000-0000-4000-8000-0000000000e1', 'a1111111-0000-4000-8000-000000000000', 'Mecânico A', 'mecanico', true),
  ('1a000000-0000-4000-8000-0000000000f1', 'a1111111-0000-4000-8000-000000000000', 'Financeiro A', 'financeiro', true),
  ('1a000000-0000-4000-8000-0000000000d1', 'a1111111-0000-4000-8000-000000000000', 'Inativo A', 'admin', false),
  ('1b000000-0000-4000-8000-0000000000a1', 'b2222222-0000-4000-8000-000000000000', 'Admin B', 'admin', true);

insert into nexgarage.clientes (id, empresa_id, nome, documento) values
  ('c1000000-0000-4000-8000-00000000000b', 'b2222222-0000-4000-8000-000000000000', 'Cliente da B', '123.456.789-09');
insert into nexgarage.veiculos (empresa_id, cliente_id, placa, modelo) values
  ('b2222222-0000-4000-8000-000000000000', 'c1000000-0000-4000-8000-00000000000b', 'abc-1d23', 'Onix');
insert into nexgarage.produtos (id, empresa_id, descricao, preco_venda) values
  ('d1000000-0000-4000-8000-00000000000b', 'b2222222-0000-4000-8000-000000000000', 'Filtro B', 30);

-- Usuário do NexLab (schema public) para provar que os sistemas não se cruzam.
insert into public.empresas (id, nome_fantasia, onboarding_concluido)
  values ('cccccccc-1111-4000-8000-000000000000', 'Lab do teste NexGarage', true);
insert into public.profiles (id, nome, role, empresa_id, ativo)
  values ('1c000000-0000-4000-8000-0000000000aa', 'Só NexLab', 'admin', 'cccccccc-1111-4000-8000-000000000000', true);

-- ------------------------------------------------- catálogo / privilégios
select teste_ng.ok('Catálogo: toda tabela do schema nexgarage tem RLS ligada',
  not exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
               where n.nspname = 'nexgarage' and c.relkind = 'r' and not c.relrowsecurity),
  (select string_agg(c.relname, ', ') from pg_class c join pg_namespace n on n.oid = c.relnamespace
    where n.nspname = 'nexgarage' and c.relkind = 'r' and not c.relrowsecurity));
select teste_ng.ok('Catálogo: toda função do schema fixa search_path',
  not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
               where n.nspname = 'nexgarage' and p.proconfig is null),
  (select string_agg(p.proname, ', ') from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'nexgarage' and p.proconfig is null));
select teste_ng.ok('Catálogo: nenhuma função do schema é executável por anon',
  not exists (select 1 from pg_proc p join pg_namespace n on n.oid = p.pronamespace
               where n.nspname = 'nexgarage' and p.prorettype <> 'trigger'::regtype
                 and has_function_privilege('anon', p.oid, 'execute')),
  (select string_agg(p.proname, ', ') from pg_proc p join pg_namespace n on n.oid = p.pronamespace
    where n.nspname = 'nexgarage' and p.prorettype <> 'trigger'::regtype
      and has_function_privilege('anon', p.oid, 'execute')));
select teste_ng.ok('Catálogo: buscar_usuario_auth (lê e-mails do Auth) só para service_role',
  not has_function_privilege('authenticated', 'nexgarage.buscar_usuario_auth(text)', 'execute')
  and has_function_privilege('service_role', 'nexgarage.buscar_usuario_auth(text)', 'execute'));
select teste_ng.ok('Catálogo: anon não tem privilégio em nenhuma tabela do schema',
  not exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
               where n.nspname = 'nexgarage' and c.relkind = 'r'
                 and has_table_privilege('anon', c.oid, 'select,insert,update,delete')));
select teste_ng.ok('Catálogo: nenhum objeto do NexGarage foi criado no schema public',
  not exists (select 1 from pg_class c join pg_namespace n on n.oid = c.relnamespace
               where n.nspname = 'public' and c.relname in ('clientes', 'veiculos', 'produtos', 'colaboradores', 'fornecedores', 'configuracoes')));

-- ---------------------------------------------------------------- normalização
select teste_ng.ok('Placa normalizada (maiúsculas, sem traço) e documento só dígitos',
  (select placa from nexgarage.veiculos where modelo = 'Onix') = 'ABC1D23'
  and (select documento from nexgarage.clientes where nome = 'Cliente da B') = '12345678909');
select teste_ng.ok('Placa em formato inválido é recusada',
  teste_ng.erro($$insert into nexgarage.veiculos (empresa_id, cliente_id, placa, modelo)
    values ('b2222222-0000-4000-8000-000000000000', 'c1000000-0000-4000-8000-00000000000b', 'AB12', 'Gol')$$) is not null);
select teste_ng.ok('Configurações padrão criadas junto com a empresa',
  (select count(*) from nexgarage.configuracoes) = 2
  and (select validade_orcamento_dias from nexgarage.configuracoes where empresa_id = 'a1111111-0000-4000-8000-000000000000') = 7);

-- ---------------------------------------------------------------- anon
set role anon;
select teste_ng.como(null);
select teste_ng.ok('Anon: sem acesso a clientes (erro de permissão)',
  teste_ng.erro('select count(*) from nexgarage.clientes') is not null);
reset role;

-- ------------------------------------------------- usuário só do NexLab
select teste_ng.como('1c000000-0000-4000-8000-0000000000aa');
set role authenticated;
select teste_ng.ok('Usuário só do NexLab: não vê nada do NexGarage',
  (select count(*) from nexgarage.empresas) = 0 and (select count(*) from nexgarage.clientes) = 0
  and (select count(*) from nexgarage.profiles) = 0 and not nexgarage.is_active_user());
select teste_ng.ok('Usuário só do NexLab: não consegue cadastrar cliente no NexGarage',
  teste_ng.erro($$insert into nexgarage.clientes (nome) values ('Invasor')$$) is not null);
select teste_ng.ok('Usuário só do NexLab: continua vendo a própria empresa no NexLab',
  (select count(*) from public.empresas) = 1);
reset role;

-- ------------------------------------------------- admin da oficina A
select teste_ng.como('1a000000-0000-4000-8000-0000000000a1');
set role authenticated;
select teste_ng.ok('Admin A: não vê nada da oficina B',
  (select count(*) from nexgarage.clientes) = 0 and (select count(*) from nexgarage.veiculos) = 0
  and (select count(*) from nexgarage.produtos) = 0 and (select count(*) from nexgarage.empresas) = 1);
select teste_ng.ok('Admin A: não vê nada do NexLab (schema public)',
  (select count(*) from public.empresas) = 0 and (select count(*) from public.entidades) = 0);

insert into nexgarage.clientes (id, nome, tipo_pessoa, documento, empresa_id)
  values ('c1000000-0000-4000-8000-00000000000a', 'João da Silva', 'fisica', '529.982.247-25', 'b2222222-0000-4000-8000-000000000000');
select teste_ng.ok('Admin A: empresa_id enviado pelo frontend é ignorado (vai para a própria oficina)',
  (select empresa_id from nexgarage.clientes where id = 'c1000000-0000-4000-8000-00000000000a') = 'a1111111-0000-4000-8000-000000000000');

select teste_ng.ok('Admin A: não consegue ligar veículo a cliente da oficina B (FK composta)',
  teste_ng.erro($$insert into nexgarage.veiculos (cliente_id, placa, modelo)
    values ('c1000000-0000-4000-8000-00000000000b', 'XYZ9A99', 'Corolla')$$) is not null);
insert into nexgarage.veiculos (id, cliente_id, placa, modelo, marca)
  values ('ee000000-0000-4000-8000-00000000000a', 'c1000000-0000-4000-8000-00000000000a', 'ABC1D23', 'HB20', 'Hyundai');
select teste_ng.ok('Admin A: mesma placa pode existir em outra oficina (unicidade por empresa)',
  (select count(*) from nexgarage.veiculos where placa = 'ABC1D23') = 1);
select teste_ng.ok('Admin A: placa repetida na mesma oficina é recusada',
  teste_ng.erro($$insert into nexgarage.veiculos (cliente_id, placa, modelo)
    values ('c1000000-0000-4000-8000-00000000000a', 'abc1d23', 'Outro')$$) is not null);
select teste_ng.ok('Admin A: CPF repetido na mesma oficina é recusado',
  teste_ng.erro($$insert into nexgarage.clientes (nome, documento) values ('Duplicado', '52998224725')$$) is not null);
select teste_ng.ok('Admin A: não consegue mover a própria linha para outra empresa',
  teste_ng.erro($$update nexgarage.clientes set empresa_id = 'b2222222-0000-4000-8000-000000000000'
    where id = 'c1000000-0000-4000-8000-00000000000a'$$) is null
  and (select empresa_id from nexgarage.clientes where id = 'c1000000-0000-4000-8000-00000000000a') = 'a1111111-0000-4000-8000-000000000000');

-- Estoque: saldo inicial vira movimento; saldo só muda por movimento.
insert into nexgarage.produtos (id, descricao, preco_custo, preco_venda, estoque_atual)
  values ('d1000000-0000-4000-8000-00000000000a', 'Óleo 5W30', 25, 45, 10);
select teste_ng.ok('Estoque: produto com saldo inicial gera 1 movimento sem somar em dobro',
  (select estoque_atual from nexgarage.produtos where id = 'd1000000-0000-4000-8000-00000000000a') = 10
  and (select count(*) from nexgarage.estoque_movimentos where produto_id = 'd1000000-0000-4000-8000-00000000000a' and tipo = 'estoque_inicial') = 1);
update nexgarage.produtos set estoque_atual = 999, preco_venda = 50 where id = 'd1000000-0000-4000-8000-00000000000a';
select teste_ng.ok('Estoque: editar o saldo direto no produto é ignorado (o resto da edição vale)',
  (select estoque_atual from nexgarage.produtos where id = 'd1000000-0000-4000-8000-00000000000a') = 10
  and (select preco_venda from nexgarage.produtos where id = 'd1000000-0000-4000-8000-00000000000a') = 50);
insert into nexgarage.estoque_movimentos (produto_id, tipo, quantidade) values ('d1000000-0000-4000-8000-00000000000a', 'entrada', 5);
insert into nexgarage.estoque_movimentos (produto_id, tipo, quantidade) values ('d1000000-0000-4000-8000-00000000000a', 'saida', -3);
insert into nexgarage.estoque_movimentos (produto_id, tipo, quantidade) values ('d1000000-0000-4000-8000-00000000000a', 'ajuste', -1);
select teste_ng.ok('Estoque: entrada/saída/ajuste atualizam o saldo (10 + 5 - 3 - 1 = 11)',
  (select estoque_atual from nexgarage.produtos where id = 'd1000000-0000-4000-8000-00000000000a') = 11);
select teste_ng.ok('Estoque: saída com quantidade positiva é recusada',
  teste_ng.erro($$insert into nexgarage.estoque_movimentos (produto_id, tipo, quantidade)
    values ('d1000000-0000-4000-8000-00000000000a', 'saida', 2)$$) is not null);
select teste_ng.ok('Estoque: movimento não pode ser editado nem excluído (histórico imutável)',
  teste_ng.erro($$update nexgarage.estoque_movimentos set quantidade = 100$$) is null
  and (select sum(quantidade) from nexgarage.estoque_movimentos where produto_id = 'd1000000-0000-4000-8000-00000000000a') = 11
  and teste_ng.erro($$delete from nexgarage.estoque_movimentos$$) is null
  and (select count(*) from nexgarage.estoque_movimentos where produto_id = 'd1000000-0000-4000-8000-00000000000a') = 4);
select teste_ng.ok('Estoque: movimento em produto de outra oficina é recusado',
  teste_ng.erro($$insert into nexgarage.estoque_movimentos (produto_id, tipo, quantidade)
    values ('d1000000-0000-4000-8000-00000000000b', 'entrada', 1)$$) is not null);

insert into nexgarage.colaboradores (id, nome, funcao) values ('cb000000-0000-4000-8000-00000000000a', 'Zé Mecânico', 'mecanico');
insert into nexgarage.colaboradores_privado (colaborador_id, documento, salario, comissao_servicos_pct)
  values ('cb000000-0000-4000-8000-00000000000a', '529.982.247-25', 3000, 10);
select teste_ng.ok('Admin A: cadastra colaborador e dados privados',
  (select salario from nexgarage.colaboradores_privado where colaborador_id = 'cb000000-0000-4000-8000-00000000000a') = 3000);
insert into nexgarage.servicos (descricao, preco, tempo_padrao_horas) values ('Troca de óleo', 60, 0.5);
insert into nexgarage.fornecedores (nome, documento) values ('Distribuidora X', '11.222.333/0001-81');
update nexgarage.configuracoes set validade_orcamento_dias = 15;
select teste_ng.ok('Admin A: altera as configurações da própria oficina',
  (select validade_orcamento_dias from nexgarage.configuracoes) = 15);
select teste_ng.ok('Admin A: vê os perfis da própria oficina (5) e nenhum da B',
  (select count(*) from nexgarage.profiles) = 5);
reset role;

-- ------------------------------------------------- consultor
select teste_ng.como('1a000000-0000-4000-8000-0000000000c1');
set role authenticated;
select teste_ng.ok('Consultor: cadastra cliente, veículo, produto e serviço',
  teste_ng.erro($$insert into nexgarage.clientes (nome) values ('Maria')$$) is null
  and teste_ng.erro($$insert into nexgarage.veiculos (cliente_id, modelo) values ('c1000000-0000-4000-8000-00000000000a', 'Uno')$$) is null
  and teste_ng.erro($$insert into nexgarage.produtos (descricao) values ('Pastilha')$$) is null
  and teste_ng.erro($$insert into nexgarage.servicos (descricao) values ('Alinhamento')$$) is null);
select teste_ng.ok('Consultor: não exclui cliente (só admin)',
  teste_ng.erro($$delete from nexgarage.clientes where nome = 'Maria'$$) is null
  and (select count(*) from nexgarage.clientes where nome = 'Maria') = 1);
select teste_ng.ok('Consultor: não vê dados privados de colaboradores',
  (select count(*) from nexgarage.colaboradores_privado) = 0
  and (select count(*) from nexgarage.colaboradores) = 1);
select teste_ng.ok('Consultor: não cadastra colaborador',
  teste_ng.erro($$insert into nexgarage.colaboradores (nome) values ('Novo')$$) is not null);
select teste_ng.ok('Consultor: não altera configurações nem dados da empresa',
  teste_ng.erro($$update nexgarage.configuracoes set validade_orcamento_dias = 30$$) is null
  and (select validade_orcamento_dias from nexgarage.configuracoes) = 15
  and teste_ng.erro($$update nexgarage.empresas set nome_fantasia = 'Hack'$$) is null
  and (select nome_fantasia from nexgarage.empresas) = 'Oficina A');
select teste_ng.ok('Consultor: vê só o próprio perfil e não promove a si mesmo',
  (select count(*) from nexgarage.profiles) = 1
  and teste_ng.erro($$update nexgarage.profiles set role = 'admin'$$) is null
  and (select role from nexgarage.profiles) = 'consultor');
reset role;

-- ------------------------------------------------- mecânico
select teste_ng.como('1a000000-0000-4000-8000-0000000000e1');
set role authenticated;
select teste_ng.ok('Mecânico: consulta clientes, veículos e produtos',
  (select count(*) from nexgarage.clientes) >= 2 and (select count(*) from nexgarage.veiculos) >= 1
  and (select count(*) from nexgarage.produtos) >= 1);
select teste_ng.ok('Mecânico: não cadastra cliente, produto nem movimenta estoque',
  teste_ng.erro($$insert into nexgarage.clientes (nome) values ('X')$$) is not null
  and teste_ng.erro($$insert into nexgarage.produtos (descricao) values ('X')$$) is not null
  and teste_ng.erro($$insert into nexgarage.estoque_movimentos (produto_id, tipo, quantidade)
        values ('d1000000-0000-4000-8000-00000000000a', 'entrada', 1)$$) is not null);
select teste_ng.ok('Mecânico: não edita preço de produto',
  teste_ng.erro($$update nexgarage.produtos set preco_venda = 1$$) is null
  and (select preco_venda from nexgarage.produtos where id = 'd1000000-0000-4000-8000-00000000000a') = 50);
reset role;

-- ------------------------------------------------- financeiro
select teste_ng.como('1a000000-0000-4000-8000-0000000000f1');
set role authenticated;
select teste_ng.ok('Financeiro: vê dados privados de colaboradores (comissão/salário)',
  (select count(*) from nexgarage.colaboradores_privado) = 1);
select teste_ng.ok('Financeiro: cadastra fornecedor',
  teste_ng.erro($$insert into nexgarage.fornecedores (nome) values ('Auto Peças Y')$$) is null);
reset role;

-- ------------------------------------------------- inativo
select teste_ng.como('1a000000-0000-4000-8000-0000000000d1');
set role authenticated;
select teste_ng.ok('Inativo: perde todo acesso, mesmo sendo admin',
  (select count(*) from nexgarage.clientes) = 0 and (select count(*) from nexgarage.empresas) = 0
  and not nexgarage.is_active_user());
reset role;

-- ------------------------------------------------- RPCs do usuário
select teste_ng.como('1a000000-0000-4000-8000-0000000000c1');
set role authenticated;
select teste_ng.ok('update_my_profile: recusa CPF inválido',
  teste_ng.erro($$select nexgarage.update_my_profile('Consultor', '123')$$) is not null);
-- Grava num comando e confere no seguinte (um mesmo comando não enxerga a
-- própria gravação feita dentro da função).
select nexgarage.update_my_profile('Carlos Consultor', '529.982.247-25');
select teste_ng.ok('update_my_profile: grava nome e CPF só com dígitos',
  (select documento_fiscal from nexgarage.profiles) = '52998224725'
  and (select nome from nexgarage.profiles) = 'Carlos Consultor');
select teste_ng.ok('complete_my_onboarding: recusado para quem não é admin',
  teste_ng.erro($$select nexgarage.complete_my_onboarding('X', 'Y', '11', 'a@b.c')$$) is not null);
reset role;

-- ------------------------------------------------- admin da oficina B
select teste_ng.como('1b000000-0000-4000-8000-0000000000a1');
set role authenticated;
select teste_ng.ok('Admin B: vê só o que é da oficina B',
  (select count(*) from nexgarage.clientes) = 1 and (select count(*) from nexgarage.produtos) = 1
  and (select count(*) from nexgarage.colaboradores) = 0 and (select count(*) from nexgarage.estoque_movimentos) = 0);
select teste_ng.ok('Admin B: não altera cliente da oficina A',
  teste_ng.erro($$update nexgarage.clientes set nome = 'Hack' where id = 'c1000000-0000-4000-8000-00000000000a'$$) is null
  and (select count(*) from nexgarage.clientes where nome = 'Hack') = 0);
reset role;
select teste_ng.ok('Admin B: cliente da A continua intacto',
  (select nome from nexgarage.clientes where id = 'c1000000-0000-4000-8000-00000000000a') = 'João da Silva');

-- ================================================= Fase 2: orçamento → OS
select teste_ng.como('1a000000-0000-4000-8000-0000000000a1');
set role authenticated;
insert into nexgarage.clientes (id, nome) values
  ('c2000000-0000-4000-8000-0000000000a1', 'Maria Atendimento'),
  ('c2000000-0000-4000-8000-0000000000a2', 'Outro Cliente');
insert into nexgarage.veiculos (id, cliente_id, placa, modelo, km_atual) values
  ('e2000000-0000-4000-8000-0000000000a1', 'c2000000-0000-4000-8000-0000000000a1', 'FAS2E22', 'HB20', 1000),
  ('e2000000-0000-4000-8000-0000000000a2', 'c2000000-0000-4000-8000-0000000000a2', 'OUT1234', 'Uno', null);
insert into nexgarage.produtos (id, descricao, preco_custo, preco_venda, estoque_atual) values
  ('d2000000-0000-4000-8000-0000000000a1', 'Pastilha de freio', 20, 50, 10);
insert into nexgarage.servicos (id, descricao, preco, garantia_dias) values
  ('f2000000-0000-4000-8000-0000000000a1', 'Troca de pastilhas', 100, 180);
insert into nexgarage.orcamentos (id, cliente_id, veiculo_id, km) values
  ('0a000000-0000-4000-8000-0000000000a1', 'c2000000-0000-4000-8000-0000000000a1', 'e2000000-0000-4000-8000-0000000000a1', 1200);
select teste_ng.ok('Orçamento: nasce aberto, com número 1 e validade das preferências (15 dias, alterada acima)',
  (select numero = 1 and status = 'aberto' and validade = current_date + 15
     from nexgarage.orcamentos where id = '0a000000-0000-4000-8000-0000000000a1'));
select teste_ng.ok('Orçamento: veículo de outro cliente é recusado',
  teste_ng.erro($$insert into nexgarage.orcamentos (cliente_id, veiculo_id)
    values ('c2000000-0000-4000-8000-0000000000a1', 'e2000000-0000-4000-8000-0000000000a2')$$) like '%não pertence%');

insert into nexgarage.itens (id, orcamento_id, tipo, produto_id, descricao, quantidade, valor_unitario, posicao) values
  ('1e000000-0000-4000-8000-0000000000a1', '0a000000-0000-4000-8000-0000000000a1', 'produto', 'd2000000-0000-4000-8000-0000000000a1', '', 2, 50, 1);
insert into nexgarage.itens (id, orcamento_id, tipo, servico_id, descricao, quantidade, valor_unitario, desconto, posicao) values
  ('1e000000-0000-4000-8000-0000000000a2', '0a000000-0000-4000-8000-0000000000a1', 'servico', 'f2000000-0000-4000-8000-0000000000a1', '', 1, 100, 10, 2);
insert into nexgarage.itens (id, orcamento_id, tipo, descricao, quantidade, valor_unitario, posicao) values
  ('1e000000-0000-4000-8000-0000000000a3', '0a000000-0000-4000-8000-0000000000a1', 'servico', 'Alinhamento', 1, 60, 3);
select teste_ng.ok('Itens: descrição, custo e garantia copiados do cadastro (snapshot)',
  (select descricao = 'Pastilha de freio' and custo_unitario = 20 and garantia_dias = 90
     from nexgarage.itens where id = '1e000000-0000-4000-8000-0000000000a1')
  and (select descricao = 'Troca de pastilhas' and garantia_dias = 180
     from nexgarage.itens where id = '1e000000-0000-4000-8000-0000000000a2'));
select teste_ng.ok('Orçamento: totais calculados pelo banco (peças 100 + serviços 150 = 250)',
  (select total_produtos = 100 and total_servicos = 150 and total = 250
     from nexgarage.orcamentos where id = '0a000000-0000-4000-8000-0000000000a1'));
update nexgarage.orcamentos set total_produtos = 1 where id = '0a000000-0000-4000-8000-0000000000a1';
select teste_ng.ok('Orçamento: total alterado pelo frontend é ignorado',
  (select total_produtos from nexgarage.orcamentos where id = '0a000000-0000-4000-8000-0000000000a1') = 100);
select teste_ng.ok('Orçamento: aprovar direto na tabela é recusado (só pela opção Aprovar)',
  teste_ng.erro($$update nexgarage.orcamentos set status = 'aprovado' where id = '0a000000-0000-4000-8000-0000000000a1'$$) is not null);
reset role;

-- Consultor aprova a peça e a troca de pastilhas; o cliente recusa o alinhamento.
select teste_ng.como('1a000000-0000-4000-8000-0000000000c1');
set role authenticated;
select nexgarage.aprovar_orcamento('0a000000-0000-4000-8000-0000000000a1',
  array['1e000000-0000-4000-8000-0000000000a1', '1e000000-0000-4000-8000-0000000000a2']::uuid[]) as os1 \gset
select teste_ng.ok('Aprovação parcial: orçamento fica "parcial" e o item recusado marcado',
  (select status = 'parcial' and decidido_em is not null from nexgarage.orcamentos where id = '0a000000-0000-4000-8000-0000000000a1')
  and (select aprovado = false from nexgarage.itens where id = '1e000000-0000-4000-8000-0000000000a3'));
select teste_ng.ok('Aprovação: OS nº 1 aberta só com os itens aprovados (100 + 90 = 190)',
  (select numero = 1 and status = 'aberta' and total = 190 and total_pendente = 0
     from nexgarage.ordens_servico where id = :'os1')
  and (select count(*) from nexgarage.itens where ordem_servico_id = :'os1' and aprovado) = 2);
select teste_ng.ok('Aprovação: checklist de entrada copiado das preferências e km do veículo atualizado',
  (select jsonb_array_length(checklist) = 8 from nexgarage.ordens_servico where id = :'os1')
  and (select km_atual from nexgarage.veiculos where id = 'e2000000-0000-4000-8000-0000000000a1') = 1200);
select teste_ng.ok('Aprovação: orçamento decidido não aceita aprovar de novo nem mudar itens',
  teste_ng.erro($$select nexgarage.aprovar_orcamento('0a000000-0000-4000-8000-0000000000a1', array['1e000000-0000-4000-8000-0000000000a3']::uuid[])$$) is not null
  and teste_ng.erro($$update nexgarage.itens set quantidade = 5 where id = '1e000000-0000-4000-8000-0000000000a1'$$) is not null);
select teste_ng.ok('Estoque (ao entregar): aprovar não baixa a peça',
  (select estoque_atual from nexgarage.produtos where id = 'd2000000-0000-4000-8000-0000000000a1') = 10);
-- Complemento: o mecânico achou mais uma pastilha; aguarda o cliente.
insert into nexgarage.itens (id, ordem_servico_id, tipo, produto_id, descricao, quantidade, valor_unitario) values
  ('1e000000-0000-4000-8000-0000000000b1', :'os1', 'produto', 'd2000000-0000-4000-8000-0000000000a1', '', 1, 50);
select teste_ng.ok('Complemento: item pendente soma em total_pendente, não no total',
  (select total = 190 and total_pendente = 50 from nexgarage.ordens_servico where id = :'os1'));
reset role;

select teste_ng.como('1a000000-0000-4000-8000-0000000000e1');
set role authenticated;
select nexgarage.mudar_status_os(:'os1', 'em_execucao');
select nexgarage.salvar_diagnostico_os(:'os1', 'Pastilhas no limite');
select teste_ng.ok('Mecânico: muda a etapa e registra o diagnóstico',
  (select status = 'em_execucao' and diagnostico = 'Pastilhas no limite' from nexgarage.ordens_servico where id = :'os1'));
select teste_ng.ok('Mecânico: não entrega a OS nem altera itens',
  teste_ng.erro(format($$select nexgarage.mudar_status_os(%L, 'entregue')$$, :'os1')) is not null
  and teste_ng.erro(format($$insert into nexgarage.itens (ordem_servico_id, tipo, descricao) values (%L, 'servico', 'X')$$, :'os1')) is not null);
reset role;

select teste_ng.como('1a000000-0000-4000-8000-0000000000c1');
set role authenticated;
select nexgarage.mudar_status_os(:'os1', 'entregue');
select teste_ng.ok('Entrega: baixa só as peças aprovadas (10 - 2 = 8) com movimento ligado à OS',
  (select estoque_atual from nexgarage.produtos where id = 'd2000000-0000-4000-8000-0000000000a1') = 8
  and (select count(*) from nexgarage.estoque_movimentos where origem_tipo = 'os' and origem_id = :'os1' and quantidade = -2) = 1
  and (select data_entrega is not null and data_conclusao is not null from nexgarage.ordens_servico where id = :'os1'));
select teste_ng.ok('Entrega: OS entregue não aceita item nem reabertura pelo consultor',
  teste_ng.erro(format($$insert into nexgarage.itens (ordem_servico_id, tipo, descricao, aprovado) values (%L, 'servico', 'X', true)$$, :'os1')) is not null
  and teste_ng.erro(format($$select nexgarage.mudar_status_os(%L, 'pronta')$$, :'os1')) is not null);
reset role;

select teste_ng.como('1a000000-0000-4000-8000-0000000000a1');
set role authenticated;
select nexgarage.mudar_status_os(:'os1', 'pronta');
select teste_ng.ok('Admin reabre a OS: peças voltam ao estoque (8 → 10) e a data de entrega é limpa',
  (select estoque_atual from nexgarage.produtos where id = 'd2000000-0000-4000-8000-0000000000a1') = 10
  and (select data_entrega is null from nexgarage.ordens_servico where id = :'os1'));
update nexgarage.configuracoes set baixa_estoque = 'ao_aplicar';
update nexgarage.itens set aprovado = true where id = '1e000000-0000-4000-8000-0000000000b1';
select teste_ng.ok('Estoque (ao aplicar): aprovar o complemento baixa na hora (10 → 9) e soma no total',
  (select estoque_atual from nexgarage.produtos where id = 'd2000000-0000-4000-8000-0000000000a1') = 9
  and (select total = 240 and total_pendente = 0 from nexgarage.ordens_servico where id = :'os1'));
select nexgarage.mudar_status_os(:'os1', 'cancelada');
select teste_ng.ok('Cancelar a OS devolve tudo o que saiu (9 → 10)',
  (select estoque_atual from nexgarage.produtos where id = 'd2000000-0000-4000-8000-0000000000a1') = 10);

-- OS direta (sem orçamento), baixa ao aplicar e remoção de peça.
insert into nexgarage.ordens_servico (id, cliente_id, veiculo_id) values
  ('05000000-0000-4000-8000-0000000000a2', 'c2000000-0000-4000-8000-0000000000a1', 'e2000000-0000-4000-8000-0000000000a1');
insert into nexgarage.itens (id, ordem_servico_id, tipo, produto_id, descricao, quantidade, valor_unitario, aprovado) values
  ('1e000000-0000-4000-8000-0000000000c1', '05000000-0000-4000-8000-0000000000a2', 'produto', 'd2000000-0000-4000-8000-0000000000a1', '', 3, 50, true);
select teste_ng.ok('OS direta: número 2 e peça aprovada baixa na hora (10 → 7)',
  (select numero from nexgarage.ordens_servico where id = '05000000-0000-4000-8000-0000000000a2') = 2
  and (select estoque_atual from nexgarage.produtos where id = 'd2000000-0000-4000-8000-0000000000a1') = 7);
update nexgarage.itens set quantidade = 1 where id = '1e000000-0000-4000-8000-0000000000c1';
select teste_ng.ok('Reduzir a quantidade devolve a diferença (7 → 9)',
  (select estoque_atual from nexgarage.produtos where id = 'd2000000-0000-4000-8000-0000000000a1') = 9);
delete from nexgarage.itens where id = '1e000000-0000-4000-8000-0000000000c1';
select teste_ng.ok('Remover a peça da OS devolve ao estoque (9 → 10)',
  (select estoque_atual from nexgarage.produtos where id = 'd2000000-0000-4000-8000-0000000000a1') = 10);
update nexgarage.configuracoes set permite_estoque_negativo = false;
select teste_ng.ok('Sem estoque negativo: peça acima do saldo é recusada',
  teste_ng.erro($$insert into nexgarage.itens (ordem_servico_id, tipo, produto_id, descricao, quantidade, aprovado)
    values ('05000000-0000-4000-8000-0000000000a2', 'produto', 'd2000000-0000-4000-8000-0000000000a1', '', 50, true)$$) like '%insuficiente%');
update nexgarage.configuracoes set exige_orcamento_aprovado = true;
select teste_ng.ok('Preferência "exige orçamento aprovado": OS direta é recusada',
  teste_ng.erro($$insert into nexgarage.ordens_servico (cliente_id) values ('c2000000-0000-4000-8000-0000000000a1')$$) like '%exige orçamento%');
update nexgarage.configuracoes set exige_orcamento_aprovado = false, permite_estoque_negativo = true, baixa_estoque = 'ao_entregar';
update nexgarage.orcamentos set status = 'recusado' where numero = 1;
select teste_ng.ok('Orçamento aprovado não pode virar recusado depois',
  (select status from nexgarage.orcamentos where numero = 1) = 'parcial');
reset role;

select teste_ng.como('1b000000-0000-4000-8000-0000000000a1');
set role authenticated;
select teste_ng.ok('Admin B: não vê orçamentos, OS nem itens da oficina A',
  (select count(*) from nexgarage.orcamentos) = 0 and (select count(*) from nexgarage.ordens_servico) = 0
  and (select count(*) from nexgarage.itens) = 0);
select teste_ng.ok('Admin B: não aprova orçamento nem muda OS da oficina A',
  teste_ng.erro($$select nexgarage.aprovar_orcamento('0a000000-0000-4000-8000-0000000000a1', array['1e000000-0000-4000-8000-0000000000a3']::uuid[])$$) like '%não encontrado%'
  and teste_ng.erro(format($$select nexgarage.mudar_status_os(%L, 'aberta')$$, :'os1')) like '%não encontrada%');
insert into nexgarage.ordens_servico (cliente_id) values ('c1000000-0000-4000-8000-00000000000b');
select teste_ng.ok('Admin B: numeração da OS é por oficina (começa em 1)',
  (select numero from nexgarage.ordens_servico) = 1);
reset role;

-- ------------------------------------------- vínculo de usuário do NexLab
-- Fluxo da Edge Function nexgarage-invite-user quando o e-mail já tem login:
-- acha o id pelo e-mail e só cria o profile (service_role, sem convite).
set role service_role;
insert into nexgarage.profiles (id, empresa_id, nome, role)
  select nexgarage.buscar_usuario_auth(' SO-NEXLAB@teste '), 'b2222222-0000-4000-8000-000000000000', 'Só NexLab vinculado', 'consultor';
reset role;
select teste_ng.como('1c000000-0000-4000-8000-0000000000aa');
set role authenticated;
select teste_ng.ok('Vínculo: usuário do NexLab passa a ver a oficina B e continua no NexLab',
  (select count(*) from nexgarage.clientes) = 1 and nexgarage.is_active_user()
  and (select count(*) from public.empresas) = 1);
reset role;

-- ------------------------------------------------- storage
select teste_ng.como('1a000000-0000-4000-8000-0000000000a1');
set role authenticated;
insert into nexgarage.ordens_servico (id, cliente_id) values
  ('05000000-0000-4000-8000-0000000000a9', 'c2000000-0000-4000-8000-0000000000a1');
insert into nexgarage.itens (id, ordem_servico_id, tipo, produto_id, descricao, quantidade, valor_unitario, aprovado)
values ('1e000000-0000-4000-8000-0000000000a9', '05000000-0000-4000-8000-0000000000a9',
        'produto', 'd2000000-0000-4000-8000-0000000000a1', '', 2, 50, true);
select estoque_atual as saldo_antes from nexgarage.produtos where id = 'd2000000-0000-4000-8000-0000000000a1' \gset
select nexgarage.baixar_estoque_os('05000000-0000-4000-8000-0000000000a9');
select nexgarage.baixar_estoque_os('05000000-0000-4000-8000-0000000000a9');
select teste_ng.ok('Baixa manual antecipada e reenvio único',
  (select estoque_atual from nexgarage.produtos where id = 'd2000000-0000-4000-8000-0000000000a1') = :'saldo_antes'::numeric - 2
  and (select count(*) from nexgarage.estoque_movimentos where origem_id = '05000000-0000-4000-8000-0000000000a9') = 1);
select nexgarage.mudar_status_os('05000000-0000-4000-8000-0000000000a9', 'entregue');
select teste_ng.ok('Entrega não repete a baixa manual',
  (select count(*) from nexgarage.estoque_movimentos where origem_id = '05000000-0000-4000-8000-0000000000a9') = 1);
select nexgarage.mudar_status_os('05000000-0000-4000-8000-0000000000a9', 'pronta');
select teste_ng.ok('Conta a receber exige que o valor conferido ainda seja o total da OS',
  teste_ng.erro($$select nexgarage.lancar_conta_os('05000000-0000-4000-8000-0000000000a9', current_date, 90)$$) like '%valor mudou%');
select nexgarage.lancar_conta_os('05000000-0000-4000-8000-0000000000a9', current_date, 100) as conta_os \gset
select teste_ng.ok('Conta a receber gera um único lançamento com o valor da OS',
  (select valor from nexgarage.contas_receber where id = :'conta_os') = 100
  and teste_ng.erro($$select nexgarage.lancar_conta_os('05000000-0000-4000-8000-0000000000a9', current_date, 100)$$) like '%já tem%');
select teste_ng.ok('OS com cobrança ativa rejeita cancelamento e alteração de valor',
  teste_ng.erro($$select nexgarage.mudar_status_os('05000000-0000-4000-8000-0000000000a9', 'cancelada')$$) like '%Estorne%'
  and teste_ng.erro($$update nexgarage.itens set quantidade = 1 where id = '1e000000-0000-4000-8000-0000000000a9'$$) like '%Estorne%');
reset role;
select teste_ng.como('1a000000-0000-4000-8000-0000000000e1');
set role authenticated;
select teste_ng.ok('Mecânico não vê cobrança nem opera estoque ou cobrança',
  (select count(*) from nexgarage.contas_receber) = 0
  and teste_ng.erro($$select nexgarage.baixar_estoque_os('05000000-0000-4000-8000-0000000000a9')$$) like '%não permite%'
  and teste_ng.erro($$select nexgarage.lancar_conta_os('05000000-0000-4000-8000-0000000000a9', current_date, 100)$$) like '%não permite%');
reset role;
select teste_ng.como('1b000000-0000-4000-8000-0000000000a1');
set role authenticated;
select teste_ng.ok('Outra oficina não vê nem opera os lançamentos',
  (select count(*) from nexgarage.contas_receber) = 0
  and teste_ng.erro($$select nexgarage.baixar_estoque_os('05000000-0000-4000-8000-0000000000a9')$$) like '%não encontrada%'
  and teste_ng.erro(format($$select nexgarage.estornar_conta_os('05000000-0000-4000-8000-0000000000a9', %L)$$, :'conta_os')) like '%não encontrada%');
reset role;
select teste_ng.como('1a000000-0000-4000-8000-0000000000f1');
set role authenticated;
select nexgarage.estornar_conta_os('05000000-0000-4000-8000-0000000000a9', :'conta_os');
select nexgarage.mudar_status_os('05000000-0000-4000-8000-0000000000a9', 'cancelada');
select teste_ng.ok('Estorno preserva histórico e cancelamento devolve estoque',
  (select estornado_em is not null from nexgarage.contas_receber where id = :'conta_os')
  and (select estoque_atual from nexgarage.produtos where id = 'd2000000-0000-4000-8000-0000000000a1') = :'saldo_antes'::numeric);
reset role;

-- ------------------------------------------------- storage
select teste_ng.ok('Storage: bucket próprio nexgarage-logos criado e público',
  (select public from storage.buckets where id = 'nexgarage-logos'));

-- ---------------------------------------------- filiais e papéis por oficina
select teste_ng.como('1a000000-0000-4000-8000-0000000000a1');
set role authenticated;
select teste_ng.ok('Multilojas: perfis existentes mantêm a oficina principal',
  (select id from nexgarage.minhas_oficinas() where principal) = 'a1111111-0000-4000-8000-000000000000'
  and nexgarage.current_empresa_id() = 'a1111111-0000-4000-8000-000000000000');
select nexgarage.criar_filial('afa11111-0000-4000-8000-000000000000', 'Filial do teste');
select nexgarage.criar_filial('afa11111-0000-4000-8000-000000000000', 'Filial do teste');
select teste_ng.ok('Multilojas: criar filial adiciona acesso e permite repetir o mesmo pedido',
  (select count(*) from nexgarage.minhas_oficinas()) = 2
  and (select papel from nexgarage.minhas_oficinas() where not principal) = 'admin'
  and not exists (select 1 from nexgarage.minhas_oficinas() where id = 'b2222222-0000-4000-8000-000000000000'));
select set_config('request.headers', '{"x-nexgarage-oficina":"afa11111-0000-4000-8000-000000000000"}', false);
select teste_ng.ok('Multilojas: filial começa com cadastros, OS, estoque e financeiro próprios',
  nexgarage.current_empresa_id() = 'afa11111-0000-4000-8000-000000000000'
  and (select count(*) from nexgarage.configuracoes) = 1
  and (select count(*) from nexgarage.clientes) = 0
  and (select count(*) from nexgarage.produtos) = 0
  and (select count(*) from nexgarage.ordens_servico) = 0
  and (select count(*) from nexgarage.contas_receber) = 0
  and teste_ng.erro($$select nexgarage.mudar_status_os('05000000-0000-4000-8000-0000000000a9', 'pronta')$$) like '%não encontrada%');
insert into nexgarage.clientes (id, nome) values ('caf11111-0000-4000-8000-000000000000', 'Cliente da filial');
insert into nexgarage.ordens_servico (cliente_id) values ('caf11111-0000-4000-8000-000000000000');
select nexgarage.complete_my_onboarding('Admin A', 'Filial do teste', '11999990000', 'filial@teste');
select teste_ng.ok('Multilojas: gravação e configuração usam a filial da requisição',
  (select empresa_id from nexgarage.clientes where id = 'caf11111-0000-4000-8000-000000000000') = nexgarage.current_empresa_id()
  and (select numero from nexgarage.ordens_servico) = 1
  and (select onboarding_concluido from nexgarage.empresas));
select teste_ng.ok('Multilojas: acesso direto ao cadastro de vínculos é privado',
  teste_ng.erro('select * from nexgarage.oficina_usuarios') like '%permission denied%'
  and not has_function_privilege('authenticated',
    'nexgarage.vincular_usuario_oficina(uuid,uuid,uuid,text,nexgarage.papel_usuario)', 'execute'));
select teste_ng.ok('Multilojas: dados comerciais editáveis e vínculo com matriz protegido',
  has_column_privilege('authenticated', 'nexgarage.empresas', 'nome_fantasia', 'update')
  and not has_column_privilege('authenticated', 'nexgarage.empresas', 'matriz_id', 'update')
  and not has_column_privilege('authenticated', 'nexgarage.empresas', 'is_demo', 'update'));

reset role;
select teste_ng.como(null);
set role service_role;
select nexgarage.vincular_usuario_oficina(
  '1a000000-0000-4000-8000-0000000000a1', 'afa11111-0000-4000-8000-000000000000',
  '1a000000-0000-4000-8000-0000000000c1', 'Consultor A', 'mecanico');
reset role;
select teste_ng.como('1a000000-0000-4000-8000-0000000000c1');
set role authenticated;
select teste_ng.ok('Multilojas: segundo vínculo atribui papel só à filial',
  (select role from nexgarage.meu_perfil_na_oficina()) = 'mecanico'
  and (select count(*) from nexgarage.usuarios_da_oficina()) = 1
  and not nexgarage.pode_cadastrar()
  and not nexgarage.pode_gerir_logo('afa11111-0000-4000-8000-000000000000')
  and teste_ng.erro($$select nexgarage.criar_filial('afb11111-0000-4000-8000-000000000000', 'Outra')$$) is not null);
select set_config('request.headers', '{}', false);
select teste_ng.ok('Multilojas: voltar à matriz restaura papel e escopo da matriz',
  (select role from nexgarage.meu_perfil_na_oficina()) = 'consultor' and nexgarage.pode_cadastrar()
  and not exists (select 1 from nexgarage.clientes where id = 'caf11111-0000-4000-8000-000000000000'));
select set_config('request.headers', '{"x-nexgarage-oficina":"b2222222-0000-4000-8000-000000000000"}', false);
select teste_ng.ok('Multilojas: seleção sem vínculo não usa a oficina principal',
  nexgarage.current_empresa_id() is null and not nexgarage.pode_cadastrar()
  and not exists (select 1 from nexgarage.clientes));
select set_config('request.headers', '{"x-nexgarage-oficina":"invalida"}', false);
select teste_ng.ok('Multilojas: seleção inválida também fica sem escopo',
  nexgarage.current_empresa_id() is null and not nexgarage.is_active_user());

reset role;
select teste_ng.como('1a000000-0000-4000-8000-0000000000a1');
set role authenticated;
select set_config('request.headers', '{"x-nexgarage-oficina":"afa11111-0000-4000-8000-000000000000"}', false);
select nexgarage.editar_usuario_da_oficina('1a000000-0000-4000-8000-0000000000c1', 'Nome incorreto', 'mecanico', false);
select teste_ng.ok('Multilojas: revogar acesso não altera perfil nem papel da matriz',
  (select not ativo and nome = 'Carlos Consultor' from nexgarage.usuarios_da_oficina()
    where id = '1a000000-0000-4000-8000-0000000000c1')
  and nexgarage.pode_gerir_logo('afa11111-0000-4000-8000-000000000000')
  and not nexgarage.pode_gerir_logo('b2222222-0000-4000-8000-000000000000'));
reset role;
select teste_ng.como('1a000000-0000-4000-8000-0000000000c1');
set role authenticated;
select teste_ng.ok('Multilojas: acesso revogado na filial e ativo na matriz',
  not nexgarage.is_active_user() and (select count(*) from nexgarage.minhas_oficinas()) = 1);
select set_config('request.headers', '{}', false);
select teste_ng.ok('Multilojas: matriz continua ativa após revogação na filial',
  nexgarage.is_active_user() and (select role from nexgarage.meu_perfil_na_oficina()) = 'consultor');
reset role;
select teste_ng.como(null);

-- -------------------------------------------------- repasses da Stone e caixa
insert into nexgarage.recebiveis_stone
  (empresa_id, referencia, transacao, captura_em, vencimento, bandeira, parcela, total_parcelas, valor_bruto, valor_liquido)
values ('a1111111-0000-4000-8000-000000000000', 'teste-parcela-stone', '1234', '2026-12-15 16:00',
        '2027-01-15', 'Visa', 1, 2, 100, 97);

select teste_ng.como('1a000000-0000-4000-8000-0000000000f1');
set role authenticated;
insert into nexgarage.caixa_movimentos (id, tipo, valor, descricao)
values ('ca000000-0000-4000-8000-000000000001', 'saldo_inicial', 100, 'Saldo inicial'),
       ('ca000000-0000-4000-8000-000000000002', 'entrada', 25, 'Entrada teste'),
       ('ca000000-0000-4000-8000-000000000003', 'saida', 30, 'Saída teste');
insert into nexgarage.caixa_movimentos (id, tipo, valor, descricao)
values ('ca000000-0000-4000-8000-000000000002', 'entrada', 25, 'Entrada teste')
on conflict (id) do nothing;

select teste_ng.ok('Financeiro: caixa e Stone têm saldos independentes',
  (select sum(case when tipo = 'saida' then -valor else valor end) from nexgarage.caixa_movimentos) = 95
  and (select sum(valor_liquido) from nexgarage.recebiveis_stone) = 97
  and (select count(*) from nexgarage.caixa_movimentos where created_by = auth.uid()
       and data = (now() at time zone 'America/Sao_Paulo')::date) = 3);
select teste_ng.ok('Financeiro: saldo inicial é único e lançamentos são preservados',
  teste_ng.erro($$insert into nexgarage.caixa_movimentos (tipo, valor, descricao) values ('saldo_inicial', 10, 'Outro saldo')$$) like '%duplicate%'
  and teste_ng.erro($$update nexgarage.caixa_movimentos set valor = 25$$) like '%permission denied%'
  and teste_ng.erro($$delete from nexgarage.caixa_movimentos$$) like '%permission denied%'
  and not has_table_privilege('authenticated', 'nexgarage.recebiveis_stone', 'insert'));

reset role;
select teste_ng.como('1a000000-0000-4000-8000-0000000000e1');
set role authenticated;
select teste_ng.ok('Mecânico não lê Stone nem lê ou registra movimentos de caixa',
  not exists (select 1 from nexgarage.recebiveis_stone)
  and not exists (select 1 from nexgarage.caixa_movimentos)
  and teste_ng.erro($$insert into nexgarage.caixa_movimentos (tipo, valor, descricao) values ('entrada', 5, 'Teste')$$) like '%row-level security%');

reset role;
select teste_ng.como('1a000000-0000-4000-8000-0000000000a1');
set role authenticated;
select set_config('request.headers', '{"x-nexgarage-oficina":"afa11111-0000-4000-8000-000000000000"}', false);
select teste_ng.ok('Filial não vê Stone nem caixa da matriz',
  not exists (select 1 from nexgarage.recebiveis_stone)
  and not exists (select 1 from nexgarage.caixa_movimentos));
reset role;
select set_config('request.headers', '{}', false);
select teste_ng.como(null);

-- --------------------------------------------- contas a pagar e despesas mensais
select teste_ng.como('1a000000-0000-4000-8000-0000000000f1');
set role authenticated;
insert into nexgarage.despesas_mensais (descricao, valor, mes_inicio, dia_vencimento)
values ('Contador teste', 400, '2027-01-01', null), ('Despesa dia 31', 50, '2027-02-01', 31);
insert into nexgarage.contas_pagar (id, favorecido, descricao, competencia, vencimento, valor, desconto)
values ('ca000000-0000-4000-8000-000000000004', 'Fornecedor teste', 'Boleto teste',
        '2027-02-01', '2027-02-02', 200, 10);
select nexgarage.gerar_contas_mensais('2027-02-01');
select nexgarage.gerar_contas_mensais('2027-02-01');
select teste_ng.ok('Contas a pagar: recorrência, descontos e dia ainda não definido',
  (select count(*) from nexgarage.contas_pagar where competencia = '2027-02-01') = 3
  and (select vencimento is null and valor = 400 from nexgarage.contas_pagar where competencia = '2027-02-01' and favorecido = 'Contador teste')
  and (select vencimento = '2027-02-28' from nexgarage.contas_pagar where competencia = '2027-02-01' and favorecido = 'Despesa dia 31')
  and (select desconto = 10 from nexgarage.contas_pagar where id = 'ca000000-0000-4000-8000-000000000004'));

update nexgarage.contas_pagar set pago_em = current_date, valor_pago = 190
where id = 'ca000000-0000-4000-8000-000000000004';
update nexgarage.contas_pagar set pago_em = current_date, valor_pago = 1
where id = 'ca000000-0000-4000-8000-000000000004';
select teste_ng.ok('Contas a pagar: baixa preserva o valor nominal e não se repete',
  (select pago_em = current_date and valor_pago = 190 and valor = 200
   from nexgarage.contas_pagar where id = 'ca000000-0000-4000-8000-000000000004')
  and teste_ng.erro($$update nexgarage.contas_pagar set valor = 190$$) like '%permission denied%');

reset role;
select teste_ng.como('1a000000-0000-4000-8000-0000000000e1');
set role authenticated;
select teste_ng.ok('Mecânico não lê as contas a pagar nem as despesas mensais',
  not exists (select 1 from nexgarage.contas_pagar)
  and not exists (select 1 from nexgarage.despesas_mensais));
reset role;
select teste_ng.como('1a000000-0000-4000-8000-0000000000a1');
set role authenticated;
select set_config('request.headers', '{"x-nexgarage-oficina":"afa11111-0000-4000-8000-000000000000"}', false);
select nexgarage.gerar_contas_mensais('2027-02-01');
select teste_ng.ok('Filial não gera nem lê despesas mensais da matriz',
  not exists (select 1 from nexgarage.contas_pagar)
  and not exists (select 1 from nexgarage.despesas_mensais));
reset role;
select set_config('request.headers', '{}', false);
select teste_ng.como(null);

\echo
select case when ok then 'PASS' else 'FAIL' end || '  ' || nome || coalesce('  — ' || detalhe, '') from teste_ng.resultado order by n;
select (select count(*) from teste_ng.resultado where ok) || '/' || count(*) || ' passaram' from teste_ng.resultado;
