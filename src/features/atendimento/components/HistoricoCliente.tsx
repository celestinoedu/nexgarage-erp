import { Link } from 'react-router-dom'
import { format, parseISO } from 'date-fns'
import { Loader2 } from 'lucide-react'
import { formatarMoeda } from '@/lib/formatos'
import { formatarPlaca, numeroDocumento } from '@/types/domain'
import { useOrdensDoCliente } from '../hooks'
import { StatusOSBadge } from './Blocos'

/** Ordens de serviço do cliente, mais recentes primeiro (histórico do veículo). */
export function HistoricoCliente({ clienteId }: { clienteId: string }) {
  const { data: ordens, isLoading } = useOrdensDoCliente(clienteId)

  if (isLoading) {
    return (
      <div className="flex justify-center py-6">
        <Loader2 className="animate-spin text-brand-600" size={22} />
      </div>
    )
  }
  if (!ordens?.length) {
    return (
      <p className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center text-sm text-slate-400">
        Nenhuma ordem de serviço deste cliente ainda.
      </p>
    )
  }

  const entregues = ordens.filter((o) => o.status === 'entregue')
  const totalGasto = entregues.reduce((soma, o) => soma + o.total, 0)

  return (
    <div className="flex flex-col gap-3">
      <p className="text-xs text-slate-500">
        {ordens.length} OS · {entregues.length} entregue(s) somando <strong className="text-slate-700">{formatarMoeda(totalGasto)}</strong>
      </p>
      <ul className="divide-y divide-slate-100">
        {ordens.map((o) => (
          <li key={o.id}>
            <Link to={`/ordens-servico/${o.id}`} className="flex flex-wrap items-center justify-between gap-2 py-2.5 text-sm hover:text-brand-700">
              <span className="flex min-w-0 items-center gap-3">
                <span className="font-mono text-xs font-semibold text-brand-700">OS {numeroDocumento(o.numero)}</span>
                <span className="text-slate-500">{format(parseISO(o.data_entrada), 'dd/MM/yyyy')}</span>
                {o.veiculo && (
                  <span className="rounded-md border border-slate-200 bg-slate-50 px-1.5 font-mono text-xs text-slate-600">
                    {formatarPlaca(o.veiculo.placa)}
                  </span>
                )}
                {o.km_entrada !== null && <span className="text-xs text-slate-400">{o.km_entrada.toLocaleString('pt-BR')} km</span>}
              </span>
              <span className="flex items-center gap-3">
                <span className="font-semibold text-slate-700">{formatarMoeda(o.total)}</span>
                <StatusOSBadge status={o.status} />
              </span>
            </Link>
          </li>
        ))}
      </ul>
    </div>
  )
}
