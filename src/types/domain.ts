/**
 * Tipos de domínio do NexGarage, espelhando supabase/migrations/ (schema
 * `nexgarage`). Mantidos à mão enquanto src/types/supabase.ts é um stub —
 * ver SETUP.md § "Regenerar os tipos TypeScript".
 */

export type RoleUsuario = 'admin' | 'consultor' | 'mecanico' | 'financeiro'

export const ROLE_USUARIO_LABEL: Record<RoleUsuario, string> = {
  admin: 'Administrador',
  consultor: 'Consultor / Recepção',
  mecanico: 'Mecânico',
  financeiro: 'Financeiro',
}

export const ROLE_USUARIO_DESCRICAO: Record<RoleUsuario, string> = {
  admin: 'Acesso completo, inclusive configurações, usuários e exclusões.',
  consultor: 'Atende clientes: cadastros, orçamentos e ordens de serviço.',
  mecanico: 'Consulta cadastros e acompanha os serviços que executa.',
  financeiro: 'Contas a pagar e a receber, fornecedores e comissões.',
}

/** Quem pode criar/editar cadastros do dia a dia (espelha nexgarage.pode_cadastrar()). */
export function podeCadastrar(role: RoleUsuario | undefined): boolean {
  return role === 'admin' || role === 'consultor' || role === 'financeiro'
}

export type TipoPessoa = 'fisica' | 'juridica'

export const TIPO_PESSOA_LABEL: Record<TipoPessoa, string> = {
  fisica: 'Pessoa física',
  juridica: 'Pessoa jurídica',
}

interface Endereco {
  cep: string | null
  logradouro: string | null
  numero: string | null
  complemento: string | null
  bairro: string | null
  cidade: string | null
  uf: string | null
}

export interface Cliente extends Endereco {
  id: string
  tipo_pessoa: TipoPessoa
  nome: string
  nome_fantasia: string | null
  documento: string | null
  rg_ie: string | null
  data_nascimento: string | null
  telefone: string | null
  whatsapp: string | null
  email: string | null
  aceita_contato: boolean
  observacoes: string | null
  ativo: boolean
  created_at: string
  updated_at: string
}

export type TipoVeiculo = 'carro' | 'moto' | 'utilitario' | 'caminhao' | 'outro'
export type Combustivel = 'gasolina' | 'etanol' | 'flex' | 'diesel' | 'gnv' | 'eletrico' | 'hibrido' | 'outro'

export const TIPO_VEICULO_LABEL: Record<TipoVeiculo, string> = {
  carro: 'Carro',
  moto: 'Moto',
  utilitario: 'Utilitário / Pick-up',
  caminhao: 'Caminhão',
  outro: 'Outro',
}

export const COMBUSTIVEL_LABEL: Record<Combustivel, string> = {
  gasolina: 'Gasolina',
  etanol: 'Etanol',
  flex: 'Flex',
  diesel: 'Diesel',
  gnv: 'GNV',
  eletrico: 'Elétrico',
  hibrido: 'Híbrido',
  outro: 'Outro',
}

export interface Veiculo {
  id: string
  cliente_id: string
  placa: string | null
  tipo: TipoVeiculo
  marca: string | null
  modelo: string
  versao: string | null
  ano_fabricacao: number | null
  ano_modelo: number | null
  cor: string | null
  combustivel: Combustivel | null
  motor: string | null
  chassi: string | null
  renavam: string | null
  km_atual: number | null
  observacoes: string | null
  ativo: boolean
  created_at: string
  updated_at: string
}

export interface VeiculoComCliente extends Veiculo {
  cliente: Pick<Cliente, 'id' | 'nome' | 'telefone' | 'whatsapp'>
}

export interface Produto {
  id: string
  codigo: string | null
  referencia: string | null
  codigo_barras: string | null
  descricao: string
  marca: string | null
  categoria: string | null
  unidade: string
  preco_custo: number
  preco_venda: number
  estoque_atual: number
  estoque_minimo: number
  controla_estoque: boolean
  localizacao: string | null
  aplicacao: string | null
  ncm: string | null
  observacoes: string | null
  ativo: boolean
  created_at: string
  updated_at: string
}

export interface Servico {
  id: string
  codigo: string | null
  descricao: string
  categoria: string | null
  preco: number
  tempo_padrao_horas: number | null
  garantia_dias: number | null
  comissao_percentual: number | null
  observacoes: string | null
  ativo: boolean
  created_at: string
  updated_at: string
}

export type FuncaoColaborador =
  | 'mecanico'
  | 'eletricista'
  | 'funileiro'
  | 'pintor'
  | 'lavador'
  | 'consultor'
  | 'gerente'
  | 'administrativo'
  | 'outro'

