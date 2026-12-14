import * as React from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import { Loader2, Lock } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Campo, SecaoFormulario, Selecao } from '@/components/shared/Pagina'
import { cpfCnpjValido, formatarCpfCnpj, somenteDigitos } from '@/lib/documentoFiscal'
import { formatarTelefone, lerNumero, numeroParaCampo } from '@/lib/formatos'
import { usePermissoes } from '@/hooks/usePermissoes'
import { useConfiguracoes } from '@/hooks/useConfiguracoes'
import { useUsuarios } from '@/features/configuracoes/hooks/useUsuarios'
import { FUNCAO_COLABORADOR_LABEL, type Colaborador, type ColaboradorPrivado, type FuncaoColaborador } from '@/types/domain'
import { useColaboradorMutacoes, useColaboradores, useSalvarColaboradorPrivado, type ColaboradorInput } from '../hooks'

const percentual = z.string().refine((v) => {
  if (!v.trim()) return true
  const n = lerNumero(v)
  return n !== null && n >= 0 && n <= 100
}, 'Entre 0 e 100')

const schema = z.object({
  nome: z.string().trim().min(2, 'Informe o nome'),
  funcao: z.string(),
  telefone: z.string(),
  email: z.union([z.literal(''), z.email('E-mail inválido')]),
  data_admissao: z.string(),
  data_desligamento: z.string(),
  profile_id: z.string(),
  observacoes: z.string(),
  ativo: z.boolean(),
  documento: z.string().refine((v) => !somenteDigitos(v) || (somenteDigitos(v).length === 11 && cpfCnpjValido(v)), 'CPF inválido'),
  salario: z.string().refine((v) => !v.trim() || (lerNumero(v) ?? -1) >= 0, 'Valor inválido'),
  comissao_servicos_pct: percentual,
  comissao_produtos_pct: percentual,
  chave_pix: z.string(),
  dados_bancarios: z.string(),
})

type FormValues = z.infer<typeof schema>

function valoresIniciais(c?: Colaborador | null, p?: ColaboradorPrivado | null): FormValues {
  return {
    nome: c?.nome ?? '',
    funcao: c?.funcao ?? 'mecanico',
    telefone: formatarTelefone(c?.telefone),
    email: c?.email ?? '',
    data_admissao: c?.data_admissao ?? '',
    data_desligamento: c?.data_desligamento ?? '',
    profile_id: c?.profile_id ?? '',
    observacoes: c?.observacoes ?? '',
    ativo: c?.ativo ?? true,
    documento: p?.documento ? formatarCpfCnpj(p.documento) : '',
    salario: numeroParaCampo(p?.salario),
    comissao_servicos_pct: numeroParaCampo(p?.comissao_servicos_pct, 1),
    comissao_produtos_pct: numeroParaCampo(p?.comissao_produtos_pct, 1),
    chave_pix: p?.chave_pix ?? '',
    dados_bancarios: p?.dados_bancarios ?? '',
  }
}

interface Props {
  open: boolean
  onOpenChange: (open: boolean) => void
  colaborador?: Colaborador | null
  privado?: ColaboradorPrivado | null
}

/**
 * Cadastro do colaborador. A ficha básica é do administrador; o bloco
 * "Remuneração e dados pessoais" (CPF, salário, comissão, Pix) é gravado à
 * parte e só aparece para administrador e financeiro — o financeiro abre a
 * mesma ficha, mas só consegue alterar esse bloco.
 */
