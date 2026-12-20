import { useQuery } from '@tanstack/react-query'
import { useAuth } from '@/features/auth/AuthProvider'
import { supabase } from '@/lib/supabase'
import type { RoleUsuario } from '@/types/domain'

export interface Oficina {
  id: string
  nome_fantasia: string
  papel: RoleUsuario
  principal: boolean
}

export function useOficinas() {
  const { user } = useAuth()
  return useQuery({
    queryKey: ['oficinas', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('minhas_oficinas')
      if (error) throw error
      return (data ?? []) as Oficina[]
    },
    enabled: Boolean(user?.id),
  })
}
