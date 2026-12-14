import * as React from 'react'
import { Check, Loader2, Package, Plus, Trash2, Wrench, X } from 'lucide-react'
import { toast } from 'sonner'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Combobox, type ComboboxOption } from '@/components/shared/Combobox'
import { Alternador, Campo, Selecao } from '@/components/shared/Pagina'
import { cn } from '@/lib/utils'
import { formatarMoeda, formatarQuantidade, lerNumero, numeroParaCampo } from '@/lib/formatos'
import type { Item, Produto, TipoItem } from '@/types/domain'
import { useProdutos } from '@/features/produtos/hooks'
import { useServicos } from '@/features/servicos/hooks'
import { useColaboradores } from '@/features/colaboradores/hooks'
import { useMutacoesItens, type ItemPatch } from '../hooks'

interface ItensEditorProps {
  modo: 'orcamento' | 'os'
  donoId: string
  itens: Item[]
  /** Documento aberto e usuário com permissão de alterar. */
  editavel: boolean
  /** Mostra a coluna de situação (aprovado/aguardando/recusado). */
  mostrarSituacao?: boolean
}

/**
 * Peças e serviços de um orçamento ou OS. Cada alteração grava na hora
 * (ao sair do campo); totais e estoque são recalculados pelo banco.
 */
export function ItensEditor({ modo, donoId, itens, editavel, mostrarSituacao = false }: ItensEditorProps) {
  const { data: produtos } = useProdutos()
  const { data: servicos } = useServicos()
  const { data: colaboradores } = useColaboradores()
  const { adicionar } = useMutacoesItens()
  const [escolha, setEscolha] = React.useState<string | null>(null)
  const [complemento, setComplemento] = React.useState(false)
  const [avulsoAberto, setAvulsoAberto] = React.useState(false)

  const mapaProdutos = React.useMemo(() => new Map((produtos ?? []).map((p) => [p.id, p])), [produtos])

  const opcoes: ComboboxOption[] = React.useMemo(() => {
    const lista: ComboboxOption[] = []
    for (const s of servicos ?? []) {
      if (!s.ativo) continue
      lista.push({
        value: `s:${s.id}`,
        label: [s.descricao, s.codigo].filter(Boolean).join(' · '),
        hint: <span className="shrink-0 text-xs text-slate-400">Serviço · {formatarMoeda(s.preco)}</span>,
      })
    }
    for (const p of produtos ?? []) {
      if (!p.ativo) continue
      lista.push({
        value: `p:${p.id}`,
        label: [p.descricao, p.codigo, p.referencia, p.marca].filter(Boolean).join(' · '),
        hint: (
          <span className="shrink-0 text-xs text-slate-400">
            Peça · {formatarMoeda(p.preco_venda)}
            {p.controla_estoque && ` · ${formatarQuantidade(p.estoque_atual)} ${p.unidade}`}
          </span>
        ),
      })
    }
    return lista
  }, [produtos, servicos])

  const mecanicos = React.useMemo(() => (colaboradores ?? []).filter((c) => c.ativo), [colaboradores])
  const proximaPosicao = itens.reduce((max, i) => Math.max(max, i.posicao), 0) + 1
  const dono = modo === 'orcamento' ? { orcamento_id: donoId } : { ordem_servico_id: donoId }
  const aprovadoInicial = modo === 'os' ? (complemento ? null : true) : null

  async function incluir(valor: string) {
    setEscolha(valor)
    const [tipo, id] = valor.split(':')
    try {
      if (tipo === 'p') {
        const p = mapaProdutos.get(id)
        if (!p) return
        await adicionar.mutateAsync({
          ...dono,
          tipo: 'produto',
          produto_id: p.id,
          servico_id: null,
          descricao: p.descricao,
          quantidade: 1,
          valor_unitario: p.preco_venda,
          aprovado: aprovadoInicial,
          posicao: proximaPosicao,
        })
      } else {
        const s = (servicos ?? []).find((x) => x.id === id)
        if (!s) return
        await adicionar.mutateAsync({
          ...dono,
          tipo: 'servico',
          produto_id: null,
          servico_id: s.id,
          descricao: s.descricao,
          quantidade: 1,
          valor_unitario: s.preco,
          aprovado: aprovadoInicial,
          posicao: proximaPosicao,
        })
      }
    } catch (erro) {
      toast.error(erro instanceof Error ? erro.message : 'Não foi possível incluir o item.')
    } finally {
      setEscolha(null)
    }
  }

  const servicosDoc = itens.filter((i) => i.tipo === 'servico')
  const pecasDoc = itens.filter((i) => i.tipo === 'produto')

  return (
    <div className="flex flex-col gap-4">
      {editavel && (
        <div className="flex flex-col gap-2 rounded-2xl border border-dashed border-brand-200 bg-brand-50/40 p-3">
          <div className="flex flex-col gap-2 sm:flex-row">
            <div className="min-w-0 flex-1">
              <Combobox
                options={opcoes}
                value={escolha}
                onChange={incluir}
                placeholder="Incluir peça ou serviço…"
                searchPlaceholder="Descrição, código ou referência…"
                emptyMessage="Nada encontrado. Use “Item avulso” ou cadastre em Produtos/Serviços."
                disabled={adicionar.isPending}
              />
            </div>
            <Button type="button" variant="secondary" onClick={() => setAvulsoAberto(true)}>
              <Plus size={16} />
              Item avulso
            </Button>
          </div>
          {modo === 'os' && (
            <label className="flex items-center gap-2 text-xs text-slate-600">
              <input
                type="checkbox"
                className="size-4 rounded border-slate-300 accent-brand-600"
                checked={complemento}
                onChange={(e) => setComplemento(e.target.checked)}
              />
              Precisa de aprovação do cliente (item extra encontrado durante o serviço)
            </label>
          )}
          {adicionar.isPending && (
            <p className="flex items-center gap-2 text-xs text-slate-500">
              <Loader2 size={14} className="animate-spin" /> Incluindo…
            </p>
          )}
        </div>
      )}

      {itens.length === 0 ? (
        <p className="rounded-2xl border border-dashed border-slate-200 p-6 text-center text-sm text-slate-400">
          Nenhuma peça ou serviço incluído ainda.
        </p>
      ) : (
        <>
          <GrupoItens
            titulo="Serviços"
            icone={Wrench}
            itens={servicosDoc}
            editavel={editavel}
            mostrarSituacao={mostrarSituacao}
            mecanicos={mecanicos}
            mapaProdutos={mapaProdutos}
          />
          <GrupoItens
            titulo="Peças e produtos"
            icone={Package}
            itens={pecasDoc}
            editavel={editavel}
            mostrarSituacao={mostrarSituacao}
            mecanicos={mecanicos}
            mapaProdutos={mapaProdutos}
          />
        </>
      )}

      <ItemAvulsoDialog
        open={avulsoAberto}
        onOpenChange={setAvulsoAberto}
        onSalvar={async (tipo, descricao, valor) => {
          await adicionar.mutateAsync({
            ...dono,
            tipo,
            produto_id: null,
            servico_id: null,
            descricao,
            quantidade: 1,
            valor_unitario: valor,
            aprovado: aprovadoInicial,
            posicao: proximaPosicao,
          })
        }}
      />
    </div>
  )
}

