-- Diagnóstico do NexGarage (somente leitura). Rodar no SQL Editor.

-- 1. Migration aplicada?
select count(*) as tabelas_nexgarage
from information_schema.tables where table_schema = 'nexgarage';

-- 2. Alguma tabela sem RLS? (esperado: nenhuma linha)
select c.relname as tabela_sem_rls
from pg_class c join pg_namespace n on n.oid = c.relnamespace
where n.nspname = 'nexgarage' and c.relkind = 'r' and not c.relrowsecurity;

-- 3. Schema exposto na API? (procure "nexgarage" na lista; se vier vazio,
--    confira em Project Settings › Data API › Exposed schemas)
select current_setting('pgrst.db_schemas', true) as schemas_expostos;

-- 4. Bucket de logos
select id, public from storage.buckets where id = 'nexgarage-logos';

-- 5. Oficinas e usuários
select e.nome_fantasia, e.status_assinatura, e.onboarding_concluido,
       count(p.id) filter (where p.ativo) as usuarios_ativos,
       count(p.id) filter (where p.role = 'admin' and p.ativo) as admins
from nexgarage.empresas e
left join nexgarage.profiles p on p.empresa_id = e.id
group by e.id order by e.created_at;

-- 6. Usuários com acesso aos dois sistemas (NexLab e NexGarage)
select count(*) as usuarios_nos_dois
from nexgarage.profiles g join public.profiles l on l.id = g.id;
