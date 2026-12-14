// Testes de banco do NexGarage num Postgres LOCAL descartável (nunca o Supabase).
//
// O NexGarage divide o projeto Supabase com o NexLab (schema `nexgarage` x
// `public`). Para provar que um não interfere no outro, este script recria o
// banco `nexgarage_test`, aplica a simulação do Supabase, TODAS as migrations
// do NexLab, depois as do NexGarage, e roda as duas suítes de testes:
//   1. tests/db/testes_banco.sql do NexGarage
//   2. tests/db/testes_banco.sql do NexLab (continua passando com o NexGarage ao lado)
//
// Uso:  npm run test:db
// Conexão: PGHOST (localhost), PGPORT (54329), PGUSER (postgres), PSQL
// (caminho do psql; padrão: PostgreSQL 18 no Windows ou `psql` no PATH) e
// NEXLAB_DIR (padrão: ../NexLab, pasta irmã). Sem o NexLab, roda só o NexGarage.
import { execFileSync } from 'node:child_process'
import { existsSync, readdirSync, readFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'

const aqui = dirname(fileURLToPath(import.meta.url))
const raiz = join(aqui, '..', '..')
const nexlab = resolve(process.env.NEXLAB_DIR || join(raiz, '..', 'NexLab'))
const psqlWindows = 'C:\\Program Files\\PostgreSQL\\18\\bin\\psql.exe'
const PSQL = process.env.PSQL || (existsSync(psqlWindows) ? psqlWindows : 'psql')
const conexao = ['-h', process.env.PGHOST || 'localhost', '-p', process.env.PGPORT || '54329', '-U', process.env.PGUSER || 'postgres']
const BANCO = 'nexgarage_test'

function psql(args, { banco = BANCO, pararNoErro = true } = {}) {
  return execFileSync(PSQL, [...conexao, '-d', banco, '-X', '-q', ...(pararNoErro ? ['-v', 'ON_ERROR_STOP=1'] : []), ...args], {
    encoding: 'utf8',
    stdio: ['ignore', 'pipe', 'pipe'],
    env: { ...process.env, PGCLIENTENCODING: 'UTF8' },
  })
}

function aplicar(arquivo) {
  try {
    psql(['-f', arquivo])
  } catch (erro) {
    console.error(`FALHOU ao aplicar ${arquivo}\n${erro.stderr || erro.message}`)
    process.exit(2)
  }
}

function aplicarPasta(pasta, rotulo) {
  const migrations = readdirSync(pasta).filter((f) => f.endsWith('.sql')).sort()
  for (const m of migrations) aplicar(join(pasta, m))
  console.log(`${rotulo}: ${migrations.length} migrations aplicadas (${migrations[0]} … ${migrations.at(-1)})`)
}

function rodarSuite(arquivo, rotulo) {
  const saida = psql(['-At', '-f', arquivo], { pararNoErro: false })
  const linhas = saida.split(/\r?\n/).filter((l) => /^(PASS|FAIL) /.test(l) || /passaram$/.test(l))
  const falhas = linhas.filter((l) => l.startsWith('FAIL'))
  console.log(`\n== ${rotulo}`)
  console.log((process.argv.includes('--detalhe') ? linhas : [...falhas, linhas.at(-1)]).join('\n'))
  return falhas.length
}

psql(['-c', `drop database if exists ${BANCO}`, '-c', `create database ${BANCO}`], { banco: 'postgres' })
aplicar(join(aqui, 'supabase_shim.sql'))

const comNexlab = existsSync(join(nexlab, 'supabase', 'migrations'))
if (comNexlab) aplicarPasta(join(nexlab, 'supabase', 'migrations'), 'NexLab')
else console.log(`NexLab não encontrado em ${nexlab} — testando só o NexGarage.`)
aplicarPasta(join(raiz, 'supabase', 'migrations'), 'NexGarage')

// Migrations que se declaram reexecutáveis rodam de novo: o usuário aplica
// pelo SQL Editor e pode executar o mesmo arquivo duas vezes.
const pastaNg = join(raiz, 'supabase', 'migrations')
const reexecutaveis = readdirSync(pastaNg)
  .filter((f) => f.endsWith('.sql') && /Reexecutável: sim/.test(readFileSync(join(pastaNg, f), 'utf8')))
  .sort()
for (const m of reexecutaveis) aplicar(join(pastaNg, m))
if (reexecutaveis.length) console.log(`NexGarage: reaplicadas sem erro (reexecutáveis): ${reexecutaveis.join(', ')}`)

let falhas = rodarSuite(join(aqui, 'testes_banco.sql'), 'Testes do NexGarage')
const testesNexlab = join(nexlab, 'tests', 'db', 'testes_banco.sql')
if (comNexlab && existsSync(testesNexlab)) {
  falhas += rodarSuite(testesNexlab, 'Testes do NexLab (com o NexGarage instalado no mesmo banco)')
}

process.exit(falhas ? 1 : 0)
