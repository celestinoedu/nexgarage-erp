import * as React from 'react'
import { useNavigate } from 'react-router-dom'
import { MessageCircle, Pencil, Plus, Trash2, Users } from 'lucide-react'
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
import { correspondeBusca, formatarDocumento, formatarTelefone, linkWhatsapp } from '@/lib/formatos'
import { usePermissoes } from '@/hooks/usePermissoes'
import { formatarPlaca, type Cliente } from '@/types/domain'
import { useClienteMutacoes, useClientes, useVeiculosPorCliente } from './hooks'
import { ClienteFormDialog } from './components/ClienteFormDialog'

export function ClientesPage() {
  const navigate = useNavigate()
  const { data: clientes, isLoading, isError, refetch } = useClientes()
  const veiculosPorCliente = useVeiculosPorCliente()
  const { excluir } = useClienteMutacoes()
  const { podeCadastrar, podeExcluir } = usePermissoes()

  const [busca, setBusca] = React.useState('')
  const [mostrarInativos, setMostrarInativos] = React.useState(false)
  const [formAberto, setFormAberto] = React.useState(false)
  const [selecionado, setSelecionado] = React.useState<Cliente | null>(null)
  const [excluindo, setExcluindo] = React.useState<Cliente | null>(null)

  const filtrados = React.useMemo(
    () =>
      (clientes ?? []).filter((c) => {
        if (!mostrarInativos && !c.ativo) return false
        const placas = (veiculosPorCliente.get(c.id) ?? []).flatMap((v) => [v.placa, v.modelo])
        return correspondeBusca(busca, [c.nome, c.nome_fantasia, c.documento, c.telefone, c.whatsapp, c.email, ...placas])
      }),
    [clientes, veiculosPorCliente, busca, mostrarInativos],
  )

  function novo() {
    setSelecionado(null)
    setFormAberto(true)
  }

  return (
    <div className="flex flex-col gap-4">
      <CabecalhoPagina
        titulo="Clientes"
        descricao="Quem traz o carro para a oficina — e todos os veículos de cada um."
        acoes={
          podeCadastrar && (
            <Button variant="accent" onClick={novo}>
              <Plus />
              Novo cliente
            </Button>
          )
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <CampoBusca valor={busca} onChange={setBusca} placeholder="Buscar por nome, CPF/CNPJ, telefone ou placa…" />
        <FiltroInativos marcado={mostrarInativos} onChange={setMostrarInativos} />
      </div>

      {isLoading ? (
        <Carregando />
      ) : isError ? (
        <ErroCarregar onTentar={() => void refetch()} />
      ) : filtrados.length === 0 ? (
        <EstadoVazio
          icone={Users}
          titulo={clientes?.length ? 'Não encontramos nenhum cliente com essa busca' : 'Nenhum cliente cadastrado ainda'}
          descricao={clientes?.length ? 'Tente parte do nome, o telefone ou a placa do carro.' : 'Cadastre o primeiro cliente — dá para incluir o carro dele no mesmo passo.'}
          acao={
            podeCadastrar &&
            !clientes?.length && (
              <Button onClick={novo}>
                <Plus />
                Cadastrar cliente
              </Button>
            )
          }
        />
      ) : (
        <>
          <TabelaCard
            colunas={[
              { titulo: 'Cliente' },
              { titulo: 'CPF/CNPJ' },
              { titulo: 'Contato' },
              { titulo: 'Veículos' },
              { titulo: 'Situação' },
              { titulo: 'Ações', className: 'text-right' },
            ]}
          >
            {filtrados.map((c) => {
              const veiculos = veiculosPorCliente.get(c.id) ?? []
              const zap = linkWhatsapp(c.whatsapp ?? c.telefone)
              return (
                <tr key={c.id} onClick={() => navigate(`/clientes/${c.id}`)} className={`${CLASSE_LINHA} cursor-pointer`}>
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-800">{c.nome}</p>
                    {c.nome_fantasia && <p className="text-xs text-slate-400">{c.nome_fantasia}</p>}
                  </td>
                  <td className="whitespace-nowrap px-4 py-3 text-slate-500">{formatarDocumento(c.documento)}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-slate-500">
                    <span className="flex items-center gap-2">
                      {formatarTelefone(c.whatsapp ?? c.telefone) || '—'}
                      {zap && (
                        <a
                          href={zap}
                          target="_blank"
                          rel="noreferrer"
                          onClick={(e) => e.stopPropagation()}
                          className="rounded-md p-1 text-success-500 hover:bg-success-100"
                          aria-label={`Conversar com ${c.nome} no WhatsApp`}
                          title="Abrir WhatsApp"
                        >
                          <MessageCircle size={15} />
                        </a>
                      )}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    {veiculos.length === 0 ? (
                      <span className="text-slate-400">—</span>
                    ) : (
                      <div className="flex flex-wrap gap-1">
                        {veiculos.slice(0, 3).map((v) => (
                          <Badge key={v.id} variant="neutral" className="font-mono" title={v.modelo}>
                            {v.placa ? formatarPlaca(v.placa) : v.modelo}
                          </Badge>
                        ))}
                        {veiculos.length > 3 && <Badge variant="neutral">+{veiculos.length - 3}</Badge>}
                      </div>
                    )}
                  </td>
                  <td className="px-4 py-3">
                    <Badge variant={c.ativo ? 'success' : 'neutral'}>{c.ativo ? 'Ativo' : 'Inativo'}</Badge>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1">
                      {podeCadastrar && (
                        <BotaoIcone
                          icone={Pencil}
                          rotulo="Editar cliente"
                          onClick={(e) => {
                            e.stopPropagation()
                            setSelecionado(c)
                            setFormAberto(true)
                          }}
                        />
                      )}
                      {podeExcluir && (
                        <BotaoIcone
                          icone={Trash2}
                          rotulo="Excluir cliente"
                          tom="perigo"
                          onClick={(e) => {
                            e.stopPropagation()
                            setExcluindo(c)
                          }}
                        />
                      )}
                    </div>
                  </td>
                </tr>
              )
            })}
          </TabelaCard>
          <p className="text-xs text-slate-400">
            {filtrados.length} de {clientes?.length ?? 0} clientes
          </p>
        </>
      )}

      <ClienteFormDialog
        open={formAberto}
        onOpenChange={setFormAberto}
        cliente={selecionado}
        onCriado={(c) => navigate(`/clientes/${c.id}`)}
      />
      <ConfirmarExclusaoDialog
        open={Boolean(excluindo)}
        onOpenChange={(aberto) => !aberto && setExcluindo(null)}
        titulo="Excluir cliente?"
        alvo={excluindo?.nome ?? ''}
        aviso={'Só é possível excluir clientes sem veículos ou serviços registrados. Se ele já foi atendido, desmarque "Ativo" na edição.'}
        onConfirmar={() => excluir.mutateAsync(excluindo!.id)}
        mensagemSucesso="Cliente excluído."
      />
    </div>
  )
}
