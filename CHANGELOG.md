# Changelog

Formato [Keep a Changelog](https://keepachangelog.com/pt-BR/1.1.0/), versões [SemVer](https://semver.org/lang/pt-BR/).

## [0.6.0] - 2026-12-20

- Contas a pagar por oficina com boletos, descontos até o vencimento, despesas mensais e registro de pagamentos.

## [0.5.0] - 2026-12-20

- Contas a receber inclui os repasses líquidos previstos da Stone, com origem, parcela e data de repasse.
- Caixa por oficina, com saldo inicial, entradas, saídas e histórico de movimentos.

## [0.4.0] - 2026-12-20

- Uma conta pode acessar várias oficinas. O seletor no topo troca de unidade, e Configurações › Oficinas permite cadastrar uma filial.
- O administrador gerencia os papéis da equipe por unidade. Cada oficina tem cadastros, ordens de serviço, estoque e contas a receber próprios.

## [0.3.1] - 2026-12-15

- Na lista de Ordens de Serviço, a linha inteira abre a OS. Os indicadores de baixa e conta a receber ocupam apenas o espaço dos ícones e mostram a descrição ao passar o mouse ou tocar.
- Foto ilustrativa do modelo no cadastro de veículo e como miniatura na ficha da OS, com créditos do Wikimedia Commons.

## [0.3.0] - 2026-12-14

- A lista de Ordens de Serviço abre após o login. O menu de cada OS permite abrir a ordem, mudar a situação, baixar peças e lançar ou estornar a conta a receber.
- Contas a receber por OS, com vencimento, valor conferido e histórico de estorno para administrador e financeiro.

## [0.2.0] - 2026-12-13

### Adicionado

- Orçamentos: peças e serviços do cadastro ou avulsos, desconto por item e geral, validade, PDF e mensagem pronta para WhatsApp.
- Aprovação por item: os itens aprovados viram uma OS na hora; os recusados ficam registrados.
- Ordens de serviço: quadro da oficina (arrastar entre etapas) e lista, entrada do veículo (km, combustível, checklist, avarias, previsão, responsável), diagnóstico do mecânico, itens extras aguardando o cliente, entrega e cancelamento.
- Baixa de estoque automática pelas OS (ao aplicar ou ao entregar), com devolução ao cancelar ou remover.
- Histórico de atendimentos na ficha do cliente e indicadores de atendimento no Painel.
- Migration 0002 (reexecutável) e 28 novos testes de banco.

## [0.1.0] - 2026-12-13

### Adicionado

- Primeira versão do NexGarage, criada a partir da base do NexLab com identidade própria (azul-petróleo e laranja, logo com porca sextavada).
- Schema `nexgarage` no projeto Supabase do NexLab: oficinas, preferências, perfis com 4 papéis, clientes, veículos, produtos, serviços, colaboradores (com dados privados), fornecedores e movimentos de estoque. RLS por oficina e por papel, FKs compostas entre oficinas.
- Cadastros com busca (inclusive por placa), filtro de inativos, exclusão segura e modo demonstração.
- Estoque por movimentos: entrada, saída, contagem física, histórico e alerta de estoque mínimo.
- Preferências da oficina, Meu Perfil, usuários (convite ou vínculo de quem já usa o NexLab), Termos com LGPD para oficinas.
- Painel com indicadores dos cadastros.
- Edge Functions `nexgarage-invite-user` e `nexgarage-provision-client`.
- Testes de banco rodando junto com a suíte do NexLab.
