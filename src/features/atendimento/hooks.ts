import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { buscarTodos } from '@/lib/buscarTodos'
import { isDemoAtivo } from '@/lib/demoMode'
import { chaveCadastro, traduzErroCadastro } from '@/hooks/useCadastro'
import type {
  Item,
  OrcamentoComRelacoes,
  OrdemServico,
  OrdemServicoComRelacoes,
  Orcamento,
  StatusOS,
} from '@/types/domain'

/**
 * Dados do atendimento (orçamentos, OS e itens). Regras pesadas ficam no
 * banco (migration 0002): numeração, totais, aprovação, baixa de estoque e
 * travas de documento encerrado. Aqui só lemos, gravamos e invalidamos.
 */

const RELACOES =
  'cliente:clientes(id, nome, telefone, whatsapp, email, documento), ' +
  'veiculo:veiculos(id, placa, marca, modelo, versao, ano_fabricacao, ano_modelo, cor, km_atual)'

const RELACOES_OS = `${RELACOES}, baixas:itens(quantidade_baixada), contas:contas_receber(id)`

export const CHAVE_ATENDIMENTO = ['atendimento'] as const

const ERRO_DEMO = 'Na demonstração, orçamentos e OS são só para consulta.'

type ErroSupabase = { message: string; code?: string } | null

/** Mensagens das regras do banco (raise exception) já vêm prontas para o usuário. */
export function traduzErroAtendimento(error: { message: string; code?: string }): string {
  if (error.code === 'P0001') return error.message
  return traduzErroCadastro(error.message)
}

function verificar(error: ErroSupabase) {
  if (error) throw new Error(traduzErroAtendimento(error))
}

function invalidarTudo(queryClient: QueryClient) {
  queryClient.invalidateQueries({ queryKey: CHAVE_ATENDIMENTO })
  // Itens de OS mexem no estoque; a OS atualiza o km do veículo.
  queryClient.invalidateQueries({ queryKey: chaveCadastro('produtos') })
  queryClient.invalidateQueries({ queryKey: chaveCadastro('veiculos') })
}

function bloquearDemo(queryClient: QueryClient) {
  if (isDemoAtivo(queryClient)) throw new Error(ERRO_DEMO)
}

// ----------------------------------------------------------------- leitura

export function useOrcamentos() {
  return useQuery({
    queryKey: [...CHAVE_ATENDIMENTO, 'orcamentos'],
    queryFn: () =>
      buscarTodos<OrcamentoComRelacoes>((de, ate) =>
        supabase.from('orcamentos').select(`*, ${RELACOES}`).order('numero', { ascending: false }).range(de, ate) as unknown as PromiseLike<{
          data: OrcamentoComRelacoes[] | null
          error: { message: string } | null
        }>,
      ),
  })
}

export function useOrcamento(id: string | undefined) {
  return useQuery({
    queryKey: [...CHAVE_ATENDIMENTO, 'orcamento', id],
    queryFn: async () => {
      const { data, error } = await supabase.from('orcamentos').select(`*, ${RELACOES}`).eq('id', id!).maybeSingle()
      if (error) throw error
      return data as OrcamentoComRelacoes | null
    },
    enabled: Boolean(id),
  })
}

export function useOrdensServico() {
  return useQuery({
    queryKey: [...CHAVE_ATENDIMENTO, 'ordens'],
    queryFn: () =>
      buscarTodos<OrdemServicoComRelacoes>((de, ate) =>
        supabase.from('ordens_servico').select(`*, ${RELACOES_OS}`)
          .gt('baixas.quantidade_baixada', 0).is('contas.estornado_em', null)
          .limit(1, { referencedTable: 'baixas' })
          .order('numero', { ascending: false }).range(de, ate) as unknown as PromiseLike<{
          data: OrdemServicoComRelacoes[] | null
          error: { message: string } | null
        }>,
      ),
  })
}

export function useOrdemServico(id: string | undefined) {
  return useQuery({
    queryKey: [...CHAVE_ATENDIMENTO, 'os', id],
    queryFn: async () => {
      const { data, error } = await supabase.from('ordens_servico').select(`*, ${RELACOES_OS}`)
        .gt('baixas.quantidade_baixada', 0).is('contas.estornado_em', null)
        .limit(1, { referencedTable: 'baixas' }).eq('id', id!).maybeSingle()
      if (error) throw error
      return data as OrdemServicoComRelacoes | null
    },
    enabled: Boolean(id),
  })
}

type AcaoOperacionalOS =
  | { tipo: 'estoque'; id: string }
  | { tipo: 'receber'; id: string; vencimento: string; valor: number }
  | { tipo: 'estornar'; id: string; contaId: string }

