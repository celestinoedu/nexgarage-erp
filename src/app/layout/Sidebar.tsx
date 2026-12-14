import { NavLink } from 'react-router-dom'
import { format, parseISO } from 'date-fns'
import { cn } from '@/lib/utils'
import { APP_VERSION, APP_ATUALIZADO_EM } from '@/lib/appInfo'
import { Logo } from '@/components/shared/Logo'
import { useEmpresaConfig } from '@/hooks/useEmpresaConfig'
import { NAVEGACAO } from '@/app/navegacao'
import { usePermissoes } from '@/hooks/usePermissoes'

export function Sidebar() {
  const { data: empresa } = useEmpresaConfig()
  const { podeGerirRecebiveis } = usePermissoes()

  return (
    <aside className="relative hidden w-64 shrink-0 flex-col overflow-hidden bg-brand-900 text-white md:flex">
      <div className="pointer-events-none absolute -right-28 -top-24 size-72 rounded-full border border-brand-300/10" />
      <div className="flex h-20 shrink-0 items-center border-b border-white/10 px-6">
        <Logo variant="reverse" size="md" />
      </div>
      <nav className="relative flex flex-1 flex-col gap-4 overflow-y-auto px-3 py-4" aria-label="Menu principal">
        {NAVEGACAO.map((grupo, i) => (
          <div key={grupo.titulo ?? i} className="flex flex-col gap-0.5">
            {grupo.titulo && (
              <p className="px-3 pb-1 text-[11px] font-semibold uppercase tracking-[0.08em] text-brand-200/45">{grupo.titulo}</p>
            )}
            {grupo.itens.filter((item) => item.to !== '/contas-receber' || podeGerirRecebiveis).map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) =>
                  cn(
                    'group relative flex items-center gap-3 rounded-xl px-3 py-2 text-sm font-medium transition-all',
                    isActive
                      ? 'bg-white/12 text-white shadow-sm ring-1 ring-white/10 before:absolute before:-left-1 before:h-5 before:w-1 before:rounded-full before:bg-accent-400'
                      : 'text-brand-100/75 hover:bg-white/7 hover:text-white',
                  )
                }
              >
                <item.icon size={18} strokeWidth={1.75} />
                <span className="flex-1">{item.label}</span>
                {item.emBreve && (
                  <span className="rounded-full bg-white/8 px-1.5 py-0.5 text-[10px] font-medium text-brand-200/60">Em breve</span>
                )}
              </NavLink>
            ))}
          </div>
        ))}
      </nav>
      <div className="relative shrink-0 border-t border-white/10 px-6 py-4 text-xs text-brand-200/55">
        <p className="font-medium text-brand-100/80">
          {empresa?.nome_fantasia ? `${empresa.nome_fantasia} · NexGarage` : 'NexGarage'}
        </p>
        <p>
          Versão {APP_VERSION} · {format(parseISO(APP_ATUALIZADO_EM), 'dd/MM/yyyy')}
        </p>
        <p className="mt-2 text-[10px] leading-snug text-brand-200/35">
          NexGarage é um sistema desenvolvido por{' '}
          <a href="https://www.lotusnegocios.com" target="_blank" rel="noreferrer" className="underline decoration-dotted hover:text-brand-100">
            Lotus Negócios LTDA
          </a>{' '}
          — CNPJ 45.537.878/0001-07
        </p>
        <p className="mt-2 text-[10px] leading-snug text-brand-200/35">
          © 2026 Lotus Negócios LTDA · Software proprietário · Todos os direitos reservados.
        </p>
      </div>
    </aside>
  )
}
