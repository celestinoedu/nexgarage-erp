import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { buscarTodos } from '@/lib/buscarTodos'
import { agoraIso, invalidarSeReal, isDemoAtivo, novoIdDemo } from '@/lib/demoMode'

/**
 * Infra comum dos cadastros (clientes, veículos, produtos, serviços,
 * colaboradores, fornecedores): uma lista completa em cache por tabela e as
 * mutações de criar/editar/excluir, com o mesmo comportamento do NexLab no
 * modo demonstração (grava só no cache, nunca no banco — ver `lib/demoMode.ts`).
 *
 * As telas filtram (busca, ativos/inativos) em memória sobre a lista completa:
 * o volume de uma oficina cabe com folga e a busca fica instantânea.
 */
export type TabelaCadastro = 'clientes' | 'veiculos' | 'produtos' | 'servicos' | 'colaboradores' | 'fornecedores'

export function chaveCadastro(tabela: TabelaCadastro) {
  return ['cadastro', tabela] as const
}

interface OpcoesLista {
  /** Colunas/relacionamentos do PostgREST. Padrão: todas. */
  select?: string
  /** Coluna de ordenação principal. Padrão: `nome`. */
  ordem?: string
  enabled?: boolean
}

export function useListaCadastro<T>(tabela: TabelaCadastro, { select = '*', ordem = 'nome', enabled = true }: OpcoesLista = {}) {
  return useQuery({
    queryKey: chaveCadastro(tabela),
    queryFn: () =>
      buscarTodos<T>((de, ate) =>
        supabase.from(tabela).select(select).order(ordem).order('id').range(de, ate) as unknown as PromiseLike<{
          data: T[] | null
          error: { message: string } | null
        }>,
      ),
    enabled,
  })
}

/** Traduz erros do Postgres para mensagens que o usuário entende. */
export function traduzErroCadastro(message: string, contexto: { duplicado?: string; emUso?: string } = {}): string {
  const m = message.toLowerCase()
  if (m.includes('duplicate') || m.includes('unique')) {
    return contexto.duplicado ?? 'Já existe um cadastro com esses dados.'
  }
  if (m.includes('foreign key') || m.includes('violates') && m.includes('referenced')) {
    return contexto.emUso ?? 'Este cadastro já está em uso. Em vez de excluir, desmarque "Ativo" para ocultá-lo.'
  }
  if (m.includes('row-level security') || m.includes('permission denied')) {
    return 'Seu perfil de acesso não permite esta alteração. Fale com o administrador da oficina.'
  }
  if (m.includes('check constraint')) {
    return 'Algum campo está com um valor inválido. Confira os dados e tente de novo.'
  }
  return 'Não foi possível salvar agora. Tente novamente.'
}

function ordenarPor<T>(lista: T[], ordem: string): T[] {
  return [...lista].sort((a, b) =>
    String((a as Record<string, unknown>)[ordem] ?? '').localeCompare(String((b as Record<string, unknown>)[ordem] ?? ''), 'pt-BR'),
  )
}

interface OpcoesMutacoes {
  ordem?: string
  /** Mensagens específicas para duplicidade/uso em outro cadastro. */
  erros?: { duplicado?: string; emUso?: string }
  /** Outras listas que dependem desta (ex.: veículos mostram o nome do cliente). */
  invalidarTambem?: TabelaCadastro[]
}

export function useMutacoesCadastro<T extends { id: string }, Input extends object>(
  tabela: TabelaCadastro,
  { ordem = 'nome', erros, invalidarTambem = [] }: OpcoesMutacoes = {},
) {
  const queryClient = useQueryClient()
  const chave = chaveCadastro(tabela)

  function invalidar() {
    invalidarSeReal(queryClient, chave)
    for (const outra of invalidarTambem) invalidarSeReal(queryClient, chaveCadastro(outra))
  }

  const criar = useMutation({
    mutationFn: async (input: Input): Promise<T> => {
      if (isDemoAtivo(queryClient)) {
        const registro = { id: novoIdDemo(), ativo: true, ...input, created_at: agoraIso(), updated_at: agoraIso() } as unknown as T
        queryClient.setQueryData<T[]>(chave, (old) => ordenarPor([...(old ?? []), registro], ordem))
        return registro
      }
      const { data, error } = await supabase.from(tabela).insert(input).select().single()
      if (error) throw new Error(traduzErroCadastro(error.message, erros))
      return data as T
    },
    onSuccess: invalidar,
  })

  const atualizar = useMutation({
    mutationFn: async ({ id, input }: { id: string; input: Partial<Input> }) => {
      if (isDemoAtivo(queryClient)) {
        queryClient.setQueryData<T[]>(chave, (old) =>
          ordenarPor((old ?? []).map((r) => (r.id === id ? { ...r, ...input, updated_at: agoraIso() } : r)), ordem),
        )
        return
      }
      // O cliente não é tipado pelo schema; a validação fica no formulário e no banco.
      const { error } = await supabase.from(tabela).update(input as Record<string, unknown>).eq('id', id)
      if (error) throw new Error(traduzErroCadastro(error.message, erros))
    },
    onSuccess: invalidar,
  })

  const excluir = useMutation({
    mutationFn: async (id: string) => {
      if (isDemoAtivo(queryClient)) {
        queryClient.setQueryData<T[]>(chave, (old) => (old ?? []).filter((r) => r.id !== id))
        return
      }
      // `select()` devolve o que foi apagado: lista vazia = a RLS barrou (sem erro do PostgREST).
      const { data, error } = await supabase.from(tabela).delete().eq('id', id).select('id')
      if (error) throw new Error(traduzErroCadastro(error.message, erros))
      if (!data?.length) throw new Error('Somente o administrador da oficina pode excluir cadastros.')
    },
    onSuccess: invalidar,
  })

  return { criar, atualizar, excluir }
}

/** Atualiza um registro só no cache (usado por mutações compostas no modo demo). */
export function atualizarCadastroNoCache<T extends { id: string }>(
  queryClient: QueryClient,
  tabela: TabelaCadastro,
  id: string,
  patch: Partial<T>,
) {
  queryClient.setQueryData<T[]>(chaveCadastro(tabela), (old) => (old ?? []).map((r) => (r.id === id ? { ...r, ...patch } : r)))
}
