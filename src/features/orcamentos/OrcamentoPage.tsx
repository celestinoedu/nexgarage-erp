import * as React from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { format, parseISO } from 'date-fns'
import { ArrowLeft, CheckCircle2, ClipboardList, Download, Loader2, MessageCircle, RotateCcw, Trash2, XCircle } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Carregando, EstadoVazio } from '@/components/shared/Pagina'
import { ConfirmarExclusaoDialog } from '@/components/shared/ConfirmarExclusaoDialog'
import { useEmpresaConfig } from '@/hooks/useEmpresaConfig'
import { useConfiguracoes } from '@/hooks/useConfiguracoes'
import { usePermissoes } from '@/hooks/usePermissoes'
import { formatarMoeda, linkWhatsapp } from '@/lib/formatos'
import { cn } from '@/lib/utils'
import { descricaoVeiculo, formatarPlaca, numeroDocumento, type Item, type OrcamentoComRelacoes } from '@/types/domain'
import { useItens, useMutacoesOrcamento, useOrcamento, useOsDoOrcamento } from '@/features/atendimento/hooks'
import { ItensEditor } from '@/features/atendimento/components/ItensEditor'
import { CartaoClienteVeiculo, ResumoValores, StatusOrcamentoBadge } from '@/features/atendimento/components/Blocos'
import { EntradaAutoSalva, TextoAutoSalvo } from '@/features/atendimento/components/CamposAutoSalvos'

