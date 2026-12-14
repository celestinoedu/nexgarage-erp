# NexGarage

Gestão completa para oficinas mecânicas: clientes e veículos, peças e serviços, orçamentos, ordens de serviço e financeiro. Um produto da **Lotus Negócios**.

## Situação atual (v0.2.0)

Fases 1 e 2 concluídas: base, cadastros e o atendimento completo (orçamento → OS → entrega), com estoque integrado.

- Orçamentos com aprovação por item, PDF e WhatsApp; aprovado vira OS na hora
- Quadro da oficina (Kanban), checklist de entrada, diagnóstico, itens extras e entrega
- Baixa de estoque automática pelas OS
- Clientes (PF/PJ, endereço com busca de CEP, consentimento de contato) com vários veículos cada
- Veículos (placa Mercosul ou antiga, marca, modelo, ano, combustível, km)
- Produtos e peças com estoque controlado por movimentos (entrada, saída, contagem, histórico) e alerta de estoque mínimo
- Serviços (preço, tempo padrão, garantia, comissão)
- Colaboradores, com dados sensíveis (salário, dados bancários) visíveis só para administrador e financeiro
- Fornecedores
- Preferências da oficina (validade de orçamento, garantias, baixa de estoque, margens, comissões, textos dos documentos, checklist de entrada)
- Usuários com 4 papéis: administrador, consultor, mecânico e financeiro

Próximas fases em [docs/roadmap.md](docs/roadmap.md).

## Desenvolvimento

```bash
npm install
cp .env.example .env.local   # preencher URL e anon key do Supabase
npm run dev
```

Configuração do Supabase, deploy e primeiro acesso: [SETUP.md](SETUP.md). Convenções: [CLAUDE.md](CLAUDE.md).
