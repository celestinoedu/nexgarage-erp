import * as React from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { format, parseISO } from 'date-fns'
import {
  DndContext,
  DragOverlay,
  PointerSensor,
  TouchSensor,
  useDraggable,
  useDroppable,
  useSensor,
  useSensors,
  type DragEndEvent,
} from '@dnd-kit/core'
import { AlertCircle, ClipboardList, Clock, Columns3, List, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { CabecalhoPagina, CampoBusca, Carregando, CLASSE_LINHA, ErroCarregar, EstadoVazio, TabelaCard } from '@/components/shared/Pagina'
import { usePermissoes } from '@/hooks/usePermissoes'
import { useConfiguracoes } from '@/hooks/useConfiguracoes'
import { correspondeBusca, formatarMoeda } from '@/lib/formatos'
import { cn } from '@/lib/utils'
import {
  STATUS_OS_ENCERRADOS,
  STATUS_OS_LABEL,
  STATUS_OS_QUADRO,
  descricaoVeiculo,
  formatarPlaca,
  numeroDocumento,
  type OrdemServicoComRelacoes,
  type StatusOS,
} from '@/types/domain'
import { useMutacoesOS, useOrdensServico } from '@/features/atendimento/hooks'
import { StatusOSBadge } from '@/features/atendimento/components/Blocos'
import { NovoAtendimentoDialog } from '@/features/atendimento/components/NovoAtendimentoDialog'
import { AcoesOS, MarcadoresOS } from './AcoesOS'

type Visao = 'quadro' | 'lista'
type FiltroLista = 'andamento' | 'entregue' | 'cancelada' | 'todas'

const CHAVE_VISAO = 'nexgarage.os.visao'

function atrasada(o: OrdemServicoComRelacoes) {
  return Boolean(o.previsao_entrega) && !['pronta', ...STATUS_OS_ENCERRADOS].includes(o.status) && parseISO(o.previsao_entrega!).getTime() < Date.now()
}

export function OrdensServicoPage() {
  const navigate = useNavigate()
  const { data: ordens, isLoading, isError, refetch } = useOrdensServico()
  const { data: config } = useConfiguracoes()
  const { podeCadastrar } = usePermissoes()
  const [busca, setBusca] = React.useState('')
  const [novoAberto, setNovoAberto] = React.useState(false)
  const [filtro, setFiltro] = React.useState<FiltroLista>('andamento')
  const [visao, setVisao] = React.useState<Visao>(() => {
    const salva = localStorage.getItem(CHAVE_VISAO)
    if (salva === 'quadro' || salva === 'lista') return salva
    return 'lista'
  })

  function trocarVisao(v: Visao) {
    setVisao(v)
    localStorage.setItem(CHAVE_VISAO, v)
  }

  const filtradas = React.useMemo(
    () =>
      (ordens ?? []).filter((o) =>
        correspondeBusca(busca, [o.numero, numeroDocumento(o.numero), o.cliente?.nome, o.veiculo?.placa, o.veiculo?.modelo]),
      ),
    [ordens, busca],
  )

  const emAndamento = (ordens ?? []).filter((o) => !STATUS_OS_ENCERRADOS.includes(o.status))
  const prontas = emAndamento.filter((o) => o.status === 'pronta').length
  const exigeOrcamento = Boolean(config?.exige_orcamento_aprovado)

  return (
    <div className="flex flex-col gap-4">
      <CabecalhoPagina
        titulo="Ordens de Serviço"
        descricao={`${emAndamento.length} na oficina${prontas ? ` · ${prontas} pronta(s) para retirada` : ''}`}
        acoes={
          <>
            <div className="flex rounded-xl border border-slate-200 bg-white p-0.5">
              <BotaoVisao ativo={visao === 'quadro'} onClick={() => trocarVisao('quadro')} icone={Columns3} rotulo="Quadro" />
              <BotaoVisao ativo={visao === 'lista'} onClick={() => trocarVisao('lista')} icone={List} rotulo="Lista" />
            </div>
            {podeCadastrar && (
              <Button
                onClick={() =>
                  exigeOrcamento
                    ? toast.info('Esta oficina abre OS a partir de um orçamento aprovado (Preferências).', {
                        action: { label: 'Ir para orçamentos', onClick: () => navigate('/orcamentos') },
                      })
                    : setNovoAberto(true)
                }
              >
                <Plus size={18} />
                Nova OS
              </Button>
            )}
          </>
        }
      />

      <CampoBusca valor={busca} onChange={setBusca} placeholder="Número, cliente ou placa…" />

      {isLoading ? (
        <Carregando />
      ) : isError ? (
        <ErroCarregar onTentar={() => void refetch()} />
      ) : (ordens ?? []).length === 0 ? (
        <EstadoVazio
          icone={ClipboardList}
          titulo="Nenhuma OS ainda"
          descricao="Aprove um orçamento ou abra uma OS direto, no check-in do veículo."
          acao={
            podeCadastrar && (
              <Button onClick={() => navigate('/orcamentos')} variant="secondary">
                Ir para orçamentos
              </Button>
            )
          }
        />
      ) : visao === 'quadro' ? (
        <Quadro ordens={filtradas.filter((o) => !STATUS_OS_ENCERRADOS.includes(o.status))} />
      ) : (
        <Lista ordens={filtradas} filtro={filtro} setFiltro={setFiltro} />
      )}

      <NovoAtendimentoDialog tipo="os" open={novoAberto} onOpenChange={setNovoAberto} />
    </div>
  )
}

function BotaoVisao({ ativo, onClick, icone: Icone, rotulo }: { ativo: boolean; onClick: () => void; icone: typeof List; rotulo: string }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={ativo}
      className={cn(
        'flex h-9 items-center gap-1.5 rounded-lg px-3 text-sm font-medium transition-colors',
        ativo ? 'bg-brand-600 text-white' : 'text-slate-600 hover:bg-slate-50',
      )}
    >
      <Icone size={16} />
      {rotulo}
    </button>
  )
}

