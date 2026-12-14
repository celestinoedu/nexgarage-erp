import * as React from 'react'
import { Loader2, Search, type LucideIcon } from 'lucide-react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'

/**
 * Blocos de tela reaproveitados por todos os cadastros do NexGarage —
 * mantêm o mesmo ritmo visual do NexLab (título, barra de filtros, tabela em
 * card, estado vazio com ação) sem repetir o markup em cada página.
 */

export function CabecalhoPagina({
  titulo,
  descricao,
  acoes,
}: {
  titulo: string
  descricao?: string
  acoes?: React.ReactNode
}) {
  return (
    <div className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <h1 className="text-2xl font-semibold text-slate-900">{titulo}</h1>
        {descricao && <p className="text-sm text-slate-500">{descricao}</p>}
      </div>
      {acoes && <div className="flex flex-wrap items-center gap-2">{acoes}</div>}
    </div>
  )
}

export function CampoBusca({
  valor,
  onChange,
  placeholder,
  className,
}: {
  valor: string
  onChange: (valor: string) => void
  placeholder: string
  className?: string
}) {
  return (
    <div className={cn('relative w-full sm:w-80', className)}>
      <Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
      <Input
        type="search"
        placeholder={placeholder}
        value={valor}
        onChange={(e) => onChange(e.target.value)}
        className="pl-9"
        aria-label={placeholder}
      />
    </div>
  )
}

export function FiltroInativos({ marcado, onChange }: { marcado: boolean; onChange: (marcado: boolean) => void }) {
  return (
    <label className="flex items-center gap-2 text-sm text-slate-500 sm:ml-auto">
      <input
        type="checkbox"
        className="size-4 rounded border-slate-300 accent-brand-600"
        checked={marcado}
        onChange={(e) => onChange(e.target.checked)}
      />
      Mostrar inativos
    </label>
  )
}

export function Carregando({ texto = 'Carregando…' }: { texto?: string }) {
  return (
    <div className="flex justify-center py-16" role="status" aria-label={texto}>
      <Loader2 className="animate-spin text-brand-600" size={28} />
    </div>
  )
}

export function EstadoVazio({
  icone: Icone,
  titulo,
  descricao,
  acao,
}: {
  icone: LucideIcon
  titulo: string
  descricao?: string
  acao?: React.ReactNode
}) {
  return (
    <div className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-slate-200 bg-white px-6 py-14 text-center">
      <div className="flex size-12 items-center justify-center rounded-full bg-brand-50 text-brand-600">
        <Icone size={22} strokeWidth={1.75} />
      </div>
      <div>
        <p className="font-medium text-slate-800">{titulo}</p>
        {descricao && <p className="mx-auto mt-1 max-w-md text-sm text-slate-500">{descricao}</p>}
      </div>
      {acao}
    </div>
  )
}

export function ErroCarregar({ onTentar }: { onTentar?: () => void }) {
  return (
    <div className="rounded-2xl border border-danger-100 bg-danger-100/40 px-6 py-8 text-center text-sm text-danger-700">
      Não conseguimos carregar os dados agora. Confira sua internet
      {onTentar && (
        <>
          {' '}e{' '}
          <button type="button" onClick={onTentar} className="font-semibold underline">
            tente de novo
          </button>
        </>
      )}
      .
    </div>
  )
}

