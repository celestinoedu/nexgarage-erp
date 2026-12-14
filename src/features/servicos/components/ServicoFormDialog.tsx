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
import { Campo, SecaoFormulario } from '@/components/shared/Pagina'
import { lerNumero, numeroParaCampo } from '@/lib/formatos'
import { useConfiguracoes } from '@/hooks/useConfiguracoes'
import type { Servico } from '@/types/domain'
import { useServicoMutacoes, useServicos, type ServicoInput } from '../hooks'

const naoNegativo = (msg: string) => z.string().refine((v) => !v.trim() || (lerNumero(v) ?? -1) >= 0, msg)

const schema = z.object({
  descricao: z.string().trim().min(2, 'Informe a descrição do serviço'),
  codigo: z.string(),
  categoria: z.string(),
  preco: naoNegativo('Valor inválido'),
  tempo_padrao_horas: naoNegativo('Tempo inválido'),
  garantia_dias: z.string().refine((v) => !v.trim() || Number.isInteger(lerNumero(v)), 'Informe os dias em número inteiro'),
  comissao_percentual: z.string().refine((v) => !v.trim() || ((lerNumero(v) ?? -1) >= 0 && (lerNumero(v) ?? 101) <= 100), 'Entre 0 e 100'),
  observacoes: z.string(),
  ativo: z.boolean(),
})

type FormValues = z.infer<typeof schema>

function valoresIniciais(s?: Servico | null): FormValues {
  return {
    descricao: s?.descricao ?? '',
    codigo: s?.codigo ?? '',
    categoria: s?.categoria ?? '',
    preco: numeroParaCampo(s?.preco),
    tempo_padrao_horas: numeroParaCampo(s?.tempo_padrao_horas),
    garantia_dias: s?.garantia_dias?.toString() ?? '',
    comissao_percentual: numeroParaCampo(s?.comissao_percentual, 1),
    observacoes: s?.observacoes ?? '',
    ativo: s?.ativo ?? true,
  }
}

/** Serviço de mão de obra: preço, tempo padrão (TMO) e, se diferente do padrão da oficina, garantia e comissão. */
export function ServicoFormDialog({
  open,
  onOpenChange,
  servico,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  servico?: Servico | null
}) {
  const editando = Boolean(servico)
  const { data: config } = useConfiguracoes()
  const { data: servicos } = useServicos()
  const { criar, atualizar } = useServicoMutacoes()

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: valoresIniciais(servico) })

  React.useEffect(() => {
    if (open) reset(valoresIniciais(servico))
  }, [open, servico, reset])

  const categorias = React.useMemo(
    () => [...new Set((servicos ?? []).map((s) => s.categoria).filter((c): c is string => Boolean(c)))].sort(),
    [servicos],
  )

  async function onSubmit(v: FormValues) {
    const input: ServicoInput = {
      descricao: v.descricao.trim(),
      codigo: v.codigo.trim() || null,
      categoria: v.categoria.trim() || null,
      preco: lerNumero(v.preco) ?? 0,
      tempo_padrao_horas: lerNumero(v.tempo_padrao_horas),
      garantia_dias: lerNumero(v.garantia_dias),
      comissao_percentual: lerNumero(v.comissao_percentual),
      observacoes: v.observacoes.trim() || null,
      ativo: v.ativo,
    }
    try {
      if (servico) {
        await atualizar.mutateAsync({ id: servico.id, input })
        toast.success('Serviço atualizado.')
      } else {
        await criar.mutateAsync(input)
        toast.success('Serviço cadastrado.')
      }
      onOpenChange(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível salvar agora.')
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-xl">
        <DialogHeader>
          <DialogTitle>{editando ? 'Editar serviço' : 'Novo serviço'}</DialogTitle>
          <DialogDescription>Mão de obra cobrada nos orçamentos e ordens de serviço.</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-5" noValidate>
          <SecaoFormulario titulo="Serviço">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              <Campo id="descricao" rotulo="Descrição" erro={errors.descricao?.message} className="col-span-2 sm:col-span-4">
                <Input id="descricao" autoFocus placeholder="Ex.: Troca de pastilhas de freio dianteiras" {...register('descricao')} />
              </Campo>
              <Campo id="categoria" rotulo="Categoria" className="col-span-1 sm:col-span-2">
                <Input id="categoria" list="lista-categorias-servico" placeholder="Ex.: Freios" {...register('categoria')} />
              </Campo>
              <Campo id="codigo" rotulo="Código" className="col-span-1 sm:col-span-2">
                <Input id="codigo" {...register('codigo')} />
              </Campo>
              <Campo id="preco" rotulo="Preço (R$)" erro={errors.preco?.message} className="col-span-1 sm:col-span-2">
                <Input id="preco" inputMode="decimal" {...register('preco')} />
              </Campo>
              <Campo id="tempo_padrao_horas" rotulo="Tempo padrão (horas)" erro={errors.tempo_padrao_horas?.message} dica="Ex.: 1,5 = 1h30" className="col-span-1 sm:col-span-2">
                <Input id="tempo_padrao_horas" inputMode="decimal" {...register('tempo_padrao_horas')} />
              </Campo>
            </div>
          </SecaoFormulario>

          <SecaoFormulario titulo="Se for diferente do padrão da oficina">
            <div className="grid grid-cols-2 gap-3">
              <Campo
                id="garantia_dias"
                rotulo="Garantia (dias)"
                erro={errors.garantia_dias?.message}
                dica={`Vazio = padrão (${config?.garantia_servicos_dias ?? 90} dias)`}
              >
                <Input id="garantia_dias" inputMode="numeric" {...register('garantia_dias')} />
              </Campo>
              <Campo
                id="comissao_percentual"
                rotulo="Comissão do mecânico (%)"
                erro={errors.comissao_percentual?.message}
                dica="Vazio = % do colaborador ou da oficina"
              >
                <Input id="comissao_percentual" inputMode="decimal" {...register('comissao_percentual')} />
              </Campo>
            </div>
          </SecaoFormulario>

          <SecaoFormulario titulo="Observações">
            <Textarea id="observacoes" rows={2} aria-label="Observações" placeholder="O que está incluso, cuidados, etc." {...register('observacoes')} />
            {editando && (
              <label className="flex items-center gap-2 text-sm text-slate-600">
                <input type="checkbox" className="size-4 rounded border-slate-300 accent-brand-600" {...register('ativo')} />
                Serviço ativo
              </label>
            )}
          </SecaoFormulario>

          <datalist id="lista-categorias-servico">
            {categorias.map((c) => (
              <option key={c} value={c} />
            ))}
          </datalist>

          <DialogFooter className="mt-1">
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="animate-spin" />}
              {editando ? 'Salvar alterações' : 'Cadastrar serviço'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