export function useAcaoOperacionalOS() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (acao: AcaoOperacionalOS) => {
      bloquearDemo(queryClient)
      if (acao.tipo === 'estoque') {
        const { error } = await supabase.rpc('baixar_estoque_os', { p_os_id: acao.id })
        verificar(error)
      } else if (acao.tipo === 'receber') {
        const { error } = await supabase.rpc('lancar_conta_os', {
          p_os_id: acao.id, p_vencimento: acao.vencimento, p_valor: acao.valor,
        })
        verificar(error)
      } else {
        const { error } = await supabase.rpc('estornar_conta_os', { p_os_id: acao.id, p_conta_id: acao.contaId })
        verificar(error)
      }
    },
    onSettled: () => invalidarTudo(queryClient),
  })
}

/** OS gerada por um orçamento aprovado. */
export function useOsDoOrcamento(orcamentoId: string | undefined, habilitado: boolean) {
  return useQuery({
    queryKey: [...CHAVE_ATENDIMENTO, 'os-do-orcamento', orcamentoId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('ordens_servico')
        .select('id, numero')
        .eq('orcamento_id', orcamentoId!)
        .maybeSingle()
      if (error) throw error
      return data as Pick<OrdemServico, 'id' | 'numero'> | null
    },
    enabled: Boolean(orcamentoId) && habilitado,
  })
}

export function useItens(dono: { orcamentoId?: string; ordemServicoId?: string }) {
  const coluna = dono.orcamentoId ? 'orcamento_id' : 'ordem_servico_id'
  const valor = dono.orcamentoId ?? dono.ordemServicoId
  return useQuery({
    queryKey: [...CHAVE_ATENDIMENTO, 'itens', coluna, valor],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('itens')
        .select('*')
        .eq(coluna, valor!)
        .order('posicao')
        .order('created_at')
      if (error) throw error
      return (data ?? []) as Item[]
    },
    enabled: Boolean(valor),
  })
}

/** Histórico de OS de um cliente (todas as OS, com o veículo). */
export function useOrdensDoCliente(clienteId: string | undefined) {
  return useQuery({
    queryKey: [...CHAVE_ATENDIMENTO, 'historico-cliente', clienteId],
    queryFn: async () => {
      const { data, error } = await supabase
        .from('ordens_servico')
        .select(`*, ${RELACOES}`)
        .eq('cliente_id', clienteId!)
        .order('data_entrada', { ascending: false })
      if (error) throw error
      return (data ?? []) as OrdemServicoComRelacoes[]
    },
    enabled: Boolean(clienteId),
  })
}

// ----------------------------------------------------------------- escrita

export interface NovoDocumentoInput {
  cliente_id: string
  veiculo_id: string | null
  km: number | null
  relato_cliente: string | null
  previsao_entrega?: string | null
}

export function useMutacoesOrcamento() {
  const queryClient = useQueryClient()
  const aoTerminar = () => invalidarTudo(queryClient)

  const criar = useMutation({
    mutationFn: async (input: NovoDocumentoInput) => {
      bloquearDemo(queryClient)
      const { data, error } = await supabase
        .from('orcamentos')
        .insert({ cliente_id: input.cliente_id, veiculo_id: input.veiculo_id, km: input.km, relato_cliente: input.relato_cliente })
        .select('id')
        .single()
      verificar(error)
      return data as { id: string }
    },
    onSuccess: aoTerminar,
  })

  const atualizar = useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: Partial<Orcamento> }) => {
      bloquearDemo(queryClient)
      const { error } = await supabase.from('orcamentos').update(patch).eq('id', id)
      verificar(error)
    },
    onSuccess: aoTerminar,
  })

  const aprovar = useMutation({
    mutationFn: async ({ id, itens }: { id: string; itens: string[] }) => {
      bloquearDemo(queryClient)
      const { data, error } = await supabase.rpc('aprovar_orcamento', { p_orcamento_id: id, p_itens: itens })
      verificar(error)
      return data as string
    },
    onSuccess: aoTerminar,
  })

  const excluir = useMutation({
    mutationFn: async (id: string) => {
      bloquearDemo(queryClient)
      const { data, error } = await supabase.from('orcamentos').delete().eq('id', id).select('id')
      if (error) {
        throw new Error(
          error.message.includes('foreign key')
            ? 'Este orçamento já gerou uma OS e não pode ser excluído.'
            : traduzErroAtendimento(error),
        )
      }
      if (!data?.length) throw new Error('Somente o administrador da oficina pode excluir orçamentos.')
    },
    onSuccess: aoTerminar,
  })

  return { criar, atualizar, aprovar, excluir }
}

