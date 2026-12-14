import { Navigate, Outlet, useLocation } from 'react-router-dom'
import { Loader2, LogOut, ShieldAlert } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Logo } from '@/components/shared/Logo'
import { useAuth } from '@/features/auth/AuthProvider'
import { useEmpresaConfig } from '@/hooks/useEmpresaConfig'
import { useProfile } from '@/hooks/useProfile'

export function OnboardingGate() {
  const location = useLocation()
  const { data: profile, isLoading: carregandoPerfil } = useProfile()
  // A empresa só existe para quem tem perfil ativo no NexGarage.
  const temAcesso = Boolean(profile?.ativo)
  const { data: empresa, isLoading: carregandoEmpresa } = useEmpresaConfig(temAcesso)

  if (carregandoPerfil || (temAcesso && carregandoEmpresa)) {
    return (
      <div className="app-min-screen flex flex-col items-center justify-center gap-3 bg-mist">
        <Loader2 className="animate-spin text-brand-600" size={28} />
        <p className="text-sm text-slate-500">Preparando sua oficina…</p>
      </div>
    )
  }

  // O login é compartilhado com o NexLab: uma conta pode existir sem ter
  // acesso ao NexGarage, ou ter sido desativada pelo administrador.
  if (!profile || !profile.ativo || !empresa) {
    return <SemAcesso inativo={Boolean(profile && !profile.ativo)} />
  }

  if (profile.role === 'admin' && empresa.onboarding_concluido === false) {
    return <Navigate to="/primeiros-passos" replace />
  }

  if (!empresa.is_demo && !profile.documento_fiscal && location.pathname !== '/meu-perfil') {
    return <Navigate to="/meu-perfil" replace state={{ documentoFiscalObrigatorio: true }} />
  }

  return <Outlet />
}

function SemAcesso({ inativo }: { inativo: boolean }) {
  const { user, signOut } = useAuth()
  return (
    <div className="app-min-screen flex items-center justify-center bg-mist p-6">
      <div className="w-full max-w-md rounded-3xl border border-slate-200 bg-white p-8 text-center shadow-sm">
        <div className="flex justify-center">
          <Logo />
        </div>
        <div className="mx-auto mt-7 flex size-12 items-center justify-center rounded-2xl bg-warning-100 text-warning-700">
          <ShieldAlert size={22} />
        </div>
        <h1 className="mt-4 text-xl font-semibold text-slate-900">
          {inativo ? 'Seu acesso está desativado' : 'Sem acesso ao NexGarage'}
        </h1>
        <p className="mt-2 text-sm text-slate-500">
          {inativo
            ? 'O administrador da oficina desativou este usuário. Fale com ele para reativar.'
            : `A conta ${user?.email ?? ''} ainda não está vinculada a nenhuma oficina no NexGarage. Peça ao administrador para cadastrar você em Configurações › Usuários.`}
        </p>
        <Button variant="secondary" className="mt-6" onClick={() => void signOut()}>
          <LogOut size={16} />
          Sair e entrar com outra conta
        </Button>
      </div>
    </div>
  )
}
