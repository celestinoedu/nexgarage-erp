import * as React from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { format, parseISO } from 'date-fns'
import {
  ArrowLeft,
  Ban,
  CheckCircle2,
  ClipboardList,
  Download,
  FileText,
  Loader2,
  MessageCircle,
  RotateCcw,
  Trash2,
  Truck,
} from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Campo, Carregando, EstadoVazio, Selecao } from '@/components/shared/Pagina'
import { ConfirmarExclusaoDialog } from '@/components/shared/ConfirmarExclusaoDialog'
import { useEmpresaConfig } from '@/hooks/useEmpresaConfig'
import { useConfiguracoes } from '@/hooks/useConfiguracoes'
import { usePermissoes } from '@/hooks/usePermissoes'
import { formatarMoeda, linkWhatsapp } from '@/lib/formatos'
import { cn } from '@/lib/utils'
import {
  NIVEIS_COMBUSTIVEL,
  STATUS_OS_ENCERRADOS,
  STATUS_OS_LABEL,
  STATUS_OS_QUADRO,
  descricaoVeiculo,
  formatarPlaca,
  numeroDocumento,
  rotuloCombustivel,
  type ChecklistItem,
  type OrdemServico,
  type OrdemServicoComRelacoes,
  type StatusOS,
} from '@/types/domain'
import { useColaboradores } from '@/features/colaboradores/hooks'
import { useItens, useMutacoesOS, useOrdemServico } from '@/features/atendimento/hooks'
import { ItensEditor } from '@/features/atendimento/components/ItensEditor'
import { CartaoClienteVeiculo, ResumoValores, StatusOSBadge } from '@/features/atendimento/components/Blocos'
import { EntradaAutoSalva, TextoAutoSalvo, paraDataHoraLocal } from '@/features/atendimento/components/CamposAutoSalvos'
import { AcoesOS, MarcadoresOS } from './AcoesOS'

