import * as React from 'react'
import { toast } from 'sonner'
import { Input } from '@/components/ui/input'
import { Textarea } from '@/components/ui/textarea'
import { Campo } from '@/components/shared/Pagina'

/**
 * Campos que gravam sozinhos ao sair (sem botão "Salvar"), como nos itens.
 * Em caso de erro, voltam ao valor salvo e avisam.
 */

interface BaseProps {
  id: string
  rotulo: string
  valor: string | null
  editavel: boolean
  onSalvar: (valor: string | null) => Promise<unknown>
  dica?: string
  placeholder?: string
}

export function TextoAutoSalvo({ id, rotulo, valor, editavel, onSalvar, dica, placeholder, linhas = 3 }: BaseProps & { linhas?: number }) {
  const [texto, setTexto] = React.useState(valor ?? '')
  React.useEffect(() => setTexto(valor ?? ''), [valor])

  async function aoSair() {
    const novo = texto.trim() || null
    if (novo === (valor ?? null)) return
    try {
      await onSalvar(novo)
    } catch (erro) {
      setTexto(valor ?? '')
      toast.error(erro instanceof Error ? erro.message : 'Não foi possível salvar.')
    }
  }

  return (
    <Campo id={id} rotulo={rotulo} dica={dica}>
      {editavel ? (
        <Textarea id={id} rows={linhas} value={texto} placeholder={placeholder} onChange={(e) => setTexto(e.target.value)} onBlur={() => void aoSair()} />
      ) : (
        <p id={id} className="min-h-10 whitespace-pre-wrap rounded-xl bg-slate-50 px-3 py-2 text-sm text-slate-700">
          {valor || '—'}
        </p>
      )}
    </Campo>
  )
}

export function EntradaAutoSalva({
  id,
  rotulo,
  valor,
  editavel,
  onSalvar,
  dica,
  placeholder,
  tipo = 'text',
  inputMode,
}: BaseProps & { tipo?: string; inputMode?: React.HTMLAttributes<HTMLInputElement>['inputMode'] }) {
  const [texto, setTexto] = React.useState(valor ?? '')
  React.useEffect(() => setTexto(valor ?? ''), [valor])

  async function aoSair() {
    const novo = texto.trim() || null
    if (novo === (valor ?? null)) return
    try {
      await onSalvar(novo)
    } catch (erro) {
      setTexto(valor ?? '')
      toast.error(erro instanceof Error ? erro.message : 'Não foi possível salvar.')
    }
  }

  return (
    <Campo id={id} rotulo={rotulo} dica={dica}>
      <Input
        id={id}
        type={tipo}
        inputMode={inputMode}
        value={texto}
        placeholder={placeholder}
        disabled={!editavel}
        onChange={(e) => setTexto(e.target.value)}
        onBlur={() => void aoSair()}
      />
    </Campo>
  )
}

/** "2026-12-13T14:30" para o input datetime-local, no fuso do navegador. */
export function paraDataHoraLocal(iso: string | null | undefined): string | null {
  if (!iso) return null
  const d = new Date(iso)
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`
}