function Quadro({ ordens }: { ordens: OrdemServicoComRelacoes[] }) {
  const { mudarStatus } = useMutacoesOS()
  const [arrastando, setArrastando] = React.useState<string | null>(null)
  const sensores = useSensors(
    useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
    useSensor(TouchSensor, { activationConstraint: { delay: 250, tolerance: 6 } }),
  )

  const porColuna = React.useMemo(() => {
    const mapa = new Map<StatusOS, OrdemServicoComRelacoes[]>(STATUS_OS_QUADRO.map((s) => [s, []]))
    for (const o of ordens) mapa.get(o.status)?.push(o)
    return mapa
  }, [ordens])

  function aoSoltar(evento: DragEndEvent) {
    setArrastando(null)
    const destino = evento.over?.id as StatusOS | undefined
    const ordem = ordens.find((o) => o.id === evento.active.id)
    if (!destino || !ordem || ordem.status === destino) return
    mudarStatus.mutate(
      { id: ordem.id, status: destino },
      {
        onSuccess: () => toast.success(`OS ${numeroDocumento(ordem.numero)}: ${STATUS_OS_LABEL[destino]}`),
        onError: (erro) => toast.error(erro.message),
      },
    )
  }

  const ativa = arrastando ? ordens.find((o) => o.id === arrastando) : null

  return (
    <DndContext sensors={sensores} onDragStart={(e) => setArrastando(String(e.active.id))} onDragEnd={aoSoltar} onDragCancel={() => setArrastando(null)}>
      <div className="-mx-4 overflow-x-auto px-4 pb-2 md:mx-0 md:px-0">
        <div className="grid min-w-[1100px] grid-cols-6 gap-3">
          {STATUS_OS_QUADRO.map((status) => (
            <Coluna key={status} status={status} ordens={porColuna.get(status) ?? []} />
          ))}
        </div>
      </div>
      <DragOverlay>{ativa && <CartaoOS ordem={ativa} sobreposto />}</DragOverlay>
    </DndContext>
  )
}

