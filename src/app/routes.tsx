import { lazy, Suspense, type ComponentType } from 'react'
import { HashRouter, Navigate, Routes, Route } from 'react-router-dom'
import { Loader2 } from 'lucide-react'
import { AppShell } from '@/app/layout/AppShell'
import { ProtectedRoute } from '@/app/layout/ProtectedRoute'
import { OnboardingGate } from '@/app/layout/OnboardingGate'
import { LoginPage } from '@/features/auth/components/LoginPage'
import { ForgotPasswordPage } from '@/features/auth/components/ForgotPasswordPage'
import { UpdatePasswordPage } from '@/features/auth/components/UpdatePasswordPage'
import { EmConstrucao } from '@/components/shared/EmConstrucao'

// Cada tela é baixada só quando aberta: o pacote inicial fica com o login e o
// layout. O service worker do PWA continua guardando todas para uso offline.
const lazyPage = <K extends string>(carregar: () => Promise<Record<K, ComponentType>>, nome: K) =>
  lazy(() => carregar().then((m) => ({ default: m[nome] })))

const DashboardPage = lazyPage(() => import('@/features/dashboard/DashboardPage'), 'DashboardPage')
const ClientesPage = lazyPage(() => import('@/features/clientes/ClientesPage'), 'ClientesPage')
const ClienteDetalhePage = lazyPage(() => import('@/features/clientes/ClienteDetalhePage'), 'ClienteDetalhePage')
const VeiculosPage = lazyPage(() => import('@/features/veiculos/VeiculosPage'), 'VeiculosPage')
const ProdutosPage = lazyPage(() => import('@/features/produtos/ProdutosPage'), 'ProdutosPage')
const ServicosPage = lazyPage(() => import('@/features/servicos/ServicosPage'), 'ServicosPage')
const ColaboradoresPage = lazyPage(() => import('@/features/colaboradores/ColaboradoresPage'), 'ColaboradoresPage')
const FornecedoresPage = lazyPage(() => import('@/features/fornecedores/FornecedoresPage'), 'FornecedoresPage')
const OrcamentosPage = lazyPage(() => import('@/features/orcamentos/OrcamentosPage'), 'OrcamentosPage')
const OrcamentoPage = lazyPage(() => import('@/features/orcamentos/OrcamentoPage'), 'OrcamentoPage')
const OrdensServicoPage = lazyPage(() => import('@/features/ordens-servico/OrdensServicoPage'), 'OrdensServicoPage')
const OrdemServicoPage = lazyPage(() => import('@/features/ordens-servico/OrdemServicoPage'), 'OrdemServicoPage')
const ContasReceberPage = lazyPage(() => import('@/features/financeiro/ContasReceberPage'), 'ContasReceberPage')
const CaixaPage = lazyPage(() => import('@/features/financeiro/CaixaPage'), 'CaixaPage')
const ConfiguracoesPage = lazyPage(() => import('@/features/configuracoes/ConfiguracoesPage'), 'ConfiguracoesPage')
const PreferenciasPage = lazyPage(() => import('@/features/configuracoes/PreferenciasPage'), 'PreferenciasPage')
const UsuariosPage = lazyPage(() => import('@/features/configuracoes/UsuariosPage'), 'UsuariosPage')
const OficinasPage = lazyPage(() => import('@/features/configuracoes/OficinasPage'), 'OficinasPage')
const TermosPage = lazyPage(() => import('@/features/configuracoes/TermosPage'), 'TermosPage')
const MeuPerfilPage = lazyPage(() => import('@/features/configuracoes/MeuPerfilPage'), 'MeuPerfilPage')
const OnboardingPage = lazyPage(() => import('@/features/onboarding/OnboardingPage'), 'OnboardingPage')

function CarregandoTela() {
  return (
    <div className="flex min-h-[50vh] items-center justify-center" role="status" aria-label="Carregando">
      <Loader2 className="animate-spin text-brand-600" size={28} />
    </div>
  )
}

export function AppRoutes() {
  return (
    <HashRouter>
      <Suspense fallback={<CarregandoTela />}>
        <Routes>
          <Route path="/login" element={<LoginPage />} />
          <Route path="/esqueci-senha" element={<ForgotPasswordPage />} />
          <Route path="/redefinir-senha" element={<UpdatePasswordPage />} />

          <Route element={<ProtectedRoute />}>
            <Route path="/primeiros-passos" element={<OnboardingPage />} />
            <Route element={<OnboardingGate />}>
              <Route element={<AppShell />}>
                <Route path="/" element={<Navigate to="/ordens-servico" replace />} />
                <Route path="/painel" element={<DashboardPage />} />

                <Route path="/clientes" element={<ClientesPage />} />
                <Route path="/clientes/:id" element={<ClienteDetalhePage />} />
                <Route path="/veiculos" element={<VeiculosPage />} />
                <Route path="/produtos" element={<ProdutosPage />} />
                <Route path="/servicos" element={<ServicosPage />} />
                <Route path="/colaboradores" element={<ColaboradoresPage />} />
                <Route path="/fornecedores" element={<FornecedoresPage />} />

                <Route path="/orcamentos" element={<OrcamentosPage />} />
                <Route path="/orcamentos/:id" element={<OrcamentoPage />} />
                <Route path="/ordens-servico" element={<OrdensServicoPage />} />
                <Route path="/ordens-servico/:id" element={<OrdemServicoPage />} />

                <Route path="/contas-receber" element={<ContasReceberPage />} />
                <Route path="/caixa" element={<CaixaPage />} />
                {/* Próximas fases (docs/roadmap.md) — o menu já mostra o caminho completo da oficina. */}
                <Route
                  path="/contas-pagar"
                  element={<EmConstrucao titulo="Contas a pagar" descricao="Fornecedores, despesas fixas e comissões dos mecânicos, com vencimentos e baixa. Chega na Fase 3." />}
                />
                <Route
                  path="/relatorios"
                  element={<EmConstrucao titulo="Relatórios" descricao="Faturamento, ticket médio, produtividade e comissão por mecânico, aprovação de orçamentos, curva ABC de estoque e clientes para revisão. Chega na Fase 4." />}
                />

                <Route path="/configuracoes" element={<ConfiguracoesPage />} />
                <Route path="/configuracoes/preferencias" element={<PreferenciasPage />} />
                <Route path="/configuracoes/usuarios" element={<UsuariosPage />} />
                <Route path="/configuracoes/oficinas" element={<OficinasPage />} />
                <Route path="/configuracoes/termos" element={<TermosPage />} />
                <Route path="/meu-perfil" element={<MeuPerfilPage />} />
              </Route>
            </Route>
          </Route>
          {/* Nunca deixa uma URL inválida ou antiga resultar em tela vazia. */}
          <Route path="*" element={<Navigate to="/login" replace />} />
        </Routes>
      </Suspense>
    </HashRouter>
  )
}
