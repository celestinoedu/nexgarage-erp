# Banco de dados (schema `nexgarage`)

Fonte: `supabase/migrations/`. Este documento resume; em caso de dúvida, vale o SQL.

## Multi-tenant

- Toda tabela de negócio tem `empresa_id`. Um trigger preenche com a oficina de quem está logado (`current_empresa_id()`) e impede trocar depois. O valor enviado pelo frontend é ignorado; a service_role (provisionamento) pode informar.
- Referências entre tabelas usam FK composta `(empresa_id, id)`: um veículo não pode apontar para cliente de outra oficina, mesmo que alguém tente.
- Índices sempre começam por `empresa_id`.
- A oficina principal continua em `profiles.empresa_id`. A migration de multilojas copia os papéis e a situação dos perfis existentes para `oficina_usuarios`. Novos perfis também geram um vínculo principal automaticamente.
- `oficina_usuarios` guarda o papel e a situação por oficina. O navegador indica a unidade da requisição pelo cabeçalho `x-nexgarage-oficina`. O banco confere o vínculo ativo com o usuário autenticado. Sem cabeçalho, usa a oficina principal ativa.
- `empresas.matriz_id` identifica a rede à qual uma filial pertence. O acesso a cada unidade depende de vínculo próprio, inclusive entre matriz e filiais.

## Tabelas (Fase 1)

| Tabela | Para quê | Destaques |
|---|---|---|
| `empresas` | A oficina (tenant) | numeração de OS e orçamento, flags do cabeçalho dos documentos, plano/status da assinatura, `is_demo` |
| `configuracoes` | Preferências da oficina (1:1, criada por trigger) | validade do orçamento, garantia de serviços e peças, quando baixar estoque, exige orçamento aprovado, estoque negativo, margem e comissões padrão, textos, checklist de entrada (jsonb) |
| `profiles` | Perfil do usuário | `id` = `auth.users.id`, oficina principal, CPF/CNPJ do titular |
| `oficina_usuarios` | Vínculos com oficinas | `(empresa_id, usuario_id)`, papel e situação por unidade |
| `clientes` | PF ou PJ | documento único por oficina, endereço, `aceita_contato` (LGPD) |
| `veiculos` | Vários por cliente | placa única por oficina, normalizada (`ABC1D23`), aceita Mercosul e antiga; km atual |
| `produtos` | Peças e produtos | código único por oficina, custo, venda, estoque atual/mínimo, `controla_estoque`, localização, aplicação, NCM |
| `servicos` | Mão de obra | preço, tempo padrão, garantia, comissão |
| `colaboradores` | Equipe | função; pode apontar para um `profile` |
| `colaboradores_privado` | Dados sensíveis | CPF, salário, comissões, PIX, dados bancários. Só admin e financeiro |
| `fornecedores` | Quem vende peças para a oficina | |
| `estoque_movimentos` | Histórico de estoque | imutável; quantidade com sinal conforme o tipo |

## Tabelas (Fase 2 — migration 0002, reexecutável)

| Tabela | Para quê | Destaques |
|---|---|---|
| `orcamentos` | Orçamento | `numero` por oficina (trigger), situação `aberto/aprovado/parcial/recusado/cancelado`, validade, desconto, totais mantidos pelo banco |
| `ordens_servico` | OS | `numero` por oficina, `orcamento_id` (único), etapa, km, combustível (%), checklist (jsonb), avarias, diagnóstico, responsável, datas de entrada/conclusão/entrega, totais aprovados e `total_pendente` |
| `itens` | Itens de orçamento OU de OS | tipo produto/serviço, snapshot (descrição, valor, custo, garantia, comissão), mecânico, `aprovado` (null = aguardando), `quantidade_baixada` (estoque), `origem_item_id` |

