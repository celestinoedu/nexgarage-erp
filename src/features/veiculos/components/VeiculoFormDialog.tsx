import * as React from 'react'
import { Controller, useForm, useWatch } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { toast } from 'sonner'
import { Loader2 } from 'lucide-react'
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from '@/components/ui/dialog'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Combobox } from '@/components/shared/Combobox'
import { Campo, SecaoFormulario, Selecao } from '@/components/shared/Pagina'
import { lerNumero } from '@/lib/formatos'
import { useClientes, useVeiculoMutacoes, type VeiculoInput } from '@/features/clientes/hooks'
import { MARCAS_VEICULO, normalizarPlaca, placaValida } from '../veiculoUtils'
import { FotoModeloVeiculo } from './FotoModeloVeiculo'
import {
  COMBUSTIVEL_LABEL,
  TIPO_VEICULO_LABEL,
  formatarPlaca,
  type Combustivel,
  type TipoVeiculo,
  type Veiculo,
} from '@/types/domain'

const anoValido = (v: string) => {
  if (!v.trim()) return true
  const n = lerNumero(v)
  return n !== null && Number.isInteger(n) && n >= 1900 && n <= 2100
}

const schema = z.object({
  cliente_id: z.string().min(1, 'Escolha o dono do veículo'),
  placa: z.string().refine((v) => !v.trim() || placaValida(v), 'Placa inválida (ex.: ABC1D23 ou ABC-1234)'),
  tipo: z.enum(['carro', 'moto', 'utilitario', 'caminhao', 'outro']),
  marca: z.string(),
  modelo: z.string().trim().min(1, 'Informe o modelo'),
  versao: z.string(),
  ano_fabricacao: z.string().refine(anoValido, 'Ano inválido'),
  ano_modelo: z.string().refine(anoValido, 'Ano inválido'),
  cor: z.string(),
  combustivel: z.string(),
  motor: z.string(),
  km_atual: z.string().refine((v) => !v.trim() || (lerNumero(v) ?? -1) >= 0, 'Km inválido'),
  chassi: z.string().refine((v) => !v.trim() || v.trim().length === 17, 'O chassi tem 17 caracteres'),
  renavam: z.string(),
  observacoes: z.string(),
  ativo: z.boolean(),
})

type FormValues = z.infer<typeof schema>

function valoresIniciais(veiculo?: Veiculo | null, clienteId?: string): FormValues {
  const s = (v: string | number | null | undefined) => (v === null || v === undefined ? '' : String(v))
  return {
    cliente_id: veiculo?.cliente_id ?? clienteId ?? '',
    placa: veiculo?.placa ? formatarPlaca(veiculo.placa) : '',
    tipo: veiculo?.tipo ?? 'carro',
    marca: s(veiculo?.marca),
    modelo: s(veiculo?.modelo),
    versao: s(veiculo?.versao),
    ano_fabricacao: s(veiculo?.ano_fabricacao),
    ano_modelo: s(veiculo?.ano_modelo),
    cor: s(veiculo?.cor),
    combustivel: s(veiculo?.combustivel),
    motor: s(veiculo?.motor),
    km_atual: s(veiculo?.km_atual),
    chassi: s(veiculo?.chassi),
    renavam: s(veiculo?.renavam),
    observacoes: s(veiculo?.observacoes),
    ativo: veiculo?.ativo ?? true,
  }
}

interface VeiculoFormDialogProps {
  open: boolean
  onOpenChange: (open: boolean) => void
  veiculo?: Veiculo | null
  /** Dono fixo (vindo da ficha do cliente) — esconde a escolha de cliente ao criar. */
  clienteId?: string
}

