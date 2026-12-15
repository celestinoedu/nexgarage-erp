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
import { formatarTelefone } from '@/lib/formatos'
import { FotoModeloVeiculo } from '@/features/veiculos/components/FotoModeloVeiculo'
import { useClienteMutacoes, useVeiculoMutacoes } from '../hooks'
import { CamposVeiculoRapido, veiculoRapidoVazio, veiculoRapidoParaBanco, schemaVeiculoRapido } from './CamposVeiculoRapido'
import type { Cliente, TipoPessoa } from '@/types/domain'

const schema = z
  .object({
    tipo_pessoa: z.enum(['fisica', 'juridica']),
    nome: z.string().trim().min(2, 'Informe o nome do cliente'),
    nome_fantasia: z.string(),
    documento: z.string().refine((v) => !somenteDigitos(v) || cpfCnpjValido(v), 'CPF ou CNPJ inválido. Confira os números.'),
    rg_ie: z.string(),
    data_nascimento: z.string(),
    telefone: z.string(),
    whatsapp: z.string(),
    email: z.union([z.literal(''), z.email('E-mail inválido')]),
    cep: z.string(),
    logradouro: z.string(),
    numero: z.string(),
    complemento: z.string(),
    bairro: z.string(),
    cidade: z.string(),
    uf: z.string(),
    aceita_contato: z.boolean(),
    observacoes: z.string(),
    ativo: z.boolean(),
    veiculo: schemaVeiculoRapido,
  })
  .refine((v) => somenteDigitos(v.telefone).length >= 10 || somenteDigitos(v.whatsapp).length >= 10, {
    message: 'Informe um telefone ou WhatsApp para contato',
    path: ['telefone'],
  })

type FormValues = z.infer<typeof schema>

interface ClienteFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  cliente?: Cliente | null
  /** Chamado depois de criar, com o cliente novo (ex.: para abrir a ficha). */
  onCriado?: (cliente: Cliente) => void
}

function valoresIniciais(cliente?: Cliente | null): FormValues {
  return {
    tipo_pessoa: cliente?.tipo_pessoa ?? 'fisica',
    nome: cliente?.nome ?? '',
    nome_fantasia: cliente?.nome_fantasia ?? '',
    documento: cliente?.documento ? formatarCpfCnpj(cliente.documento) : '',
    rg_ie: cliente?.rg_ie ?? '',
    data_nascimento: cliente?.data_nascimento ?? '',
    telefone: formatarTelefone(cliente?.telefone),
    whatsapp: formatarTelefone(cliente?.whatsapp),
    email: cliente?.email ?? '',
    ...enderecoParaForm(cliente),
    aceita_contato: cliente?.aceita_contato ?? true,
    observacoes: cliente?.observacoes ?? '',
    ativo: cliente?.ativo ?? true,
    veiculo: veiculoRapidoVazio(),
  }
}

/**
 * Cadastro de cliente em um único modal (regra do NexLab: nada de wizard).
 * Ao criar, dá para já informar o primeiro veículo — no balcão o cliente
 * quase sempre chega com o carro.
 */