function Coluna({ status, ordens }: { status: StatusOS; ordens: OrdemServicoComRelacoes[] }) {
  const { setNodeRef, isOver } = useDroppable({ id: status })
  return (
    <div
      ref={setNodeRef}
      className={cn(
        'flex min-h-60 flex-col gap-2 rounded-2xl border border-slate-200 bg-slate-50/70 p-2.5 transition-colors',
        isOver && 'border-brand-300 bg-brand-50',
      )}
    >
      <div className="flex items-center justify-between px-1 pt-0.5">
        <h3 className="text-xs font-semibold text-slate-600">{STATUS_OS_LABEL[status]}</h3>
        <span className="rounded-full bg-white px-2 text-xs font-medium text-slate-400">{ordens.length}</span>
      </div>
      {ordens.map((o) => (
        <CartaoArrastavel key={o.id} ordem={o} />
      ))}
    </div>
  )
}

function CartaoArrastavel({ ordem }: { ordem: OrdemServicoComRelacoes }) {
  const { attributes, listeners, setNodeRef, isDragging } = useDraggable({ id: ordem.id })
  return (
    <div ref={setNodeRef} {...attributes} {...listeners} className={cn('touch-manipulation', isDragging && 'opacity-30')}>
      <CartaoOS ordem={ordem} />
    </div>
  )
}

function CartaoOS({ ordem, sobreposto }: { ordem: OrdemServicoComRelacoes; sobreposto?: boolean }) {
  const navigate = useNavigate()
  const atraso = atrasada(ordem)
  return (
    <button
      type="button"
      onClick={() => navigate(`/ordens-servico/${ordem.id}`)}
      className={cn(
        'flex w-full flex-col gap-1.5 rounded-xl border border-slate-200 bg-white p-3 text-left shadow-[0_1px_2px_rgba(20,27,36,0.05)] transition-colors hover:border-brand-300',
        sobreposto && 'rotate-2 shadow-lg',
      )}
    >
      <div className="flex items-center justify-between gap-2">
        <span className="font-mono text-xs font-semibold text-brand-700">OS {numeroDocumento(ordem.numero)}</span>
        {ordem.veiculo?.placa && (
          <span className="rounded-md border border-slate-200 bg-slate-50 px-1.5 font-mono text-[11px] text-slate-600">
            {formatarPlaca(ordem.veiculo.placa)}
          </span>
        )}
      </div>
      <span className="truncate text-sm font-semibold text-slate-800">{ordem.cliente?.nome ?? '—'}</span>
      {ordem.veiculo && <span className="truncate text-xs text-slate-500">{descricaoVeiculo(ordem.veiculo)}</span>}
      <div className="flex flex-wrap items-center justify-between gap-1 pt-0.5">
        <span className="text-xs font-semibold text-slate-700">{formatarMoeda(ordem.total)}</span>
        {ordem.previsao_entrega && (
          <span className={cn('flex items-center gap-1 text-[11px]', atraso ? 'font-semibold text-danger-500' : 'text-slate-400')}>
            <Clock size={11} />
            {format(parseISO(ordem.previsao_entrega), 'dd/MM HH:mm')}
          </span>
        )}
      </div>
      {ordem.total_pendente > 0 && (
        <span className="flex items-center gap-1 rounded-md bg-warning-100 px-1.5 py-0.5 text-[11px] font-medium text-warning-700">
          <AlertCircle size={11} />
          Item aguardando cliente
        </span>
      )}
    </button>
  )
}

const FILTROS_LISTA: { valor: FiltroLista; rotulo: string }[] = [
  { valor: 'andamento', rotulo: 'Na oficina' },
  { valor: 'entregue', rotulo: 'Entregues' },
  { valor: 'cancelada', rotulo: 'Canceladas' },
  { valor: 'todas', rotulo: 'Todas' },
]

