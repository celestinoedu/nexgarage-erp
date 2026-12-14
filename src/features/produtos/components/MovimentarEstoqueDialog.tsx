import * as React from 'react'
import { toast } from 'sonner'
import { Loader2 } from 'lucide-react'
import { format, parseISO } from 'date-fns'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Alternador, Campo, Carregando } from '@/components/shared/Pagina'
import { formatarMoeda, formatarQuantidade, lerNumero, numeroParaCampo } from '@/lib/formatos'
import { usePermissoes } from '@/hooks/usePermissoes'
import { useConfiguracoes } from '@/hooks/useConfiguracoes'
import { cn } from '@/lib/utils'
import { TIPO_MOVIMENTO_LABEL, type Produto } from '@/types/domain'
import { useLancarMovimento, useMovimentosProduto } from '../hooks'

type Operacao = 'entrada' | 'contagem' | 'saida'

const OPERACOES: { valor: Operacao; rotulo: string }[] = [
  { valor: 'entrada', rotulo: 'Entrada' },
  { valor: 'saida', rotulo: 'Saída avulsa' },
  { valor: 'contagem', rotulo: 'Contagem' },
]

/**
 * Movimentação manual de estoque. Três jeitos de pensar, um só registro:
 * - Entrada: chegou mercadoria (soma). Pode atualizar o custo do produto.
 * - Saída avulsa: perda, uso interno, brinde (subtrai). Peças usadas em OS
 *   saem sozinhas pela OS (Fase 2) — não precisa lançar aqui.
 * - Contagem: a pessoa conta a prateleira e informa quanto TEM; o sistema
 *   lança a diferença como ajuste de inventário.
 */
