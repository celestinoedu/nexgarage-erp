import { useProfile } from './useProfile'
import { podeCadastrar, type RoleUsuario } from '@/types/domain'

/**
 * O que o usuário logado pode fazer na interface. Espelha as policies de RLS
 * da migration 0001 — esconder o botão é só conforto: quem garante é o banco.
 */
export function usePermissoes() {
  const { data: profile } = useProfile()
  const role: RoleUsuario | undefined = profile?.role
  return {
    role,
    isAdmin: role === 'admin',
    podeCadastrar: podeCadastrar(role),
    /** Colaboradores: cadastro e exclusão. */
    podeGerirEquipe: role === 'admin',
    podeGerirRecebiveis: role === 'admin' || role === 'financeiro',
    /** CPF, salário, comissão e dados bancários dos colaboradores. */
    podeVerDadosPrivados: role === 'admin' || role === 'financeiro',
    /** Custo e margem de produtos (o mecânico não precisa ver). */
    podeVerCustos: role === 'admin' || role === 'financeiro' || role === 'consultor',
    podeExcluir: role === 'admin',
  }
}
