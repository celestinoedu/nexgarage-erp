import { useListaCadastro, useMutacoesCadastro } from '@/hooks/useCadastro'
import type { Servico } from '@/types/domain'

export type ServicoInput = Omit<Servico, 'id' | 'created_at' | 'updated_at'>

export function useServicos() {
  return useListaCadastro<Servico>('servicos', { ordem: 'descricao' })
}

export function useServicoMutacoes() {
  return useMutacoesCadastro<Servico, ServicoInput>('servicos', {
    ordem: 'descricao',
    erros: {
      duplicado: 'Já existe um serviço com este código.',
      emUso: 'Este serviço já foi usado em orçamentos ou OS. Em vez de excluir, desmarque "Ativo".',
    },
  })
}