export function MovimentarEstoqueDialog({
  open,
  onOpenChange,
  produto,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  produto: Produto | null
}) {
  const lancar = useLancarMovimento()
  const { podeVerCustos } = usePermissoes()
  const { data: config } = useConfiguracoes()
  const [operacao, setOperacao] = React.useState<Operacao>('entrada')
  const [quantidade, setQuantidade] = React.useState('')
  const [custo, setCusto] = React.useState('')
  const [atualizarCusto, setAtualizarCusto] = React.useState(true)
  const [observacao, setObservacao] = React.useState('')
  const [erro, setErro] = React.useState<string | null>(null)

  React.useEffect(() => {
    if (!open || !produto) return
    setOperacao('entrada')
    setQuantidade('')
    setCusto(numeroParaCampo(produto.preco_custo))
    setAtualizarCusto(true)
    setObservacao('')
    setErro(null)
  }, [open, produto])

  if (!produto) return null
  const atual = produto.estoque_atual
  const qtd = lerNumero(quantidade)
  const delta = qtd === null ? null : operacao === 'entrada' ? qtd : operacao === 'saida' ? -qtd : qtd - atual
  const novoSaldo = delta === null ? null : atual + delta

  async function salvar(e: React.FormEvent) {
    e.preventDefault()
    if (qtd === null || qtd < 0 || (operacao !== 'contagem' && qtd === 0)) {
      setErro(operacao === 'contagem' ? 'Informe quantas unidades você contou.' : 'Informe uma quantidade maior que zero.')
      return
    }
    if (novoSaldo !== null && novoSaldo < 0 && config && !config.permite_estoque_negativo) {
      setErro('A oficina não permite estoque negativo (Configurações → Preferências). Confira a quantidade.')
      return
    }
    if (delta === 0) {
      setErro('A contagem é igual ao saldo atual — nada para ajustar.')
      return
    }
    const custoNum = lerNumero(custo)
    try {
      await lancar.mutateAsync({
        produto_id: produto!.id,
        tipo: operacao === 'contagem' ? 'ajuste' : operacao,
        quantidade: delta!,
        custo_unitario: operacao === 'entrada' && podeVerCustos ? custoNum : null,
        observacao: observacao.trim() || null,
        atualizarCusto: operacao === 'entrada' && podeVerCustos && atualizarCusto,
      })
      toast.success(`Estoque de ${produto!.descricao} atualizado: ${formatarQuantidade(novoSaldo)} ${produto!.unidade}.`)
      onOpenChange(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível movimentar agora.')
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Movimentar estoque</DialogTitle>
          <DialogDescription>
            {produto.descricao} — hoje: <strong className="text-slate-800">{formatarQuantidade(atual)} {produto.unidade}</strong>
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={salvar} className="flex flex-col gap-4" noValidate>
          <Alternador<Operacao> opcoes={OPERACOES} valor={operacao} onChange={(o) => { setOperacao(o); setErro(null) }} />
          <Campo
            id="mov-quantidade"
            rotulo={operacao === 'contagem' ? 'Quantidade contada na prateleira' : 'Quantidade'}
            erro={erro ?? undefined}
          >
            <Input id="mov-quantidade" autoFocus inputMode="decimal" value={quantidade} onChange={(e) => { setQuantidade(e.target.value); setErro(null) }} />
          </Campo>
          {operacao === 'entrada' && podeVerCustos && (
            <div className="flex flex-col gap-2">
              <Campo id="mov-custo" rotulo="Custo unitário (R$)">
                <Input id="mov-custo" inputMode="decimal" value={custo} onChange={(e) => setCusto(e.target.value)} />
              </Campo>
              <label className="flex items-center gap-2 text-sm text-slate-600">
                <input type="checkbox" className="size-4 rounded border-slate-300 accent-brand-600" checked={atualizarCusto} onChange={(e) => setAtualizarCusto(e.target.checked)} />
                Atualizar o custo do produto com este valor
              </label>
            </div>
          )}
          <Campo id="mov-obs" rotulo="Observação (opcional)">
            <Input
              id="mov-obs"
              placeholder={operacao === 'entrada' ? 'Ex.: NF 1234 — Distribuidora X' : operacao === 'saida' ? 'Ex.: avaria, uso interno' : 'Ex.: inventário de dezembro'}
              value={observacao}
              onChange={(e) => setObservacao(e.target.value)}
            />
          </Campo>
          {novoSaldo !== null && delta !== 0 && (
            <p className={cn('rounded-xl px-3 py-2 text-sm', novoSaldo < 0 ? 'bg-warning-100 text-warning-700' : 'bg-slate-50 text-slate-600')}>
              Saldo depois: <strong>{formatarQuantidade(novoSaldo)} {produto.unidade}</strong>
              {' '}({delta! > 0 ? '+' : ''}{formatarQuantidade(delta)})
              {novoSaldo < 0 && ' — o estoque ficará negativo.'}
            </p>
          )}
          <DialogFooter className="mt-0">
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={lancar.isPending}>
              {lancar.isPending && <Loader2 className="animate-spin" />}
              Registrar
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}

export function HistoricoEstoqueDialog({
  open,
  onOpenChange,
  produto,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  produto: Produto | null
}) {
  const { data: movimentos, isLoading } = useMovimentosProduto(open ? (produto?.id ?? null) : null)
  const { podeVerCustos } = usePermissoes()

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>Histórico de estoque</DialogTitle>
          <DialogDescription>
            {produto?.descricao} — saldo atual: {formatarQuantidade(produto?.estoque_atual)} {produto?.unidade}
          </DialogDescription>
        </DialogHeader>
        {isLoading ? (
          <Carregando />
        ) : !movimentos?.length ? (
          <p className="py-8 text-center text-sm text-slate-400">Nenhuma movimentação registrada.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-sm">
              <thead className="border-b border-slate-100 text-xs text-slate-400">
                <tr>
                  <th className="py-2 pr-3">Data</th>
                  <th className="py-2 pr-3">Tipo</th>
                  <th className="py-2 pr-3 text-right">Qtd.</th>
                  {podeVerCustos && <th className="py-2 pr-3 text-right">Custo un.</th>}
                  <th className="py-2">Observação</th>
                </tr>
              </thead>
              <tbody>
                {movimentos.map((m) => (
                  <tr key={m.id} className="border-b border-slate-50 last:border-0">
                    <td className="whitespace-nowrap py-2 pr-3 text-slate-500">{format(parseISO(m.created_at), 'dd/MM/yyyy HH:mm')}</td>
                    <td className="whitespace-nowrap py-2 pr-3 text-slate-700">{TIPO_MOVIMENTO_LABEL[m.tipo]}</td>
                    <td className={cn('whitespace-nowrap py-2 pr-3 text-right font-medium tabular-nums', m.quantidade > 0 ? 'text-success-700' : 'text-danger-700')}>
                      {m.quantidade > 0 ? '+' : ''}
                      {formatarQuantidade(m.quantidade)}
                    </td>
                    {podeVerCustos && (
                      <td className="whitespace-nowrap py-2 pr-3 text-right tabular-nums text-slate-500">
                        {m.custo_unitario !== null ? formatarMoeda(m.custo_unitario) : '—'}
                      </td>
                    )}
                    <td className="py-2 text-slate-500">{m.observacao ?? '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </DialogContent>
    </Dialog>
  )
}
