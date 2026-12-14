# CLAUDE.md — Convenções do projeto NexGarage

Orienta qualquer sessão futura (IA ou humana) neste repositório. Antes de implementar algo novo, leia `docs/architecture.md`, `docs/database-schema.md`, `docs/business-rules.md`, `docs/design-system.md` e `docs/roadmap.md`. Eles são a fonte de verdade; este arquivo é o resumo.

## O que é o NexGarage

ERP para **oficinas mecânicas**, da **Lotus Negócios LTDA**, vendido por assinatura. Nasceu a partir do NexLab (mesma stack, mesma lógica de multi-tenant e mesmo design system, com identidade própria), mas **não é uma cópia**: o domínio é cliente → veículo → orçamento → ordem de serviço (peças + serviços) → financeiro.

Usuário final é leigo em tecnologia: **simplicidade de uso vem antes de sofisticação técnica.**

## Restrições inegociáveis (não reabrir sem o usuário pedir)

1. **Mesmo projeto Supabase do NexLab (plano Pro), schema próprio `nexgarage`.** Nada do NexGarage vai para o schema `public` (que é do NexLab). O cliente supabase-js usa `db.schema = 'nexgarage'`. Ver `docs/architecture.md` § Projeto compartilhado.
2. **Sem backend próprio.** SPA estática falando direto com o Supabase (Postgres + Auth + Storage). Exceção: Edge Functions para o que exige a service_role (convite de usuário, provisionamento).
3. **Hospedagem: GitHub Pages**, `base: './'` e `HashRouter`.
4. **Login compartilhado com o NexLab** (`auth.users` é um só). Ter login não dá acesso ao NexGarage: é preciso uma linha em `nexgarage.profiles`. Nunca apagar um usuário do Auth que já existia (pode ser cliente do NexLab).
5. **Multi-tenant por `empresa_id` + RLS**, preenchido e travado por trigger; FKs compostas `(empresa_id, id)` impedem referência entre oficinas.
6. **Sem emissão de nota fiscal** por enquanto (decisão do usuário, 13/12/2026). O cadastro de produto guarda NCM só como dado.
7. **Estoque só muda por movimento** (`estoque_movimentos`, imutável). Nunca atualizar `produtos.estoque_atual` direto.
8. **Terminologia:** "Ordem de Serviço (OS)", "Orçamento", "Veículo", "Oficina". Em código, telas e docs.
9. **E-mails da Lotus só por conta oficial da Lotus** (`lotus@lotusnegocios.com`), nunca por conta da Auguri (regra do workspace, `../AGENTS.md`).

## Stack

Vite + React 19 + TypeScript · Tailwind CSS v4 (tokens em `src/index.css`) · componentes estilo shadcn/ui sobre Radix (`src/components/ui/`) · react-router (`HashRouter`) · @supabase/supabase-js v2 · TanStack Query v5 · react-hook-form + zod v4 · @react-pdf/renderer · lucide-react · sonner · vite-plugin-pwa.

## Estrutura de pastas

```
src/
├── app/                # rotas, navegação, layout (Sidebar, Topbar, OnboardingGate)
├── features/           # um módulo por pasta: clientes, veiculos, produtos, servicos,
│                       # colaboradores, fornecedores, configuracoes, dashboard, auth...
├── components/ui/      # primitivas visuais
├── components/shared/  # Logo, Pagina (cabeçalho, busca, tabela, campos), CamposEndereco...
├── hooks/              # useCadastro (CRUD genérico), usePermissoes, useConfiguracoes...
├── lib/                # supabase, formatos, buscarTodos, demoMode, pdf/
└── types/domain.ts     # tipos e rótulos do domínio
supabase/migrations/    # schema nexgarage (nunca editar migration aplicada)
supabase/functions/     # Edge Functions nexgarage-*
tests/db/               # testes de banco (rodam junto com as migrations do NexLab)
```

## Padrões de código

- Cadastros novos usam `useListaCadastro` / `useMutacoesCadastro` (`src/hooks/useCadastro.ts`): busca em lotes de 1000 (`buscarTodos`), modo demonstração e tradução de erros já resolvidos.
- Permissões na interface via `usePermissoes()`. Quem decide de verdade é a RLS.
- Cor sempre por token (`bg-brand-600`, `text-accent-600`...), nunca hex solto. O antigo `amber-` do NexLab virou `accent-` (laranja).
- Formulário em um único modal, sem wizard. Datas e dinheiro em pt-BR (`src/lib/formatos.ts`).

## Banco de dados

Migrations em `supabase/migrations/` (não idempotentes; aplicar uma vez, pelo SQL Editor). Mudança no banco = migration nova + `docs/database-schema.md` + teste em `tests/db/testes_banco.sql`.

Testes locais: `node tests/db/rodar.mjs` (precisa de um Postgres local na porta 54329 e do NexLab em `../NexLab`; aplica o shim do Supabase, as migrations do NexLab e as do NexGarage, e roda as duas suítes).

## Versionamento

SemVer em `package.json` e `src/lib/appInfo.ts`, entrada no `CHANGELOG.md`, commits em português (`feat:`, `fix:`, `docs:`, `chore:`). Atualizar `docs/roadmap.md` ao concluir uma etapa.

## Comandos

```bash
npm run dev            # servidor local
npm run build          # tsc -b + build de produção em dist/
npm run lint           # oxlint
node tests/db/rodar.mjs  # testes de banco (NexGarage + NexLab no mesmo banco)
npx pwa-assets-generator # regenera os ícones do PWA a partir de public/favicon.svg
```
