import { useListaCadastro, useMutacoesCadastro } from '@/hooks/useCadastro'
import type { Fornecedor } from '@/types/domain'

export type FornecedorInput = Omit<Fornecedor, 'id' | 'created_at' | 'updated_at'>

export function useFornecedores() {
  return useListaCadastro<Fornecedor>('fornecedores')
}

export function useFornecedorMutacoes() {
  return useMutacoesCadastro<Fornecedor, FornecedorInput>('fornecedores', {
    erros: {
      duplicado: 'Já existe um fornecedor com este CPF/CNPJ.',
      emUso: 'Este fornecedor já tem compras ou contas registradas. Em vez de excluir, desmarque "Ativo".',
    },
  })
}
