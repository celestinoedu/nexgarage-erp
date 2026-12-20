// A seleção permanece fixa durante toda a vida da página. Trocar de oficina
// recarrega a aplicação e o cache sem mudar o destino de requisições já iniciadas.
const SELETOR_OFICINA = 'oficina'
const selecao = new URL(window.location.href).searchParams.get(SELETOR_OFICINA)
const uuid = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i

export const oficinaSelecionada = selecao && uuid.test(selecao) ? selecao.toLowerCase() : null
export const selecaoOficinaInvalida = selecao !== null && !oficinaSelecionada
export const CABECALHO_OFICINA = 'x-nexgarage-oficina'

export function abrirOficina(id: string | null, substituir = false) {
  const url = new URL(window.location.href)
  if (id) url.searchParams.set(SELETOR_OFICINA, id)
  else url.searchParams.delete(SELETOR_OFICINA)
  url.hash = '/ordens-servico'
  if (substituir) window.location.replace(url.href)
  else window.location.assign(url.href)
}
