import type { FastifyInstance } from 'fastify';
import { construirAplicacao } from '../src/aplicacao.js';
import { comporServicosPrisma } from '../src/composicao.js';
import { validarAmbiente } from '../src/config/ambiente.js';
import { UnidadeTrabalhoPrisma, type ClienteTransacao } from '../src/compartilhado/bancoDados/unidadeTrabalhoPrisma.js';
import { criarClientePrisma } from '../src/compartilhado/bancoDados/clientePrisma.js';

/**
 * Cenários de aceite da Fase 1 (CA-01, CA-04, CA-05, CA-08), criados pela própria API com o papel
 * de runtime: passam por validação, RLS e auditoria reais. Idempotente: cada cenário é
 * reconhecido pelo título e não é recriado.
 */
const TITULOS = {
  comunicado: '[CA-01] Nova escala de plantão',
  noticia: '[CA-04] Notícia restrita a Operações',
  aviso: '[CA-04] Aviso restrito a Operações',
  enquete: '[CA-05] Pesquisa anônima de turno',
  solicitacao: '[CA-08] Pedido fictício de acesso aos dados',
} as const;

const DIA_MS = 24 * 60 * 60 * 1000;

export interface EmpresaCenario {
  empresaId: number;
  slug: string;
  dominio: string;
}

class ClienteApi {
  private readonly tokens = new Map<string, string>();

  constructor(
    private readonly app: FastifyInstance,
    private readonly empresa: EmpresaCenario,
    private readonly senha: string,
  ) {}

  private async token(chave: string): Promise<string> {
    const existente = this.tokens.get(chave);
    if (existente) return existente;
    const r = await this.app.inject({
      method: 'POST',
      url: '/api/v1/auth/login',
      // O limite de tentativas é por IP: um endereço por conta fictícia.
      remoteAddress: `${this.empresa.slug}-${chave}`,
      payload: { empresa: this.empresa.slug, email: `${chave}@${this.empresa.dominio}`, senha: this.senha },
    });
    const token = r.statusCode === 200 ? r.json<{ access_token?: string }>().access_token : undefined;
    if (!token) throw new Error(`Login de ${chave} em ${this.empresa.slug} falhou (${r.statusCode}): SEED_TEST_PASSWORD mudou desde a criação das contas?`);
    this.tokens.set(chave, token);
    return token;
  }

  async get<T>(chave: string, caminho: string): Promise<T> {
    const r = await this.app.inject({ url: `/api/v1${caminho}`, headers: { authorization: `Bearer ${await this.token(chave)}` } });
    if (r.statusCode !== 200) throw new Error(`GET ${caminho} respondeu ${r.statusCode}`);
    return r.json<T>();
  }

  async post<T>(chave: string, caminho: string, payload: object): Promise<T> {
    const headers = { authorization: `Bearer ${await this.token(chave)}` };
    const r = await this.app.inject({ method: 'POST', url: `/api/v1${caminho}`, headers, payload });
    if (r.statusCode !== 201) throw new Error(`POST ${caminho} respondeu ${r.statusCode}`);
    return r.json<T>();
  }
}