export function ClienteFormDialog({ open, onOpenChange, cliente, onCriado }: ClienteFormDialogProps) {
  const editando = Boolean(cliente)
  const { criar, atualizar } = useClienteMutacoes()
  const { criar: criarVeiculo } = useVeiculoMutacoes()

  const {
    register,
    handleSubmit,
    reset,
    watch,
    setValue,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: valoresIniciais(cliente) })

  React.useEffect(() => {
    if (open) reset(valoresIniciais(cliente))
  }, [open, cliente, reset])

  const tipoPessoa = watch('tipo_pessoa')
  const juridica = tipoPessoa === 'juridica'
  const [marcaVeiculo, modeloVeiculo] = watch(['veiculo.marca', 'veiculo.modelo'])

  async function onSubmit(v: FormValues) {
    const input = {
      tipo_pessoa: v.tipo_pessoa,
      nome: v.nome.trim(),
      nome_fantasia: juridica ? v.nome_fantasia.trim() || null : null,
      documento: somenteDigitos(v.documento) || null,
      rg_ie: v.rg_ie.trim() || null,
      data_nascimento: !juridica && v.data_nascimento ? v.data_nascimento : null,
      telefone: somenteDigitos(v.telefone) || null,
      whatsapp: somenteDigitos(v.whatsapp) || null,
      email: v.email.trim().toLowerCase() || null,
      ...enderecoParaBanco(v),
      aceita_contato: v.aceita_contato,
      observacoes: v.observacoes.trim() || null,
      ativo: v.ativo,
    }

    try {
      if (cliente) {
        await atualizar.mutateAsync({ id: cliente.id, input })
        toast.success('Cliente atualizado.')
        onOpenChange(false)
        return
      }
      const novo = await criar.mutateAsync(input)
      const veiculo = veiculoRapidoParaBanco(v.veiculo, novo.id)
      if (veiculo) {
        try {
          await criarVeiculo.mutateAsync(veiculo)
        } catch (err) {
          toast.warning(
            `Cliente salvo, mas o veículo não: ${err instanceof Error ? err.message : 'tente de novo'} Cadastre o veículo pela ficha do cliente.`,
          )
          onOpenChange(false)
          onCriado?.(novo)
          return
        }
      }
      toast.success(veiculo ? 'Cliente e veículo cadastrados.' : 'Cliente cadastrado.')
      onOpenChange(false)
      onCriado?.(novo)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível salvar agora.')
    }
  }

  const docRegistro = register('documento')
  const telRegistro = register('telefone')
  const zapRegistro = register('whatsapp')

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{editando ? 'Editar cliente' : 'Novo cliente'}</DialogTitle>
          <DialogDescription>
            {editando ? 'Altere os dados e salve.' : 'Só o nome e um telefone são obrigatórios — o resto pode ser completado depois.'}
          </DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-5" noValidate>
          <SecaoFormulario titulo="Dados do cliente">
            <Alternador<TipoPessoa>
              opcoes={[
                { valor: 'fisica', rotulo: 'Pessoa física' },
                { valor: 'juridica', rotulo: 'Empresa (CNPJ)' },
              ]}
              valor={tipoPessoa}
              onChange={(t) => setValue('tipo_pessoa', t, { shouldDirty: true })}
            />
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Campo id="nome" rotulo={juridica ? 'Razão social' : 'Nome completo'} erro={errors.nome?.message} className="sm:col-span-2">
                <Input id="nome" autoFocus {...register('nome')} />
              </Campo>
              {juridica && (
                <Campo id="nome_fantasia" rotulo="Nome fantasia" className="sm:col-span-2">
                  <Input id="nome_fantasia" {...register('nome_fantasia')} />
                </Campo>
              )}
              <Campo id="documento" rotulo={juridica ? 'CNPJ' : 'CPF'} erro={errors.documento?.message}>
                <Input
                  id="documento"
                  inputMode="numeric"
                  {...docRegistro}
                  onChange={(e) => {
                    e.target.value = formatarCpfCnpj(e.target.value)
                    void docRegistro.onChange(e)
                  }}
                />
              </Campo>
              <Campo id="rg_ie" rotulo={juridica ? 'Inscrição estadual' : 'RG'}>
                <Input id="rg_ie" {...register('rg_ie')} />
              </Campo>
              {!juridica && (
                <Campo id="data_nascimento" rotulo="Data de nascimento" dica="Para lembrar do aniversário">
                  <Input id="data_nascimento" type="date" {...register('data_nascimento')} />
                </Campo>
              )}
            </div>
          </SecaoFormulario>

          <SecaoFormulario titulo="Contato">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
              <Campo id="telefone" rotulo="Telefone" erro={errors.telefone?.message}>
                <Input
                  id="telefone"
                  type="tel"
                  inputMode="tel"
                  {...telRegistro}
                  onChange={(e) => {
                    e.target.value = formatarTelefone(e.target.value)
                    void telRegistro.onChange(e)
                  }}
                />
              </Campo>
              <Campo id="whatsapp" rotulo="WhatsApp" dica="Usado para enviar orçamentos e avisos">
                <Input
                  id="whatsapp"
                  type="tel"
                  inputMode="tel"
                  {...zapRegistro}
                  onChange={(e) => {
                    e.target.value = formatarTelefone(e.target.value)
                    void zapRegistro.onChange(e)
                  }}
                />
              </Campo>
              <Campo id="email" rotulo="E-mail" erro={errors.email?.message} className="sm:col-span-2">
                <Input id="email" type="email" autoComplete="off" {...register('email')} />
              </Campo>
            </div>
            <label className="flex items-start gap-2 text-sm text-slate-600">
              <input type="checkbox" className="mt-0.5 size-4 rounded border-slate-300 accent-brand-600" {...register('aceita_contato')} />
              <span>
                Cliente autoriza receber lembretes de revisão e avisos da oficina
                <span className="block text-xs text-slate-400">LGPD: desmarque se o cliente não quiser ser contatado.</span>
              </span>
            </label>
          </SecaoFormulario>

          <SecaoFormulario titulo="Endereço (opcional)">
            <CamposEndereco register={register} setValue={setValue} />
          </SecaoFormulario>

          {!editando && (
            <SecaoFormulario titulo="Veículo (opcional)">
              <CamposVeiculoRapido register={register} erros={errors.veiculo} />
              {open && marcaVeiculo.trim() && modeloVeiculo.trim() && (
                <FotoModeloVeiculo marca={marcaVeiculo} modelo={modeloVeiculo} />
              )}
            </SecaoFormulario>
          )}

          <SecaoFormulario titulo="Observações">
            <Textarea id="observacoes" rows={2} aria-label="Observações" placeholder="Preferências, indicações, avisos para a equipe…" {...register('observacoes')} />
            {editando && (
              <label className="flex items-center gap-2 text-sm text-slate-600">
                <input type="checkbox" className="size-4 rounded border-slate-300 accent-brand-600" {...register('ativo')} />
                Cliente ativo (desmarque para ocultar das buscas sem apagar o histórico)
              </label>
            )}
          </SecaoFormulario>

          <DialogFooter className="mt-1">
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="animate-spin" />}
              {editando ? 'Salvar alterações' : 'Cadastrar cliente'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
