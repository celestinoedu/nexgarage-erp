import { useNavigate } from 'react-router-dom'
import { ArrowLeft } from 'lucide-react'
import { useEmpresaConfig } from '@/hooks/useEmpresaConfig'

/**
 * Texto praticamente estático — só o nome da empresa/tenant é dinâmico
 * (`useEmpresaConfig`), já que o NexGarage atende várias oficinas (ver
 * docs/database-schema.md § Multi-tenant): cada cliente vê os Termos com o
 * próprio nome como responsável pelo tratamento dos dados, nunca o de outro.
 * Se precisar mudar o conteúdo em si, é só editar este arquivo.
 */
export function TermosPage() {
  const navigate = useNavigate()
  const { data: empresa } = useEmpresaConfig()
  const nomeEmpresa = empresa?.nome_fantasia || 'a oficina contratante'

  return (
    <div className="flex flex-col gap-4">
      <button
        onClick={() => navigate('/configuracoes')}
        className="flex w-fit items-center gap-1.5 text-sm text-slate-500 hover:text-slate-700"
      >
        <ArrowLeft size={15} />
        Configurações
      </button>

      <div>
        <h1 className="text-2xl font-semibold text-slate-900">Termos e Condições de Uso</h1>
        <p className="text-sm text-slate-500">Última atualização: 13 de dezembro de 2026.</p>
      </div>

      <div className="flex max-w-3xl flex-col gap-6 rounded-xl border border-slate-200 bg-white p-6 text-sm leading-relaxed text-slate-600">
        <section className="flex flex-col gap-2">
          <h2 className="text-base font-semibold text-slate-900">1. Sobre o NexGarage</h2>
          <p>
            O NexGarage é um sistema de gestão de uso <strong>interno</strong>, desenvolvido para oficinas
            mecânicas controlarem clientes, veículos, peças, serviços, orçamentos, ordens de serviço e
            financeiro. Cada oficina cliente (como <strong>{nomeEmpresa}</strong>) tem seus dados isolados das
            demais dentro do sistema. Não é um produto de acesso público: só pessoas autorizadas pela direção de{' '}
            <strong>{nomeEmpresa}</strong> têm login.
          </p>
        </section>

        <section className="flex flex-col gap-2">
          <h2 className="text-base font-semibold text-slate-900">2. Uso do sistema</h2>
          <ul className="list-disc space-y-1 pl-5">
            <li>O acesso é pessoal e intransferível: cada usuário responde pelo que for feito com seu login.</li>
            <li>
              Não existe cadastro público: novos acessos são criados pelo administrador de{' '}
              <strong>{nomeEmpresa}</strong>, com um destes papéis: <strong>Administrador</strong> (acesso
              completo), <strong>Consultor</strong> (atendimento, cadastros e orçamentos),{' '}
              <strong>Mecânico</strong> (consulta e execução de serviços) ou <strong>Financeiro</strong>{' '}
              (contas, recebimentos e dados de colaboradores).
            </li>
            <li>Os dados cadastrados (clientes, veículos, ordens de serviço, financeiro) são de responsabilidade de <strong>{nomeEmpresa}</strong>.</li>
          </ul>
        </section>

        <section className="flex flex-col gap-2">
          <h2 className="text-base font-semibold text-slate-900">3. Proteção de dados (LGPD)</h2>
          <p>
            O NexGarage trata dados pessoais dos clientes de <strong>{nomeEmpresa}</strong> (nome, CPF/CNPJ,
            telefone, e-mail, endereço e dados dos veículos, como a placa) e dos colaboradores da oficina,
            necessários para prestar o serviço de manutenção e para a gestão interna.
          </p>
          <ul className="list-disc space-y-1 pl-5">
            <li>
              <strong>Base legal</strong>: execução de contrato e legítimo interesse de{' '}
              <strong>{nomeEmpresa}</strong>, conforme art. 7º da Lei nº 13.709/2018 (LGPD). Contatos de
              marketing, como lembretes de revisão, só para clientes que autorizaram.
            </li>
            <li>
              <strong>Quem acessa</strong>: só usuários autenticados de <strong>{nomeEmpresa}</strong>, com
              permissões por papel aplicadas no próprio banco de dados (Row Level Security). Dados sensíveis de
              colaboradores, como salário e dados bancários, ficam restritos a administradores e ao financeiro.
              Nenhum dado é público, e uma oficina não acessa dados de outra.
            </li>
            <li>
              <strong>Onde fica armazenado</strong>: banco de dados Supabase (Postgres), com conexão
              criptografada (HTTPS/TLS) entre o navegador e o servidor.
            </li>
            <li>
              <strong>Retenção</strong>: os dados ficam enquanto forem necessários para o histórico
              operacional, a garantia dos serviços e o financeiro de <strong>{nomeEmpresa}</strong>, ou até o
              titular pedir a exclusão (respeitado o prazo legal de guarda de documentos, quando aplicável).
            </li>
            <li>
              <strong>Direitos do titular</strong>: qualquer cliente ou colaborador pode pedir acesso,
              correção ou exclusão dos seus dados diretamente a <strong>{nomeEmpresa}</strong>, responsável pelo
              tratamento.
            </li>
          </ul>
        </section>

        <section className="flex flex-col gap-2">
          <h2 className="text-base font-semibold text-slate-900">4. Contato</h2>
          <p>
            Dúvidas sobre uso do sistema ou sobre dados pessoais tratados: fale diretamente com a direção
            de <strong>{nomeEmpresa}</strong>, responsável pelo tratamento dos dados cadastrados no sistema.
          </p>
          <p className="text-xs text-slate-400">
            O NexGarage é desenvolvido e mantido por{' '}
            <a
              href="https://www.lotusnegocios.com"
              target="_blank"
              rel="noreferrer"
              className="underline decoration-dotted hover:text-slate-600"
            >
              Lotus Negócios LTDA
            </a>{' '}
            — CNPJ 45.537.878/0001-07 — como fornecedora de tecnologia, sem acesso operacional aos dados
            cadastrados por <strong>{nomeEmpresa}</strong> no dia a dia.
          </p>
        </section>
      </div>
    </div>
  )
}
