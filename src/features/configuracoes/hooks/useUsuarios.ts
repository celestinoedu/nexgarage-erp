import { useQuery } from '@tanstack/react-query'
import { supabase } from '@/lib/supabase'
import type { Profile } from '@/hooks/useProfile'

export type UsuarioOficina = Omit<Profile, 'documento_fiscal'> & { nome_editavel: boolean }

export function useUsuarios(enabled = true) {
  return useQuery({
    queryKey: ['usuarios'],
    queryFn: async () => {
      const { data, error } = await supabase.rpc('usuarios_da_oficina')
      if (error) throw error
      return (data ?? []) as UsuarioOficina[]
    },
    enabled,
  })
}
