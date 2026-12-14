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
import { Alternador, Campo, SecaoFormulario } from '@/components/shared/Pagina'
import { CamposEndereco, enderecoParaBanco, enderecoParaForm } from '@/components/shared/CamposEndereco'
import { cpfCnpjValido, formatarCpfCnpj, somenteDigitos } from '@/lib/documentoFiscal'
import { formatarTelefone, lerNumero } from '@/lib/formatos'
import type { Fornecedor, TipoPessoa } from '@/types/domain'
import { useFornecedorMutacoes, useFornecedores, type FornecedorInput } from '../hooks'

const schema = z.object({
  tipo_pessoa: z.enum(['fisica', 'juridica']),
  nome: z.string().trim().min(2, 'Informe o nome do fornecedor'),
  nome_fantasia: z.string(),
  documento: z.string().refine((v) => !somenteDigitos(v) || cpfCnpjValido(v), 'CPF ou CNPJ inválido'),
  inscricao_estadual: z.string(),
  categoria: z.string(),
  contato_nome: z.string(),
  telefone: z.string(),
  whatsapp: z.string(),
  email: z.union([z.literal(''), z.email('E-mail inválido')]),
  prazo_pagamento_dias: z.string().refine((v) => !v.trim() || Number.isInteger(lerNumero(v)), 'Informe em dias'),
  cep: z.string(),
  logradouro: z.string(),
  numero: z.string(),
  complemento: z.string(),
  bairro: z.string(),
  cidade: z.string(),
  uf: z.string(),
  observacoes: z.string(),
  ativo: z.boolean(),
})

type FormValues = z.infer<typeof schema>

function valoresIniciais(f?: Fornecedor | null): FormValues {
  return {
    tipo_pessoa: f?.tipo_pessoa ?? 'juridica',
    nome: f?.nome ?? '',
    nome_fantasia: f?.nome_fantasia ?? '',
    documento: f?.documento ? formatarCpfCnpj(f.documento) : '',
    inscricao_estadual: f?.inscricao_estadual ?? '',
    categoria: f?.categoria ?? '',
    contato_nome: f?.contato_nome ?? '',
    telefone: formatarTelefone(f?.telefone),
    whatsapp: formatarTelefone(f?.whatsapp),
    email: f?.email ?? '',
    prazo_pagamento_dias: f?.prazo_pagamento_dias?.toString() ?? '',
    ...enderecoParaForm(f),
    observacoes: f?.observacoes ?? '',
    ativo: f?.ativo ?? true,
  }
}