export function useMutacoesOS() {
  const queryClient = useQueryClient()
  const aoTerminar = () => invalidarTudo(queryClient)

  const criar = useMutation({
    mutationFn: async (input: NovoDocumentoInput) => {
      bloquearDemo(queryClient)
      const { data, error } = await supabase
        .from('ordens_servico')
        .insert({
          cliente_id: input.cliente_id,
          veiculo_id: input.veiculo_id,
          km_entrada: input.km,
          relato_cliente: input.relato_cliente,
          previsao_entrega: input.previsao_entrega ?? null,
        })
        .select('id')
        .single()
      verificar(error)
      return data as { id: string }
    },
    onSuccess: aoTerminar,
  })

  const atualizar = useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: Partial<OrdemServico> }) => {
      bloquearDemo(queryClient)
      const { data, error } = await supabase.from('ordens_servico').update(patch).eq('id', id).select('id')
      verificar(error)
      if (!data?.length) throw new Error('Seu papel não permite alterar a OS. Fale com o consultor ou o administrador.')
    },
    onSuccess: aoTerminar,
  })

  const mudarStatus = useMutation({
    mutationFn: async ({ id, status, dataEntrega }: { id: string; status: StatusOS; dataEntrega?: string | null }) => {
      bloquearDemo(queryClient)
      const { error } = await supabase.rpc('mudar_status_os', {
        p_os_id: id,
        p_status: status,
        p_data_entrega: dataEntrega ?? null,
      })
      verificar(error)
    },
    // Atualiza o quadro na hora; o banco confirma em seguida.
    onMutate: async ({ id, status }) => {
      const chave = [...CHAVE_ATENDIMENTO, 'ordens']
      await queryClient.cancelQueries({ queryKey: chave })
      const anterior = queryClient.getQueryData<OrdemServicoComRelacoes[]>(chave)
      queryClient.setQueryData<OrdemServicoComRelacoes[]>(chave, (lista) =>
        lista?.map((o) => (o.id === id ? { ...o, status } : o)),
      )
      return { anterior }
    },
    onError: (_erro, _vars, contexto) => {
      if (contexto?.anterior) queryClient.setQueryData([...CHAVE_ATENDIMENTO, 'ordens'], contexto.anterior)
    },
    onSettled: aoTerminar,
  })

  const salvarDiagnostico = useMutation({
    mutationFn: async ({ id, diagnostico }: { id: string; diagnostico: string }) => {
      bloquearDemo(queryClient)
      const { error } = await supabase.rpc('salvar_diagnostico_os', { p_os_id: id, p_diagnostico: diagnostico })
      verificar(error)
    },
    onSuccess: aoTerminar,
  })

  const excluir = useMutation({
    mutationFn: async (id: string) => {
      bloquearDemo(queryClient)
      const { data, error } = await supabase.from('ordens_servico').delete().eq('id', id).select('id')
      verificar(error)
      if (!data?.length) throw new Error('Somente o administrador da oficina pode excluir uma OS.')
    },
    onSuccess: aoTerminar,
  })

  return { criar, atualizar, mudarStatus, salvarDiagnostico, excluir }
}

export type NovoItemInput = Pick<
  Item,
  'tipo' | 'produto_id' | 'servico_id' | 'descricao' | 'quantidade' | 'valor_unitario' | 'aprovado' | 'posicao'
> & { orcamento_id?: string | null; ordem_servico_id?: string | null; colaborador_id?: string | null }

export type ItemPatch = Partial<
  Pick<Item, 'descricao' | 'quantidade' | 'valor_unitario' | 'desconto' | 'colaborador_id' | 'aprovado' | 'garantia_dias'>
>

export function useMutacoesItens() {
  const queryClient = useQueryClient()
  const aoTerminar = () => invalidarTudo(queryClient)

  const adicionar = useMutation({
    mutationFn: async (input: NovoItemInput) => {
      bloquearDemo(queryClient)
      const { error } = await supabase.from('itens').insert(input)
      verificar(error)
    },
    onSuccess: aoTerminar,
  })

  const atualizar = useMutation({
    mutationFn: async ({ id, patch }: { id: string; patch: ItemPatch }) => {
      bloquearDemo(queryClient)
      const { error } = await supabase.from('itens').update(patch).eq('id', id)
      verificar(error)
    },
    onSuccess: aoTerminar,
    // Em caso de erro, relê para o campo voltar ao valor salvo.
    onError: aoTerminar,
  })

  const remover = useMutation({
    mutationFn: async (id: string) => {
      bloquearDemo(queryClient)
      const { error } = await supabase.from('itens').delete().eq('id', id)
      verificar(error)
    },
    onSuccess: aoTerminar,
  })

  return { adicionar, atualizar, remover }
}