export function OrdemServicoPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { data: os, isLoading } = useOrdemServico(id)
  const { data: itens = [] } = useItens({ ordemServicoId: id })
  const { data: empresa } = useEmpresaConfig()
  const { data: config } = useConfiguracoes()
  const { data: colaboradores } = useColaboradores()
  const { podeCadastrar, isAdmin } = usePermissoes()
  const { atualizar, mudarStatus, salvarDiagnostico, excluir } = useMutacoesOS()
  const [entregarAberto, setEntregarAberto] = React.useState(false)
  const [cancelarAberto, setCancelarAberto] = React.useState(false)
  const [excluirAberto, setExcluirAberto] = React.useState(false)
  const [gerandoPdf, setGerandoPdf] = React.useState(false)

  if (isLoading) return <Carregando />
  if (!os) {
    return (
      <EstadoVazio
        icone={ClipboardList}
        titulo="OS não encontrada"
        descricao="Ela pode ter sido excluída."
        acao={<Button onClick={() => navigate('/ordens-servico')}>Ver ordens de serviço</Button>}
      />
    )
  }

  const encerrada = STATUS_OS_ENCERRADOS.includes(os.status)
  const editavel = podeCadastrar && !encerrada
  const salvar = (patch: Partial<OrdemServico>) => atualizar.mutateAsync({ id: os.id, patch })

  function trocarEtapa(status: StatusOS) {
    if (status === os!.status) return
    mudarStatus.mutate(
      { id: os!.id, status },
      {
        onSuccess: () => toast.success(`Etapa: ${STATUS_OS_LABEL[status]}`),
        onError: (erro) => toast.error(erro.message),
      },
    )
  }

  async function baixarPdf() {
    setGerandoPdf(true)
    try {
      const { baixarPdfDocumento } = await import('@/features/atendimento/pdf/DocumentoPdf')
      await baixarPdfDocumento({ tipo: 'os', doc: os!, itens, empresa, config })
    } catch {
      toast.error('Não foi possível gerar o PDF agora.')
    } finally {
      setGerandoPdf(false)
    }
  }

  const whatsapp = linkWhatsapp(os.cliente?.whatsapp || os.cliente?.telefone, mensagemWhatsapp(os, empresa?.nome_fantasia))
  const mecanicos = (colaboradores ?? []).filter((c) => c.ativo || c.id === os.responsavel_id)

  return (
    <div className="flex flex-col gap-4">
      <Link to="/ordens-servico" className="flex w-fit items-center gap-1.5 text-sm text-slate-500 hover:text-slate-700">
        <ArrowLeft size={15} />
        Ordens de Serviço
      </Link>

      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-semibold text-slate-900">OS Nº {numeroDocumento(os.numero)}</h1>
            <StatusOSBadge status={os.status} />
          </div>
          <p className="text-sm text-slate-500">
            Entrada em {format(parseISO(os.data_entrada), "dd/MM/yyyy 'às' HH:mm")}
            {os.data_entrega && ` · entregue em ${format(parseISO(os.data_entrega), "dd/MM/yyyy 'às' HH:mm")}`}
          </p>
          <MarcadoresOS ordem={os} />
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="secondary" onClick={() => void baixarPdf()} disabled={gerandoPdf}>
            {gerandoPdf ? <Loader2 size={16} className="animate-spin" /> : <Download size={16} />}
            PDF
          </Button>
          {whatsapp && (
            <Button variant="secondary" onClick={() => window.open(whatsapp, '_blank', 'noopener')}>
              <MessageCircle size={16} />
              WhatsApp
            </Button>
          )}
          {editavel && (
            <>
              <Button variant="secondary" onClick={() => setCancelarAberto(true)}>
                <Ban size={16} />
                Cancelar OS
              </Button>
              <Button variant="accent" onClick={() => setEntregarAberto(true)}>
                <Truck size={16} />
                Entregar veículo
              </Button>
            </>
          )}
          {isAdmin && encerrada && (
            <Button variant="secondary" onClick={() => trocarEtapa('pronta')}>
              <RotateCcw size={16} />
              Reabrir
            </Button>
          )}
          {isAdmin && (
            <Button variant="ghost" size="icon" onClick={() => setExcluirAberto(true)} aria-label="Excluir OS" title="Excluir OS">
              <Trash2 size={16} />
            </Button>
          )}
          <AcoesOS ordem={os} />
        </div>
      </div>

      {!encerrada && (
        <div className="-mx-4 overflow-x-auto px-4 md:mx-0 md:px-0">
          <ol className="flex min-w-max gap-1.5" aria-label="Etapa da OS">
            {STATUS_OS_QUADRO.map((status, indice) => {
              const atual = os.status === status
              const passou = STATUS_OS_QUADRO.indexOf(os.status) > indice
              return (
                <li key={status}>
                  <button
                    type="button"
                    onClick={() => trocarEtapa(status)}
                    disabled={mudarStatus.isPending}
                    aria-current={atual ? 'step' : undefined}
                    className={cn(
                      'flex h-9 items-center gap-1.5 rounded-full border px-3 text-xs font-medium transition-colors',
                      atual && 'border-brand-600 bg-brand-600 text-white',
                      !atual && passou && 'border-brand-200 bg-brand-50 text-brand-700',
                      !atual && !passou && 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50',
                    )}
                  >
                    {passou && <CheckCircle2 size={13} />}
                    {STATUS_OS_LABEL[status]}
                  </button>
                </li>
              )
            })}
          </ol>
        </div>
      )}

      {os.orcamento_id && (
        <Link to={`/orcamentos/${os.orcamento_id}`} className="flex w-fit items-center gap-1.5 text-sm font-medium text-brand-600 hover:text-brand-700">
          <FileText size={15} />
          Ver o orçamento que gerou esta OS
        </Link>
      )}

      <div className="grid grid-cols-1 gap-4 lg:grid-cols-[minmax(0,1fr)_340px]">
        <div className="flex min-w-0 flex-col gap-4">
          <CartaoClienteVeiculo doc={os} km={os.km_entrada} comFoto />
          <Card>
            <CardContent className="py-4">
              <ItensEditor modo="os" donoId={os.id} itens={itens} editavel={editavel} mostrarSituacao />
            </CardContent>
          </Card>
          <Card>
            <CardContent className="flex flex-col gap-4 py-4">
              <TextoAutoSalvo
                id="os_diagnostico"
                rotulo="Diagnóstico técnico"
                dica="O mecânico também pode preencher."
                valor={os.diagnostico}
                editavel={!encerrada}
                linhas={4}
                onSalvar={(v) => salvarDiagnostico.mutateAsync({ id: os.id, diagnostico: v ?? '' })}
              />
              <TextoAutoSalvo
                id="os_relato"
                rotulo="Relato do cliente"
                valor={os.relato_cliente}
                editavel={editavel}
                onSalvar={(v) => salvar({ relato_cliente: v })}
              />
              <TextoAutoSalvo
                id="os_obs"
                rotulo="Observações (saem no PDF)"
                valor={os.observacoes}
                editavel={editavel}
                onSalvar={(v) => salvar({ observacoes: v })}
              />
            </CardContent>
          </Card>
        </div>

        <div className="flex flex-col gap-4">
          <ResumoValores
            totalServicos={os.total_servicos}
            totalProdutos={os.total_produtos}
            desconto={os.desconto}
            total={os.total}
            pendente={os.total_pendente}
            editavel={editavel}
            onDesconto={(desconto) => salvar({ desconto })}
          />

          <Card>
            <CardContent className="flex flex-col gap-4 py-4">
              <h2 className="text-sm font-semibold text-slate-800">Entrada do veículo</h2>
              <div className="grid grid-cols-2 gap-3">
                <EntradaAutoSalva
                  id="os_km"
                  rotulo="Km na entrada"
                  inputMode="numeric"
                  valor={os.km_entrada !== null ? String(os.km_entrada) : null}
                  editavel={editavel}
                  onSalvar={(v) => salvar({ km_entrada: v ? Number(v.replace(/\D/g, '')) : null })}
                />
                <EntradaAutoSalva
                  id="os_previsao"
                  rotulo="Previsão de entrega"
                  tipo="datetime-local"
                  valor={paraDataHoraLocal(os.previsao_entrega)}
                  editavel={editavel}
                  onSalvar={(v) => salvar({ previsao_entrega: v ? new Date(v).toISOString() : null })}
                />
              </div>
              <Campo id="os_responsavel" rotulo="Responsável pela OS">
                <Selecao
                  id="os_responsavel"
                  value={os.responsavel_id ?? ''}
                  disabled={!editavel}
                  onChange={(e) =>
                    void salvar({ responsavel_id: e.target.value || null }).catch((erro: Error) => toast.error(erro.message))
                  }
                >
                  <option value="">Ninguém definido</option>
                  {mecanicos.map((m) => (
                    <option key={m.id} value={m.id}>
                      {m.nome}
                    </option>
                  ))}
                </Selecao>
              </Campo>
              <div className="flex flex-col gap-1.5">
                <span className="text-sm font-medium text-slate-700">Combustível</span>
                <div className="grid grid-cols-5 gap-1">
                  {NIVEIS_COMBUSTIVEL.map((nivel) => (
                    <button
                      key={nivel}
                      type="button"
                      disabled={!editavel}
                      onClick={() => void salvar({ nivel_combustivel: nivel }).catch((erro: Error) => toast.error(erro.message))}
                      className={cn(
                        'h-9 rounded-lg border text-xs font-medium transition-colors disabled:cursor-not-allowed',
                        os.nivel_combustivel === nivel
                          ? 'border-brand-600 bg-brand-600 text-white'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50',
                      )}
                    >
                      {rotuloCombustivel(nivel)}
                    </button>
                  ))}
                </div>
              </div>
              <TextoAutoSalvo
                id="os_avarias"
                rotulo="Avarias e objetos no veículo"
                valor={os.avarias}
                editavel={editavel}
                linhas={2}
                placeholder="Ex.: risco na porta traseira direita"
                onSalvar={(v) => salvar({ avarias: v })}
              />
            </CardContent>
          </Card>

          <Checklist
            itens={os.checklist}
            editavel={editavel}
            onSalvar={(checklist) => salvar({ checklist })}
          />
        </div>
      </div>

      <EntregarDialog
        open={entregarAberto}
        onOpenChange={setEntregarAberto}
        os={os}
        onConfirmar={async (dataEntrega) => {
          await mudarStatus.mutateAsync({ id: os.id, status: 'entregue', dataEntrega })
          toast.success('Veículo entregue. OS encerrada.')
        }}
      />
      <Dialog open={cancelarAberto} onOpenChange={setCancelarAberto}>
        <DialogContent className="max-w-md">
          <DialogHeader>
            <DialogTitle>Cancelar a OS Nº {numeroDocumento(os.numero)}?</DialogTitle>
            <DialogDescription>
              Peças que já saíram do estoque voltam automaticamente. O administrador pode reabrir depois, se precisar.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <Button variant="secondary" onClick={() => setCancelarAberto(false)}>
              Voltar
            </Button>
            <Button
              variant="destructive"
              disabled={mudarStatus.isPending}
              onClick={() =>
                mudarStatus.mutate(
                  { id: os.id, status: 'cancelada' },
                  {
                    onSuccess: () => {
                      toast.success('OS cancelada.')
                      setCancelarAberto(false)
                    },
                    onError: (erro) => toast.error(erro.message),
                  },
                )
              }
            >
              Cancelar OS
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
      <ConfirmarExclusaoDialog
        open={excluirAberto}
        onOpenChange={setExcluirAberto}
        titulo="Excluir OS"
        alvo={`OS Nº ${numeroDocumento(os.numero)}`}
        aviso="A OS e os itens serão apagados e as peças que saíram voltam ao estoque. Para manter o histórico, prefira cancelar."
        onConfirmar={async () => {
          await excluir.mutateAsync(os.id)
          navigate('/ordens-servico')
        }}
        mensagemSucesso="OS excluída."
      />
    </div>
  )
}

