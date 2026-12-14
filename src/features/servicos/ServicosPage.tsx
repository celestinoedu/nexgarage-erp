import * as React from 'react'
import { Pencil, Plus, Trash2, Wrench } from 'lucide-react'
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
  Selecao,
  TabelaCard,
} from '@/components/shared/Pagina'
import { ConfirmarExclusaoDialog } from '@/components/shared/ConfirmarExclusaoDialog'
import { correspondeBusca, formatarMoeda, formatarPercentual } from '@/lib/formatos'
import { usePermissoes } from '@/hooks/usePermissoes'
import type { Servico } from '@/types/domain'
import { useServicoMutacoes, useServicos } from './hooks'
import { ServicoFormDialog } from './components/ServicoFormDialog'

/** Tempo em horas decimais → "1h30". */
function formatarTempo(horas: number | null): string {
  if (horas === null || horas === undefined) return '—'
  const h = Math.floor(horas)
  const m = Math.round((horas - h) * 60)
  return m ? `${h}h${String(m).padStart(2, '0')}` : `${h}h`
}

export function ServicosPage() {
  const { data: servicos, isLoading, isError, refetch } = useServicos()
  const { excluir } = useServicoMutacoes()
  const { podeCadastrar, podeExcluir } = usePermissoes()

  const [busca, setBusca] = React.useState('')
  const [categoria, setCategoria] = React.useState('')
  const [mostrarInativos, setMostrarInativos] = React.useState(false)
  const [formAberto, setFormAberto] = React.useState(false)
  const [selecionado, setSelecionado] = React.useState<Servico | null>(null)
  const [excluindo, setExcluindo] = React.useState<Servico | null>(null)

  const categorias = React.useMemo(
    () => [...new Set((servicos ?? []).map((s) => s.categoria).filter((c): c is string => Boolean(c)))].sort(),
    [servicos],
  )

  const filtrados = React.useMemo(
    () =>
      (servicos ?? []).filter((s) => {
        if (!mostrarInativos && !s.ativo) return false
        if (categoria && s.categoria !== categoria) return false
        return correspondeBusca(busca, [s.descricao, s.codigo, s.categoria])
      }),
    [servicos, busca, categoria, mostrarInativos],
  )

  return (
    <div className="flex flex-col gap-4">
      <CabecalhoPagina
        titulo="Serviços"
        descricao="Tabela de mão de obra da oficina: preço, tempo padrão e garantia."
        acoes={
          podeCadastrar && (
            <Button
              variant="accent"
              onClick={() => {
                setSelecionado(null)
                setFormAberto(true)
              }}
            >
              <Plus />
              Novo serviço
            </Button>
          )
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <CampoBusca valor={busca} onChange={setBusca} placeholder="Buscar serviço…" />
        {categorias.length > 0 && (
          <Selecao value={categoria} onChange={(e) => setCategoria(e.target.value)} className="w-full sm:w-48" aria-label="Filtrar por categoria">
            <option value="">Todas as categorias</option>
            {categorias.map((c) => (
              <option key={c} value={c}>
                {c}
              </option>
            ))}
          </Selecao>
        )}
        <FiltroInativos marcado={mostrarInativos} onChange={setMostrarInativos} />
      </div>

      {isLoading ? (
        <Carregando />
      ) : isError ? (
        <ErroCarregar onTentar={() => void refetch()} />
      ) : filtrados.length === 0 ? (
        <EstadoVazio
          icone={Wrench}
          titulo={servicos?.length ? 'Nenhum serviço com esses filtros' : 'Nenhum serviço cadastrado ainda'}
          descricao={servicos?.length ? undefined : 'Cadastre os serviços mais comuns: troca de óleo, alinhamento, revisão…'}
        />
      ) : (
        <TabelaCard
          colunas={[
            { titulo: 'Serviço' },
            { titulo: 'Categoria' },
            { titulo: 'Tempo', className: 'text-right' },
            { titulo: 'Garantia', className: 'text-right' },
            { titulo: 'Comissão', className: 'text-right' },
            { titulo: 'Preço', className: 'text-right' },
            { titulo: 'Ações', className: 'text-right' },
          ]}
        >
          {filtrados.map((s) => (
            <tr key={s.id} className={CLASSE_LINHA}>
              <td className="px-4 py-3">
                <p className="font-medium text-slate-800">
                  {s.descricao}
                  {!s.ativo && <Badge className="ml-2">Inativo</Badge>}
                </p>
                {s.codigo && <p className="text-xs text-slate-400">Cód. {s.codigo}</p>}
              </td>
              <td className="px-4 py-3 text-slate-500">{s.categoria ?? '—'}</td>
              <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-slate-500">{formatarTempo(s.tempo_padrao_horas)}</td>
              <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-slate-500">
                {s.garantia_dias !== null ? `${s.garantia_dias} dias` : 'Padrão'}
              </td>
              <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-slate-500">
                {s.comissao_percentual !== null ? formatarPercentual(s.comissao_percentual) : 'Padrão'}
              </td>
              <td className="whitespace-nowrap px-4 py-3 text-right font-medium tabular-nums text-slate-800">{formatarMoeda(s.preco)}</td>
              <td className="px-4 py-3">
                <div className="flex items-center justify-end gap-1">
                  {podeCadastrar && (
                    <BotaoIcone
                      icone={Pencil}
                      rotulo="Editar serviço"
                      onClick={() => {
                        setSelecionado(s)
                        setFormAberto(true)
                      }}
                    />
                  )}
                  {podeExcluir && <BotaoIcone icone={Trash2} rotulo="Excluir serviço" tom="perigo" onClick={() => setExcluindo(s)} />}
                </div>
              </td>
            </tr>
          ))}
        </TabelaCard>
      )}

      <ServicoFormDialog open={formAberto} onOpenChange={setFormAberto} servico={selecionado} />
      <ConfirmarExclusaoDialog
        open={Boolean(excluindo)}
        onOpenChange={(a) => !a && setExcluindo(null)}
        titulo="Excluir serviço?"
        alvo={excluindo?.descricao ?? ''}
        onConfirmar={() => excluir.mutateAsync(excluindo!.id)}
        mensagemSucesso="Serviço excluído."
      />
    </div>
  )
}