export const FUNCAO_COLABORADOR_LABEL: Record<FuncaoColaborador, string> = {
  mecanico: 'Mecânico',
  eletricista: 'Eletricista',
  funileiro: 'Funileiro',
  pintor: 'Pintor',
  lavador: 'Lavador / Preparador',
  consultor: 'Consultor técnico',
  gerente: 'Gerente / Chefe de oficina',
  administrativo: 'Administrativo',
  outro: 'Outro',
}

export interface Colaborador {
  id: string
  nome: string
  funcao: FuncaoColaborador
  telefone: string | null
  email: string | null
  data_admissao: string | null
  data_desligamento: string | null
  profile_id: string | null
  observacoes: string | null
  ativo: boolean
  created_at: string
  updated_at: string
}

/** Dados sensíveis do colaborador — só admin e financeiro leem (RLS). */
export interface ColaboradorPrivado {
  colaborador_id: string
  documento: string | null
  salario: number | null
  comissao_servicos_pct: number | null
  comissao_produtos_pct: number | null
  chave_pix: string | null
  dados_bancarios: string | null
}

export interface Fornecedor extends Endereco {
  id: string
  tipo_pessoa: TipoPessoa
  nome: string
  nome_fantasia: string | null
  documento: string | null
  inscricao_estadual: string | null
  categoria: string | null
  contato_nome: string | null
  telefone: string | null
  whatsapp: string | null
  email: string | null
  prazo_pagamento_dias: number | null
  observacoes: string | null
  ativo: boolean
  created_at: string
  updated_at: string
}

export type TipoMovimentoEstoque = 'estoque_inicial' | 'entrada' | 'saida' | 'ajuste' | 'devolucao'

export const TIPO_MOVIMENTO_LABEL: Record<TipoMovimentoEstoque, string> = {
  estoque_inicial: 'Saldo inicial',
  entrada: 'Entrada',
  saida: 'Saída',
  ajuste: 'Ajuste de inventário',
  devolucao: 'Devolução',
}

export interface EstoqueMovimento {
  id: string
  produto_id: string
  tipo: TipoMovimentoEstoque
  quantidade: number
  custo_unitario: number | null
  origem_tipo: 'os' | 'compra' | 'manual' | null
  origem_id: string | null
  observacao: string | null
  created_by: string | null
  created_at: string
}

export interface Configuracoes {
  empresa_id: string
  validade_orcamento_dias: number
  garantia_servicos_dias: number
  garantia_produtos_dias: number
  baixa_estoque: 'ao_aplicar' | 'ao_entregar'
  exige_orcamento_aprovado: boolean
  permite_estoque_negativo: boolean
  margem_padrao_produtos: number
  comissao_servicos_padrao: number
  comissao_produtos_padrao: number
  texto_orcamento: string | null
  texto_os: string | null
  termo_garantia: string | null
  checklist_entrada: string[]
  updated_at: string
}

/** Estoque abaixo (ou no) mínimo — só para produtos que controlam estoque e têm mínimo definido. */
export function estoqueBaixo(produto: Pick<Produto, 'controla_estoque' | 'estoque_atual' | 'estoque_minimo' | 'ativo'>): boolean {
  return produto.ativo && produto.controla_estoque && produto.estoque_minimo > 0 && produto.estoque_atual <= produto.estoque_minimo
}

/** Margem de lucro sobre o custo, em %. `null` quando não há custo para comparar. */
export function margemSobreCusto(custo: number, venda: number): number | null {
  if (!custo || custo <= 0) return null
  return ((venda - custo) / custo) * 100
}

/** Placa no formato de exibição: ABC-1234 (antiga) ou ABC1D23 (Mercosul). */
export function formatarPlaca(placa: string | null | undefined): string {
  if (!placa) return 'Sem placa'
  const p = placa.toUpperCase()
  return /^[A-Z]{3}[0-9]{4}$/.test(p) ? `${p.slice(0, 3)}-${p.slice(3)}` : p
}

/** Descrição curta do veículo: "Hyundai HB20 2020/2021". */
export function descricaoVeiculo(v: Pick<Veiculo, 'marca' | 'modelo' | 'versao' | 'ano_fabricacao' | 'ano_modelo'>): string {
  const anos =
    v.ano_fabricacao && v.ano_modelo && v.ano_fabricacao !== v.ano_modelo
      ? `${v.ano_fabricacao}/${v.ano_modelo}`
      : (v.ano_modelo ?? v.ano_fabricacao ?? '')
  return [v.marca, v.modelo, v.versao, anos].filter(Boolean).join(' ')
}


// -----------------------------------------------------------------------------
// Atendimento: orçamentos, ordens de serviço e itens (migration 0002)
// -----------------------------------------------------------------------------