function Lista({
  ordens,
  filtro,
  setFiltro,
}: {
  ordens: OrdemServicoComRelacoes[]
  filtro: FiltroLista
  setFiltro: (f: FiltroLista) => void
}) {
  const lista = ordens.filter((o) =>
    filtro === 'todas' ? true : filtro === 'andamento' ? !STATUS_OS_ENCERRADOS.includes(o.status) : o.status === filtro,
  )

  return (
    <div className="flex flex-col gap-3">
      <div className="flex flex-wrap gap-1.5">
        {FILTROS_LISTA.map((f) => (
          <button
            key={f.valor}
            type="button"
            onClick={() => setFiltro(f.valor)}
            aria-pressed={filtro === f.valor}
            className={cn(
              'rounded-full border px-3 py-1.5 text-xs font-medium transition-colors',
              filtro === f.valor ? 'border-brand-600 bg-brand-600 text-white' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50',
            )}
          >
            {f.rotulo}
          </button>
        ))}
      </div>

      {lista.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-slate-200 p-8 text-center text-sm text-slate-400">Nenhuma OS neste filtro.</p>
      ) : (
        <>
          <div className="hidden md:block">
            <TabelaCard
              colunas={[
                { titulo: 'Nº' },
                { titulo: 'Cliente' },
                { titulo: 'Veículo' },
                { titulo: 'Entrada' },
                { titulo: 'Previsão' },
                { titulo: 'Total', className: 'text-right' },
                { titulo: 'Situação' },
                { titulo: 'Ações', className: 'text-right' },
              ]}
            >
              {lista.map((o) => (
                <tr key={o.id} className={cn('relative', CLASSE_LINHA)}>
                  <td className="px-4 py-3 font-mono">
                    <Link to={`/ordens-servico/${o.id}`} className="whitespace-nowrap font-semibold text-brand-700 hover:underline after:absolute after:inset-0 after:content-['']">
                      OS {numeroDocumento(o.numero)}
                    </Link>
                  </td>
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
                  <td className="px-4 py-3 text-slate-500">{format(parseISO(o.data_entrada), 'dd/MM/yyyy')}</td>
                  <td className={cn('px-4 py-3', atrasada(o) ? 'font-medium text-danger-500' : 'text-slate-500')}>
                    {o.previsao_entrega ? format(parseISO(o.previsao_entrega), 'dd/MM HH:mm') : '—'}
                  </td>
                  <td className="px-4 py-3 text-right font-semibold text-slate-800">{formatarMoeda(o.total)}</td>
                  <td className="px-4 py-3">
                    <StatusOSBadge status={o.status} />
                  </td>
                  <td className="px-2">
                    <div className="flex items-center justify-end gap-1">
                      <MarcadoresOS ordem={o} compacto />
                      <div className="relative z-10"><AcoesOS ordem={o} naLista /></div>
                    </div>
                  </td>
                </tr>
              ))}
            </TabelaCard>
          </div>
          <ul className="flex flex-col gap-2 md:hidden">
            {lista.map((o) => (
              <li key={o.id} className="relative flex items-start gap-1 rounded-2xl border border-slate-200 bg-white px-3 py-2">
                <Link to={`/ordens-servico/${o.id}`} className="flex min-w-0 flex-1 flex-col gap-1 p-1 text-left after:absolute after:inset-0 after:content-['']">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono text-xs font-semibold text-brand-700">OS {numeroDocumento(o.numero)}</span>
                    <StatusOSBadge status={o.status} />
                  </div>
                  <span className="font-semibold text-slate-800">{o.cliente?.nome ?? '—'}</span>
                  <span className="text-xs text-slate-500">
                    {o.veiculo ? `${formatarPlaca(o.veiculo.placa)} · ${descricaoVeiculo(o.veiculo)}` : 'Sem veículo'}
                  </span>
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold text-brand-700">{formatarMoeda(o.total)}</span>
                    {o.total_pendente > 0 && <span className="text-xs font-medium text-warning-700">Item aguardando cliente</span>}
                  </div>
                </Link>
                <div className="flex shrink-0 items-center gap-1">
                  <MarcadoresOS ordem={o} compacto />
                  <div className="relative z-10"><AcoesOS ordem={o} naLista /></div>
                </div>
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  )
}
