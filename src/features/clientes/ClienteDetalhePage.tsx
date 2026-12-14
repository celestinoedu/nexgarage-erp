import * as React from 'react'
import { Link, useParams } from 'react-router-dom'
import { ArrowLeft, Car, ClipboardList, Gauge, Mail, MapPin, MessageCircle, Pencil, Phone, Plus } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card'
import { Carregando, EstadoVazio } from '@/components/shared/Pagina'
import { enderecoResumo } from '@/components/shared/CamposEndereco'
import { formatarDocumento, formatarTelefone, linkWhatsapp } from '@/lib/formatos'
import { usePermissoes } from '@/hooks/usePermissoes'
import { descricaoVeiculo, formatarPlaca, TIPO_PESSOA_LABEL, type Veiculo } from '@/types/domain'
import { useClientes, useVeiculosPorCliente } from './hooks'
import { ClienteFormDialog } from './components/ClienteFormDialog'
import { VeiculoFormDialog } from '@/features/veiculos/components/VeiculoFormDialog'
import { HistoricoCliente } from '@/features/atendimento/components/HistoricoCliente'
import { NovoAtendimentoDialog } from '@/features/atendimento/components/NovoAtendimentoDialog'

/**
 * Ficha do cliente: dados, contato rápido (WhatsApp/telefone) e os veículos.
 * O histórico de orçamentos e ordens de serviço entra aqui na Fase 2.
 */
