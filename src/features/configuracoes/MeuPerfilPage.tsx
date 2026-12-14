import * as React from 'react'
import { useNavigate } from 'react-router-dom'
import { AlertCircle, CheckCircle2, KeyRound, Loader2, ShieldCheck, UserRound } from 'lucide-react'
import { toast } from 'sonner'
import { useAuth } from '@/features/auth/AuthProvider'
import { useEmpresaConfig } from '@/hooks/useEmpresaConfig'
import { useProfile } from '@/hooks/useProfile'
import { cpfCnpjValido, formatarCpfCnpj, somenteDigitos } from '@/lib/documentoFiscal'
import { Badge } from '@/components/ui/badge'
import { Button } from '@/components/ui/button'
import { Card, CardContent, CardHeader } from '@/components/ui/card'
import { Input } from '@/components/ui/input'
import { Campo } from '@/components/shared/Pagina'
import { LOTUS_EMAIL_SUPORTE } from '@/lib/appInfo'
import { ROLE_USUARIO_DESCRICAO, ROLE_USUARIO_LABEL } from '@/types/domain'
import { useProfileMutations } from './hooks/useProfileMutations'

const STATUS_ASSINATURA = {
  trial: { label: 'Período de teste', variant: 'info' as const },
  ativa: { label: 'Assinatura ativa', variant: 'success' as const },
  suspensa: { label: 'Assinatura suspensa', variant: 'warning' as const },
  cancelada: { label: 'Assinatura cancelada', variant: 'danger' as const },
}

/**
 * Dados pessoais do usuário logado. O histórico de faturas e o pagamento da
 * mensalidade (que no NexLab moram aqui) entram junto com a cobrança da
 * assinatura do NexGarage, numa fase própria.
 */
export function MeuPerfilPage() {
  const navigate = useNavigate()
  const { user } = useAuth()
  const { data: profile, isLoading: carregandoPerfil } = useProfile()
  const { data: empresa, isLoading: carregandoEmpresa } = useEmpresaConfig()
  const { salvarPerfil } = useProfileMutations()
  const [nome, setNome] = React.useState('')
  const [documentoFiscal, setDocumentoFiscal] = React.useState('')

  React.useEffect(() => {
    if (!profile) return
    setNome(profile.nome ?? '')
    setDocumentoFiscal(formatarCpfCnpj(profile.documento_fiscal ?? ''))
  }, [profile])

  async function onSalvar(event: React.FormEvent) {
    event.preventDefault()
    if (nome.trim().length < 2) return toast.error('Informe seu nome completo.')
    if (!cpfCnpjValido(documentoFiscal)) return toast.error('Informe um CPF ou CNPJ válido.')
    try {
      await salvarPerfil.mutateAsync({ nome, documentoFiscal: somenteDigitos(documentoFiscal) })
      toast.success('Perfil atualizado com sucesso.')
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Não foi possível salvar agora.')
    }
  }

  if (carregandoPerfil || carregandoEmpresa) {
    return (
      <div className="flex min-h-80 items-center justify-center">
        <Loader2 className="animate-spin text-brand-600" size={28} />
      </div>
    )
  }

  const assinatura = STATUS_ASSINATURA[empresa?.status_assinatura ?? 'ativa']
  const documentoPendente = !profile?.documento_fiscal

  return (
    <div className="mx-auto flex w-full max-w-6xl flex-col gap-5">
      <div>
        <p className="text-xs font-semibold tracking-[0.1em] text-brand-600 uppercase">Sua conta</p>
        <h1 className="mt-1 text-2xl font-semibold text-slate-900">Meu Perfil</h1>
        <p className="mt-1 text-sm text-slate-500">Seus dados pessoais e o plano da oficina.</p>
      </div>

      {documentoPendente && !empresa?.is_demo && (
        <div className="flex items-start gap-3 rounded-2xl border border-warning-500/30 bg-warning-100/70 p-4 text-warning-700">
          <AlertCircle className="mt-0.5 shrink-0" size={19} />
          <div>
            <p className="text-sm font-semibold">Complete seus dados</p>
            <p className="mt-0.5 text-sm">Informe seu CPF ou CNPJ para continuar usando o NexGarage.</p>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 gap-5 lg:grid-cols-[minmax(0,1.4fr)_minmax(280px,0.6fr)]">
        <Card>
          <CardHeader className="border-b border-slate-100 pb-4">
            <div className="flex items-center gap-3">
              <div className="flex size-10 items-center justify-center rounded-xl bg-brand-50 text-brand-700">
                <UserRound size={19} />
              </div>
              <div>
                <h2 className="font-semibold text-slate-900">Dados pessoais</h2>
                <p className="text-sm text-slate-500">Informações do titular deste acesso.</p>
              </div>
            </div>
          </CardHeader>
          <CardContent className="pt-5">
            <form onSubmit={onSalvar} className="grid grid-cols-1 gap-4 sm:grid-cols-2" noValidate>
              <Campo id="perfil_nome" rotulo="Seu nome">
                <Input id="perfil_nome" value={nome} onChange={(e) => setNome(e.target.value)} autoComplete="name" />
              </Campo>
              <Campo id="perfil_documento" rotulo="CPF/CNPJ *" dica="Usado só para identificar o titular do acesso.">
                <Input
                  id="perfil_documento"
                  value={documentoFiscal}
                  onChange={(e) => setDocumentoFiscal(formatarCpfCnpj(e.target.value))}
                  inputMode="numeric"
                  autoComplete="off"
                  placeholder="000.000.000-00"
                  aria-required="true"
                />
              </Campo>
              <Campo id="perfil_email" rotulo="E-mail de acesso" dica="O mesmo e-mail e senha valem nos outros sistemas Lotus que você usar.">
                <Input id="perfil_email" value={user?.email ?? ''} disabled />
              </Campo>
              <Campo id="perfil_role" rotulo="Nível de acesso" dica={profile ? ROLE_USUARIO_DESCRICAO[profile.role] : undefined}>
                <Input id="perfil_role" value={profile ? ROLE_USUARIO_LABEL[profile.role] : ''} disabled />
              </Campo>
              <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:col-span-2 sm:flex-row sm:items-center sm:justify-between">
                <Button type="button" variant="secondary" onClick={() => navigate('/redefinir-senha')}>
                  <KeyRound size={16} />
                  Alterar minha senha
                </Button>
                <Button type="submit" disabled={salvarPerfil.isPending}>
                  {salvarPerfil.isPending && <Loader2 className="animate-spin" size={16} />}
                  Salvar alterações
                </Button>
              </div>
            </form>
          </CardContent>
        </Card>

        <Card className="overflow-hidden">
          <div className="bg-brand-900 p-6 text-white">
            <div className="flex items-center justify-between gap-3">
              <ShieldCheck className="text-brand-300" size={22} />
              <Badge variant={assinatura.variant}>{assinatura.label}</Badge>
            </div>
            <p className="mt-7 text-xs font-medium tracking-[0.1em] text-brand-200 uppercase">Plano atual</p>
            <h2 className="mt-1 text-2xl font-semibold">{empresa?.plano_assinatura || 'Standard'}</h2>
            <p className="mt-2 text-sm text-brand-100/80">{empresa?.nome_fantasia}</p>
          </div>
          <CardContent className="flex flex-col gap-3 pt-5">
            <div className="flex items-center gap-3 text-sm text-slate-600">
              <CheckCircle2 className="text-success-500" size={17} />
              <span>Dúvidas sobre o plano: {LOTUS_EMAIL_SUPORTE}</span>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  )
}
