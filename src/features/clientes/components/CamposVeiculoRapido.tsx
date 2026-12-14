import type { FieldErrors, FieldValues, Path, UseFormRegister } from 'react-hook-form'
import { z } from 'zod'
import { Input } from '@/components/ui/input'
import { Campo } from '@/components/shared/Pagina'
import { MARCAS_VEICULO, normalizarPlaca, placaValida } from '@/features/veiculos/veiculoUtils'
import { lerNumero } from '@/lib/formatos'
import type { VeiculoInput } from '../hooks'

/** Veículo "rápido" dentro do cadastro de cliente: só o essencial do balcão. */
export const schemaVeiculoRapido = z
  .object({
    placa: z.string(),
    marca: z.string(),
    modelo: z.string(),
    ano_modelo: z.string(),
    km_atual: z.string(),
  })
  .superRefine((v, ctx) => {
    const preenchido = Object.values(v).some((x) => x.trim())
    if (!preenchido) return
    if (!v.modelo.trim()) ctx.addIssue({ code: 'custom', path: ['modelo'], message: 'Informe o modelo do veículo' })
    if (v.placa.trim() && !placaValida(v.placa)) {
      ctx.addIssue({ code: 'custom', path: ['placa'], message: 'Placa inválida (ex.: ABC1D23 ou ABC-1234)' })
    }
    const ano = lerNumero(v.ano_modelo)
    if (v.ano_modelo.trim() && (ano === null || ano < 1900 || ano > 2100)) {
      ctx.addIssue({ code: 'custom', path: ['ano_modelo'], message: 'Ano inválido' })
    }
  })

export type VeiculoRapido = z.infer<typeof schemaVeiculoRapido>

export function veiculoRapidoVazio(): VeiculoRapido {
  return { placa: '', marca: '', modelo: '', ano_modelo: '', km_atual: '' }
}

export function veiculoRapidoParaBanco(v: VeiculoRapido, clienteId: string): VeiculoInput | null {
  if (!v.modelo.trim()) return null
  const ano = lerNumero(v.ano_modelo)
  return {
    cliente_id: clienteId,
    placa: normalizarPlaca(v.placa),
    tipo: 'carro',
    marca: v.marca.trim() || null,
    modelo: v.modelo.trim(),
    versao: null,
    ano_fabricacao: ano,
    ano_modelo: ano,
    cor: null,
    combustivel: null,
    motor: null,
    chassi: null,
    renavam: null,
    km_atual: lerNumero(v.km_atual),
    observacoes: null,
    ativo: true,
  }
}

export function CamposVeiculoRapido<T extends FieldValues & { veiculo: VeiculoRapido }>({
  register,
  erros,
}: {
  register: UseFormRegister<T>
  erros?: FieldErrors<VeiculoRapido>
}) {
  const campo = (nome: keyof VeiculoRapido) => register(`veiculo.${nome}` as Path<T>)
  const placa = campo('placa')
  return (
    <div className="grid grid-cols-2 gap-3 sm:grid-cols-6">
      <Campo id="veiculo-placa" rotulo="Placa" erro={erros?.placa?.message} className="col-span-1 sm:col-span-2">
        <Input
          id="veiculo-placa"
          className="uppercase"
          maxLength={8}
          placeholder="ABC1D23"
          {...placa}
          onChange={(e) => {
            e.target.value = e.target.value.toUpperCase()
            void placa.onChange(e)
          }}
        />
      </Campo>
      <Campo id="veiculo-marca" rotulo="Marca" className="col-span-1 sm:col-span-2">
        <Input id="veiculo-marca" list="lista-marcas" {...campo('marca')} />
      </Campo>
      <Campo id="veiculo-modelo" rotulo="Modelo" erro={erros?.modelo?.message} className="col-span-2 sm:col-span-2">
        <Input id="veiculo-modelo" placeholder="Ex.: Onix 1.0" {...campo('modelo')} />
      </Campo>
      <Campo id="veiculo-ano" rotulo="Ano" erro={erros?.ano_modelo?.message} className="col-span-1 sm:col-span-2">
        <Input id="veiculo-ano" inputMode="numeric" maxLength={4} {...campo('ano_modelo')} />
      </Campo>
      <Campo id="veiculo-km" rotulo="Km atual" className="col-span-1 sm:col-span-2">
        <Input id="veiculo-km" inputMode="numeric" {...campo('km_atual')} />
      </Campo>
      <datalist id="lista-marcas">
        {MARCAS_VEICULO.map((m) => (
          <option key={m} value={m} />
        ))}
      </datalist>
    </div>
  )
}