export function ClienteDetalhePage() {
  const { id } = useParams<{ id: string }>()
  const { data: clientes, isLoading } = useClientes()
  const veiculosPorCliente = useVeiculosPorCliente()
  const { podeCadastrar } = usePermissoes()

  const [editarAberto, setEditarAberto] = React.useState(false)
  const [veiculoAberto, setVeiculoAberto] = React.useState(false)
  const [veiculoSelecionado, setVeiculoSelecionado] = React.useState<Veiculo | null>(null)
  const [orcamentoAberto, setOrcamentoAberto] = React.useState(false)

  const cliente = clientes?.find((c) => c.id === id)
  const veiculos = (id && veiculosPorCliente.get(id)) || []

  if (isLoading) return <Carregando />
  if (!cliente) {
    return (
      <EstadoVazio
        icone={ClipboardList}
        titulo="Cliente não encontrado"
        descricao="Ele pode ter sido excluído, ou o endereço está incompleto."
        acao={
          <Button asChild variant="secondary">
            <Link to="/clientes">Voltar para Clientes</Link>
          </Button>
        }
      />
    )
  }

  const zap = linkWhatsapp(cliente.whatsapp ?? cliente.telefone, `Olá, ${cliente.nome.split(' ')[0]}! `)
  const endereco = enderecoResumo(cliente)

  function novoVeiculo() {
    setVeiculoSelecionado(null)
    setVeiculoAberto(true)
  }

  return (
    <div className="flex flex-col gap-5">
      <div>
        <Link to="/clientes" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-brand-700">
          <ArrowLeft size={16} />
          Clientes
        </Link>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
          <div>
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-2xl font-semibold text-slate-900">{cliente.nome}</h1>
              {!cliente.ativo && <Badge>Inativo</Badge>}
            </div>
            <p className="text-sm text-slate-500">
              {TIPO_PESSOA_LABEL[cliente.tipo_pessoa]}
              {cliente.nome_fantasia && ` · ${cliente.nome_fantasia}`}
              {cliente.documento && ` · ${formatarDocumento(cliente.documento)}`}
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            {zap && (
              <Button asChild variant="secondary">
                <a href={zap} target="_blank" rel="noreferrer">
                  <MessageCircle className="text-success-500" />
                  WhatsApp
                </a>
              </Button>
            )}
            {podeCadastrar && (
              <Button onClick={() => setOrcamentoAberto(true)}>
                <Plus />
                Novo orçamento
              </Button>
            )}
            {podeCadastrar && (
              <Button variant="secondary" onClick={() => setEditarAberto(true)}>
                <Pencil />
                Editar dados
              </Button>
            )}
          </div>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-3">
        <Card className="lg:col-span-1">
          <CardHeader className="pb-3">
            <CardTitle className="text-base">Contato</CardTitle>
          </CardHeader>
          <CardContent className="flex flex-col gap-3 text-sm">
            <InfoLinha icone={Phone} rotulo="Telefone" valor={formatarTelefone(cliente.telefone)} />
            <InfoLinha icone={MessageCircle} rotulo="WhatsApp" valor={formatarTelefone(cliente.whatsapp)} />
            <InfoLinha icone={Mail} rotulo="E-mail" valor={cliente.email} />
            <InfoLinha icone={MapPin} rotulo="Endereço" valor={endereco} />
            {!cliente.aceita_contato && (
              <p className="rounded-xl bg-warning-100 px-3 py-2 text-xs text-warning-700">
                Não autorizou receber lembretes e avisos (LGPD).
              </p>
            )}
            {cliente.observacoes && (
              <p className="whitespace-pre-line rounded-xl bg-slate-50 px-3 py-2 text-slate-600">{cliente.observacoes}</p>
            )}
          </CardContent>
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader className="flex-row items-center justify-between pb-3">
            <CardTitle className="text-base">Veículos ({veiculos.length})</CardTitle>
            {podeCadastrar && (
              <Button size="sm" variant="secondary" onClick={novoVeiculo}>
                <Plus />
                Adicionar veículo
              </Button>
            )}
          </CardHeader>
          <CardContent>
            {veiculos.length === 0 ? (
              <p className="rounded-xl border border-dashed border-slate-200 px-4 py-8 text-center text-sm text-slate-400">
                Nenhum veículo deste cliente ainda.
              </p>
            ) : (
              <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                {veiculos.map((v) => (
                  <li key={v.id} className="flex items-start gap-3 rounded-xl border border-slate-200 p-3">
                    <div className="flex size-10 shrink-0 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                      <Car size={20} strokeWidth={1.75} />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="font-mono text-sm font-semibold text-slate-800">{formatarPlaca(v.placa)}</p>
                      <p className="truncate text-sm text-slate-600">{descricaoVeiculo(v)}</p>
                      <p className="mt-1 flex items-center gap-1 text-xs text-slate-400">
                        <Gauge size={12} />
                        {v.km_atual !== null ? `${v.km_atual.toLocaleString('pt-BR')} km` : 'Km não informado'}
                        {!v.ativo && ' · Inativo'}
                      </p>
                    </div>
                    {podeCadastrar && (
                      <button
                        type="button"
                        onClick={() => {
                          setVeiculoSelecionado(v)
                          setVeiculoAberto(true)
                        }}
                        className="rounded-lg p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
                        aria-label={`Editar veículo ${formatarPlaca(v.placa)}`}
                        title="Editar veículo"
                      >
                        <Pencil size={15} />
                      </button>
                    )}
                  </li>
                ))}
              </ul>
            )}
          </CardContent>
        </Card>
      </div>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base">Histórico de serviços</CardTitle>
        </CardHeader>
        <CardContent>
          <HistoricoCliente clienteId={cliente.id} />

        </CardContent>
      </Card>

      <ClienteFormDialog open={editarAberto} onOpenChange={setEditarAberto} cliente={cliente} />
      <VeiculoFormDialog open={veiculoAberto} onOpenChange={setVeiculoAberto} veiculo={veiculoSelecionado} clienteId={cliente.id} />
      <NovoAtendimentoDialog tipo="orcamento" open={orcamentoAberto} onOpenChange={setOrcamentoAberto} clienteInicial={cliente.id} />
    </div>
  )
}

function InfoLinha({ icone: Icone, rotulo, valor }: { icone: typeof Phone; rotulo: string; valor: string | null | undefined }) {
  return (
    <div className="flex items-start gap-2.5">
      <Icone size={16} className="mt-0.5 shrink-0 text-slate-400" />
      <div className="min-w-0">
        <p className="text-xs text-slate-400">{rotulo}</p>
        <p className="break-words text-slate-700">{valor || '—'}</p>
      </div>
    </div>
  )
}
