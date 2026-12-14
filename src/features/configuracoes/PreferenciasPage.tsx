import * as React from 'react'
import { Link } from 'react-router-dom'
import { ArrowLeft, Loader2, Plus, X } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Campo, Carregando, Selecao } from '@/components/shared/Pagina'
import { lerNumero, numeroParaCampo } from '@/lib/formatos'
import { useConfiguracoes, useSalvarConfiguracoes, type ConfiguracoesInput } from '@/hooks/useConfiguracoes'
import { usePermissoes } from '@/hooks/usePermissoes'
import type { Configuracoes } from '@/types/domain'

type Estado = Omit<ConfiguracoesInput, 'validade_orcamento_dias' | 'garantia_servicos_dias' | 'garantia_produtos_dias' | 'margem_padrao_produtos' | 'comissao_servicos_padrao' | 'comissao_produtos_padrao'> & {
  validade_orcamento_dias: string
  garantia_servicos_dias: string
  garantia_produtos_dias: string
  margem_padrao_produtos: string
  comissao_servicos_padrao: string
  comissao_produtos_padrao: string
}

function paraEstado(c: Configuracoes): Estado {
  return {
    ...c,
    validade_orcamento_dias: String(c.validade_orcamento_dias),
    garantia_servicos_dias: String(c.garantia_servicos_dias),
    garantia_produtos_dias: String(c.garantia_produtos_dias),
    margem_padrao_produtos: numeroParaCampo(c.margem_padrao_produtos, 1),
    comissao_servicos_padrao: numeroParaCampo(c.comissao_servicos_padrao, 1),
    comissao_produtos_padrao: numeroParaCampo(c.comissao_produtos_padrao, 1),
    checklist_entrada: [...c.checklist_entrada],
  }
}

/**
 * Preferências que mudam o comportamento do sistema para cada oficina
 * (tabela `configuracoes`). Escrita só para administrador (RLS); os demais
 * veem os valores em modo leitura.
 */
