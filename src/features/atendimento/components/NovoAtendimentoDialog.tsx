import * as React from 'react'
import { useNavigate } from 'react-router-dom'
import { Loader2, Plus } from 'lucide-react'
import { toast } from 'sonner'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Combobox, type ComboboxOption } from '@/components/shared/Combobox'
import { Campo, Selecao } from '@/components/shared/Pagina'
import { lerNumero } from '@/lib/formatos'
import { descricaoVeiculo, formatarPlaca } from '@/types/domain'
import { useClientes, useVeiculos } from '@/features/clientes/hooks'
import { ClienteFormDialog } from '@/features/clientes/components/ClienteFormDialog'
import { VeiculoFormDialog } from '@/features/veiculos/components/VeiculoFormDialog'
import { useMutacoesOrcamento, useMutacoesOS } from '../hooks'

interface NovoAtendimentoDialogProps {
  tipo: 'orcamento' | 'os'
  open: boolean
  onOpenChange: (open: boolean) => void
  /** Cliente/veículo já escolhidos (ex.: vindo da ficha do cliente). */
  clienteInicial?: string
  veiculoInicial?: string
}

/**
 * Primeiro passo de um orçamento ou OS: quem é o cliente, qual veículo e o
 * que ele relatou. As peças e serviços entram na tela do documento.
 */
