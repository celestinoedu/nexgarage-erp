import * as React from 'react'
import { Link } from 'react-router-dom'
import { Car, MessageCircle, Phone, UserRound } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { FotoModeloVeiculo } from '@/features/veiculos/components/FotoModeloVeiculo'
import { formatarMoeda, formatarTelefone, lerNumero, linkWhatsapp, numeroParaCampo } from '@/lib/formatos'
import { cn } from '@/lib/utils'
import {
  STATUS_ORCAMENTO_LABEL,
  STATUS_OS_LABEL,
  descricaoVeiculo,
  formatarPlaca,
  orcamentoVencido,
  type ComRelacoes,
  type Orcamento,
  type StatusOS,
} from '@/types/domain'

type VarianteBadge = 'neutral' | 'brand' | 'success' | 'warning' | 'danger' | 'info'

const VARIANTE_OS: Record<StatusOS, VarianteBadge> = {
  aberta: 'neutral',
  em_diagnostico: 'info',
  aguardando_aprovacao: 'warning',
  aguardando_peca: 'warning',
  em_execucao: 'brand',
  pronta: 'success',
  entregue: 'success',
  cancelada: 'danger',
}

export function StatusOSBadge({ status }: { status: StatusOS }) {
  return <Badge variant={VARIANTE_OS[status]}>{STATUS_OS_LABEL[status]}</Badge>
}

export function StatusOrcamentoBadge({ orcamento }: { orcamento: Pick<Orcamento, 'status' | 'validade'> }) {
  if (orcamentoVencido(orcamento)) return <Badge variant="danger">Vencido</Badge>
  const variante: Record<Orcamento['status'], VarianteBadge> = {
    aberto: 'info',
    aprovado: 'success',
    parcial: 'success',
    recusado: 'neutral',
    cancelado: 'neutral',
  }
  return <Badge variant={variante[orcamento.status]}>{STATUS_ORCAMENTO_LABEL[orcamento.status]}</Badge>
}

/** Cliente e veículo do documento, com atalhos de contato. */
export function CartaoClienteVeiculo({ doc, km, comFoto = false }: { doc: ComRelacoes; km: number | null; comFoto?: boolean }) {
  const contato = doc.cliente?.whatsapp || doc.cliente?.telefone
  const whatsapp = linkWhatsapp(doc.cliente?.whatsapp || doc.cliente?.telefone)
  return (
    <Card>
      <CardContent className="grid grid-cols-1 gap-4 py-4 sm:grid-cols-2">
        <div className="flex items-start gap-3">
          <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
            <UserRound size={18} />
          </div>
          <div className="min-w-0">
            <p className="text-xs text-slate-400">Cliente</p>
            {doc.cliente ? (
              <Link to={`/clientes/${doc.cliente.id}`} className="block truncate font-semibold text-slate-800 hover:text-brand-700">
                {doc.cliente.nome}
              </Link>
            ) : (
              <p className="font-semibold text-slate-800">—</p>
            )}
            {contato && (
              <div className="mt-1 flex items-center gap-3 text-xs text-slate-500">
                <span className="flex items-center gap-1">
                  <Phone size={12} />
                  {formatarTelefone(contato)}
                </span>
                {whatsapp && (
                  <a href={whatsapp} target="_blank" rel="noreferrer" className="flex items-center gap-1 font-medium text-success-700 hover:underline">
                    <MessageCircle size={12} />
                    WhatsApp
                  </a>
                )}
              </div>
            )}
          </div>
        </div>
        <div className="flex items-start gap-3">
          {comFoto && doc.veiculo ? (
            <FotoModeloVeiculo marca={doc.veiculo.marca} modelo={doc.veiculo.modelo} miniatura />
          ) : (
            <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-accent-50 text-accent-600">
              <Car size={18} />
            </div>
          )}
          <div className="min-w-0">
            <p className="text-xs text-slate-400">Veículo</p>
            {doc.veiculo ? (
              <>
                <p className="truncate font-semibold text-slate-800">{descricaoVeiculo(doc.veiculo)}</p>
                <p className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                  <span className="rounded-md border border-slate-200 bg-slate-50 px-1.5 font-mono text-slate-700">
                    {formatarPlaca(doc.veiculo.placa)}
                  </span>
                  {doc.veiculo.cor && <span>{doc.veiculo.cor}</span>}
                  {km !== null && <span>{km.toLocaleString('pt-BR')} km</span>}
                </p>
              </>
            ) : (
              <p className="font-semibold text-slate-800">Sem veículo</p>
            )}
          </div>
        </div>
      </CardContent>
    </Card>
  )
}

interface ResumoValoresProps {
  totalServicos: number
  totalProdutos: number
  desconto: number
  total: number
  pendente?: number
  editavel: boolean
  onDesconto: (valor: number) => Promise<void>
}

export function ResumoValores({ totalServicos, totalProdutos, desconto, total, pendente = 0, editavel, onDesconto }: ResumoValoresProps) {
  const [texto, setTexto] = React.useState(numeroParaCampo(desconto))
  React.useEffect(() => setTexto(numeroParaCampo(desconto)), [desconto])

  async function aoSair() {
    const n = lerNumero(texto) ?? 0
    if (n < 0) return setTexto(numeroParaCampo(desconto))
    if (n === desconto) return
    if (n > totalServicos + totalProdutos) {
      toast.error('O desconto não pode ser maior que o valor dos itens.')
      return setTexto(numeroParaCampo(desconto))
    }
    try {
      await onDesconto(n)
    } catch (erro) {
      toast.error(erro instanceof Error ? erro.message : 'Não foi possível salvar o desconto.')
      setTexto(numeroParaCampo(desconto))
    }
  }

  return (
    <Card>
      <CardContent className="flex flex-col gap-2 py-4 text-sm">
        <Linha rotulo="Serviços" valor={formatarMoeda(totalServicos)} />
        <Linha rotulo="Peças e produtos" valor={formatarMoeda(totalProdutos)} />
        <div className="flex items-center justify-between gap-3">
          <span className="text-slate-500">Desconto geral</span>
          {editavel ? (
            <Input
              aria-label="Desconto geral"
              inputMode="decimal"
              value={texto}
              onChange={(e) => setTexto(e.target.value)}
              onBlur={() => void aoSair()}
              className="h-8 w-28 px-2 text-right"
            />
          ) : (
            <span className="text-slate-700">{formatarMoeda(desconto)}</span>
          )}
        </div>
        <div className="mt-1 flex items-center justify-between border-t border-slate-100 pt-3">
          <span className="font-semibold text-slate-800">Total</span>
          <span className="text-xl font-bold text-brand-700">{formatarMoeda(total)}</span>
        </div>
        {pendente > 0 && (
          <p className={cn('rounded-xl bg-warning-100 px-3 py-2 text-xs text-warning-700')}>
            + {formatarMoeda(pendente)} em itens aguardando aprovação do cliente
          </p>
        )}
      </CardContent>
    </Card>
  )
}

function Linha({ rotulo, valor }: { rotulo: string; valor: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <span className="text-slate-500">{rotulo}</span>
      <span className="text-slate-700">{valor}</span>
    </div>
  )
}
