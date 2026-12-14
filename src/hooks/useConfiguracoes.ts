import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/features/auth/AuthProvider'
import { ERRO_INDISPONIVEL_DEMO, isDemoAtivo } from '@/lib/demoMode'
import type { Configuracoes } from '@/types/domain'

/** Preferências operacionais da oficina (tabela `configuracoes`, 1 linha por empresa — a RLS devolve só a própria). */
export function useConfiguracoes() {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['configuracoes'],
    queryFn: async () => {
      const { data, error } = await supabase.from('configuracoes').select('*').maybeSingle()
      if (error) throw error
      return data as Configuracoes | null
    },
    enabled: Boolean(user?.id),
    staleTime: 5 * 60_000,
  })
}

export type ConfiguracoesInput = Omit<Configuracoes, 'empresa_id' | 'updated_at'>

export function useSalvarConfiguracoes() {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async ({ empresaId, input }: { empresaId: string; input: ConfiguracoesInput }) => {
      if (isDemoAtivo(queryClient)) throw new Error(ERRO_INDISPONIVEL_DEMO)
      const { data, error } = await supabase.from('configuracoes').update(input).eq('empresa_id', empresaId).select('empresa_id')
      if (error) throw new Error('Não foi possível salvar as preferências agora. Tente novamente.')
      if (!data?.length) throw new Error('Somente o administrador da oficina pode alterar as preferências.')
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['configuracoes'] }),
  })
}