export function PreferenciasPage() {
  const { data: config, isLoading } = useConfiguracoes()
  const salvar = useSalvarConfiguracoes()
  const { isAdmin } = usePermissoes()
  const [estado, setEstado] = React.useState<Estado | null>(null)
  const [novoItem, setNovoItem] = React.useState('')
  const [erros, setErros] = React.useState<Record<string, string>>({})

  React.useEffect(() => {
    if (config) setEstado(paraEstado(config))
  }, [config])

  if (isLoading || !estado || !config) return <Carregando />

  const set = <K extends keyof Estado>(campo: K, valor: Estado[K]) => setEstado((e) => (e ? { ...e, [campo]: valor } : e))

  function inteiro(campo: keyof Estado, min: number, max: number, rotulo: string, novosErros: Record<string, string>) {
    const n = lerNumero(estado![campo] as string)
    if (n === null || !Number.isInteger(n) || n < min || n > max) {
      novosErros[campo] = `${rotulo}: informe um número inteiro entre ${min} e ${max}.`
      return 0
    }
    return n
  }
  function percentual(campo: keyof Estado, novosErros: Record<string, string>) {
    const n = lerNumero(estado![campo] as string) ?? 0
    if (n < 0 || n > 100) novosErros[campo] = 'Entre 0 e 100.'
    return n
  }

  async function onSalvar(e: React.FormEvent) {
    e.preventDefault()
    const novosErros: Record<string, string> = {}
    const input: ConfiguracoesInput = {
      validade_orcamento_dias: inteiro('validade_orcamento_dias', 1, 180, 'Validade', novosErros),
      garantia_servicos_dias: inteiro('garantia_servicos_dias', 0, 3650, 'Garantia de serviços', novosErros),
      garantia_produtos_dias: inteiro('garantia_produtos_dias', 0, 3650, 'Garantia de peças', novosErros),
      baixa_estoque: estado!.baixa_estoque,
      exige_orcamento_aprovado: estado!.exige_orcamento_aprovado,
      permite_estoque_negativo: estado!.permite_estoque_negativo,
      margem_padrao_produtos: Math.max(lerNumero(estado!.margem_padrao_produtos) ?? 0, 0),
      comissao_servicos_padrao: percentual('comissao_servicos_padrao', novosErros),
      comissao_produtos_padrao: percentual('comissao_produtos_padrao', novosErros),
      texto_orcamento: estado!.texto_orcamento?.trim() || null,
      texto_os: estado!.texto_os?.trim() || null,
      termo_garantia: estado!.termo_garantia?.trim() || null,
      checklist_entrada: estado!.checklist_entrada.map((i) => i.trim()).filter(Boolean),
    }
    setErros(novosErros)
    if (Object.keys(novosErros).length) {
      toast.error('Confira os campos destacados.')
      return
    }
    try {
      await salvar.mutateAsync({ empresaId: config!.empresa_id, input })
      toast.success('Preferências salvas.')
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível salvar agora.')
    }
  }

  function adicionarItem() {
    const item = novoItem.trim()
    if (!item) return
    set('checklist_entrada', [...estado!.checklist_entrada, item])
    setNovoItem('')
  }

  return (
    <form onSubmit={onSalvar} className="flex flex-col gap-5">
      <div>
        <Link to="/configuracoes" className="inline-flex items-center gap-1 text-sm text-slate-500 hover:text-brand-700">
          <ArrowLeft size={16} />
          Configurações
        </Link>
        <div className="mt-2 flex flex-wrap items-end justify-between gap-3">
          <div>
            <h1 className="text-2xl font-semibold text-slate-900">Preferências da oficina</h1>
            <p className="text-sm text-slate-500">Regras e textos usados em orçamentos, ordens de serviço, estoque e comissões.</p>
          </div>
          {isAdmin && (
            <Button type="submit" disabled={salvar.isPending}>
              {salvar.isPending && <Loader2 className="animate-spin" />}
              Salvar preferências
            </Button>
          )}
        </div>
        {!isAdmin && <p className="mt-2 rounded-xl bg-info-100 px-3 py-2 text-sm text-info-700">Somente o administrador pode alterar estas preferências.</p>}
      </div>

      <fieldset disabled={!isAdmin} className="grid grid-cols-1 gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle className="text-base">Orçamentos e ordens de serviço</CardTitle>
            <CardDescription>Validade padrão e regra de abertura da OS.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <Campo id="validade" rotulo="Validade do orçamento (dias)" erro={erros.validade_orcamento_dias}>
              <Input id="validade" inputMode="numeric" value={estado.validade_orcamento_dias} onChange={(e) => set('validade_orcamento_dias', e.target.value)} />
            </Campo>
            <label className="flex items-start gap-2 text-sm text-slate-600">
              <input type="checkbox" className="mt-0.5 size-4 rounded border-slate-300 accent-brand-600" checked={estado.exige_orcamento_aprovado} onChange={(e) => set('exige_orcamento_aprovado', e.target.checked)} />
              <span>
                Exigir orçamento aprovado para abrir OS
                <span className="block text-xs text-slate-400">Desmarcado, a recepção pode abrir a OS direto (ex.: troca de óleo).</span>
              </span>
            </label>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Garantia</CardTitle>
            <CardDescription>Prazo padrão — cada serviço pode ter o seu.</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-4">
            <Campo id="garantia_servicos" rotulo="Serviços (dias)" erro={erros.garantia_servicos_dias}>
              <Input id="garantia_servicos" inputMode="numeric" value={estado.garantia_servicos_dias} onChange={(e) => set('garantia_servicos_dias', e.target.value)} />
            </Campo>
            <Campo id="garantia_produtos" rotulo="Peças (dias)" erro={erros.garantia_produtos_dias}>
              <Input id="garantia_produtos" inputMode="numeric" value={estado.garantia_produtos_dias} onChange={(e) => set('garantia_produtos_dias', e.target.value)} />
            </Campo>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Estoque e preços</CardTitle>
            <CardDescription>Quando as peças saem do estoque e a margem sugerida.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <Campo id="baixa" rotulo="Dar baixa das peças no estoque">
              <Selecao id="baixa" value={estado.baixa_estoque} onChange={(e) => set('baixa_estoque', e.target.value as Estado['baixa_estoque'])}>
                <option value="ao_entregar">Ao entregar o veículo (recomendado)</option>
                <option value="ao_aplicar">Assim que a peça é lançada na OS</option>
              </Selecao>
            </Campo>
            <Campo id="margem" rotulo="Margem padrão sobre o custo (%)" dica="Sugere o preço de venda ao cadastrar produtos">
              <Input id="margem" inputMode="decimal" value={estado.margem_padrao_produtos} onChange={(e) => set('margem_padrao_produtos', e.target.value)} />
            </Campo>
            <label className="flex items-center gap-2 text-sm text-slate-600">
              <input type="checkbox" className="size-4 rounded border-slate-300 accent-brand-600" checked={estado.permite_estoque_negativo} onChange={(e) => set('permite_estoque_negativo', e.target.checked)} />
              Permitir estoque negativo (vender antes de dar entrada na nota)
            </label>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Comissões padrão</CardTitle>
            <CardDescription>Usadas quando o colaborador ou o serviço não tem % próprio.</CardDescription>
          </CardHeader>
          <CardContent className="grid grid-cols-2 gap-4">
            <Campo id="comissao_servicos" rotulo="Sobre serviços (%)" erro={erros.comissao_servicos_padrao}>
              <Input id="comissao_servicos" inputMode="decimal" value={estado.comissao_servicos_padrao} onChange={(e) => set('comissao_servicos_padrao', e.target.value)} />
            </Campo>
            <Campo id="comissao_produtos" rotulo="Sobre peças (%)" erro={erros.comissao_produtos_padrao}>
              <Input id="comissao_produtos" inputMode="decimal" value={estado.comissao_produtos_padrao} onChange={(e) => set('comissao_produtos_padrao', e.target.value)} />
            </Campo>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Checklist de entrada do veículo</CardTitle>
            <CardDescription>Itens conferidos na recepção, junto com km, combustível e avarias.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-3">
            <ul className="flex flex-col gap-1.5">
              {estado.checklist_entrada.map((item, i) => (
                <li key={`${item}-${i}`} className="flex items-center gap-2 rounded-xl border border-slate-200 px-3 py-1.5 text-sm text-slate-700">
                  <span className="flex-1">{item}</span>
                  {isAdmin && (
                    <button
                      type="button"
                      onClick={() => set('checklist_entrada', estado.checklist_entrada.filter((_, j) => j !== i))}
                      className="rounded-md p-1 text-slate-400 hover:bg-danger-100 hover:text-danger-700"
                      aria-label={`Remover "${item}"`}
                    >
                      <X size={14} />
                    </button>
                  )}
                </li>
              ))}
            </ul>
            {isAdmin && (
              <div className="flex gap-2">
                <Input
                  value={novoItem}
                  onChange={(e) => setNovoItem(e.target.value)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') {
                      e.preventDefault()
                      adicionarItem()
                    }
                  }}
                  placeholder="Novo item (ex.: Calotas)"
                  aria-label="Novo item do checklist"
                />
                <Button type="button" variant="secondary" onClick={adicionarItem}>
                  <Plus />
                  Adicionar
                </Button>
              </div>
            )}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="text-base">Textos impressos</CardTitle>
            <CardDescription>Aparecem no rodapé dos documentos entregues ao cliente.</CardDescription>
          </CardHeader>
          <CardContent className="flex flex-col gap-4">
            <Campo id="texto_orcamento" rotulo="Orçamento">
              <Textarea id="texto_orcamento" rows={2} placeholder="Ex.: Valores sujeitos a alteração após desmontagem." value={estado.texto_orcamento ?? ''} onChange={(e) => set('texto_orcamento', e.target.value)} />
            </Campo>
            <Campo id="texto_os" rotulo="Ordem de serviço">
              <Textarea id="texto_os" rows={2} placeholder="Ex.: Veículos não retirados em 5 dias após o aviso pagam estadia." value={estado.texto_os ?? ''} onChange={(e) => set('texto_os', e.target.value)} />
            </Campo>
            <Campo id="termo_garantia" rotulo="Termo de garantia">
              <Textarea id="termo_garantia" rows={3} placeholder="Condições da garantia de peças e serviços." value={estado.termo_garantia ?? ''} onChange={(e) => set('termo_garantia', e.target.value)} />
            </Campo>
          </CardContent>
        </Card>
      </fieldset>
    </form>
  )
}
