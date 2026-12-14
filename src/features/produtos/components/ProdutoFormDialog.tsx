import * as React from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import { Loader2 } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Campo, SecaoFormulario, Selecao } from '@/components/shared/Pagina'
import { formatarMoeda, lerNumero, numeroParaCampo } from '@/lib/formatos'
import { useConfiguracoes } from '@/hooks/useConfiguracoes'
import { usePermissoes } from '@/hooks/usePermissoes'
import { margemSobreCusto, type Produto } from '@/types/domain'
import { useProdutoMutacoes, useProdutos, type ProdutoInput } from '../hooks'

export const UNIDADES = [
  { valor: 'UN', rotulo: 'Unidade (UN)' },
  { valor: 'PC', rotulo: 'Peça (PC)' },
  { valor: 'JG', rotulo: 'Jogo (JG)' },
  { valor: 'KIT', rotulo: 'Kit' },
  { valor: 'L', rotulo: 'Litro (L)' },
  { valor: 'ML', rotulo: 'Mililitro (ML)' },
  { valor: 'KG', rotulo: 'Quilo (KG)' },
  { valor: 'M', rotulo: 'Metro (M)' },
  { valor: 'CX', rotulo: 'Caixa (CX)' },
  { valor: 'PAR', rotulo: 'Par' },
]

const numeroOuVazio = (msg: string) => z.string().refine((v) => !v.trim() || (lerNumero(v) ?? -1) >= 0, msg)

const schema = z.object({
  descricao: z.string().trim().min(2, 'Informe a descrição do produto'),
  codigo: z.string(),
  referencia: z.string(),
  codigo_barras: z.string(),
  marca: z.string(),
  categoria: z.string(),
  unidade: z.string().min(1),
  preco_custo: numeroOuVazio('Valor inválido'),
  margem: z.string(),
  preco_venda: numeroOuVazio('Valor inválido'),
  estoque_inicial: z.string().refine((v) => !v.trim() || lerNumero(v) !== null, 'Quantidade inválida'),
  estoque_minimo: numeroOuVazio('Quantidade inválida'),
  controla_estoque: z.boolean(),
  localizacao: z.string(),
  aplicacao: z.string(),
  ncm: z.string().refine((v) => !v.trim() || /^\d{8}$/.test(v.replace(/\D/g, '')), 'O NCM tem 8 números'),
  observacoes: z.string(),
  ativo: z.boolean(),
})

type FormValues = z.infer<typeof schema>

function valoresIniciais(produto: Produto | null | undefined, margemPadrao: number): FormValues {
  const s = (v: string | null | undefined) => v ?? ''
  const margem = produto ? margemSobreCusto(produto.preco_custo, produto.preco_venda) : margemPadrao || null
  return {
    descricao: s(produto?.descricao),
    codigo: s(produto?.codigo),
    referencia: s(produto?.referencia),
    codigo_barras: s(produto?.codigo_barras),
    marca: s(produto?.marca),
    categoria: s(produto?.categoria),
    unidade: produto?.unidade ?? 'UN',
    preco_custo: numeroParaCampo(produto?.preco_custo),
    margem: numeroParaCampo(margem, 1),
    preco_venda: numeroParaCampo(produto?.preco_venda),
    estoque_inicial: '',
    estoque_minimo: numeroParaCampo(produto?.estoque_minimo, 3),
    controla_estoque: produto?.controla_estoque ?? true,
    localizacao: s(produto?.localizacao),
    aplicacao: s(produto?.aplicacao),
    ncm: s(produto?.ncm),
    observacoes: s(produto?.observacoes),
    ativo: produto?.ativo ?? true,
  }
}

interface ProdutoFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  produto?: Produto | null
}

/**
 * Cadastro de peça/produto. Preço de venda pode ser digitado direto ou
 * calculado pela margem sobre o custo (padrão em Configurações). O saldo
 * inicial só é pedido ao criar; depois o estoque muda por movimentação.
 */