export function FornecedorFormDialog({
  open,
  onOpenChange,
  fornecedor,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  fornecedor?: Fornecedor | null
}) {
  const editando = Boolean(fornecedor)
  const { data: fornecedores } = useFornecedores()
  const { criar, atualizar } = useFornecedorMutacoes()

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: valoresIniciais(fornecedor) })

  React.useEffect(() => {
    if (open) reset(valoresIniciais(fornecedor))
  }, [open, fornecedor, reset])

  const categorias = React.useMemo(
    () => [...new Set((fornecedores ?? []).map((f) => f.categoria).filter((c): c is string => Boolean(c)))].sort(),
    [fornecedores],
  )
  const juridica = watch('tipo_pessoa') === 'juridica'

  async function onSubmit(v: FormValues) {
    const t = (s: string) => s.trim() || null
    const input: FornecedorInput = {
      tipo_pessoa: v.tipo_pessoa,
      nome: v.nome.trim(),
      nome_fantasia: t(v.nome_fantasia),
      documento: somenteDigitos(v.documento) || null,
      inscricao_estadual: t(v.inscricao_estadual),
      categoria: t(v.categoria),
      contato_nome: t(v.contato_nome),
      telefone: somenteDigitos(v.telefone) || null,
      whatsapp: somenteDigitos(v.whatsapp) || null,
      email: t(v.email)?.toLowerCase() ?? null,
      prazo_pagamento_dias: lerNumero(v.prazo_pagamento_dias),
      ...enderecoParaBanco(v),
      observacoes: t(v.observacoes),
      ativo: v.ativo,
    }
    try {
      if (fornecedor) {
        await atualizar.mutateAsync({ id: fornecedor.id, input })
        toast.success('Fornecedor atualizado.')
      } else {
        await criar.mutateAsync(input)
        toast.success('Fornecedor cadastrado.')
      }
      onOpenChange(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível salvar agora.')
    }
  }

  const docReg = register('documento')
  const telReg = register('telefone')
  const zapReg = register('whatsapp')

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{editando ? 'Editar fornecedor' : 'Novo fornecedor'}</DialogTitle>
          <DialogDescription>Autopeças, distribuidores e prestadores (retífica, torneiro, guincho…).</DialogDescription>
        </DialogHeader>
        <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-5" noValidate>
          <SecaoFormulario titulo="Dados">
            <Alternador<TipoPessoa>
              opcoes={[
                { valor: 'juridica', rotulo: 'Empresa (CNPJ)' },
                { valor: 'fisica', rotulo: 'Pessoa física' },
              ]}
              valor={watch('tipo_pessoa')}
              onChange={(t) => setValue('tipo_pessoa', t, { shouldDirty: true })}
            />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Campo id="nome" rotulo={juridica ? 'Razão social' : 'Nome'} erro={errors.nome?.message} className="sm:col-span-2">
                <Input id="nome" autoFocus {...register('nome')} />
              </Campo>
              {juridica && (
                <Campo id="nome_fantasia" rotulo="Nome fantasia">
                  <Input id="nome_fantasia" {...register('nome_fantasia')} />
                </Campo>
              )}
              <Campo id="documento" rotulo={juridica ? 'CNPJ' : 'CPF'} erro={errors.documento?.message}>
                <Input
                  id="documento"
                  inputMode="numeric"
                  {...docReg}
                  onChange={(e) => {
                    e.target.value = formatarCpfCnpj(e.target.value)
                    void docReg.onChange(e)
                  }}
                />
              </Campo>
              {juridica && (
                <Campo id="inscricao_estadual" rotulo="Inscrição estadual">
                  <Input id="inscricao_estadual" {...register('inscricao_estadual')} />
                </Campo>
              )}
              <Campo id="categoria" rotulo="Categoria" dica="Ex.: Autopeças, Lubrificantes, Retífica">
                <Input id="categoria" list="lista-categorias-fornecedor" {...register('categoria')} />
              </Campo>
              <Campo id="prazo_pagamento_dias" rotulo="Prazo de pagamento (dias)" erro={errors.prazo_pagamento_dias?.message} dica="Usado nas contas a pagar">
                <Input id="prazo_pagamento_dias" inputMode="numeric" {...register('prazo_pagamento_dias')} />
              </Campo>
            </div>
          </SecaoFormulario>

          <SecaoFormulario titulo="Contato">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Campo id="contato_nome" rotulo="Falar com">
                <Input id="contato_nome" placeholder="Nome do vendedor" {...register('contato_nome')} />
              </Campo>
              <Campo id="email" rotulo="E-mail" erro={errors.email?.message}>
                <Input id="email" type="email" {...register('email')} />
              </Campo>
              <Campo id="telefone" rotulo="Telefone">
                <Input
                  id="telefone"
                  type="tel"
                  {...telReg}
                  onChange={(e) => {
                    e.target.value = formatarTelefone(e.target.value)
                    void telReg.onChange(e)
                  }}
                />
              </Campo>
              <Campo id="whatsapp" rotulo="WhatsApp">
                <Input
                  id="whatsapp"
                  type="tel"
                  {...zapReg}
                  onChange={(e) => {
                    e.target.value = formatarTelefone(e.target.value)
                    void zapReg.onChange(e)
                  }}
                />
              </Campo>
            </div>
          </SecaoFormulario>

          <SecaoFormulario titulo="Endereço (opcional)">
            <CamposEndereco register={register} setValue={setValue} />
          </SecaoFormulario>

          <SecaoFormulario titulo="Observações">
            <Textarea id="observacoes" rows={2} aria-label="Observações" {...register('observacoes')} />
            {editando && (
              <label className="flex items-center gap-2 text-sm text-slate-600">
                <input type="checkbox" className="size-4 rounded border-slate-300 accent-brand-600" {...register('ativo')} />
                Fornecedor ativo
              </label>
            )}
          </SecaoFormulario>

          <datalist id="lista-categorias-fornecedor">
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
              {editando ? 'Salvar alterações' : 'Cadastrar fornecedor'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