Regras no banco:
- Totais (`total_produtos`, `total_servicos`, `total_pendente`) só mudam pelos triggers dos itens; `total` é coluna gerada.
- Veículo precisa ser do cliente do documento.
- `aprovar_orcamento(orcamento, itens[])` marca itens, muda a situação e cria a OS com os aprovados. Aprovar direto na tabela é recusado.
- `mudar_status_os(os, status, data_entrega)`: qualquer usuário ativo nas etapas de trabalho; entregar/cancelar exige quem cadastra; reabrir encerrada, só admin.
- `salvar_diagnostico_os(os, texto)`: inclusive mecânico.
- Itens de orçamento decidido ou de OS encerrada não mudam (flag de sessão `nexgarage.sistema` libera as rotinas internas).
- Estoque: `ajustar_estoque_item` compara o que deveria ter saído com `quantidade_baixada` e lança `saida`/`devolucao` com `origem_tipo = 'os'`.

## Estoque

`produtos.estoque_atual` só muda por `estoque_movimentos` (`estoque_inicial`, `entrada`, `saida`, `ajuste`, `devolucao`). Um trigger no movimento atualiza o saldo; editar o saldo direto no produto é ignorado. Movimentos não podem ser editados nem apagados.

## Ações na lista de OS

- `baixar_estoque_os` reutiliza os movimentos da OS. A baixa manual antecipa a saída das peças aprovadas com controle de estoque. Repetir a operação ou entregar o veículo mantém a saída já registrada. Cancelar a OS devolve as peças.
- `contas_receber` registra um lançamento em aberto por OS, com cliente, valor e vencimento. A oficina e o papel de administrador ou financeiro limitam a leitura. As funções `lancar_conta_os` e `estornar_conta_os` conferem as mesmas permissões antes de gravar.
- O estorno preserva a conta no histórico. Antes de cancelar a OS ou alterar o cliente ou o valor total, estorne a cobrança em aberto.
- `recebiveis_stone` guarda parcelas pendentes importadas pelo operador com referência única por oficina, data de captura, vencimento, valor bruto e líquido. A interface usa o líquido do extrato. A leitura é restrita a administrador e financeiro da oficina ativa.
- `caixa_movimentos` guarda o saldo inicial único por oficina e os movimentos de entrada e saída. O banco atribui a oficina, a data local e o usuário do lançamento. Administrador e financeiro podem registrar novos movimentos na oficina ativa, preservando o histórico.
- `contas_pagar` guarda contas avulsas e mensais, valor nominal, desconto até o vencimento e registro de pagamento. `despesas_mensais` define a recorrência por oficina e pode ter o dia de vencimento em aberto. `gerar_contas_mensais(mes)` cria no máximo uma parcela por despesa e competência, com a chave composta pela oficina. As duas tabelas restringem o acesso à oficina ativa e aos papéis administrador e financeiro.

## Papéis e RLS

| | admin | consultor | mecânico | financeiro |
|---|---|---|---|---|
| Ler cadastros | ✓ | ✓ | ✓ | ✓ |
| Criar/editar cadastros, movimentar estoque | ✓ | ✓ | | ✓ |
| Excluir cadastros | ✓ | | | |
| Colaboradores (escrever) | ✓ | | | |
| Dados privados de colaboradores | ✓ | | | ✓ |
| Configurações e dados da oficina | ✓ | | | |
| Ver outros usuários | ✓ | só a si | só a si | só a si |

Usuário inativo ou sem perfil não lê nada. `anon` não tem acesso a nenhuma tabela.

## Funções

- Acesso: `current_empresa_id()`, `is_active_user()`, `tem_papel(papeis[])`, `is_admin_user()`, `pode_cadastrar()`.
- RPCs do usuário: `update_my_profile(nome, documento)`, `complete_my_onboarding(...)`.
- Multilojas: `minhas_oficinas()` lista os vínculos ativos do próprio usuário. `meu_perfil_na_oficina()` resolve o papel na unidade escolhida. `usuarios_da_oficina()` e `editar_usuario_da_oficina(...)` administram a equipe da unidade. `criar_filial(id, nome)` cria a oficina e vincula o administrador na mesma transação.
- Só service_role: `buscar_usuario_auth(email)` (usada pelas Edge Functions para vincular quem já tem login).

As funções de acesso fixam `search_path = ''`. A função `vincular_usuario_oficina(...)` roda com os privilégios da service_role e revalida o administrador antes de gravar o vínculo.

## Storage

Bucket público `nexgarage-logos`, uma pasta por oficina; só o admin da oficina grava na própria pasta.