export type StatusOrcamento = 'aberto' | 'aprovado' | 'parcial' | 'recusado' | 'cancelado'

export const STATUS_ORCAMENTO_LABEL: Record<StatusOrcamento, string> = {
  aberto: 'Em aberto',
  aprovado: 'Aprovado',
  parcial: 'Aprovado em parte',
  recusado: 'Recusado',
  cancelado: 'Cancelado',
}

export type StatusOS =
  | 'aberta'
  | 'em_diagnostico'
  | 'aguardando_aprovacao'
  | 'aguardando_peca'
  | 'em_execucao'
  | 'pronta'
  | 'entregue'
  | 'cancelada'

export const STATUS_OS_LABEL: Record<StatusOS, string> = {
  aberta: 'Aberta',
  em_diagnostico: 'Em diagnóstico',
  aguardando_aprovacao: 'Aguardando aprovação',
  aguardando_peca: 'Aguardando peça',
  em_execucao: 'Em execução',
  pronta: 'Pronta',
  entregue: 'Entregue',
  cancelada: 'Cancelada',
}

/** Colunas do quadro da oficina, na ordem do fluxo. */
export const STATUS_OS_QUADRO: StatusOS[] = [
  'aberta',
  'em_diagnostico',
  'aguardando_aprovacao',
  'aguardando_peca',
  'em_execucao',
  'pronta',
]

export const STATUS_OS_ENCERRADOS: StatusOS[] = ['entregue', 'cancelada']

export type TipoItem = 'produto' | 'servico'

export interface Item {
  id: string
  orcamento_id: string | null
  ordem_servico_id: string | null
  tipo: TipoItem
  produto_id: string | null
  servico_id: string | null
  descricao: string
  quantidade: number
  valor_unitario: number
  custo_unitario: number | null
  desconto: number
  total: number
  colaborador_id: string | null
  comissao_percentual: number | null
  garantia_dias: number | null
  /** null = aguardando o cliente; true = aprovado; false = recusado. */
  aprovado: boolean | null
  quantidade_baixada: number
  origem_item_id: string | null
  posicao: number
  created_at: string
  updated_at: string
}

interface DocumentoBase {
  id: string
  numero: number
  cliente_id: string
  veiculo_id: string | null
  relato_cliente: string | null
  observacoes: string | null
  desconto: number
  total_produtos: number
  total_servicos: number
  total: number
  created_by: string | null
  created_at: string
  updated_at: string
}

export interface Orcamento extends DocumentoBase {
  km: number | null
  status: StatusOrcamento
  validade: string | null
  enviado_em: string | null
  decidido_em: string | null
}

export interface ChecklistItem {
  item: string
  /** true = ok; false = com problema; null = não conferido. */
  ok: boolean | null
  obs: string
}

export interface OrdemServico extends DocumentoBase {
  orcamento_id: string | null
  status: StatusOS
  km_entrada: number | null
  nivel_combustivel: number | null
  checklist: ChecklistItem[]
  avarias: string | null
  diagnostico: string | null
  responsavel_id: string | null
  previsao_entrega: string | null
  data_entrada: string
  data_conclusao: string | null
  data_entrega: string | null
  total_pendente: number
}

/** Documento com cliente e veículo para listas e PDFs. */
export interface ComRelacoes {
  cliente: Pick<Cliente, 'id' | 'nome' | 'telefone' | 'whatsapp' | 'email' | 'documento'> | null
  veiculo: Pick<Veiculo, 'id' | 'placa' | 'marca' | 'modelo' | 'versao' | 'ano_fabricacao' | 'ano_modelo' | 'cor' | 'km_atual'> | null
}

export type OrcamentoComRelacoes = Orcamento & ComRelacoes
export type OrdemServicoComRelacoes = OrdemServico & ComRelacoes & {
  baixas?: { quantidade_baixada: number }[]
  contas?: { id: string }[]
}

/** "0042": número do documento com 4 dígitos. */
export function numeroDocumento(numero: number | null | undefined): string {
  return String(numero ?? 0).padStart(4, '0')
}

/** Orçamento em aberto com validade já passada. */
export function orcamentoVencido(orc: Pick<Orcamento, 'status' | 'validade'>, hoje = new Date()): boolean {
  if (orc.status !== 'aberto' || !orc.validade) return false
  const limite = new Date(`${orc.validade}T23:59:59`)
  return limite.getTime() < hoje.getTime()
}

export const NIVEIS_COMBUSTIVEL = [0, 25, 50, 75, 100] as const

export function rotuloCombustivel(nivel: number | null | undefined): string {
  if (nivel === null || nivel === undefined) return 'Não informado'
  if (nivel === 0) return 'Reserva'
  if (nivel === 100) return 'Cheio'
  return `${nivel / 25}/4`
}