function mensagemWhatsapp(os: OrdemServicoComRelacoes, oficina: string | undefined) {
  const nome = os.cliente?.nome.split(' ')[0] ?? ''
  const veiculo = os.veiculo ? `${descricaoVeiculo(os.veiculo)} (${formatarPlaca(os.veiculo.placa)})` : 'seu veículo'
  const origem = `Olá, ${nome}! Aqui é da ${oficina ?? 'oficina'}. `
  if (os.status === 'pronta') {
    return `${origem}O ${veiculo} está pronto para retirada. Total da OS Nº ${numeroDocumento(os.numero)}: ${formatarMoeda(os.total)}.`
  }
  if (os.total_pendente > 0) {
    return `${origem}Durante o serviço no ${veiculo} encontramos itens que precisam da sua aprovação (${formatarMoeda(os.total_pendente)}). Posso te passar os detalhes?`
  }
  return `${origem}Atualização da OS Nº ${numeroDocumento(os.numero)} do ${veiculo}: ${STATUS_OS_LABEL[os.status].toLowerCase()}.`
}

function Checklist({
  itens,
  editavel,
  onSalvar,
}: {
  itens: ChecklistItem[]
  editavel: boolean
  onSalvar: (checklist: ChecklistItem[]) => Promise<unknown>
}) {
  const [lista, setLista] = React.useState(itens)
  React.useEffect(() => setLista(itens), [itens])

  async function gravar(nova: ChecklistItem[]) {
    setLista(nova)
    try {
      await onSalvar(nova)
    } catch (erro) {
      setLista(itens)
      toast.error(erro instanceof Error ? erro.message : 'Não foi possível salvar o checklist.')
    }
  }

  if (lista.length === 0) return null
  const conferidos = lista.filter((c) => c.ok !== null).length

  return (
    <Card>
      <CardContent className="flex flex-col gap-3 py-4">
        <div className="flex items-center justify-between">
          <h2 className="text-sm font-semibold text-slate-800">Checklist de entrada</h2>
          <span className="text-xs text-slate-400">
            {conferidos}/{lista.length} conferidos
          </span>
        </div>
        <ul className="flex flex-col gap-2">
          {lista.map((c, indice) => (
            <li key={`${c.item}-${indice}`} className="flex flex-col gap-1.5 rounded-xl border border-slate-100 p-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-sm text-slate-700">{c.item}</span>
                <div className="flex shrink-0 gap-1">
                  {([true, false] as const).map((valor) => (
                    <button
                      key={String(valor)}
                      type="button"
                      disabled={!editavel}
                      onClick={() => void gravar(lista.map((x, i) => (i === indice ? { ...x, ok: x.ok === valor ? null : valor } : x)))}
                      className={cn(
                        'h-7 rounded-lg border px-2 text-xs font-medium transition-colors disabled:cursor-not-allowed',
                        c.ok === valor
                          ? valor
                            ? 'border-success-500 bg-success-100 text-success-700'
                            : 'border-danger-500 bg-danger-100 text-danger-700'
                          : 'border-slate-200 bg-white text-slate-500 hover:bg-slate-50',
                      )}
                    >
                      {valor ? 'OK' : 'Problema'}
                    </button>
                  ))}
                </div>
              </div>
              {(c.ok === false || c.obs) && (
                <ObsChecklist
                  valor={c.obs}
                  editavel={editavel}
                  onSalvar={(obs) => void gravar(lista.map((x, i) => (i === indice ? { ...x, obs } : x)))}
                />
              )}
            </li>
          ))}
        </ul>
      </CardContent>
    </Card>
  )
}

