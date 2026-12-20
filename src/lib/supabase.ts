import { createClient } from '@supabase/supabase-js'
import type { Database } from '@/types/supabase'
import { CABECALHO_OFICINA, oficinaSelecionada } from './oficinaAtiva'

const supabaseUrl = import.meta.env.VITE_SUPABASE_URL
const supabaseAnonKey = import.meta.env.VITE_SUPABASE_ANON_KEY
const configurado = Boolean(supabaseUrl && supabaseAnonKey)

if (!configurado) {
  // eslint-disable-next-line no-console
  console.error(
    'Variáveis VITE_SUPABASE_URL / VITE_SUPABASE_ANON_KEY não encontradas. ' +
      'Copie .env.example para .env.local e preencha com os dados do projeto Supabase (veja SETUP.md). ' +
      'Sem isso o app carrega, mas login e dados não vão funcionar.',
  )
}

/**
 * Schema do Postgres onde moram os dados do NexGarage. O projeto Supabase é
 * o mesmo do NexLab (que usa `public`); todas as consultas `.from()` e
 * `.rpc()` deste client vão para `nexgarage` automaticamente — nunca tocam o
 * NexLab. O schema precisa estar em Project Settings → Data API → Exposed
 * schemas (ver SETUP.md).
 */
export const DB_SCHEMA = 'nexgarage'

/**
 * Client único do Supabase para todo o app (Postgres + Auth + Storage).
 * `persistSession: true` mantém o usuário logado entre visitas e
 * `autoRefreshToken` renova o token sozinho. `storageKey` próprio: NexLab e
 * NexGarage usam o mesmo projeto, e com a chave padrão uma sessão aberta num
 * sobrescreveria a do outro quando os dois rodam no mesmo domínio (ex.:
 * localhost durante o desenvolvimento).
 *
 * Usa uma URL placeholder quando as variáveis de ambiente ainda não foram
 * configuradas, só para o `createClient` não lançar erro e travar a tela
 * inteira em branco.
 */
export const supabase = createClient<Database, typeof DB_SCHEMA>(
  configurado ? supabaseUrl : 'https://placeholder.supabase.co',
  configurado ? supabaseAnonKey : 'placeholder-anon-key',
  {
    db: { schema: DB_SCHEMA },
    global: {
      fetch: (input, init) => {
        const url = new URL(input instanceof Request ? input.url : input)
        if (!oficinaSelecionada || !url.pathname.startsWith('/rest/v1/')) return fetch(input, init)
        const headers = new Headers(init?.headers ?? (input instanceof Request ? input.headers : undefined))
        headers.set(CABECALHO_OFICINA, oficinaSelecionada)
        return fetch(input, { ...init, headers })
      },
    },
    auth: {
      persistSession: true,
      autoRefreshToken: true,
      storageKey: 'nexgarage-auth',
    },
  },
)

/** Bucket público de logos das oficinas (o NexLab usa outro, "logos"). */
export const BUCKET_LOGOS = 'nexgarage-logos'
