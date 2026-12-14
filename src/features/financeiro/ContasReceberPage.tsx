import { useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { format, parseISO } from 'date-fns'
import { Wallet } from 'lucide-react'
import {
  CabecalhoPagina, CampoBusca, Carregando, ErroCarregar, EstadoVazio,
} from '@/components/shared/Pagina'
import { CHAVE_ATENDIMENTO } from '@/features/atendimento/hooks'
import { usePermissoes } from '@/hooks/usePermissoes'
import { buscarTodos } from '@/lib/buscarTodos'
import { correspondeBusca, formatarMoeda } from '@/lib/formatos'
import { supabase } from '@/lib/supabase'
import { numeroDocumento } from '@/types/domain'

interface ContaReceber {
  id: string
  ordem_servico_id: string
  ordem: { numero: number } | null
  cliente: { nome: string } | null
  valor: number
  vencimento: string
  estornado_em: string | null
}

export function ContasReceberPage() {
  const { podeGerirRecebiveis } = usePermissoes()
  const [busca, setBusca] = useState('')
  const [mostrarEstornadas, setMostrarEstornadas] = useState(false)
  const { data, isLoading, isError, refetch } = useQuery({
    queryKey: [...CHAVE_ATENDIMENTO, 'contas-receber'],
    queryFn: () => buscarTodos<ContaReceber>((de, ate) =>
      supabase.from('contas_receber')
        .select('id, ordem_servico_id, ordem:ordens_servico(numero), cliente:clientes(nome), valor, vencimento, estornado_em')
        .order('vencimento').order('id').range(de, ate) as unknown as PromiseLike<{
          data: ContaReceber[] | null
          error: { message: string } | null
        }>,
    ),
    enabled: podeGerirRecebiveis,
  })

  if (!podeGerirRecebiveis) return <Navigate to="/ordens-servico" replace />

  const hoje = format(new Date(), 'yyyy-MM-dd')
  const contas = (data ?? []).filter((conta) =>
    (mostrarEstornadas || !conta.estornado_em)
    && correspondeBusca(busca, [conta.cliente?.nome, numeroDocumento(conta.ordem?.numero)]),
  )

  return (
    <div className="flex flex-col gap-4">
      <CabecalhoPagina titulo="Contas a receber" />
      <div className="flex flex-wrap items-center gap-4">
        <CampoBusca valor={busca} onChange={setBusca} placeholder="Cliente ou número da OS…" />
        <label className="flex items-center gap-2 text-sm text-slate-600">
          <input type="checkbox" checked={mostrarEstornadas} onChange={(e) => setMostrarEstornadas(e.target.checked)} />
          Incluir estornadas
        </label>
      </div>

      {isLoading ? <Carregando /> : isError ? <ErroCarregar onTentar={() => void refetch()} /> : contas.length === 0 ? (
        <EstadoVazio icone={Wallet} titulo="Nenhuma conta encontrada" descricao="Lance contas a receber pelo menu de ações de uma OS." />
      ) : (
        <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
          {contas.map((conta) => (
            <li key={conta.id} className="grid grid-cols-2 gap-2 px-4 py-3 text-sm sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:gap-6">
              <div className="col-span-2 min-w-0 sm:col-span-1">
                <Link to={`/ordens-servico/${conta.ordem_servico_id}`} className="font-semibold text-brand-700 hover:underline">
                  OS {numeroDocumento(conta.ordem?.numero)}
                </Link>
                <p className="break-words text-slate-600">{conta.cliente?.nome ?? '—'}</p>
              </div>
              <div>
                <p className="text-slate-600">Vence em {format(parseISO(conta.vencimento), 'dd/MM/yyyy')}</p>
                {conta.estornado_em ? <p className="text-slate-500">Estornada</p>
                  : conta.vencimento < hoje ? <p className="text-danger-600">Vencida</p>
                  : <p className="text-slate-500">Em aberto</p>}
              </div>
              <span className="self-center text-right font-semibold text-slate-900">{formatarMoeda(conta.valor)}</span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
