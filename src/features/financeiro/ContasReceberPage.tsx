import { useState } from 'react'
import { Link, Navigate } from 'react-router-dom'
import { useQuery } from '@tanstack/react-query'
import { parseISO, format } from 'date-fns'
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

interface RecebivelStone {
  id: string
  vencimento: string
  valor_liquido: number
  bandeira: string
  parcela: number
  total_parcelas: number
  transacao: string
  captura_em: string
}

export function ContasReceberPage() {
  const { podeGerirRecebiveis } = usePermissoes()
  const [busca, setBusca] = useState('')
  const [origem, setOrigem] = useState('todas')
  const [mostrarEstornadas, setMostrarEstornadas] = useState(false)
  const contasOS = useQuery({
    queryKey: [...CHAVE_ATENDIMENTO, 'contas-receber'],
    queryFn: () => buscarTodos<ContaReceber>((de, ate) =>
      supabase.from('contas_receber')
        .select('id, ordem_servico_id, ordem:ordens_servico(numero), cliente:clientes(nome), valor, vencimento, estornado_em')
        .order('vencimento').order('id').range(de, ate).overrideTypes<ContaReceber[], { merge: false }>(),
    ),
    enabled: podeGerirRecebiveis,
  })
  const recebiveis = useQuery({
    queryKey: ['recebiveis-stone'],
    queryFn: () => buscarTodos<RecebivelStone>((de, ate) =>
      supabase.from('recebiveis_stone')
        .select('id, vencimento, valor_liquido, bandeira, parcela, total_parcelas, transacao, captura_em')
        .order('vencimento').order('id').range(de, ate),
    ),
    enabled: podeGerirRecebiveis,
  })

  if (!podeGerirRecebiveis) return <Navigate to="/ordens-servico" replace />

  const hoje = new Intl.DateTimeFormat('sv-SE', { timeZone: 'America/Sao_Paulo' }).format(new Date())
  const os = (contasOS.data ?? []).filter((conta) =>
    (mostrarEstornadas || !conta.estornado_em)
    && correspondeBusca(busca, [conta.cliente?.nome, numeroDocumento(conta.ordem?.numero)]),
  )
  const stone = (recebiveis.data ?? []).filter((repasse) =>
    correspondeBusca(busca, ['Stone', repasse.bandeira, repasse.transacao]),
  )
  const contas = [
    ...(origem === 'stone' ? [] : os.map((conta) => ({ origem: 'os' as const, ...conta }))),
    ...(origem === 'os' ? [] : stone.map((repasse) => ({ origem: 'stone' as const, ...repasse }))),
  ].sort((a, b) => a.vencimento.localeCompare(b.vencimento) || a.id.localeCompare(b.id))
  const total = contas.reduce((centavos, conta) => {
    if (conta.origem === 'stone') return centavos + Math.round(conta.valor_liquido * 100)
    return conta.estornado_em ? centavos : centavos + Math.round(conta.valor * 100)
  }, 0) / 100

  return (
    <div className="flex flex-col gap-4">
      <CabecalhoPagina titulo="Contas a receber" />
      <div className="flex flex-wrap items-center gap-4">
        <CampoBusca valor={busca} onChange={setBusca} placeholder="Cliente, OS ou transação Stone…" />
        <select aria-label="Origem" className="h-10 rounded-xl border border-slate-200 bg-white px-3 text-sm" value={origem} onChange={(e) => setOrigem(e.target.value)}>
          <option value="todas">Todas as origens</option>
          <option value="os">Ordens de Serviço</option>
          <option value="stone">Repasses Stone</option>
        </select>
        {origem !== 'stone' && (
          <label className="flex items-center gap-2 text-sm text-slate-600">
            <input type="checkbox" checked={mostrarEstornadas} onChange={(e) => setMostrarEstornadas(e.target.checked)} />
            Incluir estornadas
          </label>
        )}
      </div>

      {contasOS.isLoading || recebiveis.isLoading ? <Carregando /> : contasOS.isError || recebiveis.isError ? (
        <ErroCarregar onTentar={() => {
          void contasOS.refetch()
          void recebiveis.refetch()
        }} />
      ) : contas.length === 0 ? (
        <EstadoVazio icone={Wallet} titulo="Nenhuma conta encontrada" />
      ) : (
        <>
          <div className="rounded-2xl border border-brand-100 bg-brand-50 px-4 py-3">
            <p className="text-sm text-brand-800">Total em aberto na lista</p>
            <p className="text-xl font-semibold tabular-nums text-brand-900">{formatarMoeda(total)}</p>
          </div>
          <ul className="divide-y divide-slate-100 rounded-2xl border border-slate-200 bg-white">
            {contas.map((conta) => (
              <li key={`${conta.origem}-${conta.id}`} className="grid grid-cols-2 gap-2 px-4 py-3 text-sm sm:grid-cols-[minmax(0,1fr)_auto_auto] sm:gap-6">
                <div className="col-span-2 min-w-0 sm:col-span-1">
                  {conta.origem === 'os' ? (
                    <>
                      <Link to={`/ordens-servico/${conta.ordem_servico_id}`} className="font-semibold text-brand-700 hover:underline">
                        OS {numeroDocumento(conta.ordem?.numero)}
                      </Link>
                      <p className="break-words text-slate-600">{conta.cliente?.nome ?? '—'}</p>
                    </>
                  ) : (
                    <>
                      <p className="font-semibold text-slate-900">Repasse Stone</p>
                      <p className="text-slate-600">{conta.bandeira} · Parcela {conta.parcela}/{conta.total_parcelas} · Venda de {format(parseISO(conta.captura_em), 'dd/MM/yyyy')}</p>
                    </>
                  )}
                </div>
                <div>
                  <p className="text-slate-600">
                    {conta.origem === 'stone' ? 'Repasse em' : 'Vencimento'} {format(parseISO(conta.vencimento), 'dd/MM/yyyy')}
                  </p>
                  {conta.origem === 'stone' ? (
                    <p className="text-slate-500">{conta.vencimento < hoje ? 'Repasse a conferir' : 'Previsto no extrato'}</p>
                  ) : conta.estornado_em ? <p className="text-slate-500">Estornada</p>
                    : conta.vencimento < hoje ? <p className="text-danger-600">Vencida</p>
                    : <p className="text-slate-500">Em aberto</p>}
                </div>
                <span className="self-center text-right font-semibold tabular-nums text-slate-900">
                  {formatarMoeda(conta.origem === 'stone' ? conta.valor_liquido : conta.valor)}
                </span>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
