import { cn } from '@/lib/utils'
import { ROLE_USUARIO_DESCRICAO, ROLE_USUARIO_LABEL, type RoleUsuario } from '@/types/domain'

const PAPEIS: RoleUsuario[] = ['consultor', 'mecanico', 'financeiro', 'admin']

interface SeletorPapelProps {
  valor: RoleUsuario
  onChange: (papel: RoleUsuario) => void
  disabled?: boolean
}

/** Escolha do papel do usuário, com a descrição do que cada um pode fazer. */
export function SeletorPapel({ valor, onChange, disabled }: SeletorPapelProps) {
  return (
    <div className="flex flex-col gap-2">
      <div className="grid grid-cols-2 gap-2">
        {PAPEIS.map((opcao) => (
          <button
            key={opcao}
            type="button"
            disabled={disabled}
            aria-pressed={valor === opcao}
            onClick={() => onChange(opcao)}
            className={cn(
              'flex h-10 items-center justify-center rounded-xl border text-sm font-medium transition-colors disabled:cursor-not-allowed disabled:opacity-50',
              valor === opcao
                ? 'border-brand-600 bg-brand-50 text-brand-800'
                : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50',
            )}
          >
            {ROLE_USUARIO_LABEL[opcao]}
          </button>
        ))}
      </div>
      <p className="text-xs text-slate-500">{ROLE_USUARIO_DESCRICAO[valor]}</p>
    </div>
  )
}