export function ProdutoFormDialog({ open, onOpenChange, produto }: ProdutoFormDialogProps) {
  const editando = Boolean(produto)
  const { data: config } = useConfiguracoes()
  const { data: produtos } = useProdutos()
  const { podeVerCustos } = usePermissoes()
  const { criar, atualizar } = useProdutoMutacoes()
  const margemPadrao = config?.margem_padrao_produtos ?? 0

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    getValues,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: valoresIniciais(produto, margemPadrao) })

  React.useEffect(() => {
    if (open) reset(valoresIniciais(produto, margemPadrao))
  }, [open, produto, margemPadrao, reset])

  const categorias = React.useMemo(
    () => [...new Set((produtos ?? []).map((p) => p.categoria).filter((c): c is string => Boolean(c)))].sort(),
    [produtos],
  )
  const marcas = React.useMemo(
    () => [...new Set((produtos ?? []).map((p) => p.marca).filter((c): c is string => Boolean(c)))].sort(),
    [produtos],
  )

  // Custo ou margem mudou → recalcula a venda. Venda mudou → recalcula a margem.
  function aoMudarCustoOuMargem() {
    const custo = lerNumero(getValues('preco_custo'))
    const margem = lerNumero(getValues('margem'))
    if (custo !== null && custo > 0 && margem !== null) {
      setValue('preco_venda', numeroParaCampo(Math.round(custo * (1 + margem / 100) * 100) / 100), { shouldDirty: true })
    }
  }
  function aoMudarVenda() {
    const custo = lerNumero(getValues('preco_custo'))
    const venda = lerNumero(getValues('preco_venda'))
    const margem = custo !== null && venda !== null ? margemSobreCusto(custo, venda) : null
    setValue('margem', numeroParaCampo(margem, 1), { shouldDirty: true })
  }

  const custo = lerNumero(watch('preco_custo')) ?? 0
  const venda = lerNumero(watch('preco_venda')) ?? 0
  const controlaEstoque = watch('controla_estoque')

  async function onSubmit(v: FormValues) {
    const t = (s: string) => s.trim() || null
    const base = {
      descricao: v.descricao.trim(),
      codigo: t(v.codigo),
      referencia: t(v.referencia),
      codigo_barras: t(v.codigo_barras),
      marca: t(v.marca),
      categoria: t(v.categoria),
      unidade: v.unidade,
      preco_venda: lerNumero(v.preco_venda) ?? 0,
      estoque_minimo: lerNumero(v.estoque_minimo) ?? 0,
      controla_estoque: v.controla_estoque,
      localizacao: t(v.localizacao),
      aplicacao: t(v.aplicacao),
      ncm: t(v.ncm.replace(/\D/g, '')),
      observacoes: t(v.observacoes),
      ativo: v.ativo,
      // Mecânico não vê custo: não sobrescreve o que já existe.
      ...(podeVerCustos ? { preco_custo: lerNumero(v.preco_custo) ?? 0 } : {}),
    }
    try {
      if (produto) {
        await atualizar.mutateAsync({ id: produto.id, input: base })
        toast.success('Produto atualizado.')
      } else {
        const input: ProdutoInput = {
          preco_custo: 0,
          ...base,
          estoque_atual: v.controla_estoque ? (lerNumero(v.estoque_inicial) ?? 0) : 0,
        }
        await criar.mutateAsync(input)
        toast.success('Produto cadastrado.')
      }
      onOpenChange(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível salvar agora.')
    }
  }

  const custoReg = register('preco_custo')
  const margemReg = register('margem')
  const vendaReg = register('preco_venda')

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{editando ? 'Editar produto' : 'Novo produto'}</DialogTitle>
          <DialogDescription>Peças, fluidos e acessórios que entram nos orçamentos e nas ordens de serviço.</DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-5" noValidate>
          <SecaoFormulario titulo="Identificação">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
              <Campo id="descricao" rotulo="Descrição" erro={errors.descricao?.message} className="col-span-2 sm:col-span-6">
                <Input id="descricao" autoFocus placeholder="Ex.: Filtro de óleo PSL 55" {...register('descricao')} />
              </Campo>
              <Campo id="codigo" rotulo="Código interno" className="col-span-1 sm:col-span-2">
                <Input id="codigo" {...register('codigo')} />
              </Campo>
              <Campo id="referencia" rotulo="Referência do fabricante" className="col-span-1 sm:col-span-2">
                <Input id="referencia" {...register('referencia')} />
              </Campo>
              <Campo id="codigo_barras" rotulo="Código de barras" className="col-span-2 sm:col-span-2">
                <Input id="codigo_barras" inputMode="numeric" {...register('codigo_barras')} />
              </Campo>
              <Campo id="marca" rotulo="Marca" className="col-span-1 sm:col-span-2">
                <Input id="marca" list="lista-marcas-produto" {...register('marca')} />
              </Campo>
              <Campo id="categoria" rotulo="Categoria" className="col-span-1 sm:col-span-2">
                <Input id="categoria" list="lista-categorias-produto" placeholder="Ex.: Filtros" {...register('categoria')} />
              </Campo>
              <Campo id="unidade" rotulo="Unidade" className="col-span-2 sm:col-span-2">
                <Selecao id="unidade" {...register('unidade')}>
                  {UNIDADES.map((u) => (
                    <option key={u.valor} value={u.valor}>
                      {u.rotulo}
                    </option>
                  ))}
                </Selecao>
              </Campo>
            </div>
          </SecaoFormulario>

          <SecaoFormulario titulo="Preço">
            <div className="grid grid-cols-3 gap-3">
              {podeVerCustos && (
                <>
                  <Campo id="preco_custo" rotulo="Custo (R$)" erro={errors.preco_custo?.message}>
                    <Input
                      id="preco_custo"
                      inputMode="decimal"
                      {...custoReg}
                      onChange={(e) => {
                        void custoReg.onChange(e)
                        aoMudarCustoOuMargem()
                      }}
                    />
                  </Campo>
                  <Campo id="margem" rotulo="Margem (%)" dica={margemPadrao ? `Padrão da oficina: ${margemPadrao}%` : undefined}>
                    <Input
                      id="margem"
                      inputMode="decimal"
                      {...margemReg}
                      onChange={(e) => {
                        void margemReg.onChange(e)
                        aoMudarCustoOuMargem()
                      }}
                    />
                  </Campo>
                </>
              )}
              <Campo
                id="preco_venda"
                rotulo="Preço de venda (R$)"
                erro={errors.preco_venda?.message}
                className={podeVerCustos ? undefined : 'col-span-3'}
              >
                <Input
                  id="preco_venda"
                  inputMode="decimal"
                  {...vendaReg}
                  onChange={(e) => {
                    void vendaReg.onChange(e)
                    aoMudarVenda()
                  }}
                />
              </Campo>
            </div>
            {podeVerCustos && custo > 0 && venda > 0 && (
              <p className="text-xs text-slate-500">
                Lucro por {watch('unidade')}: <strong className="text-slate-700">{formatarMoeda(venda - custo)}</strong>
                {venda < custo && <span className="ml-1 font-medium text-danger-500">— preço abaixo do custo!</span>}
              </p>
            )}
          </SecaoFormulario>

          <SecaoFormulario titulo="Estoque">
            <label className="flex items-center gap-2 text-sm text-slate-600">
              <input type="checkbox" className="size-4 rounded border-slate-300 accent-brand-600" {...register('controla_estoque')} />
              Controlar estoque deste produto
              <span className="text-xs text-slate-400">(desmarque para itens comprados sob encomenda)</span>
            </label>
            {controlaEstoque && (
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                {!editando && (
                  <Campo id="estoque_inicial" rotulo="Quantidade em estoque hoje" erro={errors.estoque_inicial?.message}>
                    <Input id="estoque_inicial" inputMode="decimal" placeholder="0" {...register('estoque_inicial')} />
                  </Campo>
                )}
                <Campo id="estoque_minimo" rotulo="Estoque mínimo" dica="Avisa quando chegar nele" erro={errors.estoque_minimo?.message}>
                  <Input id="estoque_minimo" inputMode="decimal" placeholder="0" {...register('estoque_minimo')} />
                </Campo>
                <Campo id="localizacao" rotulo="Localização" dica="Prateleira, gaveta…">
                  <Input id="localizacao" {...register('localizacao')} />
                </Campo>
              </div>
            )}
            {editando && controlaEstoque && (
              <p className="text-xs text-slate-400">Para mudar a quantidade em estoque, use "Movimentar estoque" na lista de produtos.</p>
            )}
          </SecaoFormulario>

          <SecaoFormulario titulo="Informações adicionais">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <Campo id="aplicacao" rotulo="Aplicação" dica="Em quais veículos serve" className="sm:col-span-2">
                <Input id="aplicacao" placeholder="Ex.: Gol, Fox, Polo 1.6 2010 em diante" {...register('aplicacao')} />
              </Campo>
              <Campo id="ncm" rotulo="NCM" erro={errors.ncm?.message} dica="Para nota fiscal no futuro">
                <Input id="ncm" inputMode="numeric" maxLength={10} {...register('ncm')} />
              </Campo>
            </div>
            <Textarea id="observacoes" rows={2} aria-label="Observações" placeholder="Observações" {...register('observacoes')} />
            {editando && (
              <label className="flex items-center gap-2 text-sm text-slate-600">
                <input type="checkbox" className="size-4 rounded border-slate-300 accent-brand-600" {...register('ativo')} />
                Produto ativo (desmarque se saiu de linha)
              </label>
            )}
          </SecaoFormulario>

          <datalist id="lista-categorias-produto">
            {categorias.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>
          <datalist id="lista-marcas-produto">
            {marcas.map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>

          <DialogFooter className="mt-1">
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="animate-spin" />}
              {editando ? 'Salvar alterações' : 'Cadastrar produto'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
