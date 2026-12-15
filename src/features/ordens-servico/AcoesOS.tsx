import { useState, type FormEvent } from 'react'
import { Link } from 'react-router-dom'
import { format } from 'date-fns'
import { ClipboardList, Ellipsis, PackageMinus, RotateCcw, Wallet } from 'lucide-react'
import { toast } from 'sonner'
import { Campo, Selecao } from '@/components/shared/Pagina'
import { Button } from '@/components/ui/button'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuSeparator, DropdownMenuTrigger } from '@/components/ui/dropdown-menu'
import { Input } from '@/components/ui/input'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { useAcaoOperacionalOS, useMutacoesOS } from '@/features/atendimento/hooks'
import { usePermissoes } from '@/hooks/usePermissoes'
import { formatarMoeda } from '@/lib/formatos'
import { numeroDocumento, STATUS_OS_ENCERRADOS, STATUS_OS_LABEL, STATUS_OS_QUADRO, type OrdemServicoComRelacoes, type StatusOS } from '@/types/domain'

type Acao = 'status' | 'estoque' | 'receber' | 'estornar'

const ROTULO: Record<Acao, string> = {
  status: 'Alterar situação',
  estoque: 'Dar baixa no estoque',
  receber: 'Lançar conta a receber',
  estornar: 'Estornar conta a receber',
}

