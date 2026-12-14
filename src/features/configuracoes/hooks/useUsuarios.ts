import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import type { Profile } from '@/hooks/useProfile'

/**
 * Lista de usuários internos (`profiles`). RLS já cuida da visibilidade:
 * admin vê todos da empresa, os demais papéis só veem a si mesmos — não precisa filtrar nada no cliente.
 */
export function useUsuarios(enabled = true) {
  return useQuery({
    queryKey: ['usuarios'],
    queryFn: async () => {
      const { data, error } = await supabase.from('profiles').select('*').order('nome')
      if (error) throw error
      return (data ?? []) as Profile[]
    },
    enabled,
  })
}
