import * as React from 'react'
import { Link } from 'react-router-dom'
import { Car, Pencil, Plus, Trash2 } from 'lucide-react'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import {
  BotaoIcone,
  CabecalhoPagina,
  CampoBusca,
  Carregando,
  CLASSE_LINHA,
  ErroCarregar,
  EstadoVazio,
  FiltroInativos,
  TabelaCard,
} from '@/components/shared/Pagina'
import { ConfirmarExclusaoDialog } from '@/components/shared/ConfirmarExclusaoDialog'
import { correspondeBusca } from '@/lib/formatos'
import { usePermissoes } from '@/hooks/usePermissoes'
import { useClientes, useVeiculoMutacoes, useVeiculos } from '@/features/clientes/hooks'
import { descricaoVeiculo, formatarPlaca, TIPO_VEICULO_LABEL, type Veiculo } from '@/types/domain'
import { VeiculoFormDialog } from './components/VeiculoFormDialog'

export function VeiculosPage() {
  const { data: veiculos, isLoading, isError, refetch } = useVeiculos()
  const { data: clientes } = useClientes()
  const { excluir } = useVeiculoMutacoes()
  const { podeCadastrar, podeExcluir } = usePermissoes()

  const [busca, setBusca] = React.useState('')
  const [mostrarInativos, setMostrarInativos] = React.useState(false)
  const [formAberto, setFormAberto] = React.useState(false)
  const [selecionado, setSelecionado] = React.useState<Veiculo | null>(null)
  const [excluindo, setExcluindo] = React.useState<Veiculo | null>(null)

  const nomeCliente = React.useMemo(() => new Map((clientes ?? []).map((c) => [c.id, c.nome])), [clientes])

  const filtrados = React.useMemo(
    () =>
      (veiculos ?? [])
        .filter((v) => {
          if (!mostrarInativos && !v.ativo) return false
          return correspondeBusca(busca, [v.placa, v.marca, v.modelo, v.versao, v.chassi, v.cor, nomeCliente.get(v.cliente_id)])
        })
        .sort((a, b) => (a.placa ?? 'ZZZ').localeCompare(b.placa ?? 'ZZZ')),
    [veiculos, busca, mostrarInativos, nomeCliente],
  )

  return (
    <div className="flex flex-col gap-4">
      <CabecalhoPagina
        titulo="Veículos"
        descricao="Todos os veículos atendidos, com o dono de cada um."
        acoes={
          podeCadastrar && (
            <Button
              onClick={() => {
                setSelecionado(null)
                setFormAberto(true)
              }}
            >
              <Plus />
              Novo veículo
            </Button>
          )
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <CampoBusca valor={busca} onChange={setBusca} placeholder="Buscar por placa, modelo, chassi ou dono…" />
        <FiltroInativos marcado={mostrarInativos} onChange={setMostrarInativos} />
      </div>

      {isLoading ? (
        <Carregando />
      ) : isError ? (
        <ErroCarregar onTentar={() => void refetch()} />
      ) : filtrados.length === 0 ? (
        <EstadoVazio
          icone={Car}
          titulo={veiculos?.length ? 'Nenhum veículo com essa busca' : 'Nenhum veículo cadastrado ainda'}
          descricao={veiculos?.length ? 'Tente a placa sem o traço ou parte do modelo.' : 'Veículos também podem ser cadastrados junto com o cliente.'}
        />
      ) : (
        <>
          <TabelaCard
            colunas={[
              { titulo: 'Placa' },
              { titulo: 'Veículo' },
              { titulo: 'Dono' },
              { titulo: 'Km', className: 'text-right' },
              { titulo: 'Situação' },
              { titulo: 'Ações', className: 'text-right' },
            ]}
          >
            {filtrados.map((v) => (
              <tr key={v.id} className={CLASSE_LINHA}>
                <td className="whitespace-nowrap px-4 py-3 font-mono font-semibold text-slate-800">{formatarPlaca(v.placa)}</td>
                <td className="px-4 py-3">
                  <p className="text-slate-800">{descricaoVeiculo(v)}</p>
                  <p className="text-xs text-slate-400">{[TIPO_VEICULO_LABEL[v.tipo], v.cor].filter(Boolean).join(' · ')}</p>
                </td>
                <td className="px-4 py-3">
                  <Link to={`/clientes/${v.cliente_id}`} className="text-brand-700 hover:underline">
                    {nomeCliente.get(v.cliente_id) ?? 'Ver cliente'}
                  </Link>
                </td>
                <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-slate-500">
                  {v.km_atual !== null ? v.km_atual.toLocaleString('pt-BR') : '—'}
                </td>
                <td className="px-4 py-3">
                  <Badge variant={v.ativo ? 'success' : 'neutral'}>{v.ativo ? 'Ativo' : 'Inativo'}</Badge>
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center justify-end gap-1">
                    {podeCadastrar && (
                      <BotaoIcone
                        icone={Pencil}
                        rotulo="Editar veículo"
                        onClick={() => {
                          setSelecionado(v)
                          setFormAberto(true)
                        }}
                      />
                    )}
                    {podeExcluir && <BotaoIcone icone={Trash2} rotulo="Excluir veículo" tom="perigo" onClick={() => setExcluindo(v)} />}
                  </div>
                </td>
              </tr>
            ))}
          </TabelaCard>
          <p className="text-xs text-slate-400">
            {filtrados.length} de {veiculos?.length ?? 0} veículos
          </p>
        </>
      )}

      <VeiculoFormDialog open={formAberto} onOpenChange={setFormAberto} veiculo={selecionado} />
      <ConfirmarExclusaoDialog
        open={Boolean(excluindo)}
        onOpenChange={(aberto) => !aberto && setExcluindo(null)}
        titulo="Excluir veículo?"
        alvo={excluindo ? `${formatarPlaca(excluindo.placa)} — ${excluindo.modelo}` : ''}
        onConfirmar={() => excluir.mutateAsync(excluindo!.id)}
        mensagemSucesso="Veículo excluído."
      />
    </div>
  )
}
