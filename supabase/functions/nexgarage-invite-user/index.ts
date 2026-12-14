import 'jsr:@supabase/functions-js/edge-runtime.d.ts'
import { createClient } from 'jsr:@supabase/supabase-js@2'

/**
 * Convida (ou vincula) um usuário à oficina do administrador que chamou.
 *
 * O Supabase Auth é compartilhado com o NexLab (mesmo projeto). Por isso:
 * - e-mail novo → convite com `product: 'nexgarage'` (o template de e-mail
 *   usa esse campo para mostrar o texto do NexGarage) e criação do profile;
 * - e-mail que já existe no Auth → só cria o profile no schema `nexgarage`;
 *   a pessoa entra com a senha que já usa. Nenhum e-mail é enviado.
 * - se der erro depois do convite, só apaga o usuário do Auth quando ele foi
 *   criado AGORA. Um usuário pré-existente (ex.: do NexLab) nunca é apagado.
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

    const { data: caller, error: profileError } = await supabase
      .from('profiles')
      .select('empresa_id, role, ativo')
      .eq('id', authData.user.id)
      .maybeSingle()
    if (profileError || !caller || caller.role !== 'admin' || !caller.ativo) {
      return json({ error: 'Somente administradores podem convidar usuários.' }, 403)
    }

    const body = (await request.json()) as InviteInput
    const email = body.email?.trim().toLowerCase()
    const nome = body.nome?.trim()
    const role = body.role
    if (!email || !/^\S+@\S+\.\S+$/.test(email) || !nome || !role || !PAPEIS.includes(role)) {
      return json({ error: 'Preencha nome, e-mail e papel corretamente.' }, 400)
    }

    // Já existe login com este e-mail (NexGarage ou outro sistema Lotus)?
    const { data: existenteId, error: buscaError } = await supabase.rpc('buscar_usuario_auth', { p_email: email })
    if (buscaError) throw buscaError

    if (existenteId) {
      const { data: perfilExistente } = await supabase
        .from('profiles')
        .select('empresa_id')
        .eq('id', existenteId)
        .maybeSingle()
      if (perfilExistente) {
        return json(
          {
            error:
              perfilExistente.empresa_id === caller.empresa_id
                ? 'Este e-mail já é usuário desta oficina.'
                : 'Este e-mail já está vinculado a outra oficina no NexGarage.',
          },
          400,
        )
      }
      const { error: insertError } = await supabase
        .from('profiles')
        .insert({ id: existenteId, empresa_id: caller.empresa_id, nome, role, ativo: true })
      if (insertError) throw insertError
      return json({ ok: true, userId: existenteId, vinculado: true })
    }

    const appUrl = requiredEnv('NEXGARAGE_APP_URL').replace(/\/$/, '')
    const { data: invited, error: inviteError } = await supabase.auth.admin.inviteUserByEmail(email, {
      redirectTo: `${appUrl}/`,
      data: { nome, product: 'nexgarage', must_change_password: true },
    })
    if (inviteError || !invited.user) {
      console.error('[nexgarage-invite-user] convite', inviteError)
      return json({ error: 'Não foi possível enviar o e-mail de convite.' }, 400)
    }

    const { error: insertError } = await supabase
      .from('profiles')
      .insert({ id: invited.user.id, empresa_id: caller.empresa_id, nome, role, ativo: true })
    if (insertError) {
      // Usuário criado agora por este convite: seguro remover.
      await supabase.auth.admin.deleteUser(invited.user.id)
      throw insertError
    }

    return json({ ok: true, userId: invited.user.id, vinculado: false })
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
