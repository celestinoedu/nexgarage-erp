# Roadmap

## Fase 1 — Base e cadastros ✅ (v0.1.0, 13/12/2026)

- Schema `nexgarage` no projeto do NexLab, multi-tenant com RLS, testado junto com o NexLab (50 + 43 testes)
- Identidade visual, PWA, login compartilhado com tela "Sem acesso"
- Preferências da oficina, usuários com 4 papéis, Edge Functions de convite e provisionamento
- Cadastros: clientes, veículos, produtos (com estoque por movimentos), serviços, colaboradores (com dados privados), fornecedores
- Painel com indicadores dos cadastros e alerta de estoque

## Fase 2 — Atendimento: Orçamento → OS ✅ (v0.2.0, 13/12/2026)

- Migration 0002 (reexecutável): `orcamentos`, `ordens_servico`, `itens` (produto|serviço com snapshot de valores e mecânico), numeração por oficina
- Aprovação por item com abertura automática da OS; itens complementares aguardando o cliente dentro da OS
- Quadro da oficina (Kanban) e lista; etapas: aberta, em diagnóstico, aguardando aprovação, aguardando peça, em execução, pronta, entregue, cancelada
- Entrada do veículo: km, combustível, checklist (das Preferências), avarias, previsão e responsável
- PDF de orçamento e de OS (textos e termo de garantia das Preferências) e mensagens prontas para WhatsApp
- Baixa de estoque automática (ao aplicar ou ao entregar), com devolução ao cancelar, remover ou reduzir
- Histórico de atendimentos na ficha do cliente; indicadores de atendimento no Painel

Pendente da fase: fotos no checklist (precisa de bucket de fotos e política de retenção).

## Fase 3 — Financeiro (iniciada na v0.3.0)

- Entregue: lançamento de uma conta a receber por OS, vencimento, consulta e estorno.
- Entregue: repasses previstos da Stone no relatório e saldo de caixa com entradas e saídas por oficina.
- `formas_pagamento` (com taxa), `contas_financeiras`, `categorias_financeiras`
- Entregue: contas a pagar, despesas mensais e registro de pagamentos.
- Parcelamento e baixa de recebimentos
- Comissões dos mecânicos; fluxo de caixa

## Fase 4 — Painel e relatórios

- Faturamento, ticket médio, serviços mais vendidos, produtividade por mecânico, giro e curva ABC de estoque, DRE simples
- Visão de custo para o mecânico: a decidir (hoje mecânico não vê custo)

## Fase 5 — Compras, agenda e relacionamento

- `compras` com entrada automática no estoque, vinculada a fornecedor
- Agenda de atendimentos
- Lembrete de revisão por km/tempo (só clientes com `aceita_contato`)

## Pendências

- Portar do NexLab a cobrança da mensalidade (Mercado Pago, faturas, bloqueio por atraso). Hoje o plano só aparece no Meu Perfil.
- Oficina de demonstração com dados de exemplo.

## Multilojas (v0.4.0)

- Troca de oficina, cadastro de filiais e papéis por unidade no mesmo login.