export function VeiculoFormDialog({ open, onOpenChange, veiculo, clienteId }: VeiculoFormDialogProps) {
  const editando = Boolean(veiculo)
  const { data: clientes } = useClientes()
  const { criar, atualizar } = useVeiculoMutacoes()

  const {
    register,
    control,
    handleSubmit,
    reset,
    formState: { errors, isSubmitting },
  } = useForm<FormValues>({ resolver: zodResolver(schema), defaultValues: valoresIniciais(veiculo, clienteId) })
  const [marca, modelo] = useWatch({ control, name: ['marca', 'modelo'] })

  React.useEffect(() => {
    if (open) reset(valoresIniciais(veiculo, clienteId))
  }, [open, veiculo, clienteId, reset])

  const opcoesClientes = React.useMemo(
    () =>
      (clientes ?? [])
        .filter((c) => c.ativo || c.id === veiculo?.cliente_id)
        .map((c) => ({ value: c.id, label: c.nome })),
    [clientes, veiculo?.cliente_id],
  )

  async function onSubmit(v: FormValues) {
    const t = (s: string) => s.trim() || null
    const input: VeiculoInput = {
      cliente_id: v.cliente_id,
      placa: normalizarPlaca(v.placa),
      tipo: v.tipo as TipoVeiculo,
      marca: t(v.marca),
      modelo: v.modelo.trim(),
      versao: t(v.versao),
      ano_fabricacao: lerNumero(v.ano_fabricacao),
      ano_modelo: lerNumero(v.ano_modelo) ?? lerNumero(v.ano_fabricacao),
      cor: t(v.cor),
      combustivel: (v.combustivel || null) as Combustivel | null,
      motor: t(v.motor),
      km_atual: lerNumero(v.km_atual),
      chassi: t(v.chassi)?.toUpperCase() ?? null,
      renavam: t(v.renavam),
      observacoes: t(v.observacoes),
      ativo: v.ativo,
    }
    try {
      if (veiculo) {
        await atualizar.mutateAsync({ id: veiculo.id, input })
        toast.success('Veículo atualizado.')
      } else {
        await criar.mutateAsync(input)
        toast.success('Veículo cadastrado.')
      }
      onOpenChange(false)
    } catch (err) {
      toast.error(err instanceof Error ? err.message : 'Não foi possível salvar agora.')
    }
  }

  const placaRegistro = register('placa')
  const chassiRegistro = register('chassi')
  const mostrarCliente = editando || !clienteId

  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent className="max-w-2xl">
        <DialogHeader>
          <DialogTitle>{editando ? 'Editar veículo' : 'Novo veículo'}</DialogTitle>
          <DialogDescription>Placa e modelo bastam para começar. Km e chassi ajudam no histórico e nas revisões.</DialogDescription>
        </DialogHeader>

        <form onSubmit={handleSubmit(onSubmit)} className="flex flex-col gap-5" noValidate>
          <SecaoFormulario titulo="Identificação">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
              {mostrarCliente && (
                <Campo
                  id="cliente_id"
                  rotulo="Dono (cliente)"
                  erro={errors.cliente_id?.message}
                  dica={editando ? 'Trocar o dono mantém o histórico de serviços do carro.' : undefined}
                  className="col-span-2 sm:col-span-6"
                >
                  <Controller
                    control={control}
                    name="cliente_id"
                    render={({ field }) => (
                      <Combobox
                        id="cliente_id"
                        options={opcoesClientes}
                        value={field.value || null}
                        onChange={field.onChange}
                        placeholder="Escolha o cliente"
                        searchPlaceholder="Buscar cliente…"
                        emptyMessage="Nenhum cliente com esse nome."
                      />
                    )}
                  />
                </Campo>
              )}
              <Campo id="placa" rotulo="Placa" erro={errors.placa?.message} className="col-span-1 sm:col-span-2">
                <Input
                  id="placa"
                  autoFocus={!mostrarCliente}
                  className="font-mono uppercase"
                  maxLength={8}
                  placeholder="ABC1D23"
                  {...placaRegistro}
                  onChange={(e) => {
                    e.target.value = e.target.value.toUpperCase()
                    void placaRegistro.onChange(e)
                  }}
                />
              </Campo>
              <Campo id="tipo" rotulo="Tipo" className="col-span-1 sm:col-span-2">
                <Selecao id="tipo" {...register('tipo')}>
                  {Object.entries(TIPO_VEICULO_LABEL).map(([valor, rotulo]) => (
                    <option key={valor} value={valor}>
                      {rotulo}
                    </option>
                  ))}
                </Selecao>
              </Campo>
              <Campo id="km_atual" rotulo="Km atual" erro={errors.km_atual?.message} className="col-span-2 sm:col-span-2">
                <Input id="km_atual" inputMode="numeric" {...register('km_atual')} />
              </Campo>
              <Campo id="marca" rotulo="Marca" className="col-span-1 sm:col-span-2">
                <Input id="marca" list="lista-marcas-veiculo" {...register('marca')} />
              </Campo>
              <Campo id="modelo" rotulo="Modelo" erro={errors.modelo?.message} className="col-span-1 sm:col-span-2">
                <Input id="modelo" placeholder="Ex.: Onix" {...register('modelo')} />
              </Campo>
              <Campo id="versao" rotulo="Versão" className="col-span-2 sm:col-span-2">
                <Input id="versao" placeholder="Ex.: LT 1.0 Turbo" {...register('versao')} />
              </Campo>
              <Campo id="ano_fabricacao" rotulo="Ano fabricação" erro={errors.ano_fabricacao?.message} className="col-span-1 sm:col-span-2">
                <Input id="ano_fabricacao" inputMode="numeric" maxLength={4} {...register('ano_fabricacao')} />
              </Campo>
              <Campo id="ano_modelo" rotulo="Ano modelo" erro={errors.ano_modelo?.message} className="col-span-1 sm:col-span-2">
                <Input id="ano_modelo" inputMode="numeric" maxLength={4} {...register('ano_modelo')} />
              </Campo>
              <Campo id="cor" rotulo="Cor" className="col-span-2 sm:col-span-2">
                <Input id="cor" {...register('cor')} />
              </Campo>
            </div>
            {open && <FotoModeloVeiculo marca={marca} modelo={modelo} />}
          </SecaoFormulario>

          <SecaoFormulario titulo="Dados técnicos (opcional)">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
              <Campo id="combustivel" rotulo="Combustível" className="col-span-1 sm:col-span-2">
                <Selecao id="combustivel" {...register('combustivel')}>
                  <option value="">—</option>
                  {Object.entries(COMBUSTIVEL_LABEL).map(([valor, rotulo]) => (
                    <option key={valor} value={valor}>
                      {rotulo}
                    </option>
                  ))}
                </Selecao>
              </Campo>
              <Campo id="motor" rotulo="Motor" className="col-span-1 sm:col-span-2">
                <Input id="motor" placeholder="Ex.: 1.6 16V" {...register('motor')} />
              </Campo>
              <Campo id="renavam" rotulo="Renavam" className="col-span-2 sm:col-span-2">
                <Input id="renavam" inputMode="numeric" {...register('renavam')} />
              </Campo>
              <Campo id="chassi" rotulo="Chassi" erro={errors.chassi?.message} className="col-span-2 sm:col-span-6">
                <Input
                  id="chassi"
                  className="font-mono uppercase"
                  maxLength={17}
                  {...chassiRegistro}
                  onChange={(e) => {
                    e.target.value = e.target.value.toUpperCase()
                    void chassiRegistro.onChange(e)
                  }}
                />
              </Campo>
            </div>
          </SecaoFormulario>

          <SecaoFormulario titulo="Observações">
            <Textarea id="observacoes" rows={2} aria-label="Observações" placeholder="Ex.: usa óleo 0W20, alarme com chave codificada…" {...register('observacoes')} />
            {editando && (
              <label className="flex items-center gap-2 text-sm text-slate-600">
                <input type="checkbox" className="size-4 rounded border-slate-300 accent-brand-600" {...register('ativo')} />
                Veículo ativo (desmarque se foi vendido ou não volta mais)
              </label>
            )}
          </SecaoFormulario>

          <datalist id="lista-marcas-veiculo">
            {MARCAS_VEICULO.map((m) => (
              <option key={m} value={m} />
            ))}
          </datalist>

          <DialogFooter className="mt-1">
            <Button type="button" variant="secondary" onClick={() => onOpenChange(false)}>
              Cancelar
            </Button>
            <Button type="submit" disabled={isSubmitting}>
              {isSubmitting && <Loader2 className="animate-spin" />}
              {editando ? 'Salvar alterações' : 'Cadastrar veículo'}
            </Button>
          </DialogFooter>
        </form>
      </DialogContent>
    </Dialog>
  )
}
