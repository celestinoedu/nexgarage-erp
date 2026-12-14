import * as React from 'react'
import { useSearchParams } from 'react-router-dom'
import { AlertTriangle, ArrowLeftRight, Download, History, Package, Pencil, Plus, Trash2 } from 'lucide-react'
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
import { correspondeBusca, formatarMoeda, formatarPercentual, formatarQuantidade } from '@/lib/formatos'
import { baixarCsv, formatarNumeroCsv } from '@/lib/csv'
import { usePermissoes } from '@/hooks/usePermissoes'
import { cn } from '@/lib/utils'
import { estoqueBaixo, margemSobreCusto, type Produto } from '@/types/domain'
import { useProdutoMutacoes, useProdutos } from './hooks'
import { ProdutoFormDialog } from './components/ProdutoFormDialog'
import { HistoricoEstoqueDialog, MovimentarEstoqueDialog } from './components/MovimentarEstoqueDialog'

export function ProdutosPage() {
  const [params, setParams] = useSearchParams()
  const { data: produtos, isLoading, isError, refetch } = useProdutos()
  const { excluir } = useProdutoMutacoes()
  const { podeCadastrar, podeExcluir, podeVerCustos } = usePermissoes()

  const [busca, setBusca] = React.useState('')
  const [categoria, setCategoria] = React.useState('')
  const [mostrarInativos, setMostrarInativos] = React.useState(false)
  const soBaixo = params.get('filtro') === 'estoque-baixo'
  const [formAberto, setFormAberto] = React.useState(false)
  const [selecionado, setSelecionado] = React.useState<Produto | null>(null)
  const [movimentando, setMovimentando] = React.useState<Produto | null>(null)
  const [historico, setHistorico] = React.useState<Produto | null>(null)
  const [excluindo, setExcluindo] = React.useState<Produto | null>(null)

  const categorias = React.useMemo(
    () => [...new Set((produtos ?? []).map((p) => p.categoria).filter((c): c is string => Boolean(c)))].sort(),
    [produtos],
  )
  const totalBaixo = React.useMemo(() => (produtos ?? []).filter(estoqueBaixo).length, [produtos])

  const filtrados = React.useMemo(
    () =>
      (produtos ?? []).filter((p) => {
        if (!mostrarInativos && !p.ativo) return false
        if (categoria && p.categoria !== categoria) return false
        if (soBaixo && !estoqueBaixo(p)) return false
        return correspondeBusca(busca, [p.descricao, p.codigo, p.referencia, p.codigo_barras, p.marca, p.aplicacao])
      }),
    [produtos, busca, categoria, mostrarInativos, soBaixo],
  )

  // Produto aberto num diálogo sempre com o saldo mais recente da lista.
  const atual = (p: Produto | null) => (p ? (produtos?.find((x) => x.id === p.id) ?? p) : null)

  function exportar() {
    const linhas: (string | number)[][] = [
      ['Código', 'Referência', 'Descrição', 'Marca', 'Categoria', 'Unidade', 'Estoque', 'Mínimo', ...(podeVerCustos ? ['Custo'] : []), 'Venda', 'Localização'],
      ...filtrados.map((p) => [
        p.codigo ?? '',
        p.referencia ?? '',
        p.descricao,
        p.marca ?? '',
        p.categoria ?? '',
        p.unidade,
        formatarQuantidade(p.estoque_atual),
        formatarQuantidade(p.estoque_minimo),
        ...(podeVerCustos ? [formatarNumeroCsv(p.preco_custo)] : []),
        formatarNumeroCsv(p.preco_venda),
        p.localizacao ?? '',
      ]),
    ]
    baixarCsv('produtos-nexgarage.csv', linhas)
  }

  return (
    <div className="flex flex-col gap-4">
      <CabecalhoPagina
        titulo="Produtos e estoque"
        descricao="Peças, fluidos e acessórios — com saldo, mínimo e histórico de cada um."
        acoes={
          <>
            {filtrados.length > 0 && (
              <Button variant="secondary" onClick={exportar}>
                <Download />
                Exportar planilha
              </Button>
            )}
            {podeCadastrar && (
              <Button
                variant="accent"
                onClick={() => {
                  setSelecionado(null)
                  setFormAberto(true)
                }}
              >
                <Plus />
                Novo produto
              </Button>
            )}
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-3">
        <CampoBusca valor={busca} onChange={setBusca} placeholder="Buscar por descrição, código, referência ou aplicação…" />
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
        <button
          type="button"
          onClick={() => setParams(soBaixo ? {} : { filtro: 'estoque-baixo' })}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-xs font-medium transition-colors',
            soBaixo ? 'border-warning-500 bg-warning-100 text-warning-700' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50',
          )}
        >
          <AlertTriangle size={14} />
          Estoque baixo{totalBaixo > 0 && ` (${totalBaixo})`}
        </button>
        <FiltroInativos marcado={mostrarInativos} onChange={setMostrarInativos} />
      </div>

      {isLoading ? (
        <Carregando />
      ) : isError ? (
        <ErroCarregar onTentar={() => void refetch()} />
      ) : filtrados.length === 0 ? (
        <EstadoVazio
          icone={Package}
          titulo={produtos?.length ? 'Nenhum produto com esses filtros' : 'Nenhum produto cadastrado ainda'}
          descricao={produtos?.length ? undefined : 'Cadastre as peças e fluidos que você mais usa — eles entram rápido nos orçamentos.'}
        />
      ) : (
        <>
          <TabelaCard
            colunas={[
              { titulo: 'Produto' },
              { titulo: 'Categoria' },
              { titulo: 'Estoque', className: 'text-right' },
              ...(podeVerCustos ? [{ titulo: 'Custo', className: 'text-right' }] : []),
              { titulo: 'Venda', className: 'text-right' },
              ...(podeVerCustos ? [{ titulo: 'Margem', className: 'text-right' }] : []),
              { titulo: 'Ações', className: 'text-right' },
            ]}
          >
            {filtrados.map((p) => {
              const baixo = estoqueBaixo(p)
              return (
                <tr key={p.id} className={CLASSE_LINHA}>
                  <td className="px-4 py-3">
                    <p className="font-medium text-slate-800">
                      {p.descricao}
                      {!p.ativo && <Badge className="ml-2">Inativo</Badge>}
                    </p>
                    <p className="text-xs text-slate-400">
                      {[p.codigo && `Cód. ${p.codigo}`, p.referencia && `Ref. ${p.referencia}`, p.marca, p.localizacao && `Local: ${p.localizacao}`]
                        .filter(Boolean)
                        .join(' · ') || '—'}
                    </p>
                  </td>
                  <td className="px-4 py-3 text-slate-500">{p.categoria ?? '—'}</td>
                  <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums">
                    {p.controla_estoque ? (
                      <span className={cn('font-medium', p.estoque_atual < 0 ? 'text-danger-700' : baixo ? 'text-warning-700' : 'text-slate-700')}>
                        {baixo && <AlertTriangle size={13} className="mr-1 inline -translate-y-px" />}
                        {formatarQuantidade(p.estoque_atual)} {p.unidade}
                      </span>
                    ) : (
                      <span className="text-xs text-slate-400">Sob encomenda</span>
                    )}
                  </td>
                  {podeVerCustos && (
                    <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-slate-500">{formatarMoeda(p.preco_custo)}</td>
                  )}
                  <td className="whitespace-nowrap px-4 py-3 text-right font-medium tabular-nums text-slate-800">{formatarMoeda(p.preco_venda)}</td>
                  {podeVerCustos && (
                    <td className="whitespace-nowrap px-4 py-3 text-right tabular-nums text-slate-500">
                      {formatarPercentual(margemSobreCusto(p.preco_custo, p.preco_venda))}
                    </td>
                  )}
                  <td className="px-4 py-3">
                    <div className="flex items-center justify-end gap-1">
                      {podeCadastrar && p.controla_estoque && (
                        <BotaoIcone icone={ArrowLeftRight} rotulo="Movimentar estoque" tom="marca" onClick={() => setMovimentando(p)} />
                      )}
                      {p.controla_estoque && <BotaoIcone icone={History} rotulo="Histórico de estoque" onClick={() => setHistorico(p)} />}
                      {podeCadastrar && (
                        <BotaoIcone
                          icone={Pencil}
                          rotulo="Editar produto"
                          onClick={() => {
                            setSelecionado(p)
                            setFormAberto(true)
                          }}
                        />
                      )}
                      {podeExcluir && <BotaoIcone icone={Trash2} rotulo="Excluir produto" tom="perigo" onClick={() => setExcluindo(p)} />}
                    </div>
                  </td>
                </tr>
              )
            })}
          </TabelaCard>
          <p className="text-xs text-slate-400">
            {filtrados.length} de {produtos?.length ?? 0} produtos
            {podeVerCustos &&
              ` · Valor em estoque (custo): ${formatarMoeda(
                filtrados.reduce((t, p) => t + (p.controla_estoque && p.estoque_atual > 0 ? p.estoque_atual * p.preco_custo : 0), 0),
              )}`}
          </p>
        </>
      )}

      <ProdutoFormDialog open={formAberto} onOpenChange={setFormAberto} produto={selecionado} />
      <MovimentarEstoqueDialog open={Boolean(movimentando)} onOpenChange={(a) => !a && setMovimentando(null)} produto={atual(movimentando)} />
      <HistoricoEstoqueDialog open={Boolean(historico)} onOpenChange={(a) => !a && setHistorico(null)} produto={atual(historico)} />
      <ConfirmarExclusaoDialog
        open={Boolean(excluindo)}
        onOpenChange={(a) => !a && setExcluindo(null)}
        titulo="Excluir produto?"
        alvo={excluindo?.descricao ?? ''}
        onConfirmar={() => excluir.mutateAsync(excluindo!.id)}
        mensagemSucesso="Produto excluído."
      />
    </div>
  )
}
