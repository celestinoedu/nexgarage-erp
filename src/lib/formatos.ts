import { formatarCpfCnpj, somenteDigitos } from './documentoFiscal'

const MOEDA = new Intl.NumberFormat('pt-BR', { style: 'currency', currency: 'BRL' })

export function formatarMoeda(valor: number | null | undefined): string {
  return MOEDA.format(valor ?? 0)
}

/** Quantidade sem zeros desnecessários: 2 → "2", 1,5 → "1,5". */
export function formatarQuantidade(valor: number | null | undefined): string {
  return (valor ?? 0).toLocaleString('pt-BR', { maximumFractionDigits: 3 })
}

export function formatarPercentual(valor: number | null | undefined): string {
  if (valor === null || valor === undefined) return '—'
  return `${valor.toLocaleString('pt-BR', { maximumFractionDigits: 1 })}%`
}

/** CPF/CNPJ formatado, ou "—" quando vazio. */
export function formatarDocumento(valor: string | null | undefined): string {
  return valor ? formatarCpfCnpj(valor) : '—'
}

/** (11) 98765-4321 ou (11) 3456-7890, conforme a quantidade de dígitos. */
export function formatarTelefone(valor: string | null | undefined): string {
  const d = somenteDigitos(valor ?? '').slice(0, 11)
  if (!d) return ''
  if (d.length <= 2) return `(${d}`
  if (d.length <= 6) return `(${d.slice(0, 2)}) ${d.slice(2)}`
  if (d.length <= 10) return `(${d.slice(0, 2)}) ${d.slice(2, 6)}-${d.slice(6)}`
  return `(${d.slice(0, 2)}) ${d.slice(2, 7)}-${d.slice(7)}`
}

export function formatarCep(valor: string | null | undefined): string {
  const d = somenteDigitos(valor ?? '').slice(0, 8)
  return d.length > 5 ? `${d.slice(0, 5)}-${d.slice(5)}` : d
}

/**
 * Link do WhatsApp (wa.me, gratuito, abre o app ou o WhatsApp Web). Assume
 * Brasil (+55) quando o número vem sem código do país.
 */
export function linkWhatsapp(numero: string | null | undefined, mensagem?: string): string | null {
  const d = somenteDigitos(numero ?? '')
  if (d.length < 10) return null
  const completo = d.length <= 11 ? `55${d}` : d
  return `https://wa.me/${completo}${mensagem ? `?text=${encodeURIComponent(mensagem)}` : ''}`
}

/** Converte texto digitado ("1.234,56", "12,5", "12.5") em número; vazio vira null. */
export function lerNumero(texto: string | number | null | undefined): number | null {
  if (texto === null || texto === undefined) return null
  if (typeof texto === 'number') return Number.isFinite(texto) ? texto : null
  const limpo = texto.trim()
  if (!limpo) return null
  const normalizado = limpo.includes(',') ? limpo.replace(/\./g, '').replace(',', '.') : limpo
  const n = Number(normalizado)
  return Number.isFinite(n) ? n : null
}

/** Número para exibir num campo de texto editável (vírgula decimal, sem milhar). */
export function numeroParaCampo(valor: number | null | undefined, casas = 2): string {
  if (valor === null || valor === undefined) return ''
  return valor.toLocaleString('pt-BR', { minimumFractionDigits: 0, maximumFractionDigits: casas, useGrouping: false })
}

/** Busca sem acento e sem diferenciar maiúsculas. */
export function normalizarBusca(texto: string | null | undefined): string {
  return (texto ?? '').normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
}

/** Verdadeiro se algum dos campos contém o termo buscado (sem acento; dígitos também comparados só como dígitos). */
export function correspondeBusca(termo: string, campos: (string | number | null | undefined)[]): boolean {
  const t = normalizarBusca(termo.trim())
  if (!t) return true
  const tDigitos = somenteDigitos(t)
  return campos.some((campo) => {
    if (campo === null || campo === undefined) return false
    const texto = normalizarBusca(String(campo))
    if (texto.includes(t)) return true
    return tDigitos.length >= 3 && somenteDigitos(texto).includes(tDigitos)
  })
}
