/**
 * O Supabase devolve no máximo 1.000 linhas por consulta (limite "Max rows"
 * da Data API). Uma oficina passa disso fácil em clientes, veículos ou
 * produtos — então as listas buscam em lotes até acabar, nunca cortando o
 * resultado em silêncio.
 *
 * `montar(de, ate)` recebe o intervalo e devolve a consulta já com `.range()`.
 * A consulta precisa ter uma ordenação estável (ex.: `.order('nome').order('id')`)
 * para nenhum registro pular ou repetir entre lotes.
 */
export const TAMANHO_LOTE = 1000

export async function buscarTodos<T>(
  montar: (de: number, ate: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>,
): Promise<T[]> {
  const todos: T[] = []
  for (let de = 0; ; de += TAMANHO_LOTE) {
    const { data, error } = await montar(de, de + TAMANHO_LOTE - 1)
    if (error) throw new Error(error.message)
    const lote = data ?? []
    todos.push(...lote)
    if (lote.length < TAMANHO_LOTE) return todos
  }
}