function GrupoItens({
  titulo,
  icone: Icone,
  itens,
  editavel,
  mostrarSituacao,
  mecanicos,
  mapaProdutos,
}: {
  titulo: string
  icone: typeof Wrench
  itens: Item[]
  editavel: boolean
  mostrarSituacao: boolean
  mecanicos: { id: string; nome: string }[]
  mapaProdutos: Map<string, Produto>
}) {
  if (itens.length === 0) return null
  return (
    <section className="flex flex-col gap-2">
      <h3 className="flex items-center gap-2 text-xs font-semibold tracking-wide text-slate-400 uppercase">
        <Icone size={14} />
        {titulo}
      </h3>
      <ul className="flex flex-col gap-2">
        {itens.map((item) => (
          <LinhaItem
            key={`${item.id}-${item.updated_at}`}
            item={item}
            editavel={editavel}
            mostrarSituacao={mostrarSituacao}
            mecanicos={mecanicos}
            produto={item.produto_id ? mapaProdutos.get(item.produto_id) : undefined}
          />
        ))}
      </ul>
    </section>
  )
}

function LinhaItem({
  item,
  editavel,
  mostrarSituacao,
  mecanicos,
  produto,
}: {
  item: Item
  editavel: boolean
  mostrarSituacao: boolean
  mecanicos: { id: string; nome: string }[]
  produto?: Produto
}) {
  const { atualizar, remover } = useMutacoesItens()
  const [descricao, setDescricao] = React.useState(item.descricao)
  const [quantidade, setQuantidade] = React.useState(numeroParaCampo(item.quantidade, 3))
  const [valor, setValor] = React.useState(numeroParaCampo(item.valor_unitario))
  const [desconto, setDesconto] = React.useState(numeroParaCampo(item.desconto))

  const recusado = item.aprovado === false
  const editavelLinha = editavel && !recusado

  async function salvar(patch: ItemPatch) {
    try {
      await atualizar.mutateAsync({ id: item.id, patch })
    } catch (erro) {
      toast.error(erro instanceof Error ? erro.message : 'Não foi possível salvar o item.')
    }
  }

  function aoSairDescricao() {
    const texto = descricao.trim()
    if (!texto) return setDescricao(item.descricao)
    if (texto !== item.descricao) void salvar({ descricao: texto })
  }

  function aoSairNumero(campo: 'quantidade' | 'valor_unitario' | 'desconto', texto: string, voltar: () => void) {
    const n = lerNumero(texto)
    if (n === null || n < 0 || (campo === 'quantidade' && n === 0)) return voltar()
    if (n !== item[campo]) void salvar({ [campo]: n })
  }

  const faltaEstoque =
    produto?.controla_estoque && item.aprovado !== false && item.quantidade - item.quantidade_baixada > produto.estoque_atual

  return (
    <li
      className={cn(
        'rounded-2xl border border-slate-200 bg-white p-3',
        recusado && 'border-dashed bg-slate-50 opacity-70',
        item.aprovado === null && mostrarSituacao && 'border-warning-500/40 bg-warning-100/30',
      )}
    >
      <div className="grid grid-cols-12 items-end gap-2">
        <div className="col-span-12 lg:col-span-5">
          {editavelLinha ? (
            <Input
              aria-label="Descrição"
              value={descricao}
              onChange={(e) => setDescricao(e.target.value)}
              onBlur={aoSairDescricao}
              className={cn(recusado && 'line-through')}
            />
          ) : (
            <p className={cn('py-2 text-sm font-medium text-slate-800', recusado && 'line-through')}>{item.descricao}</p>
          )}
          <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-slate-400">
            {mostrarSituacao && <SituacaoItem aprovado={item.aprovado} />}
            {produto?.controla_estoque && (
              <span className={cn(faltaEstoque && 'font-medium text-danger-500')}>
                Estoque: {formatarQuantidade(produto.estoque_atual)} {produto.unidade}
                {item.quantidade_baixada > 0 && ` · ${formatarQuantidade(item.quantidade_baixada)} já saiu`}
              </span>
            )}
            {!item.produto_id && !item.servico_id && <span>Item avulso</span>}
          </div>
        </div>

        {item.tipo === 'servico' ? (
          <div className="col-span-12 sm:col-span-4 lg:col-span-2">
            <Selecao
              aria-label="Mecânico"
              value={item.colaborador_id ?? ''}
              disabled={!editavelLinha}
              onChange={(e) => void salvar({ colaborador_id: e.target.value || null })}
            >
              <option value="">Mecânico…</option>
              {mecanicos.map((m) => (
                <option key={m.id} value={m.id}>
                  {m.nome}
                </option>
              ))}
            </Selecao>
          </div>
        ) : (
          <div className="hidden lg:col-span-2 lg:block" />
        )}

        <CampoNumero
          rotulo="Qtd"
          className="col-span-3 sm:col-span-2 lg:col-span-1"
          valor={quantidade}
          setValor={setQuantidade}
          editavel={editavelLinha}
          aoSair={() => aoSairNumero('quantidade', quantidade, () => setQuantidade(numeroParaCampo(item.quantidade, 3)))}
        />
        <CampoNumero
          rotulo="Valor un."
          className="col-span-5 sm:col-span-3 lg:col-span-2"
          valor={valor}
          setValor={setValor}
          editavel={editavelLinha}
          aoSair={() => aoSairNumero('valor_unitario', valor, () => setValor(numeroParaCampo(item.valor_unitario)))}
        />
        <CampoNumero
          rotulo="Desconto"
          className="col-span-4 sm:col-span-3 lg:col-span-1"
          valor={desconto}
          setValor={setDesconto}
          editavel={editavelLinha}
          aoSair={() => aoSairNumero('desconto', desconto, () => setDesconto(numeroParaCampo(item.desconto)))}
        />

        <div className="col-span-12 flex items-center justify-between gap-2 lg:col-span-1 lg:flex-col lg:items-end">
          <span className={cn('text-sm font-semibold text-slate-900', recusado && 'line-through text-slate-400')}>
            {formatarMoeda(item.total)}
          </span>
          {editavel && (
            <div className="flex items-center gap-1">
              {mostrarSituacao && item.aprovado === null && (
                <>
                  <button
                    type="button"
                    onClick={() => void salvar({ aprovado: true })}
                    className="flex size-8 items-center justify-center rounded-lg text-success-700 hover:bg-success-100"
                    aria-label="Cliente aprovou"
                    title="Cliente aprovou"
                  >
                    <Check size={16} />
                  </button>
                  <button
                    type="button"
                    onClick={() => void salvar({ aprovado: false })}
                    className="flex size-8 items-center justify-center rounded-lg text-danger-700 hover:bg-danger-100"
                    aria-label="Cliente recusou"
                    title="Cliente recusou"
                  >
                    <X size={16} />
                  </button>
                </>
              )}
              <button
                type="button"
                disabled={remover.isPending}
                onClick={() =>
                  remover.mutate(item.id, {
                    onError: (erro) => toast.error(erro.message),
                  })
                }
                className="flex size-8 items-center justify-center rounded-lg text-slate-400 hover:bg-danger-100 hover:text-danger-700"
                aria-label="Remover item"
                title="Remover item"
              >
                <Trash2 size={16} />
              </button>
            </div>
          )}
        </div>
      </div>
    </li>
  )
}

