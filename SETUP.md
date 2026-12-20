# SETUP — colocar o NexGarage no ar

O NexGarage usa **o mesmo projeto Supabase do NexLab** (plano Pro), num schema próprio chamado `nexgarage`. Nada do NexLab é alterado. Siga os passos na ordem.

## 1. Rodar as migrations

1. Supabase › SQL Editor › New query.
2. Cole o conteúdo de `supabase/migrations/0001_base_cadastros.sql` e execute **uma vez** (não é reexecutável).
3. Aplique `0002_orcamentos_os.sql`, `20261214114540_acoes_os.sql` e `20261220191522_nexgarage_multilojas.sql`, nessa ordem. Registre quais já foram executados.
4. Confira: em Table Editor, troque o schema para `nexgarage` e veja as tabelas `empresas`, `clientes`, `veiculos`, `produtos`, `orcamentos`, `ordens_servico`...

## 2. Expor o schema na API

Project Settings › Data API › **Exposed schemas**: acrescente `nexgarage` (mantenha `public` e os que já estão lá). Sem isso, o app recebe erro 406/“schema must be one of…”.

## 3. URLs de redirecionamento

Authentication › URL Configuration › **Redirect URLs**: acrescente `https://nexgarage.lotusnegocios.com/` e preserve as URLs já registradas dos outros sistemas.

## 4. Modelos de e-mail (compartilhados com o NexLab)

Os modelos de e-mail do Auth valem para os dois sistemas. As funções do NexGarage mandam `product: "nexgarage"` nos dados do usuário. Em Authentication › Email Templates (Invite e Reset password), use um condicional para trocar nome e cores:

```html
{{ if eq .Data.product "nexgarage" }}
  <!-- texto e identidade do NexGarage (azul #1f4f69, laranja #f26a1b) -->
{{ else }}
  <!-- texto atual do NexLab, sem mudanças -->
{{ end }}
```

E-mails da Lotus saem sempre do remetente oficial da Lotus (`lotus@lotusnegocios.com`).

## 5. Edge Functions

```bash
supabase functions deploy nexgarage-invite-user
supabase functions deploy nexgarage-provision-client --no-verify-jwt
supabase secrets set NEXGARAGE_APP_URL="https://nexgarage.lotusnegocios.com/"
supabase secrets set NEXGARAGE_PROVISION_SECRET="<segredo longo e aleatório>"
```

- `nexgarage-invite-user`: chamada pela tela Configurações › Usuários. Se o e-mail já tem login (por exemplo, é usuário do NexLab), apenas vincula a pessoa à oficina, sem enviar convite.
- `nexgarage-provision-client`: uso interno da Lotus para criar uma oficina nova com o administrador:

```bash
curl -X POST "https://<projeto>.supabase.co/functions/v1/nexgarage-provision-client" \
  -H "x-provision-secret: <segredo>" -H "Content-Type: application/json" \
  -d '{"empresa":{"nome_fantasia":"Oficina Exemplo"},"responsavel":{"nome":"Fulano","email":"fulano@oficina.com.br"}}'
```

## 6. Contingência: provisionar pelo SQL Editor

```sql
with e as (insert into nexgarage.empresas (nome_fantasia, email) values ('Oficina Exemplo', 'contato@oficina.com.br') returning id)
insert into nexgarage.profiles (id, empresa_id, nome, role)
select u.id, e.id, 'Fulano', 'admin' from e, auth.users u where u.email = 'fulano@oficina.com.br';
```

(O usuário precisa existir no Auth antes. Crie em Authentication › Users se for novo.)

## 7. Deploy (GitHub Pages)

Para publicar multilojas, aplique primeiro a migration e atualize `nexgarage-invite-user` no mesmo projeto. Depois integre o código do site à `main`.

1. Crie o repositório e envie o código.
2. Settings › Secrets › Actions: `VITE_SUPABASE_URL` e `VITE_SUPABASE_ANON_KEY` (as mesmas do NexLab).
3. Settings › Pages › Source: GitHub Actions. O workflow `.github/workflows/deploy.yml` publica a cada push na `main`.
4. Em Pages, configure `nexgarage.lotusnegocios.com` como domínio personalizado. Na zona `lotusnegocios.com`, o registro CNAME `nexgarage` aponta para `celestinoedu.github.io`. Ative **Enforce HTTPS** após a emissão do certificado.

## 8. Diagnóstico

`supabase/diagnostico.sql` (somente leitura) confere schema exposto, RLS, buckets e quantidade de oficinas e usuários.