/** Tabela em card com cabeçalho padrão. Linhas são passadas como children (`<tr>`). */
export function TabelaCard({ colunas, children }: { colunas: { titulo: string; className?: string }[]; children: React.ReactNode }) {
  return (
    <div className="overflow-x-auto rounded-2xl border border-slate-200/80 bg-white shadow-[0_1px_2px_rgba(20,27,36,0.04)]">
      <table className="w-full text-left text-sm">
        <thead className="border-b border-slate-100 text-xs font-medium text-slate-400">
          <tr>
            {colunas.map((c) => (
              <th key={c.titulo} className={cn('whitespace-nowrap px-4 py-3', c.className)}>
                {c.titulo}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>{children}</tbody>
      </table>
    </div>
  )
}

export const CLASSE_LINHA = 'border-b border-slate-50 transition-colors last:border-0 hover:bg-slate-50'

export function BotaoIcone({
  icone: Icone,
  rotulo,
  onClick,
  tom = 'neutro',
}: {
  icone: LucideIcon
  rotulo: string
  onClick: (e: React.MouseEvent) => void
  tom?: 'neutro' | 'perigo' | 'marca'
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={cn(
        'flex size-8 items-center justify-center rounded-lg outline-none transition-colors focus-visible:ring-2 focus-visible:ring-brand-500/40',
        tom === 'perigo' && 'text-slate-400 hover:bg-danger-100 hover:text-danger-700',
        tom === 'neutro' && 'text-slate-400 hover:bg-slate-100 hover:text-slate-700',
        tom === 'marca' && 'text-brand-600 hover:bg-brand-50 hover:text-brand-800',
      )}
      aria-label={rotulo}
      title={rotulo}
    >
      <Icone size={16} />
    </button>
  )
}

/** Campo de formulário: rótulo sempre visível acima, dica e erro abaixo. */
export function Campo({
  id,
  rotulo,
  erro,
  dica,
  className,
  children,
}: {
  id: string
  rotulo: string
  erro?: string
  dica?: string
  className?: string
  children: React.ReactNode
}) {
  return (
    <div className={cn('flex flex-col gap-1.5', className)}>
      <Label htmlFor={id}>{rotulo}</Label>
      {children}
      {erro ? <p className="text-sm text-danger-500">{erro}</p> : dica ? <p className="text-xs text-slate-400">{dica}</p> : null}
    </div>
  )
}

/** Título de grupo dentro de um formulário longo. */
export function SecaoFormulario({ titulo, children }: { titulo: string; children: React.ReactNode }) {
  return (
    <fieldset className="flex flex-col gap-3 border-t border-slate-100 pt-4 first:border-0 first:pt-0">
      <legend className="mb-1 text-xs font-semibold uppercase tracking-wide text-slate-400">{titulo}</legend>
      {children}
    </fieldset>
  )
}

/** Seletor nativo estilizado como Input (listas curtas e fixas: UF, função, combustível). */
export const Selecao = React.forwardRef<HTMLSelectElement, React.ComponentProps<'select'>>(({ className, ...props }, ref) => (
  <select
    ref={ref}
    className={cn(
      'flex h-10 w-full rounded-xl border border-slate-200 bg-white px-3 text-sm text-slate-800',
      'transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40 focus-visible:border-brand-500',
      'disabled:cursor-not-allowed disabled:opacity-50',
      className,
    )}
    {...props}
  />
))
Selecao.displayName = 'Selecao'

/** Alternador de 2+ opções em botões (ex.: Pessoa física / jurídica). */
export function Alternador<T extends string>({
  opcoes,
  valor,
  onChange,
}: {
  opcoes: { valor: T; rotulo: string }[]
  valor: T
  onChange: (valor: T) => void
}) {
  return (
    <div className="grid gap-2" style={{ gridTemplateColumns: `repeat(${opcoes.length}, minmax(0, 1fr))` }} role="radiogroup">
      {opcoes.map((o) => (
        <button
          key={o.valor}
          type="button"
          role="radio"
          aria-checked={valor === o.valor}
          onClick={() => onChange(o.valor)}
          className={cn(
            'flex h-10 items-center justify-center rounded-xl border px-2 text-sm font-medium transition-colors outline-none focus-visible:ring-2 focus-visible:ring-brand-500/40',
            valor === o.valor ? 'border-brand-600 bg-brand-50 text-brand-800' : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50',
          )}
        >
          {o.rotulo}
        </button>
      ))}
    </div>
  )
}

export const UFS = [
  'AC', 'AL', 'AP', 'AM', 'BA', 'CE', 'DF', 'ES', 'GO', 'MA', 'MT', 'MS', 'MG', 'PA',
  'PB', 'PR', 'PE', 'PI', 'RJ', 'RN', 'RS', 'RO', 'RR', 'SC', 'SP', 'SE', 'TO',
] as const
