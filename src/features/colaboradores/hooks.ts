import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { buscarTodos } from '@/lib/buscarTodos'
import { invalidarSeReal, isDemoAtivo } from '@/lib/demoMode'
import { traduzErroCadastro, useListaCadastro, useMutacoesCadastro } from '@/hooks/useCadastro'
import { usePermissoes } from '@/hooks/usePermissoes'
import type { Colaborador, ColaboradorPrivado } from '@/types/domain'

export type ColaboradorInput = Omit<Colaborador, 'id' | 'created_at' | 'updated_at'>

export function useColaboradores() {
  return useListaCadastro<Colaborador>('colaboradores')
}

export function useColaboradorMutacoes() {
  return useMutacoesCadastro<Colaborador, ColaboradorInput>('colaboradores', {
    erros: {
      duplicado: 'Este usuário do sistema já está vinculado a outro colaborador.',
      emUso: 'Este colaborador já tem serviços registrados. Em vez de excluir, desmarque "Ativo".',
    },
  })
}

const CHAVE_PRIVADO = ['colaboradores_privado'] as const

/** Dados sensíveis por colaborador_id — só carrega para quem pode ver (admin/financeiro). */
export function useColaboradoresPrivado() {
  const { podeVerDadosPrivados } = usePermissoes()
  return useQuery({
    queryKey: CHAVE_PRIVADO,
    queryFn: async () => {
      const linhas = await buscarTodos<ColaboradorPrivado>((de, ate) =>
        supabase.from('colaboradores_privado').select('*').order('colaborador_id').range(de, ate) as unknown as PromiseLike<{
          data: ColaboradorPrivado[] | null
          error: { message: string } | null
        }>,
      )
      return new Map(linhas.map((l) => [l.colaborador_id, l]))
    },
    enabled: podeVerDadosPrivados,
  })
}

export function useSalvarColaboradorPrivado() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (dados: ColaboradorPrivado) => {
      if (isDemoAtivo(queryClient)) {
        queryClient.setQueryData<Map<string, ColaboradorPrivado>>(CHAVE_PRIVADO, (old) => new Map(old ?? []).set(dados.colaborador_id, dados))
        return
      }
      const { error } = await supabase.from('colaboradores_privado').upsert(dados, { onConflict: 'colaborador_id' })
      if (error) throw new Error(traduzErroCadastro(error.message))
    },
    onSuccess: () => invalidarSeReal(queryClient, CHAVE_PRIVADO),
  })
}
