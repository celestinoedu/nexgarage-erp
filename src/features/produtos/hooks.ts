import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { agoraIso, invalidarSeReal, isDemoAtivo, novoIdDemo } from '@/lib/demoMode'
import { atualizarCadastroNoCache, chaveCadastro, traduzErroCadastro, useListaCadastro, useMutacoesCadastro } from '@/hooks/useCadastro'
import type { EstoqueMovimento, Produto, TipoMovimentoEstoque } from '@/types/domain'

/** `estoque_atual` fica de fora no update: o saldo só muda por movimento (o banco ignora, aqui nem enviamos). */
export type ProdutoInput = Omit<Produto, 'id' | 'created_at' | 'updated_at'>

export function useProdutos() {
  return useListaCadastro<Produto>('produtos', { ordem: 'descricao' })
}

export function useProdutoMutacoes() {
  return useMutacoesCadastro<Produto, ProdutoInput>('produtos', {
    ordem: 'descricao',
    erros: {
      duplicado: 'Já existe um produto com este código interno.',
      emUso: 'Este produto já tem movimentações de estoque. Em vez de excluir, desmarque "Ativo".',
    },
  })
}

const chaveMovimentos = (produtoId: string) => ['estoque_movimentos', produtoId] as const

/** Histórico de movimentos de um produto (mais recentes primeiro, últimos 200). */
export function useMovimentosProduto(produtoId: string | null) {
  return useQuery({
    queryKey: chaveMovimentos(produtoId ?? ''),
    queryFn: async () => {
      const { data, error } = await supabase
        .from('estoque_movimentos')
        .select('*')
        .eq('produto_id', produtoId!)
        .order('created_at', { ascending: false })
        .limit(200)
      if (error) throw error
      return (data ?? []) as EstoqueMovimento[]
    },
    enabled: Boolean(produtoId),
  })
}

export interface LancarMovimentoInput {
  produto_id: string
  tipo: Exclude<TipoMovimentoEstoque, 'estoque_inicial'>
  /** Já com sinal: positivo entra, negativo sai. */
  quantidade: number
  custo_unitario: number | null
  observacao: string | null
  /** Atualiza o custo do produto com o custo desta entrada. */
  atualizarCusto?: boolean
}

export function useLancarMovimento() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ atualizarCusto, ...input }: LancarMovimentoInput) => {
      if (isDemoAtivo(queryClient)) {
        const produto = queryClient.getQueryData<Produto[]>(chaveCadastro('produtos'))?.find((p) => p.id === input.produto_id)
        atualizarCadastroNoCache<Produto>(queryClient, 'produtos', input.produto_id, {
          estoque_atual: (produto?.estoque_atual ?? 0) + input.quantidade,
          ...(atualizarCusto && input.custo_unitario !== null ? { preco_custo: input.custo_unitario } : {}),
        })
        const mov: EstoqueMovimento = {
          id: novoIdDemo(),
          ...input,
          origem_tipo: 'manual',
          origem_id: null,
          created_by: null,
          created_at: agoraIso(),
        }
        queryClient.setQueryData<EstoqueMovimento[]>(chaveMovimentos(input.produto_id), (old) => [mov, ...(old ?? [])])
        return
      }
      const { error } = await supabase.from('estoque_movimentos').insert({ ...input, origem_tipo: 'manual' })
      if (error) throw new Error(traduzErroCadastro(error.message))
      if (atualizarCusto && input.custo_unitario !== null) {
        const { error: erroCusto } = await supabase
          .from('produtos')
          .update({ preco_custo: input.custo_unitario })
          .eq('id', input.produto_id)
        if (erroCusto) throw new Error('A movimentação foi registrada, mas o custo do produto não foi atualizado.')
      }
    },
    onSuccess: (_d, input) => {
      invalidarSeReal(queryClient, chaveCadastro('produtos'))
      invalidarSeReal(queryClient, chaveMovimentos(input.produto_id))
    },
  })
}