export function OrcamentoPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { data: orc, isLoading } = useOrcamento(id)
  const { data: itens = [] } = useItens({ orcamentoId: id })
  const { data: empresa } = useEmpresaConfig()
  const { data: config } = useConfiguracoes()
  const { podeCadastrar, podeExcluir } = usePermissoes()
  const { atualizar, excluir } = useMutacoesOrcamento()
  const aprovado = orc?.status === 'aprovado' || orc?.status === 'parcial'
  const { data: os } = useOsDoOrcamento(id, aprovado)
  const [aprovarAberto, setAprovarAberto] = React.useState(false)
  const [excluirAberto, setExcluirAberto] = React.useState(false)
  const [gerandoPdf, setGerandoPdf] = React.useState(false)

  if (isLoading) return <Carregando />
  if (!orc) {
    return (
      <EstadoVazio
        icone={ClipboardList}
        titulo="Orçamento não encontrado"
        descricao="Ele pode ter sido excluído."
        acao={<Button onClick={() => navigate('/orcamentos')}>Ver orçamentos</Button>}
      />
    )
  }

  const editavel = podeCadastrar && orc.status === 'aberto'
  const salvar = (patch: Parameters<typeof atualizar.mutateAsync>[0]['patch']) => atualizar.mutateAsync({ id: orc.id, patch })

  async function mudarStatus(status: 'recusado' | 'cancelado' | 'aberto', mensagem: string) {
    try {
      await salvar({ status })
      toast.success(mensagem)
    } catch (erro) {
      toast.error(erro instanceof Error ? erro.message : 'Não foi possível alterar.')
    }
  }

  async function baixarPdf() {
    setGerandoPdf(true)
    try {
      const { baixarPdfDocumento } = await import('@/features/atendimento/pdf/DocumentoPdf')
      await baixarPdfDocumento({ tipo: 'orcamento', doc: orc!, itens, empresa, config })
    } catch {
      toast.error('Não foi possível gerar o PDF agora.')
    } finally {
      setGerandoPdf(false)
    }
  }

  const whatsapp = linkWhatsapp(orc.cliente?.whatsapp || orc.cliente?.telefone, mensagemWhatsapp(orc, empresa?.nome_fantasia))

  return (
    <div className="flex flex-col gap-4">
      <Link to="/orcamentos" className="flex w-fit items-center gap-1.5 text-sm text-slate-500 hover:text-slate-700">
        <ArrowLeft size={15} />
        Orçamentos
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-semibold text-slate-900">Orçamento Nº {numeroDocumento(orc.numero)}</h1>
            <StatusOrcamentoBadge orcamento={orc} />
          </div>
          <p className="text-sm text-slate-500">
            Criado em {format(parseISO(orc.created_at), 'dd/MM/yyyy')}
            {orc.decidido_em && ` · decidido em ${format(parseISO(orc.decidido_em), 'dd/MM/yyyy')}`}
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" onClick={() => void baixarPdf()} disabled={gerandoPdf}>
            {gerandoPdf ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
            PDF
          </Button>
          {whatsapp && (
            <Button
              variant="secondary"
              onClick={() => {
                window.open(whatsapp, '_blank', 'noopener')
                if (editavel && !orc.enviado_em) void salvar({ enviado_em: new Date().toISOString() })
              }}
            >
              <MessageCircle size={16} />
              WhatsApp
            </Button>
          )}
          {editavel && (
            <>
              <Button variant="secondary" onClick={() => void mudarStatus('recusado', 'Orçamento marcado como recusado.')}>
                <XCircle size={16} />
                Recusar
              </Button>
              <Button variant="accent" onClick={() => setAprovarAberto(true)} disabled={itens.length === 0}>
                <CheckCircle2 size={16} />
                Aprovar e abrir OS
              </Button>
            </>
          )}
          {podeCadastrar && (orc.status === 'recusado' || orc.status === 'cancelado') && (
            <Button variant="secondary" onClick={() => void mudarStatus('aberto', 'Orçamento reaberto.')}>
              <RotateCcw size={16} />
              Reabrir
            </Button>
          )}
          {podeExcluir && !aprovado && (
            <Button variant="ghost" size="icon" onClick={() => setExcluirAberto(true)} aria-label="Excluir orçamento" title="Excluir orçamento">
              <Trash2 size={16} />
            </Button>
          )}
        </div>
      </div>

      {aprovado && os && (
        <Link
          to={`/ordens-servico/${os.id}`}
          className="flex items-center justify-between gap-3 rounded-2xl border border-success-500/30 bg-success-100/60 px-4 py-3 text-sm text-success-700 hover:bg-success-100"
        >
          <span className="flex items-center gap-2 font-medium">
            <CheckCircle2 size={18} />
            {orc.status === 'parcial' ? 'Aprovado em parte' : 'Aprovado'}: virou a OS Nº {numeroDocumento(os.numero)}
          </span>
          <span className="font-semibold">Abrir OS →</span>
        </Link>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-4">
          <CartaoClienteVeiculo doc={orc} km={orc.km} />
          <Card>
            <CardContent className="py-4">
              <ItensEditor modo="orcamento" donoId={orc.id} itens={itens} editavel={editavel} mostrarSituacao={orc.status !== 'aberto'} />
            </CardContent>
          </Card>
        </div>

        <div className="flex flex-col gap-4">
          <ResumoValores
            totalServicos={orc.total_servicos}
            totalProdutos={orc.total_produtos}
            desconto={orc.desconto}
            total={orc.total}
            editavel={editavel}
            onDesconto={(desconto) => salvar({ desconto })}
          />
          <Card>
            <CardContent className="flex flex-col gap-4 py-4">
              <div className="grid grid-cols-2 gap-3">
                <EntradaAutoSalva
                  id="orc_validade"
                  rotulo="Válido até"
                  tipo="date"
                  valor={orc.validade}
                  editavel={editavel}
                  onSalvar={(v) => salvar({ validade: v })}
                />
                <EntradaAutoSalva
                  id="orc_km"
                  rotulo="Km"
                  inputMode="numeric"
                  valor={orc.km !== null ? String(orc.km) : null}
                  editavel={editavel}
                  onSalvar={(v) => salvar({ km: v ? Number(v.replace(/\D/g, '')) : null })}
                />
              </div>
              <TextoAutoSalvo
                id="orc_relato"
                rotulo="Relato do cliente"
                valor={orc.relato_cliente}
                editavel={editavel}
                onSalvar={(v) => salvar({ relato_cliente: v })}
              />
              <TextoAutoSalvo
                id="orc_obs"
                rotulo="Observações (saem no PDF)"
                valor={orc.observacoes}
                editavel={editavel}
                onSalvar={(v) => salvar({ observacoes: v })}
              />
              {orc.enviado_em && (
                <p className="text-xs text-slate-400">Enviado ao cliente em {format(parseISO(orc.enviado_em), "dd/MM/yyyy 'às' HH:mm")}</p>
              )}
            </CardContent>
          </Card>
        </div>
      </div>

      <AprovarDialog
        open={aprovarAberto}
        onOpenChange={setAprovarAberto}
        orcamentoId={orc.id}
        itens={itens}
        descontoGeral={orc.desconto}
        onAprovado={(osId) => navigate(`/ordens-servico/${osId}`)}
      />
      <ConfirmarExclusaoDialog
        open={excluirAberto}
        onOpenChange={setExcluirAberto}
        titulo="Excluir orçamento"
        alvo={`Orçamento Nº ${numeroDocumento(orc.numero)}`}
        aviso="O orçamento e os itens serão apagados. O número não será reutilizado."
        onConfirmar={async () => {
          await excluir.mutateAsync(orc.id)
          navigate('/orcamentos')
        }}
        mensagemSucesso="Orçamento excluído."
      />
    </div>
  )
}

function mensagemWhatsapp(orc: OrcamentoComRelacoes, oficina: string | undefined) {
  const nome = orc.cliente?.nome.split(' ')[0] ?? ''
  const veiculo = orc.veiculo ? ` do ${descricaoVeiculo(orc.veiculo)} (${formatarPlaca(orc.veiculo.placa)})` : ''
  const validade = orc.validade ? `, válido até ${format(parseISO(orc.validade), 'dd/MM/yyyy')}` : ''
  return (
    `Olá, ${nome}! Aqui é da ${oficina ?? 'oficina'}. ` +
    `Segue o orçamento Nº ${numeroDocumento(orc.numero)}${veiculo}: total de ${formatarMoeda(orc.total)}${validade}. ` +
    'Envio o PDF com os detalhes logo em seguida. Qualquer dúvida, estou à disposição.'
  )
}

function AprovarDialog({
  open,
  onOpenChange,
  orcamentoId,
  itens,
  descontoGeral,
  onAprovado,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  orcamentoId: string
  itens: Item[]
  descontoGeral: number
  onAprovado: (osId: string) => void
}) {
  const { aprovar } = useMutacoesOrcamento()
  const [marcados, setMarcados] = React.useState<Set<string>>(new Set())

  React.useEffect(() => {
    if (open) setMarcados(new Set(itens.map((i) => i.id)))
  }, [open, itens])

  const todos = marcados.size === itens.length
  const total = itens.filter((i) => marcados.has(i.id)).reduce((soma, i) => soma + i.total, 0) - (todos ? descontoGeral : 0)

  function alternar(id: string) {
    setMarcados((atual) => {
      const novo = new Set(atual)
      if (novo.has(id)) novo.delete(id)
      else novo.add(id)
      return novo
    })
  }

  async function confirmar() {
    try {
      const osId = await aprovar.mutateAsync({ id: orcamentoId, itens: [...marcados] })
      toast.success('Orçamento aprovado. A OS foi aberta.')
      onOpenChange(false)
      onAprovado(osId)
    } catch (erro) {
      toast.error(erro instanceof Error ? erro.message : 'Não foi possível aprovar agora.')
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-lg">
        <DialogHeader>
          <DialogTitle>O que o cliente aprovou?</DialogTitle>
          <DialogDescription>
            Desmarque o que ele recusou. Os itens marcados vão para a ordem de serviço.
          </DialogDescription>
        </DialogHeader>
        <ul className="flex max-h-80 flex-col gap-1 overflow-y-auto">
          {itens.map((i) => (
            <li key={i.id}>
              <label
                className={cn(
                  'flex cursor-pointer items-center gap-3 rounded-xl border px-3 py-2 text-sm transition-colors',
                  marcados.has(i.id) ? 'border-brand-200 bg-brand-50/60' : 'border-slate-200 text-slate-400',
                )}
              >
                <input type="checkbox" className="size-4 accent-brand-600" checked={marcados.has(i.id)} onChange={() => alternar(i.id)} />
                <span className="flex-1">{i.descricao}</span>
                <span className="font-medium">{formatarMoeda(i.total)}</span>
              </label>
            </li>
          ))}
        </ul>
        {!todos && descontoGeral > 0 && (
          <p className="rounded-xl bg-warning-100 px-3 py-2 text-xs text-warning-700">
            O desconto geral de {formatarMoeda(descontoGeral)} só vale com aprovação total. Se quiser, ajuste o desconto na OS.
          </p>
        )}
        <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2 text-sm">
          <span className="text-slate-500">Total aprovado</span>
          <span className="text-lg font-bold text-brand-700">{formatarMoeda(total)}</span>
        </div>
        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Voltar
          </Button>
          <Button variant="accent" onClick={() => void confirmar()} disabled={aprovar.isPending || marcados.size === 0}>
            {aprovar.isPending && <Loader2 size={16} className="animate-spin" />}
            Aprovar e abrir OS
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
