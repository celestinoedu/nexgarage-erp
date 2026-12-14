import * as React from 'react'
import { Loader2 } from 'lucide-react'
import type { UseFormRegister, UseFormSetValue, FieldValues, Path, PathValue } from 'react-hook-form'
import { Input } from '@/components/ui/input'
import { Campo, Selecao, UFS } from './Pagina'
import { formatarCep } from '@/lib/formatos'
import { somenteDigitos } from '@/lib/documentoFiscal'

export interface EnderecoForm {
  cep: string
  logradouro: string
  numero: string
  complemento: string
  bairro: string
  cidade: string
  uf: string
}

/**
 * Bloco de endereço com preenchimento pelo CEP (ViaCEP: gratuito, sem chave,
 * domínio liberado no CSP do index.html). Se a consulta falhar, nada trava —
 * a pessoa só digita o endereço à mão.
 */
export function CamposEndereco<T extends FieldValues & EnderecoForm>({
  register,
  setValue,
}: {
  register: UseFormRegister<T>
  setValue: UseFormSetValue<T>
}) {
  const [buscando, setBuscando] = React.useState(false)
  const ultimoCep = React.useRef('')

  async function buscarCep(valor: string) {
    const cep = somenteDigitos(valor)
    if (cep.length !== 8 || cep === ultimoCep.current) return
    ultimoCep.current = cep
    setBuscando(true)
    try {
      const resposta = await fetch(`https://viacep.com.br/ws/${cep}/json/`)
      const dados = (await resposta.json()) as { erro?: boolean; logradouro?: string; bairro?: string; localidade?: string; uf?: string }
      if (dados.erro) return
      const definir = (campo: keyof EnderecoForm, v?: string) => {
        if (v) setValue(campo as Path<T>, v as PathValue<T, Path<T>>, { shouldDirty: true })
      }
      definir('logradouro', dados.logradouro)
      definir('bairro', dados.bairro)
      definir('cidade', dados.localidade)
      definir('uf', dados.uf)
    } catch {
      // Sem internet ou serviço fora do ar: segue com preenchimento manual.
    } finally {
      setBuscando(false)
    }
  }

  const cepRegistro = register('cep' as Path<T>)

  return (
    <div className="grid grid-cols-1 gap-3 sm:grid-cols-6">
      <Campo id="cep" rotulo="CEP" dica="Preenche o endereço sozinho" className="sm:col-span-2">
        <div className="relative">
          <Input
            id="cep"
            inputMode="numeric"
            placeholder="00000-000"
            {...cepRegistro}
            onChange={(e) => {
              e.target.value = formatarCep(e.target.value)
              void cepRegistro.onChange(e)
              void buscarCep(e.target.value)
            }}
          />
          {buscando && <Loader2 size={16} className="absolute right-3 top-1/2 -translate-y-1/2 animate-spin text-slate-400" />}
        </div>
      </Campo>
      <Campo id="logradouro" rotulo="Rua / Avenida" className="sm:col-span-4">
        <Input id="logradouro" {...register('logradouro' as Path<T>)} />
      </Campo>
      <Campo id="numero" rotulo="Número" className="sm:col-span-2">
        <Input id="numero" {...register('numero' as Path<T>)} />
      </Campo>
      <Campo id="complemento" rotulo="Complemento" className="sm:col-span-4">
        <Input id="complemento" {...register('complemento' as Path<T>)} />
      </Campo>
      <Campo id="bairro" rotulo="Bairro" className="sm:col-span-2">
        <Input id="bairro" {...register('bairro' as Path<T>)} />
      </Campo>
      <Campo id="cidade" rotulo="Cidade" className="sm:col-span-3">
        <Input id="cidade" {...register('cidade' as Path<T>)} />
      </Campo>
      <Campo id="uf" rotulo="UF" className="sm:col-span-1">
        <Selecao id="uf" {...register('uf' as Path<T>)}>
          <option value="">—</option>
          {UFS.map((uf) => (
            <option key={uf} value={uf}>
              {uf}
            </option>
          ))}
        </Selecao>
      </Campo>
    </div>
  )
}

/** Converte os campos do formulário para o payload do banco (vazio → null). */
export function enderecoParaBanco(v: EnderecoForm) {
  const t = (s: string) => s.trim() || null
  return {
    cep: somenteDigitos(v.cep) || null,
    logradouro: t(v.logradouro),
    numero: t(v.numero),
    complemento: t(v.complemento),
    bairro: t(v.bairro),
    cidade: t(v.cidade),
    uf: v.uf || null,
  }
}

export function enderecoParaForm(e: Partial<Record<keyof EnderecoForm, string | null>> | null | undefined): EnderecoForm {
  return {
    cep: formatarCep(e?.cep ?? ''),
    logradouro: e?.logradouro ?? '',
    numero: e?.numero ?? '',
    complemento: e?.complemento ?? '',
    bairro: e?.bairro ?? '',
    cidade: e?.cidade ?? '',
    uf: e?.uf ?? '',
  }
}

/** Endereço numa linha só, para listas e PDFs. */
export function enderecoResumo(e: Partial<Record<keyof EnderecoForm, string | null>>): string {
  const rua = [e.logradouro, e.numero].filter(Boolean).join(', ')
  const cidade = [e.cidade, e.uf].filter(Boolean).join('/')
  return [rua, e.bairro, cidade].filter(Boolean).join(' · ')
}