export function AcoesOS({ ordem, naLista = false }: { ordem: OrdemServicoComRelacoes; naLista?: boolean }) {
  const { role, podeCadastrar, isAdmin, podeGerirRecebiveis } = usePermissoes()
  const { mudarStatus } = useMutacoesOS()
  const operacao = useAcaoOperacionalOS()
  const [acao, setAcao] = useState<Acao | null>(null)
  const [destino, setDestino] = useState<StatusOS>(ordem.status)
  const [vencimento, setVencimento] = useState('')
  const [erro, setErro] = useState('')
  const numero = numeroDocumento(ordem.numero)
  const encerrada = STATUS_OS_ENCERRADOS.includes(ordem.status)
  const podeMudarSituacao = Boolean(role) && (!encerrada || isAdmin)
  const contaId = ordem.contas?.[0]?.id
  const podeBaixarEstoque = podeCadastrar && ordem.status !== 'cancelada'
  const podeLancarConta = podeGerirRecebiveis && ordem.status !== 'cancelada'
  const podeEstornarConta = podeGerirRecebiveis && Boolean(contaId)
  const etapas = !encerrada && podeCadastrar ? [...STATUS_OS_QUADRO, ...STATUS_OS_ENCERRADOS] : STATUS_OS_QUADRO
  const gravando = operacao.isPending || mudarStatus.isPending

  function abrir(tipo: Acao) {
    setErro('')
    setDestino(ordem.status)
    setVencimento(format(new Date(), 'yyyy-MM-dd'))
    setAcao(tipo)
  }

  async function confirmar(evento: FormEvent<HTMLFormElement>) {
    evento.preventDefault()
    if (!acao || gravando) return
    setErro('')
    try {
      if (acao === 'status') {
        await mudarStatus.mutateAsync({ id: ordem.id, status: destino })
        toast.success(`OS ${numero}: ${STATUS_OS_LABEL[destino]}`)
      } else if (acao === 'receber') {
        await operacao.mutateAsync({ tipo: 'receber', id: ordem.id, vencimento, valor: ordem.total })
        toast.success('Conta a receber lançada.')
      } else if (acao === 'estoque') {
        await operacao.mutateAsync({ tipo: 'estoque', id: ordem.id })
        toast.success('Baixa de estoque conferida.')
      } else if (contaId) {
        await operacao.mutateAsync({ tipo: 'estornar', id: ordem.id, contaId })
        toast.success('Conta a receber estornada.')
      }
      setAcao(null)
    } catch (falha) {
      setErro(falha instanceof Error ? falha.message : 'Não foi possível concluir a ação. Tente novamente.')
    }
  }

  if (!naLista && !podeBaixarEstoque && !podeLancarConta && !podeEstornarConta) return null

  return (
    <>
      <DropdownMenu modal={false}>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" aria-label={`Ações da OS ${numero}`} title="Ações da OS">
            <Ellipsis size={21} />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="min-w-52">
          {naLista && (
            <DropdownMenuItem asChild>
              <Link to={`/ordens-servico/${ordem.id}`}><ClipboardList size={16} /> Abrir OS</Link>
            </DropdownMenuItem>
          )}
          {naLista && podeMudarSituacao && (
            <>
              <DropdownMenuSeparator />
              <DropdownMenuItem onSelect={() => abrir('status')}>{ROTULO.status}</DropdownMenuItem>
            </>
          )}
          {podeBaixarEstoque && (
            <DropdownMenuItem onSelect={() => abrir('estoque')}><PackageMinus size={16} />{ROTULO.estoque}</DropdownMenuItem>
          )}
          {podeEstornarConta ? (
            <DropdownMenuItem onSelect={() => abrir('estornar')}><RotateCcw size={16} />{ROTULO.estornar}</DropdownMenuItem>
          ) : podeLancarConta && (
            <DropdownMenuItem onSelect={() => abrir('receber')}><Wallet size={16} />{ROTULO.receber}</DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>

      <Dialog open={acao !== null} onOpenChange={(aberto) => { if (!aberto && !gravando) setAcao(null) }}>
        {acao && (
          <DialogContent>
            <DialogHeader>
              <DialogTitle>{ROTULO[acao]}</DialogTitle>
              <DialogDescription>OS {numero} · {ordem.cliente?.nome ?? 'Cliente'}</DialogDescription>
            </DialogHeader>
            <form onSubmit={(e) => void confirmar(e)}>
              {acao === 'status' && (
                <Campo rotulo="Nova situação" id="acao-os-situacao">
                  <Selecao id="acao-os-situacao" value={destino} onChange={(e) => setDestino(e.target.value as StatusOS)}>
                    {!etapas.includes(ordem.status) && <option value={ordem.status}>{STATUS_OS_LABEL[ordem.status]}</option>}
                    {etapas.map((etapa) => <option key={etapa} value={etapa}>{STATUS_OS_LABEL[etapa]}</option>)}
                  </Selecao>
                </Campo>
              )}
              {acao === 'estoque' && <p className="text-sm text-slate-600">O saldo será atualizado pelas peças aprovadas desta OS que ainda precisam de baixa.</p>}
              {acao === 'estornar' && <p className="text-sm text-slate-600">A conta sairá dos valores em aberto e ficará no histórico como estornada.</p>}
              {acao === 'receber' && (
                <div className="space-y-4">
                  <p className="text-sm text-slate-600">Valor a receber <strong className="text-slate-900">{formatarMoeda(ordem.total)}</strong></p>
                  <Campo rotulo="Vencimento" id="acao-os-vencimento">
                    <Input id="acao-os-vencimento" type="date" value={vencimento} onChange={(e) => setVencimento(e.target.value)} required />
                  </Campo>
                </div>
              )}
              {erro && <p role="alert" className="mt-3 text-sm text-danger-600">{erro}</p>}
              <DialogFooter>
                <Button variant="secondary" type="button" onClick={() => setAcao(null)} disabled={gravando}>Voltar</Button>
                <Button type="submit" disabled={gravando || (acao === 'status' && destino === ordem.status)}>
                  {gravando ? 'Salvando…' : 'Confirmar'}
                </Button>
              </DialogFooter>
            </form>
          </DialogContent>
        )}
      </Dialog>
    </>
  )
}

const MARCADORES = [
  { campo: 'baixas', rotulo: 'Estoque baixado', Icone: PackageMinus },
  { campo: 'contas', rotulo: 'Conta lançada', Icone: Wallet },
] as const

export function MarcadoresOS({ ordem, compacto = false }: { ordem: OrdemServicoComRelacoes; compacto?: boolean }) {
  const visiveis = MARCADORES.filter(({ campo }) => ordem[campo]?.length)
  if (!visiveis.length) return null

  if (compacto) {
    return (
      <div className="flex items-center gap-0.5">
        {visiveis.map(({ campo, rotulo, Icone }) => (
          <Popover key={campo}>
            <PopoverTrigger asChild>
              <Button type="button" variant="ghost" size="icon" className="relative z-10 size-8 rounded-lg text-brand-700 md:size-7" aria-label={rotulo} title={rotulo}>
                <Icone aria-hidden="true" />
              </Button>
            </PopoverTrigger>
            <PopoverContent align="end" aria-label={rotulo} className="px-3 py-2 text-xs font-medium text-brand-700">
              {rotulo}
            </PopoverContent>
          </Popover>
        ))}
      </div>
    )
  }

  return (
    <div className="flex flex-wrap gap-x-3 gap-y-1 text-[11px] font-medium text-brand-700">
      {visiveis.map(({ campo, rotulo, Icone }) => (
        <span key={campo} className="inline-flex items-center gap-1"><Icone aria-hidden="true" size={13} />{rotulo}</span>
      ))}
    </div>
  )
}
