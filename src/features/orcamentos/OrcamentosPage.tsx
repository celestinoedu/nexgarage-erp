import * as React from 'react'
import { useNavigate } from 'react-router-dom'
import { format, parseISO } from 'date-fns'
import { FileText, Plus } from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  CabecalhoPagina,
  CampoBusca,
  Carregando,
  CLASSE_LINHA,
  ErroCarregar,
  EstadoVazio,
  TabelaCard,
} from '@/components/shared/Pagina'
import { usePermissoes } from '@/hooks/usePermissoes'
import { correspondeBusca, formatarMoeda } from '@/lib/formatos'
import { cn } from '@/lib/utils'
import { descricaoVeiculo, formatarPlaca, numeroDocumento, orcamentoVencido, type OrcamentoComRelacoes } from '@/types/domain'
import { useOrcamentos } from '@/features/atendimento/hooks'
import { StatusOrcamentoBadge } from '@/features/atendimento/components/Blocos'
import { NovoAtendimentoDialog } from '@/features/atendimento/components/NovoAtendimentoDialog'

type Filtro = 'abertos' | 'aprovados' | 'recusados' | 'todos'

const FILTROS: { valor: Filtro; rotulo: string }[] = [
  { valor: 'abertos', rotulo: 'Em aberto' },
  { valor: 'aprovados', rotulo: 'Aprovados' },
  { valor: 'recusados', rotulo: 'Recusados e cancelados' },
  { valor: 'todos', rotulo: 'Todos' },
]

function passaFiltro(o: OrcamentoComRelacoes, filtro: Filtro) {
  if (filtro === 'abertos') return o.status === 'aberto'
  if (filtro === 'aprovados') return o.status === 'aprovado' || o.status === 'parcial'
  if (filtro === 'recusados') return o.status === 'recusado' || o.status === 'cancelado'
  return true
}

export function OrcamentosPage() {
  const navigate = useNavigate()
  const { data: orcamentos, isLoading, isError, refetch } = useOrcamentos()
  const { podeCadastrar } = usePermissoes()
  const [busca, setBusca] = React.useState('')
  const [filtro, setFiltro] = React.useState<Filtro>('abertos')
  const [novoAberto, setNovoAberto] = React.useState(false)

  const lista = React.useMemo(
    () =>
      (orcamentos ?? []).filter(
        (o) =>
          passaFiltro(o, filtro) &&
          correspondeBusca(busca, [o.numero, numeroDocumento(o.numero), o.cliente?.nome, o.veiculo?.placa, o.veiculo?.modelo]),
      ),
    [orcamentos, filtro, busca],
  )

  const abertos = (orcamentos ?? []).filter((o) => o.status === 'aberto')
  const valorAberto = abertos.reduce((soma, o) => soma + o.total, 0)
  const vencidos = abertos.filter((o) => orcamentoVencido(o)).length

  return (
    <div className="flex flex-col gap-4">
      <CabecalhoPagina
        titulo="Orçamentos"
        descricao={
          abertos.length
            ? `${abertos.length} em aberto somando ${formatarMoeda(valorAberto)}${vencidos ? ` · ${vencidos} vencido(s)` : ''}`
            : 'Monte, envie e aprove orçamentos. Aprovado, vira OS com um clique.'
        }
        acoes={
          podeCadastrar && (
            <Button onClick={() => setNovoAberto(true)}>
              <Plus size={18} />
              Novo orçamento
            </Button>
          )
        }
      />

      <div className="flex flex-col gap-3 sm:flex-row sm:items-center">
        <CampoBusca valor={busca} onChange={setBusca} placeholder="Número, cliente ou placa…" />
        <div className="flex flex-wrap gap-1.5">
          {FILTROS.map((f) => (
            <button
              key={f.valor}
              type="button"
              onClick={() => setFiltro(f.valor)}
              className={cn(
                'rounded-full border px-3 py-1.5 text-xs font-medium transition-colors',
                filtro === f.valor ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50',
              )}
            >
              {f.rotulo}
            </button>
          ))}
        </div>
      </div>

      {isLoading ? (
        <Carregando />
      ) : isError ? (
        <ErroCarregar onTentar={() => void refetch()} />
      ) : lista.length === 0 ? (
        <EstadoVazio
          icone={FileText}
          titulo={busca ? 'Nenhum orçamento encontrado' : 'Nenhum orçamento aqui'}
          descricao={busca ? 'Confira o número, o nome ou a placa.' : 'Crie um orçamento a partir do cliente e do veículo.'}
          acao={
            podeCadastrar && !busca ? (
              <Button onClick={() => setNovoAberto(true)}>
                <Plus size={18} />
                Novo orçamento
              </Button>
            ) : undefined
          }
        />
      ) : (
        <>
          <div className="hidden md:block">
            <TabelaCard
              colunas={[
                { titulo: 'Nº' },
                { titulo: 'Cliente' },
                { titulo: 'Veículo' },
                { titulo: 'Criado em' },
                { titulo: 'Validade' },
                { titulo: 'Total', className: 'text-right' },
                { titulo: 'Situação' },
              ]}
            >
              {lista.map((o) => (
                <tr key={o.id} className={cn(CLASSE_LINHA, 'cursor-pointer')} onClick={() => navigate(`/orcamentos/${o.id}`)}>
                  <td className="px-4 py-3 font-mono text-slate-600">{numeroDocumento(o.numero)}</td>
                  <td className="px-4 py-3 font-medium text-slate-800">{o.cliente?.nome ?? '—'}</td>
                  <td className="px-4 py-3 text-slate-600">
                    {o.veiculo ? (
                      <>
                        <span className="font-mono">{formatarPlaca(o.veiculo.placa)}</span>
                        <span className="text-slate-400"> · {descricaoVeiculo(o.veiculo)}</span>
                      </>
                    ) : (
                      '—'
                    )}
                  </td>
                  <td className="px-4 py-3 text-slate-500">{format(parseISO(o.created_at), 'dd/MM/yyyy')}</td>
                  <td className="px-4 py-3 text-slate-500">{o.validade ? format(parseISO(o.validade), 'dd/MM/yyyy') : '—'}</td>
                  <td className="px-4 py-3 text-right font-semibold text-slate-800">{formatarMoeda(o.total)}</td>
                  <td className="px-4 py-3">
                    <StatusOrcamentoBadge orcamento={o} />
                  </td>
                </tr>
              ))}
            </TabelaCard>
          </div>
          <ul className="flex flex-col gap-2 md:hidden">
            {lista.map((o) => (
              <li key={o.id}>
                <button
                  type="button"
                  onClick={() => navigate(`/orcamentos/${o.id}`)}
                  className="flex w-full flex-col gap-1 rounded-2xl border border-slate-200 bg-white p-4 text-left"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs text-slate-500">Nº {numeroDocumento(o.numero)}</span>
                    <StatusOrcamentoBadge orcamento={o} />
                  </div>
                  <span className="font-semibold text-slate-800">{o.cliente?.nome ?? '—'}</span>
                  <span className="text-xs text-slate-500">
                    {o.veiculo ? `${formatarPlaca(o.veiculo.placa)} · ${descricaoVeiculo(o.veiculo)}` : 'Sem veículo'}
                  </span>
                  <span className="text-sm font-semibold text-brand-700">{formatarMoeda(o.total)}</span>
                </button>
              </li>
            ))}
          </ul>
        </>
      )}

      <NovoAtendimentoDialog tipo="orcamento" open={novoAberto} onOpenChange={setNovoAberto} />
    </div>
  )
}