export function NovoAtendimentoDialog({ tipo, open, onOpenChange, clienteInicial, veiculoInicial }: NovoAtendimentoDialogProps) {
  const navigate = useNavigate()
  const { data: clientes } = useClientes()
  const { data: veiculos } = useVeiculos()
  const orcamento = useMutacoesOrcamento()
  const os = useMutacoesOS()

  const [clienteId, setClienteId] = React.useState<string | null>(null)
  const [veiculoId, setVeiculoId] = React.useState<string>('')
  const [km, setKm] = React.useState('')
  const [relato, setRelato] = React.useState('')
  const [previsao, setPrevisao] = React.useState('')
  const [novoCliente, setNovoCliente] = React.useState(false)
  const [novoVeiculo, setNovoVeiculo] = React.useState(false)

  React.useEffect(() => {
    if (!open) return
    setClienteId(clienteInicial ?? null)
    setVeiculoId(veiculoInicial ?? '')
    setKm('')
    setRelato('')
    setPrevisao('')
  }, [open, clienteInicial, veiculoInicial])

  const veiculosPorCliente = React.useMemo(() => {
    const mapa = new Map<string, string[]>()
    for (const v of veiculos ?? []) {
      if (!v.ativo || !v.placa) continue
      mapa.set(v.cliente_id, [...(mapa.get(v.cliente_id) ?? []), formatarPlaca(v.placa)])
    }
    return mapa
  }, [veiculos])

  const opcoesClientes: ComboboxOption[] = React.useMemo(
    () =>
      (clientes ?? [])
        .filter((c) => c.ativo)
        .map((c) => {
          const placas = veiculosPorCliente.get(c.id)?.join(', ')
          return { value: c.id, label: placas ? `${c.nome} · ${placas}` : c.nome }
        }),
    [clientes, veiculosPorCliente],
  )

  const veiculosDoCliente = React.useMemo(
    () => (veiculos ?? []).filter((v) => v.cliente_id === clienteId && v.ativo),
    [veiculos, clienteId],
  )

  // Cliente com um só veículo: já vem escolhido.
  React.useEffect(() => {
    if (!clienteId) return
    if (veiculosDoCliente.some((v) => v.id === veiculoId)) return
    setVeiculoId(veiculosDoCliente.length === 1 ? veiculosDoCliente[0].id : '')
  }, [clienteId, veiculosDoCliente, veiculoId])

  const veiculoEscolhido = veiculosDoCliente.find((v) => v.id === veiculoId)
  const salvando = orcamento.criar.isPending || os.criar.isPending

  async function onCriar(event: React.FormEvent) {
    event.preventDefault()
    if (!clienteId) return toast.error('Escolha o cliente.')
    const kmNumero = lerNumero(km)
    if (kmNumero !== null && (kmNumero < 0 || !Number.isInteger(kmNumero))) return toast.error('Informe a quilometragem sem casas decimais.')
    const input = {
      cliente_id: clienteId,
      veiculo_id: veiculoId || null,
      km: kmNumero,
      relato_cliente: relato.trim() || null,
      previsao_entrega: previsao ? new Date(previsao).toISOString() : null,
    }
    try {
      if (tipo === 'orcamento') {
        const { id } = await orcamento.criar.mutateAsync(input)
        navigate(`/orcamentos/${id}`)
      } else {
        const { id } = await os.criar.mutateAsync(input)
        navigate(`/ordens-servico/${id}`)
      }
      onOpenChange(false)
    } catch (erro) {
      toast.error(erro instanceof Error ? erro.message : 'Não foi possível criar agora.')
    }
  }

  return (
    <>
      <Dialog open={open} onOpenChange={onOpenChange}>
        <DialogContent className="max-w-lg">
          <DialogHeader>
            <DialogTitle>{tipo === 'orcamento' ? 'Novo orçamento' : 'Nova ordem de serviço'}</DialogTitle>
            <DialogDescription>
              Escolha o cliente e o veículo. Peças e serviços você inclui na próxima tela.
            </DialogDescription>
          </DialogHeader>

          <form onSubmit={onCriar} className="flex flex-col gap-4" noValidate>
            <Campo id="atendimento_cliente" rotulo="Cliente *" dica="Busque pelo nome ou pela placa.">
              <div className="flex gap-2">
                <div className="min-w-0 flex-1">
                  <Combobox
                    id="atendimento_cliente"
                    options={opcoesClientes}
                    value={clienteId}
                    onChange={setClienteId}
                    placeholder="Escolha o cliente"
                    searchPlaceholder="Nome ou placa…"
                    emptyMessage="Nenhum cliente encontrado."
                  />
                </div>
                <Button type="button" variant="secondary" size="icon" onClick={() => setNovoCliente(true)} aria-label="Cadastrar cliente" title="Cadastrar cliente">
                  <Plus size={18} />
                </Button>
              </div>
            </Campo>

            <Campo id="atendimento_veiculo" rotulo="Veículo">
              <div className="flex gap-2">
                <Selecao
                  id="atendimento_veiculo"
                  value={veiculoId}
                  onChange={(e) => setVeiculoId(e.target.value)}
                  disabled={!clienteId}
                >
                  <option value="">{clienteId ? (veiculosDoCliente.length ? 'Sem veículo' : 'Cliente sem veículo cadastrado') : 'Escolha o cliente primeiro'}</option>
                  {veiculosDoCliente.map((v) => (
                    <option key={v.id} value={v.id}>
                      {formatarPlaca(v.placa)} · {descricaoVeiculo(v)}
                    </option>
                  ))}
                </Selecao>
                <Button
                  type="button"
                  variant="secondary"
                  size="icon"
                  disabled={!clienteId}
                  onClick={() => setNovoVeiculo(true)}
                  aria-label="Cadastrar veículo"
                  title="Cadastrar veículo"
                >
                  <Plus size={18} />
                </Button>
              </div>
            </Campo>

            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <Campo
                id="atendimento_km"
                rotulo="Km atual"
                dica={veiculoEscolhido?.km_atual ? `Último registro: ${veiculoEscolhido.km_atual.toLocaleString('pt-BR')} km` : undefined}
              >
                <Input id="atendimento_km" inputMode="numeric" value={km} onChange={(e) => setKm(e.target.value.replace(/\D/g, ''))} placeholder="Ex.: 45200" />
              </Campo>
              {tipo === 'os' && (
                <Campo id="atendimento_previsao" rotulo="Previsão de entrega">
                  <Input id="atendimento_previsao" type="datetime-local" value={previsao} onChange={(e) => setPrevisao(e.target.value)} />
                </Campo>
              )}
            </div>

            <Campo id="atendimento_relato" rotulo="O que o cliente relatou">
              <Textarea
                id="atendimento_relato"
                rows={3}
                value={relato}
                onChange={(e) => setRelato(e.target.value)}
                placeholder="Ex.: barulho ao frear, luz da injeção acesa…"
              />
            </Campo>

            <DialogFooter>
              <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
                Cancelar
              </Button>
              <Button type="submit" disabled={salvando}>
                {salvando && <Loader2 className="animate-spin" size={16} />}
                {tipo === 'orcamento' ? 'Criar orçamento' : 'Abrir OS'}
              </Button>
            </DialogFooter>
          </form>
        </DialogContent>
      </Dialog>

      <ClienteFormDialog open={novoCliente} onOpenChange={setNovoCliente} onCriado={(c) => setClienteId(c.id)} />
      {clienteId && <VeiculoFormDialog open={novoVeiculo} onOpenChange={setNovoVeiculo} clienteId={clienteId} />}
    </>
  )
}
