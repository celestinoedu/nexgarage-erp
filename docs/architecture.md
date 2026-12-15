# Arquitetura

## Visão geral

SPA estática (Vite + React) publicada no GitHub Pages, falando direto com o Supabase. Nenhum servidor próprio. Edge Functions só para o que precisa da service_role: convidar usuário e provisionar oficina.

```
Navegador (React, TanStack Query)
   │  supabase-js  (db.schema = 'nexgarage', storageKey = 'nexgarage-auth')
   ▼
Supabase (projeto do NexLab, plano Pro)
   ├── auth.users            ← compartilhado com o NexLab
   ├── schema public         ← NexLab (não tocar)
   ├── schema nexgarage      ← NexGarage
   ├── storage: nexgarage-logos
   └── Edge Functions: nexgarage-invite-user, nexgarage-provision-client
```

## Projeto compartilhado com o NexLab

Decisão do usuário (13/12/2026): schema próprio dentro do projeto do NexLab, desde que isso não deixe os dois sistemas lentos.

### Por que não deixa lento

- **Volume:** consultas de uma oficina só leem linhas da própria `empresa_id`. Todos os índices começam por `empresa_id`, então o tamanho das outras oficinas (e do NexLab) não pesa na consulta.
- **RLS barata:** as políticas usam `(select nexgarage.fn())`, que o Postgres avalia uma vez por consulta, não por linha.
- **Medição local (13/12/2026):** 100 mil clientes em 20 oficinas, lendo via RLS como usuário comum:
  - busca por nome com trecho do texto (índice trigram): ~16 ms
  - lista ordenada: ~0,5 ms
  - busca por placa: ~1,3 ms
- **Isolamento de dados:** a suíte do NexLab (43 testes) roda verde com o NexGarage instalado no mesmo banco, e a do NexGarage prova que um usuário só do NexLab não vê nada do NexGarage (e vice-versa).

### O que é compartilhado e precisa de atenção

- **CPU e memória da instância.** Um relatório pesado de um sistema pode afetar o outro. Acompanhar em Reports › Database. Se ficar apertado, aumentar o compute do projeto ou mudar o NexGarage para um projeto próprio (no Pro, cerca de +US$ 10/mês de compute).
- **Auth.** Um e-mail só existe uma vez. Quem já é usuário do NexLab é vinculado ao NexGarage sem novo convite e entra com a mesma senha. Nenhuma rotina do NexGarage apaga usuário do Auth que já existia.
- **Modelos de e-mail e Redirect URLs** são do projeto todo (ver `SETUP.md`).
- **Sessão no navegador:** chave própria (`nexgarage-auth`), então os dois apps abertos no mesmo navegador não se atrapalham.

## Camadas do frontend

- `app/`: rotas (todas as páginas com lazy loading), navegação, layout. O `OnboardingGate` decide: sem perfil no NexGarage → tela "Sem acesso"; admin sem onboarding → Primeiros passos; sem CPF → Meu Perfil.
- `features/<modulo>/`: página, diálogos e `hooks.ts` do módulo.
- `hooks/useCadastro.ts`: CRUD genérico para cadastros (lista em lotes de 1000, modo demo, erros traduzidos).
- `lib/demoMode.ts`: na oficina de demonstração as gravações ficam só no cache.

### Fotos de referência dos veículos

O cadastro e a ficha da OS usam a mesma foto ilustrativa por marca e modelo. Alguns modelos têm miniaturas incluídas no site. Para outros, o navegador consulta a [API pública do Wikimedia Commons](https://www.mediawiki.org/wiki/API:Imageinfo) com a marca e o modelo. A consulta usa o cache do TanStack Query e exibe a autoria e a licença da imagem. A foto é opcional e o formulário pode ser salvo mesmo quando não houver uma imagem disponível.

## Testes

`tests/db/rodar.mjs` cria um banco descartável, aplica o shim do Supabase (`auth`, `storage`, papéis), todas as migrations do NexLab e depois as do NexGarage, e roda as duas suítes. Isso garante que uma mudança num sistema não quebra o outro.