function CampoNumero({
  rotulo,
  valor,
  setValor,
  editavel,
  aoSair,
  className,
}: {
  rotulo: string
  valor: string
  setValor: (v: string) => void
  editavel: boolean
  aoSair: () => void
  className?: string
}) {
  return (
    <label className={cn('flex flex-col gap-1', className)}>
      <span className="text-[11px] font-medium text-slate-400">{rotulo}</span>
      <Input
        inputMode="decimal"
        value={valor}
        disabled={!editavel}
        onChange={(e) => setValor(e.target.value)}
        onBlur={aoSair}
        onKeyDown={(e) => {
          if (e.key === 'Enter') (e.target as HTMLInputElement).blur()
        }}
        className="h-9 px-2 text-right"
      />
    </label>
  )
}

export function SituacaoItem({ aprovado }: { aprovado: boolean | null }) {
  if (aprovado === true) return <Badge variant="success">Aprovado</Badge>
  if (aprovado === false) return <Badge variant="neutral">Recusado</Badge>
  return <Badge variant="warning">Aguardando cliente</Badge>
}

function ItemAvulsoDialog({
  open,
  onOpenChange,
  onSalvar,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  onSalvar: (tipo: TipoItem, descricao: string, valor: number) => Promise<void>
}) {
  const [tipo, setTipo] = React.useState<TipoItem>('servico')
  const [descricao, setDescricao] = React.useState('')
  const [valor, setValor] = React.useState('')
  const [salvando, setSalvando] = React.useState(false)

  React.useEffect(() => {
    if (open) {
      setTipo('servico')
      setDescricao('')
      setValor('')
    }
  }, [open])

  async function onSubmit(event: React.FormEvent) {
    event.preventDefault()
    const n = lerNumero(valor) ?? 0
    if (!descricao.trim()) return toast.error('Descreva o item.')
    if (n < 0) return toast.error('Informe um valor válido.')
    setSalvando(true)
    try {
      await onSalvar(tipo, descricao.trim(), n)
      onOpenChange(false)
    } catch (erro) {
      toast.error(erro instanceof Error ? erro.message : 'Não foi possível incluir o item.')
    } finally {
      setSalvando(false)
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-md">
        <DialogHeader>
          <DialogTitle>Item avulso</DialogTitle>
          <DialogDescription>
            Para algo fora do cadastro (ex.: serviço terceirizado). Peça avulsa não mexe no estoque.
          </DialogDescription>
        </DialogHeader>
        <form onSubmit={onSubmit} className="flex flex-col gap-4" noValidate>
          <Alternador
            opcoes={[
              { valor: 'servico', rotulo: 'Serviço' },
              { valor: 'produto', rotulo: 'Peça' },
            ]}
            valor={tipo}
            onChange={setTipo}
          />
          <Campo id="avulso_descricao" rotulo="Descrição *">
            <Input id="avulso_descricao" autoFocus value={descricao} onChange={(e) => setDescricao(e.target.value)} />
          </Campo>
          <Campo id="avulso_valor" rotulo="Valor (R$)">
            <Input id="avulso_valor" inputMode="decimal" value={valor} onChange={(e) => setValor(e.target.value)} placeholder="0,00" />
          </Campo>
          <DialogFooter>
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={salvando}>
              {salvando && <Loader2 className="animate-spin" size={16} />}
              Incluir
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
