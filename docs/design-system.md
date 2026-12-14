# Design system

Mesma base do NexLab (componentes, espaçamentos, tipografia Inter, tom de voz), com identidade própria. Tokens em `src/index.css` (`@theme`). Mudou uma cor, mude nos dois lugares.

## Identidade

- **Conceito:** oficina organizada e confiável. O azul-petróleo/grafite passa seriedade; o laranja é a energia da ação e remete a ferramenta e sinalização.
- **Logo:** monograma "N" da família Nex com uma porca sextavada laranja ao lado (`src/components/shared/Logo.tsx`). Wordmark "Nex" em grafite + "Garage" em azul.
- **Padrão gráfico:** malha de hexágonos no painel de login e no topo do Painel (classe `auth-brand-panel`).

## Cores

| Token | Hex | Uso |
|---|---|---|
| `brand-50` | #eef4f7 | fundos suaves, item ativo |
| `brand-100` … `brand-400` | #d6e4eb · #adc8d6 · #7fa6bb · #52829d | bordas, textos sobre fundo escuro |
| `brand-500` | #2f6582 | |
| `brand-600` | #1f4f69 | **cor primária**: botões, links, theme-color do PWA |
| `brand-700` … `brand-900` | #183f54 · #133243 · #0d2230 | hover, painéis escuros, sombra do botão |
| `accent-50` / `100` | #fff4ed / #ffe3d1 | fundos de destaque |
| `accent-400` / `500` / `600` | #ff8a47 / #f26a1b / #d4560b | ação de destaque, alertas de estoque, detalhes da marca. **Texto sobre laranja: `ink`, nunca branco** |
| `ink` | #141b24 | títulos institucionais, wordmark |
| `mist` | #f4f6f8 | fundo da aplicação |

Semânticas (`success`, `warning`, `danger`, `info`) iguais às do NexLab.

**Mudança em relação ao NexLab:** o token `amber-` virou `accent-` em todo o código.

## Regras

- Nunca hex solto em componente: sempre a classe do token.
- Telas de cadastro seguem o padrão de `src/components/shared/Pagina.tsx`: cabeçalho, busca, filtro de inativos, tabela em card no desktop e cartões no celular.
- Formulário em um modal só, em seções (`SecaoFormulario`), sem wizard.
- Placa sempre em fonte mono: `ABC-1234` no padrão antigo, `ABC1D23` no Mercosul (`formatarPlaca`).
- Texto em português direto, sem jargão. Botões com verbo ("Salvar cliente", "Lançar entrada").