function ObsChecklist({ valor, editavel, onSalvar }: { valor: string; editavel: boolean; onSalvar: (obs: string) => void }) {
  const [texto, setTexto] = React.useState(valor)
  return (
    <Input
      aria-label="Observação do item"
      placeholder="O que foi observado?"
      value={texto}
      disabled={!editavel}
      onChange={(e) => setTexto(e.target.value)}
      onBlur={() => texto.trim() !== valor && onSalvar(texto.trim())}
      className="h-8 text-xs"
    />
  )
}

function EntregarDialog({
  open,
  onOpenChange,
  os,
  onConfirmar,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  os: OrdemServicoComRelacoes
  onConfirmar: (dataEntrega: string) => Promise<void>
}) {
  const [quando, setQuando] = React.useState('')
  const [salvando, setSalvando] = React.useState(false)

  React.useEffect(() => {
    if (open) setQuando(paraDataHoraLocal(new Date().toISOString()) ?? '')
  }, [open])

  async function confirmar() {
    setSalvando(true)
    try {
      await onConfirmar(new Date(quando || Date.now()).toISOString())
      onOpenChange(false)
    } catch (erro) {
      toast.error(erro instanceof Error ? erro.message : 'Não foi possível entregar agora.')
    } finally {
      setSalvando(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Entregar o veículo</DialogTitle>
          <DialogDescription>
            A OS Nº {numeroDocumento(os.numero)} será encerrada e as peças aprovadas saem do estoque (se a oficina baixa na entrega).
          </DialogDescription>
        </DialogHeader>
        <div className="flex flex-col gap-3">
          <div className="flex items-center justify-between rounded-xl bg-slate-50 px-3 py-2">
            <span className="text-sm text-slate-500">Total a receber</span>
            <span className="text-lg font-bold text-brand-700">{formatarMoeda(os.total)}</span>
          </div>
          {os.total_pendente > 0 && (
            <p className="rounded-xl bg-warning-100 px-3 py-2 text-xs text-warning-700">
              Há {formatarMoeda(os.total_pendente)} em itens aguardando o cliente. Eles não entram na OS entregue: aprove ou recuse antes, se quiser.
            </p>
          )}
          <Campo id="entrega_quando" rotulo="Data e hora da entrega">
            <Input id="entrega_quando" type="datetime-local" value={quando} onChange={(e) => setQuando(e.target.value)} />
          </Campo>
          <p className="text-xs text-slate-400">O registro do pagamento chega com o módulo Financeiro.</p>
        </div>
        <DialogFooter>
          <Button variant="secondary" onClick={() => onOpenChange(false)}>
            Voltar
          </Button>
          <Button variant="accent" onClick={() => void confirmar()} disabled={salvando}>
            {salvando && <Loader2 size={16} className="animate-spin" />}
            Confirmar entrega
          </Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  )
}
