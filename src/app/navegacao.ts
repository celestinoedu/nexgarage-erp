import {
  BarChart3,
  Banknote,
  Car,
  ClipboardList,
  FileText,
  HardHat,
  LayoutDashboard,
  Package,
  Receipt,
  Settings,
  Truck,
  Users,
  Wallet,
  Wrench,
  type LucideIcon,
} from 'lucide-react'

export interface ItemNavegacao {
  to: string
  label: string
  /** Rótulo curto da barra do celular. */
  curto: string
  icon: LucideIcon
  end?: boolean
  /** Módulo de uma próxima fase: aparece no menu com o selo "Em breve". */
  emBreve?: boolean
  financeiro?: boolean
}

export interface GrupoNavegacao {
  titulo?: string
  itens: ItemNavegacao[]
}

/**
 * Menu único do NexGarage — Sidebar (computador) e MobileNav (celular) leem
 * daqui, então nenhuma tela fica de fora de um dos dois. Ordem pensada no
 * fluxo da oficina: atender (orçamento → OS), cadastros, financeiro, gestão.
 */
export const NAVEGACAO: GrupoNavegacao[] = [
  {
    titulo: 'Atendimento',
    itens: [
      { to: '/ordens-servico', label: 'Ordens de Serviço', curto: 'OS', icon: ClipboardList },
      { to: '/orcamentos', label: 'Orçamentos', curto: 'Orçamentos', icon: FileText },
    ],
  },
  {
    titulo: 'Cadastros',
    itens: [
      { to: '/clientes', label: 'Clientes', curto: 'Clientes', icon: Users },
      { to: '/veiculos', label: 'Veículos', curto: 'Veículos', icon: Car },
      { to: '/produtos', label: 'Produtos e estoque', curto: 'Produtos', icon: Package },
      { to: '/servicos', label: 'Serviços', curto: 'Serviços', icon: Wrench },
      { to: '/colaboradores', label: 'Colaboradores', curto: 'Equipe', icon: HardHat },
      { to: '/fornecedores', label: 'Fornecedores', curto: 'Fornec.', icon: Truck },
    ],
  },
  {
    titulo: 'Financeiro',
    itens: [
      { to: '/contas-receber', label: 'Contas a receber', curto: 'Receber', icon: Wallet, financeiro: true },
      { to: '/caixa', label: 'Caixa', curto: 'Caixa', icon: Banknote, financeiro: true },
      { to: '/contas-pagar', label: 'Contas a pagar', curto: 'Pagar', icon: Receipt, financeiro: true },
    ],
  },
  {
    titulo: 'Gestão',
    itens: [
      { to: '/painel', label: 'Painel', curto: 'Painel', icon: LayoutDashboard },
      { to: '/relatorios', label: 'Relatórios', curto: 'Relatórios', icon: BarChart3, emBreve: true },
      { to: '/configuracoes', label: 'Configurações', curto: 'Ajustes', icon: Settings },
    ],
  },
]

export const ITENS_NAVEGACAO = NAVEGACAO.flatMap((g) => g.itens)