export async function semearCenarios(empresas: readonly EmpresaCenario[], senha: string): Promise<void> {
  const ambiente = validarAmbiente({ ...process.env, WORKER_ENABLED: 'false', OIDC_ENABLED: 'false' });
  const servicos = comporServicosPrisma(ambiente, { info: () => undefined, error: () => undefined });
  const app = await construirAplicacao({ ambiente, silenciarLogs: true, servicos });
  const prisma = criarClientePrisma(ambiente.DATABASE_URL);
  const uow = new UnidadeTrabalhoPrisma(prisma);
  try {
    await app.ready();
    for (const empresa of empresas) {
      const api = new ClienteApi(app, empresa, senha);
      const ler = <T>(op: (tx: ClienteTransacao) => Promise<T>, usuarioId?: number) => uow.executarNoContextoEmpresa(empresa.empresaId, op, { usuarioId });
      const usuarios = new Map((await ler((tx) => tx.usuario.findMany({ select: { id: true, email: true } }))).map((u) => [u.email, u.id]));
      const idDe = (chave: string): number => {
        const id = usuarios.get(`${chave}@${empresa.dominio}`);
        if (id === undefined) throw new Error(`Conta de teste ausente: ${chave}@${empresa.dominio}`);
        return id;
      };
      const semConteudo = async (titulo: string) => (await ler((tx) => tx.conteudo.count({ where: { titulo } }))) === 0;
      const criados: string[] = [];

      if ((await ler((tx) => tx.comunicado.count({ where: { assunto: TITULOS.comunicado } }))) === 0) {
        const finalidade = await ler((tx) => tx.finalidadeComunicado.findFirstOrThrow({ select: { id: true } }));
        const { id } = await api.post<{ id: number }>('rh', '/comunicados', {
          assunto: TITULOS.comunicado,
          corpo_html: '<p>Confirme a leitura da escala fictícia.</p>',
          finalidade_id: finalidade.id,
          limite_retorno: new Date(Date.now() + 7 * DIA_MS).toISOString(),
          destinatarios: { responsaveis: [idDe('colaborador'), idDe('gestor')], copias_ocultas: [idDe('diretoria')] },
        });
        await uow.executar(empresa.empresaId, (ctx) => servicos.comunicacao.comunicados.publicar(ctx, id));
        criados.push('CA-01');
      }

      const operacoes = await ler((tx) => tx.departamento.findFirstOrThrow({ where: { nome: 'Operações' }, select: { id: true } }));
      const regra = { visibilidade: 'PRIVADO', criterios: [{ criterio: 'DEPARTAMENTO', ids: [operacoes.id] }] };
      if (await semConteudo(TITULOS.noticia)) {
        const nome = 'Cenários de teste';
        const categoria =
          (await ler((tx) => tx.categoria.findFirst({ where: { modulo: 'NTC', nome }, select: { id: true } }))) ??
          (await api.post<{ id: number }>('comunicacao', '/categorias', { modulo: 'NTC', nome }));
        await api.post('comunicacao', '/noticias', { titulo: TITULOS.noticia, corpo_html: '<p>Texto fictício.</p>', categoria_id: categoria.id, regra });
        criados.push('CA-04 (notícia)');
      }
      if (await semConteudo(TITULOS.aviso)) {
        await api.post('comunicacao', '/avisos', { titulo: TITULOS.aviso, corpo_html: '<p>Texto fictício.</p>', regra });
        criados.push('CA-04 (aviso)');
      }

      if (await semConteudo(TITULOS.enquete)) {
        const { id } = await api.post<{ id: number }>('comunicacao', '/enquetes', {
          titulo: TITULOS.enquete,
          anonima: true,
          regra: { visibilidade: 'PUBLICO', criterios: [] },
          perguntas: [{ texto: 'Qual turno você prefere?', opcoes: [{ texto: 'Manhã' }, { texto: 'Tarde' }] }],
        });
        const { perguntas } = await api.get<{ perguntas: { opcoes: { id: number }[] }[] }>('gestor', `/enquetes/${id}`);
        const [manha, tarde] = perguntas[0]?.opcoes ?? [];
        // `colaborador` fica sem votar para que o voto possa ser testado na tela.
        for (const [chave, opcao] of [['gestor', manha], ['dpo', tarde], ['rh', manha]] as const) {
          await api.post(chave, `/enquetes/${id}/votar`, { opcao_ids: [opcao?.id] });
        }
        criados.push('CA-05');
      }

      const jaSolicitado = await ler((tx) => tx.solicitacaoLgpd.count({ where: { descricao: TITULOS.solicitacao } }), idDe('colaborador'));
      if (jaSolicitado === 0) {
        await api.post('colaborador', '/lgpd/solicitacoes', { tipo: 'ACESSO', descricao: TITULOS.solicitacao });
        criados.push('CA-08');
      }
      console.log(`${empresa.slug}: ${criados.length > 0 ? `cenários criados: ${criados.join(', ')}.` : 'cenários já existentes; ignorados.'}`);
    }
  } finally {
    await app.close();
    await prisma.$disconnect();
  }
}
