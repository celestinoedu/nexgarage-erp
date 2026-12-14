import * as React from 'react'
import { HardHat, KeyRound, Pencil, Plus, Trash2 } from 'lucide-react'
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
import { correspondeBusca, formatarMoeda, formatarPercentual, formatarTelefone } from '@/lib/formatos'
import { usePermissoes } from '@/hooks/usePermissoes'
import { FUNCAO_COLABORADOR_LABEL, type Colaborador } from '@/types/domain'
import { useColaboradorMutacoes, useColaboradores, useColaboradoresPrivado } from './hooks'
import { ColaboradorFormDialog } from './components/ColaboradorFormDialog'

export function ColaboradoresPage() {
  const { data: colaboradores, isLoading, isError, refetch } = useColaboradores()
  const { data: privados } = useColaboradoresPrivado()
  const { excluir } = useColaboradorMutacoes()
  const { podeGerirEquipe, podeVerDadosPrivados, podeExcluir } = usePermissoes()

  const [busca, setBusca] = React.useState('')
  const [mostrarInativos, setMostrarInativos] = React.useState(false)
  const [formAberto, setFormAberto] = React.useState(false)
  const [selecionado, setSelecionado] = React.useState<Colaborador | null>(null)
  const [excluindo, setExcluindo] = React.useState<Colaborador | null>(null)

  const filtrados = React.useMemo(
    () =>
      (colaboradores ?? []).filter((c) => {
        if (!mostrarInativos && !c.ativo) return false
        return correspondeBusca(busca, [c.nome, FUNCAO_COLABORADOR_LABEL[c.funcao], c.telefone, c.email])
      }),
    [colaboradores, busca, mostrarInativos],
  )

  const podeEditar = podeGerirEquipe || podeVerDadosPrivados

  return (
    <div className="flex flex-col gap-4">
      <CabecalhoPagina
        titulo="Colaboradores"
        descricao="Equipe da oficina — quem executa cada serviço e recebe comissão."
        acoes={
          podeGerirEquipe && (
            <Button
              variant="accent"
              onClick={() => {
                setSelecionado(null)
                setFormAberto(true)
              }}
            >
              <Plus />
              Novo colaborador
            </Button>
          )
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <CampoBusca valor={busca} onChange={setBusca} placeholder="Buscar por nome ou função…" />
        <FiltroInativos marcado={mostrarInativos} onChange={setMostrarInativos} />
      </div>

      {isLoading ? (
        <Carregando />
      ) : isError ? (
        <ErroCarregar onTentar={() => void refetch()} />
      ) : filtrados.length === 0 ? (
        <EstadoVazio
          icone={HardHat}
          titulo={colaboradores?.length ? 'Ninguém encontrado com essa busca' : 'Nenhum colaborador cadastrado ainda'}
          descricao={colaboradores?.length ? undefined : 'Cadastre os mecânicos para atribuir serviços e calcular comissões.'}
        />
      ) : (
        <TabelaCard
          colunas={[
            { titulo: 'Nome' },
            { titulo: 'Função' },
            { titulo: 'Contato' },
            ...(podeVerDadosPrivados
              ? [
                  { titulo: 'Salário', className: 'text-right' },
                  { titulo: 'Comissão serv./peças', className: 'text-right' },
                ]
              : []),
            { titulo: 'Situação' },
            { titulo: 'Ações', className: 'text-right' },
          ]}
        >
          {filtrados.map((c) => {
            const p = privados?.get(c.id)
            return (
              <tr key={c.id} className={CLASSE_LINHA}>
                <td className="px-4 py-3">
                  <p className="flex items-center gap-1.5 font-medium text-slate-800">
                    {c.nome}
                    {c.profile_id && (
                      <span title="Tem acesso ao sistema" className="text-brand-600">
                        <KeyRound size={13} aria-label="Tem acesso ao sistema" />
                      </span>
                    )}
                  </p>
                </td>
                <td className="px-4 py-3 text-slate-600">{FUNCAO_COLABORADOR_LABEL[c.funcao]}</td>
                <td className="whitespace-nowrap px-4 py-3 text-slate-500">{formatarTelefone(c.telefone) || c.email || '—'}</td>
                {podeVerDadosPrivados && (
                  <>
                    <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-slate-500">
                      {p?.salario !== null && p?.salario !== undefined ? formatarMoeda(p.salario) : '—'}
                    </td>
                    <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-slate-500">
                      {p?.comissao_servicos_pct !== null && p?.comissao_servicos_pct !== undefined ? formatarPercentual(p.comissao_servicos_pct) : 'Padrão'}
                      {' / '}
                      {p?.comissao_produtos_pct !== null && p?.comissao_produtos_pct !== undefined ? formatarPercentual(p.comissao_produtos_pct) : 'Padrão'}
                    </td>
                  </>
                )}
                <td className="px-4 py-3">
                  <Badge variant={c.ativo ? 'success' : 'neutral'}>{c.ativo ? 'Ativo' : 'Inativo'}</Badge>
                </td>
                <td className="px-4 py-3">
                  <div className="flex items-center justify-end gap-1">
                    {podeEditar && (
                      <BotaoIcone
                        icone={Pencil}
                        rotulo="Editar colaborador"
                        onClick={() => {
                          setSelecionado(c)
                          setFormAberto(true)
                        }}
                      />
                    )}
                    {podeExcluir && <BotaoIcone icone={Trash2} rotulo="Excluir colaborador" tom="perigo" onClick={() => setExcluindo(c)} />}
                  </div>
                </td>
              </tr>
            )
          })}
        </TabelaCard>
      )}

      <ColaboradorFormDialog
        open={formAberto}
        onOpenChange={setFormAberto}
        colaborador={selecionado}
        privado={selecionado ? privados?.get(selecionado.id) : null}
      />
      <ConfirmarExclusaoDialog
        open={Boolean(excluindo)}
        onOpenChange={(a) => !a && setExcluindo(null)}
        titulo="Excluir colaborador?"
        alvo={excluindo?.nome ?? ''}
        aviso={'Os dados de remuneração também serão apagados. Se ele já executou serviços, prefira desmarcar "Ativo".'}
        onConfirmar={() => excluir.mutateAsync(excluindo!.id)}
        mensagemSucesso="Colaborador excluído."
      />
    </div>
  )
}
