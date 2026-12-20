# Regras de negócio

## Oficinas e filiais

- O mesmo login pode ter papéis diferentes por unidade. Trocar de oficina troca os cadastros, as ordens, o estoque, as contas a receber e as preferências exibidas.
- O administrador de uma unidade configurada pode cadastrar uma filial. Ele recebe acesso à nova unidade e pode vincular a equipe em Configurações › Usuários.
- Cada unidade configura os próprios dados comerciais e tem numeração própria de OS e orçamento. A filial nasce com o plano e a situação de assinatura cadastrados na matriz.

## Clientes e veículos

- Cliente é pessoa física (CPF) ou jurídica (CNPJ). Documento é opcional, mas único por oficina quando informado.
- Um cliente pode ter vários veículos. O veículo pertence a um cliente; para trocar de dono, edite o veículo.
- Placa é opcional (carro zero, moto sem placa), mas única por oficina. Aceita padrão antigo (`ABC1234`) e Mercosul (`ABC1D23`), sempre gravada sem traço e em maiúsculas.
- `aceita_contato`: só clientes que autorizaram recebem contatos de marketing (por exemplo, lembrete de revisão). Avisos sobre o próprio serviço não dependem disso.
- Cadastro com histórico não se exclui: desmarque "Ativo".

## Produtos e estoque

- Margem mostrada = (venda − custo) / custo. A margem padrão das Preferências sugere o preço de venda.
- Produto com `controla_estoque` desligado (ex.: item comprado sob encomenda) não gera alerta nem bloqueio.
- Estoque baixo = controla estoque, ativo e `estoque_atual ≤ estoque_minimo` (com mínimo > 0).
- Toda mudança de saldo é um movimento com quem lançou e quando. Contagem física gera um "ajuste" com a diferença.
- `permite_estoque_negativo` desligado: a tela impede saída maior que o saldo.
- Baixa de estoque nas OS (Fase 2): no momento em que a peça é aplicada, ou na entrega do veículo, conforme as Preferências.

## Colaboradores

- Função operacional (mecânico, eletricista, funileiro...) é diferente do papel de acesso ao sistema. Um colaborador pode não ter login.
- Salário, comissões e dados bancários ficam em tabela separada, que só admin e financeiro leem.

## Papéis

- **Administrador:** tudo, incluindo usuários, configurações e exclusões.
- **Consultor:** atendimento: cadastros, orçamentos e OS.
- **Mecânico:** consulta cadastros e OS, muda a etapa da OS e registra o diagnóstico.
- **Financeiro:** cadastros, contas a pagar e a receber, dados privados de colaboradores.

## Orçamentos

- Número sequencial por oficina, nunca reaproveitado. Validade padrão vem das Preferências.
- Enquanto "Em aberto", tudo pode ser alterado. Vencido = em aberto com validade passada (só aviso; ainda pode ser aprovado).
- **Aprovar** pergunta quais itens o cliente aprovou. Os aprovados vão para uma OS nova; os demais ficam marcados como recusados. O desconto geral só passa para a OS se o cliente aprovou tudo.
- Orçamento aprovado não muda mais de situação nem de itens. Recusado ou cancelado pode ser reaberto.
- Preferência "exige orçamento aprovado": a OS só nasce de um orçamento.

## Ordens de serviço

- Etapas do quadro: aberta → em diagnóstico → aguardando aprovação → aguardando peça → em execução → pronta. Depois: entregue ou cancelada.
- O mecânico muda a etapa e escreve o diagnóstico; entregar e cancelar ficam com admin, consultor e financeiro. Só o admin reabre OS entregue ou cancelada.
- Item incluído na OS pode ser já aprovado ou "aguardando o cliente" (complemento). Só itens aprovados entram no total e no estoque; os pendentes aparecem à parte.
- OS entregue ou cancelada não aceita alteração de itens.
- O km da entrada atualiza o km do veículo quando é maior que o registrado.
- O checklist de entrada nasce da lista das Preferências; cada item fica OK, Problema ou não conferido, com observação.

## Estoque nas OS

- Peça do cadastro com controle de estoque sai automaticamente:
  - **ao aplicar:** assim que está aprovada na OS;
  - **ao entregar:** quando a OS é entregue.
- Cancelar a OS, reabrir uma OS entregue (modo "ao entregar"), remover a peça ou reduzir a quantidade devolve ao estoque. Cada saída e devolução é um movimento ligado à OS.
- Com "estoque negativo" desligado, a peça acima do saldo é recusada no momento da baixa.
- Peça avulsa (fora do cadastro) não mexe no estoque.
- O menu da OS permite antecipar a baixa de peças aprovadas que têm controle de estoque. A baixa automática continua usando os mesmos movimentos.

## Contas a receber de OS

- Administrador e financeiro podem lançar o valor total aprovado com um vencimento. A OS precisa ter valor positivo e nenhum item aguardando aprovação.
- Cada OS tem uma cobrança em aberto por vez. Para cancelar a ordem, trocar o cliente ou mudar o valor, estorne a conta pelo menu da OS. O estorno aparece no histórico financeiro.

## Repasses Stone e caixa

- O relatório de contas a receber inclui o valor líquido de cada parcela em aberto no extrato da Stone, pela data prevista de repasse. A importação é uma fotografia do extrato e não confirma depósitos.
- O saldo de caixa soma o saldo inicial e as entradas, descontadas as saídas. Registre os valores efetivamente disponíveis no caixa. A agenda da Stone fica no relatório de contas a receber.

## Contas a pagar

- O relatório mostra valores nominais e apresenta à parte os descontos aplicáveis até o vencimento. Ao registrar um pagamento já realizado, informe o valor efetivamente pago.
- Uma despesa mensal mantém um lançamento por competência a partir do mês inicial. Se o dia informado não existir naquele mês, vence no último dia do mês. Sem dia informado, a conta aparece com vencimento a definir.
- Registrar um pagamento na conta atualiza a situação do título. O Caixa continua registrando os movimentos efetivos da oficina.

## Decisões já tomadas (Fase 3 em diante)

- Contas a receber com parcelas; formas de pagamento configuráveis com taxa da maquininha.
- Comissão de mecânicos sobre serviços (e, se configurado, sobre peças).
- Sem emissão de nota fiscal por enquanto.
