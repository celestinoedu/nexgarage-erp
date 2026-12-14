import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import { useAuth } from '@/features/auth/AuthProvider'
import type { RoleUsuario } from '@/types/domain'

export interface Profile {
  id: string
  nome: string | null
  documento_fiscal: string | null
  role: RoleUsuario
  ativo: boolean
}

/**
 * Perfil interno (role, nome) do usuário logado — usado para liberar/esconder
 * ações conforme o papel (admin, consultor, mecânico, financeiro).
 */
export function useProfile() {
  const { user } = useAuth()

  return useQuery({
    queryKey: ['profile', user?.id],
    queryFn: async () => {
      const { data, error } = await supabase.from('profiles').select('*').eq('id', user!.id).maybeSingle()
      if (error) throw error
      // null = a conta existe no Auth (compartilhado com o NexLab), mas não tem
      // acesso ao NexGarage. O OnboardingGate mostra a tela de 'sem acesso'.
      return (data ?? null) as Profile | null
    },
    enabled: Boolean(user?.id),
    staleTime: 5 * 60_000,
  })
}
