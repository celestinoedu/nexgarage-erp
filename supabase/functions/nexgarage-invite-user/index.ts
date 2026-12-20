import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'

/**
 * Convida (ou vincula) um usuário à oficina do administrador que chamou.
 *
 * O Supabase Auth é compartilhado com o NexLab (mesmo projeto). Por isso:
 * - e-mail novo → convite com `product: 'nexgarage'` (o template de e-mail
 *   usa esse campo para mostrar o texto do NexGarage) e criação do profile;
 * - e-mail que já existe no Auth → vincula o login à oficina escolhida.
 *   A pessoa entra com a senha que já usa. Nenhum e-mail é enviado.
 */

const corsHeaders = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Headers': 'authorization, x-client-info, apikey, content-type',
}

const PAPEIS = ['admin', 'consultor', 'mecanico', 'financeiro'] as const
type Papel = (typeof PAPEIS)[number]

type InviteInput = {
  email?: string
  nome?: string
  role?: Papel
  empresa_id?: string
}

const requiredEnv = (name: string) => {
  const value = Deno.env.get(name)
  if (!value) throw new Error(`Secret obrigatório ausente: ${name}`)
  return value
}

Deno.serve(async (request) => {
  if (request.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders })
  if (request.method !== 'POST') return json({ error: 'Método não permitido.' }, 405)

  try {
    const token = request.headers.get('Authorization')?.replace(/^Bearer\s+/i, '')
    if (!token) return json({ error: 'Sessão inválida. Entre novamente.' }, 401)

    const supabase = createClient(requiredEnv('SUPABASE_URL'), requiredEnv('SUPABASE_SERVICE_ROLE_KEY'), {
      auth: { persistSession: false, autoRefreshToken: false },
      db: { schema: 'nexgarage' },
    })
    const { data: authData, error: authError } = await supabase.auth.getUser(token)
    if (authError || !authData.user) return json({ error: 'Sessão inválida. Entre novamente.' }, 401)

    const body = (await request.json()) as InviteInput
    const email = body.email?.trim().toLowerCase()
    const nome = body.nome?.trim()
    const role = body.role
    if (!email || !/^\S+@\S+\.\S+$/.test(email) || !nome || !role || !PAPEIS.includes(role)) {
      return json({ error: 'Preencha nome, e-mail e papel corretamente.' }, 400)
    }

    let empresaId = body.empresa_id
    if (empresaId === undefined) {
      const { data: principal, error } = await supabase
        .from('profiles').select('empresa_id').eq('id', authData.user.id).maybeSingle()
      if (error) throw error
      empresaId = principal?.empresa_id
    }
    if (typeof empresaId !== 'string' || !/^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i.test(empresaId)) {
      return json({ error: 'Selecione uma oficina válida.' }, 400)
    }
    const { data: caller, error: profileError } = await supabase
      .from('oficina_usuarios')
      .select('role, ativo, oficina:empresas!inner(is_demo)')
      .eq('usuario_id', authData.user.id)
      .eq('empresa_id', empresaId)
      .eq('oficina.is_demo', false)
      .maybeSingle()
    if (profileError || !caller || caller.role !== 'admin' || !caller.ativo) {
      return json({ error: 'Somente administradores desta oficina podem convidar usuários.' }, 403)
    }

    // Já existe login com este e-mail (NexGarage ou outro sistema Lotus)?
    const { data: existenteId, error: buscaError } = await supabase.rpc('buscar_usuario_auth', { p_email: email })
    if (buscaError) throw buscaError

    let usuarioId = existenteId as string | null
    if (!usuarioId) {
      const appUrl = requiredEnv('NEXGARAGE_APP_URL').replace(/\/$/, '')
      const { data: invited, error: inviteError } = await supabase.auth.admin.inviteUserByEmail(email, {
        redirectTo: `${appUrl}/`,
        data: { nome, product: 'nexgarage', must_change_password: true },
      })
      if (inviteError || !invited.user) {
        console.error('[nexgarage-invite-user] convite', inviteError?.code)
        return json({ error: 'Não foi possível enviar o e-mail de convite.' }, 400)
      }
      usuarioId = invited.user.id
    }

    const { data: criado, error: insertError } = await supabase.rpc('vincular_usuario_oficina', {
      p_admin: authData.user.id, p_empresa: empresaId, p_usuario: usuarioId, p_nome: nome, p_role: role,
    })
    if (insertError) throw insertError
    if (!criado) {
      return json({ error: 'Este e-mail já está cadastrado nesta oficina. Gerencie o acesso na lista de usuários.' }, 409)
    }
    return json({ ok: true, userId: usuarioId, vinculado: Boolean(existenteId) })
  } catch (error) {
    console.error('[nexgarage-invite-user]', error)
    return json({ error: 'Não foi possível concluir o convite agora.' }, 500)
  }
})

function json(body: unknown, status = 200) {
  return new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json; charset=utf-8' },
  })
}