export function ColaboradorFormDialog({ open, onOpenChange, colaborador, privado }: Props) {
  const editando = Boolean(colaborador)
  const { podeGerirEquipe, podeVerDadosPrivados } = usePermissoes()
  const { data: config } = useConfiguracoes()
  const { data: usuarios } = useUsuarios(podeGerirEquipe)
  const { data: colaboradores } = useColaboradores()
  const { criar, atualizar } = useColaboradorMutacoes()
  const salvarPrivado = useSalvarColaboradorPrivado()

  const {
    register,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: valoresIniciais(colaborador, privado) })

  React.useEffect(() => {
    if (open) reset(valoresIniciais(colaborador, privado))
  }, [open, colaborador, privado, reset])

  // Usuários ainda sem colaborador (ou o já vinculado a este).
  const usuariosLivres = React.useMemo(() => {
    const usados = new Set((colaboradores ?? []).filter((c) => c.id !== colaborador?.id).map((c) => c.profile_id))
    return (usuarios ?? []).filter((u) => !usados.has(u.id))
  }, [usuarios, colaboradores, colaborador?.id])

  const docReg = register('documento')
  const telReg = register('telefone')

  async function onSubmit(v: FormValues) {
    const t = (s: string) => s.trim() || null
    try {
      let id = colaborador?.id
      if (podeGerirEquipe) {
        const input: ColaboradorInput = {
          nome: v.nome.trim(),
          funcao: v.funcao as FuncaoColaborador,
          telefone: somenteDigitos(v.telefone) || null,
          email: t(v.email)?.toLowerCase() ?? null,
          data_admissao: v.data_admissao || null,
          data_desligamento: v.data_desligamento || null,
          profile_id: v.profile_id || null,
          observacoes: t(v.observacoes),
          ativo: v.ativo,
        }
        if (colaborador) await atualizar.mutateAsync({ id: colaborador.id, input })
        else id = (await criar.mutateAsync(input)).id
      }
      if (podeVerDadosPrivados && id) {
        await salvarPrivado.mutateAsync({
          colaborador_id: id,
          documento: somenteDigitos(v.documento) || null,
          salario: lerNumero(v.salario),
          comissao_servicos_pct: lerNumero(v.comissao_servicos_pct),
          comissao_produtos_pct: lerNumero(v.comissao_produtos_pct),
          chave_pix: t(v.chave_pix),
          dados_bancarios: t(v.dados_bancarios),
        })
      }
      toast.success(editando ? 'Colaborador atualizado.' : 'Colaborador cadastrado.')
      onOpenChange(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível salvar agora.')
    }
  }

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{editando ? 'Editar colaborador' : 'Novo colaborador'}</DialogTitle>
          <DialogDescription>Quem trabalha na oficina — mecânicos recebem os serviços das ordens e as comissões.</DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-5" noValidate>
          <fieldset disabled={!podeGerirEquipe} className="flex flex-col gap-5 disabled:opacity-70">
            <SecaoFormulario titulo="Ficha">
              <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                <Campo id="nome" rotulo="Nome" erro={errors.nome?.message} className="sm:col-span-2">
                  <Input id="nome" autoFocus={podeGerirEquipe} {...register('nome')} />
                </Campo>
                <Campo id="funcao" rotulo="Função">
                  <Selecao id="funcao" {...register('funcao')}>
                    {Object.entries(FUNCAO_COLABORADOR_LABEL).map(([valor, rotulo]) => (
                      <option key={valor} value={valor}>
                        {rotulo}
                      </option>
                    ))}
                  </Selecao>
                </Campo>
                <Campo id="telefone" rotulo="Telefone / WhatsApp">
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
                <Campo id="email" rotulo="E-mail" erro={errors.email?.message}>
                  <Input id="email" type="email" {...register('email')} />
                </Campo>
                <Campo id="profile_id" rotulo="Acesso ao sistema" dica="Liga o colaborador a um usuário (ex.: mecânico que vê as próprias OS)">
                  <Selecao id="profile_id" {...register('profile_id')}>
                    <option value="">Sem acesso ao sistema</option>
                    {usuariosLivres.map((u) => (
                      <option key={u.id} value={u.id}>
                        {u.nome ?? 'Usuário sem nome'}
                      </option>
                    ))}
                  </Selecao>
                </Campo>
                <Campo id="data_admissao" rotulo="Admissão">
                  <Input id="data_admissao" type="date" {...register('data_admissao')} />
                </Campo>
                <Campo id="data_desligamento" rotulo="Desligamento">
                  <Input id="data_desligamento" type="date" {...register('data_desligamento')} />
                </Campo>
              </div>
              <Textarea id="observacoes" rows={2} aria-label="Observações" placeholder="Especialidades, certificações…" {...register('observacoes')} />
              {editando && (
                <label className="flex items-center gap-2 text-sm text-slate-600">
                  <input type="checkbox" className="size-4 rounded border-slate-300 accent-brand-600" {...register('ativo')} />
                  Colaborador ativo
                </label>
              )}
            </SecaoFormulario>
          </fieldset>

          {podeVerDadosPrivados && (
            <SecaoFormulario titulo="Remuneração e dados pessoais">
              <p className="-mt-1 flex items-center gap-1.5 text-xs text-slate-400">
                <Lock size={12} />
                Visível só para administrador e financeiro.
              </p>
              <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                <Campo id="documento" rotulo="CPF" erro={errors.documento?.message} className="col-span-2 sm:col-span-2">
                  <Input
                    id="documento"
                    inputMode="numeric"
                    autoFocus={!podeGerirEquipe}
                    {...docReg}
                    onChange={(e) => {
                      e.target.value = formatarCpfCnpj(e.target.value).slice(0, 14)
                      void docReg.onChange(e)
                    }}
                  />
                </Campo>
                <Campo id="salario" rotulo="Salário fixo (R$)" erro={errors.salario?.message} className="col-span-2 sm:col-span-2">
                  <Input id="salario" inputMode="decimal" {...register('salario')} />
                </Campo>
                <Campo
                  id="comissao_servicos_pct"
                  rotulo="Comissão em serviços (%)"
                  erro={errors.comissao_servicos_pct?.message}
                  dica={`Vazio = padrão (${config?.comissao_servicos_padrao ?? 0}%)`}
                  className="col-span-1 sm:col-span-2"
                >
                  <Input id="comissao_servicos_pct" inputMode="decimal" {...register('comissao_servicos_pct')} />
                </Campo>
                <Campo
                  id="comissao_produtos_pct"
                  rotulo="Comissão em peças (%)"
                  erro={errors.comissao_produtos_pct?.message}
                  dica={`Vazio = padrão (${config?.comissao_produtos_padrao ?? 0}%)`}
                  className="col-span-1 sm:col-span-2"
                >
                  <Input id="comissao_produtos_pct" inputMode="decimal" {...register('comissao_produtos_pct')} />
                </Campo>
                <Campo id="chave_pix" rotulo="Chave Pix" className="col-span-2 sm:col-span-2">
                  <Input id="chave_pix" {...register('chave_pix')} />
                </Campo>
                <Campo id="dados_bancarios" rotulo="Banco / agência / conta" className="col-span-2 sm:col-span-2">
                  <Input id="dados_bancarios" {...register('dados_bancarios')} />
                </Campo>
              </div>
            </SecaoFormulario>
          )}

          <DialogFooter className="mt-1">
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="animate-spin" />}
              {editando ? 'Salvar alterações' : 'Cadastrar colaborador'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
