import * as React from 'react'
import { useListaCadastro, useMutacoesCadastro } from '@/hooks/useCadastro'
import type { Cliente, Veiculo } from '@/types/domain'

export type ClienteInput = Omit<Cliente, 'id' | 'created_at' | 'updated_at'>
export type VeiculoInput = Omit<Veiculo, 'id' | 'created_at' | 'updated_at'>

export function useClientes() {
  return useListaCadastro<Cliente>('clientes')
}

export function useVeiculos() {
  return useListaCadastro<Veiculo>('veiculos', { ordem: 'modelo' })
}

export function useClienteMutacoes() {
  return useMutacoesCadastro<Cliente, ClienteInput>('clientes', {
    erros: {
      duplicado: 'Já existe um cliente com este CPF/CNPJ nesta oficina.',
      emUso: 'Este cliente tem veículos ou serviços registrados. Em vez de excluir, desmarque "Ativo".',
    },
  })
}

export function useVeiculoMutacoes() {
  return useMutacoesCadastro<Veiculo, VeiculoInput>('veiculos', {
    ordem: 'modelo',
    erros: {
      duplicado: 'Esta placa já está cadastrada em outro veículo da oficina.',
      emUso: 'Este veículo já tem serviços registrados. Em vez de excluir, desmarque "Ativo".',
    },
  })
}

/** Veículos agrupados por cliente — usado na lista de clientes (placas) e na busca por placa. */
export function useVeiculosPorCliente() {
  const { data: veiculos } = useVeiculos()
  return React.useMemo(() => {
    const mapa = new Map<string, Veiculo[]>()
    for (const v of veiculos ?? []) {
      const lista = mapa.get(v.cliente_id) ?? []
      lista.push(v)
      mapa.set(v.cliente_id, lista)
    }
    return mapa
  }, [veiculos])
}
