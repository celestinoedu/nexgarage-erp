import { NavLink } from 'react-router-dom'
import { cn } from '@/lib/utils'
import { ITENS_NAVEGACAO } from '@/app/navegacao'
import { usePermissoes } from '@/hooks/usePermissoes'

/**
 * Navegação para telas pequenas (celular/tablet no box da oficina): as
 * mesmas telas da Sidebar, numa faixa rolável. Módulos "em breve" ficam de
 * fora no celular para a faixa não ficar longa demais.
 */
export function MobileNav() {
  const { podeGerirRecebiveis } = usePermissoes()
  return (
    <nav className="brand-scrollbar flex gap-1 overflow-x-auto border-b border-slate-200/80 bg-white px-2 py-2 md:hidden" aria-label="Menu principal">
      {ITENS_NAVEGACAO.filter((item) => !item.emBreve && (item.to !== '/contas-receber' || podeGerirRecebiveis)).map((item) => (
        <NavLink
          key={item.to}
          to={item.to}
          end={item.end}
          className={({ isActive }) =>
            cn(
              'flex shrink-0 flex-col items-center gap-1 rounded-xl px-3 py-1.5 text-xs font-medium transition-colors',
              isActive ? 'bg-brand-50 text-brand-800 ring-1 ring-brand-100' : 'text-slate-500',
            )
          }
        >
          <item.icon size={18} strokeWidth={1.75} />
          {item.curto}
        </NavLink>
      ))}
    </nav>
  )
}
