import { createHash, randomBytes } from 'node:crypto';
import {
  AcaoPermissao,
  ModuloCodigo,
  type AceitarConviteExternoEntrada,
  type AtualizarDenunciaEntrada,
  type CandidaturaPublicaEntrada,
  type CompartilhamentoExternoDto,
  type ConviteExternoDto,
  type CriarCompartilhamentoExternoEntrada,
  type CriarConviteExternoEntrada,
  type CriarDenunciaEntrada,
  type DenunciaGestaoDto,
  type DenunciaPublicaDto,
  type EnviarFormularioPublicoEntrada,
  type FormularioPublicoDto,
  type Id,
  type ListarDenunciasQuery,
  type NoticiaResumoDto,
  type SalvarFormularioPublicoEntrada,
  type VagaDto,
} from '@master-intra/contratos';
import type { MetadadosRequisicao, UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroConflito, ErroNaoEncontrado, ErroProibido, ErroValidacao } from '../../compartilhado/erros/index.js';
import type { Agendamento, LoggerWorker } from '../../compartilhado/fila/worker.js';
import type { VerificadorModulo } from '../../compartilhado/http/guardas.js';
import type {
  ArmazenamentoArquivos,
  ContextoTransacao,
  RegistradorAuditoria,
  Relogio,
  ResultadoPaginado,
  ServicoEmail,
  UnidadeTrabalho,
} from '../../compartilhado/ports/index.js';
import { ehUsuarioExterno } from '../acessos/verificadorPermissao.js';
import type { HasherSenha, ResolvedorEmpresa } from '../auth/ports.js';
import type { RepositorioComum } from '../comum/ports.js';
import type { ArquivoParaDownload } from '../comum/servicoAnexos.js';
import type { CaptchaVerifier } from './captcha.js';
import type {
  CompartilhamentoExternoRegistro,
  ConviteExternoRegistro,
  FonteNoticiasExternas,
  FonteVagasPublicas,
  FormularioPublicoRegistro,
  RepositorioExtranet,
} from './ports.js';

const ENTIDADE = 'extranet';
const DIA_MS = 86_400_000;
const TEMPO_MINIMO_PREENCHIMENTO_MS = 1500;
const MESES_EXPIRACAO_EXTERNO_DIAS = 365;
const sha256Hex = (v: string): string => createHash('sha256').update(v, 'utf8').digest('hex');

function paraConviteDto(c: ConviteExternoRegistro): ConviteExternoDto {
  return {
    id: c.id,
    email: c.email,
    nome: c.nome,
    perfil_id: c.perfilId,
    expira_em: c.expiraEm.toISOString(),
    aceito_em: c.aceitoEm?.toISOString() ?? null,
    criado_em: c.criadoEm.toISOString(),
  };
}

function paraCompartilhamentoDto(c: CompartilhamentoExternoRegistro): CompartilhamentoExternoDto {
  return {
    id: c.id,
    anexo_id: c.anexoId,
    titulo: c.titulo,
    perfil_id: c.perfilId,
    expira_em: c.expiraEm?.toISOString() ?? null,
    max_downloads: c.maxDownloads,
    downloads: c.downloads,
    ativo: c.ativo,
    criado_em: c.criadoEm.toISOString(),
  };
}

function paraFormularioDto(f: FormularioPublicoRegistro): FormularioPublicoDto {
  return {
    id: f.id,
    titulo: f.titulo,
    slug: f.slug,
    descricao: f.descricao,
    campos: f.campos,
    ativo: f.ativo,
    expira_em: f.expiraEm?.toISOString() ?? null,
    criado_em: f.criadoEm.toISOString(),
  };
}

export interface DependenciasServicoExtranet {
  uow: UnidadeTrabalho;
  repo: RepositorioExtranet;
  resolvedor: ResolvedorEmpresa;
  captcha: CaptchaVerifier;
  hasher: HasherSenha;
  email: ServicoEmail;
  anexos: RepositorioComum;
  armazenamento: ArmazenamentoArquivos;
  vagasPublicas: FonteVagasPublicas;
  noticiasExternas: FonteNoticiasExternas;
  verificador: VerificadorModulo;
  auditoria: RegistradorAuditoria;
  relogio: Relogio;
  urlWeb?: string;
}

export class ServicoExtranet {
  constructor(private readonly d: DependenciasServicoExtranet) {}

  private executar<T>(ator: UsuarioAutenticado, op: (ctx: ContextoTransacao) => Promise<T>): Promise<T> {
    return this.d.uow.executar(ator.empresaId, op, { usuarioId: ator.usuarioId });
  }

  private podeGerenciar(ator: UsuarioAutenticado): boolean {
    return !ehUsuarioExterno(ator) && this.d.verificador.podeNoModulo(ator, ModuloCodigo.EXT, AcaoPermissao.GERENCIAR);
  }

  private async resolverEmpresa(slug: string): Promise<Id> {
    const empresaId = await this.d.resolvedor.resolverSlug(slug);
    if (empresaId === null) throw new ErroNaoEncontrado('Empresa não encontrada.');
    return empresaId;
  }

  /** RF-EXT-07: captcha fail-closed + honeypot + tempo mínimo de preenchimento. */
  private async verificarAntiAutomacao(
    dados: { captcha_token?: string; honeypot?: string; iniciado_em_ms?: number },
    ip?: string,
  ): Promise<void> {
    if (dados.honeypot && dados.honeypot.trim().length > 0) {
      throw new ErroValidacao('Envio rejeitado pela verificação anti-automação.');
    }
    if (dados.iniciado_em_ms !== undefined) {
      const decorrido = this.d.relogio.agora().getTime() - dados.iniciado_em_ms;
      if (decorrido < TEMPO_MINIMO_PREENCHIMENTO_MS) {
        throw new ErroValidacao('Preenchimento rápido demais. Tente novamente.');
      }
    }
    const ok = await this.d.captcha.verificar(dados.captcha_token, ip);
    if (!ok) {
      throw new ErroValidacao('Falha na verificação anti-automação (captcha).');
    }
  }

  private auditar(ctx: ContextoTransacao, meta: MetadadosRequisicao, acao: string, id: Id): Promise<void> {
    return this.d.auditoria.registrar(ctx, { acao, entidade: ENTIDADE, entidadeId: id, idRequisicao: meta.idRequisicao, ipHash: meta.ipHash });
  }

  convidarUsuarioExterno(ator: UsuarioAutenticado, entrada: CriarConviteExternoEntrada, meta: MetadadosRequisicao): Promise<ConviteExternoDto> {
    return this.executar(ator, async (ctx) => {
      if (!this.podeGerenciar(ator)) throw new ErroProibido();
      const tokenBruto = randomBytes(24).toString('hex');
      const tokenHash = sha256Hex(tokenBruto);
      const expiraEm = new Date(this.d.relogio.agora().getTime() + entrada.validade_dias * DIA_MS);
      const convite = await this.d.repo.criarConvite(ctx, {
        email: entrada.email.toLowerCase(),
        nome: entrada.nome,
        perfilId: entrada.perfil_id,
        tokenHash,
        expiraEm,
        convidadoPorId: ator.usuarioId,
      });
      await this.d.email.enviar({
        para: [convite.email],
        assunto: 'Convite de acesso à Extranet',
        html: `<p>Olá ${convite.nome}, use o código <strong>${tokenBruto}</strong> para ativar seu acesso até ${convite.expiraEm.toISOString()}.</p>`,
        texto: `Olá ${convite.nome}, use o código ${tokenBruto} para ativar seu acesso até ${convite.expiraEm.toISOString()}.`,
      });
      await this.auditar(ctx, meta, 'extranet.convite.criar', convite.id);
      return paraConviteDto(convite);
    });
  }

  async aceitarConvite(slug: string, entrada: AceitarConviteExternoEntrada): Promise<{ usuario_id: Id }> {
    const empresaId = await this.resolverEmpresa(slug);
    const tokenHash = sha256Hex(entrada.token);
    const senhaHash = await this.d.hasher.gerar(entrada.senha);
    const agora = this.d.relogio.agora();

    return this.d.uow.executar(
      empresaId,
      async (ctx) => {
        const convite = await this.d.repo.buscarConvitePorTokenHash(ctx, tokenHash);
        if (!convite || convite.aceitoEm !== null || convite.expiraEm < agora) {
          throw new ErroValidacao('Convite inválido ou expirado.');
        }
        const usuarioId = await this.d.repo.aceitarConviteEAtivarUsuario(ctx, convite.id, {
          email: convite.email,
          nome: convite.nome,
          perfilId: convite.perfilId,
          senhaHash,
          agora,
        });
        return { usuario_id: usuarioId };
      },
      { escopoAmpliado: ['credenciais_usuario'] },
    );
  }

  listarCompartilhamentos(ator: UsuarioAutenticado): Promise<CompartilhamentoExternoDto[]> {
    return this.executar(ator, async (ctx) => {
      const perfilIds = ehUsuarioExterno(ator) ? ator.perfis.map((p) => p.perfilId) : undefined;
      const lista = await this.d.repo.listarCompartilhamentos(ctx, perfilIds);
      return lista.map(paraCompartilhamentoDto);
    });
  }

  criarCompartilhamento(
    ator: UsuarioAutenticado,
    entrada: CriarCompartilhamentoExternoEntrada,
    meta: MetadadosRequisicao,
  ): Promise<CompartilhamentoExternoDto> {
    return this.executar(ator, async (ctx) => {
      if (!this.podeGerenciar(ator)) throw new ErroProibido();
      const tokenHash = sha256Hex(randomBytes(24).toString('hex'));
      const criado = await this.d.repo.criarCompartilhamento(ctx, ator.usuarioId, tokenHash, entrada);
      await this.auditar(ctx, meta, 'extranet.compartilhamento.criar', criado.id);
      return paraCompartilhamentoDto(criado);
    });
  }

  async baixarCompartilhamento(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<ArquivoParaDownload> {
    const anexo = await this.executar(ator, async (ctx) => {
      const comp = await this.d.repo.buscarCompartilhamento(ctx, id);
      const agora = this.d.relogio.agora();
      if (!comp || !comp.ativo || (comp.expiraEm && comp.expiraEm < agora)) {
        throw new ErroNaoEncontrado('Arquivo compartilhado não encontrado ou expirado.');
      }
      if (comp.perfilId !== null && ehUsuarioExterno(ator) && !ator.perfis.some((p) => p.perfilId === comp.perfilId)) {
        throw new ErroNaoEncontrado('Arquivo compartilhado não encontrado.');
      }
      const ok = await this.d.repo.incrementarDownload(ctx, id);
      if (!ok) throw new ErroConflito('Limite de downloads atingido.');
      await this.auditar(ctx, meta, 'extranet.compartilhamento.download', id);
      return this.d.anexos.buscarAnexo(ctx, comp.anexoId);
    });
    if (!anexo) throw new ErroNaoEncontrado('Arquivo não encontrado.');
    const conteudo = await this.d.armazenamento.ler(anexo.chave);
    return { nome: anexo.nome_original, tipoMime: anexo.mime_real, conteudo };
  }

  listarNoticiasExternas(ator: UsuarioAutenticado): Promise<NoticiaResumoDto[]> {
    return this.executar(ator, (ctx) => this.d.noticiasExternas.listarNoticiasExternas(ctx, ator.usuarioId, this.d.relogio.agora()));
  }

  listarFormularios(ator: UsuarioAutenticado): Promise<FormularioPublicoDto[]> {
    return this.executar(ator, async (ctx) => {
      if (!this.podeGerenciar(ator)) throw new ErroProibido();
      return (await this.d.repo.listarFormularios(ctx)).map(paraFormularioDto);
    });
  }

  criarFormulario(ator: UsuarioAutenticado, entrada: SalvarFormularioPublicoEntrada, meta: MetadadosRequisicao): Promise<FormularioPublicoDto> {
    return this.executar(ator, async (ctx) => {
      if (!this.podeGerenciar(ator)) throw new ErroProibido();
      const f = await this.d.repo.criarFormulario(ctx, ator.usuarioId, entrada);
      await this.auditar(ctx, meta, 'extranet.formulario.criar', f.id);
      return paraFormularioDto(f);
    });
  }

  async obterFormularioPublico(slugEmpresa: string, slugForm: string): Promise<FormularioPublicoDto> {
    const empresaId = await this.resolverEmpresa(slugEmpresa);
    return this.d.uow.executar(empresaId, async (ctx) => {
      const f = await this.d.repo.buscarFormularioPorSlug(ctx, slugForm);
      const agora = this.d.relogio.agora();
      if (!f || !f.ativo || (f.expiraEm && f.expiraEm < agora)) {
        throw new ErroNaoEncontrado('Formulário não encontrado.');
      }
      return paraFormularioDto(f);
    });
  }

  async responderFormularioPublico(
    slugEmpresa: string,
    slugForm: string,
    entrada: EnviarFormularioPublicoEntrada,
    ipHash: string | null,
    ipBruto?: string,
  ): Promise<{ id: Id }> {
    await this.verificarAntiAutomacao(entrada, ipBruto);
    const empresaId = await this.resolverEmpresa(slugEmpresa);
    return this.d.uow.executar(empresaId, async (ctx) => {
      const f = await this.d.repo.buscarFormularioPorSlug(ctx, slugForm);
      const agora = this.d.relogio.agora();
      if (!f || !f.ativo || (f.expiraEm && f.expiraEm < agora)) {
        throw new ErroNaoEncontrado('Formulário não encontrado.');
      }
      for (const campo of f.campos) {
        if (campo.obrigatorio && (entrada.respostas[campo.chave] === undefined || entrada.respostas[campo.chave] === null || entrada.respostas[campo.chave] === '')) {
          throw new ErroValidacao(`Campo obrigatório ausente: ${campo.rotulo}`);
        }
      }
      const id = await this.d.repo.registrarRespostaFormulario(ctx, f.id, entrada.respostas, ipHash);
      return { id };
    });
  }

  async listarVagasPublicas(slugEmpresa: string): Promise<VagaDto[]> {
    const empresaId = await this.resolverEmpresa(slugEmpresa);
    return this.d.uow.executar(empresaId, (ctx) => this.d.vagasPublicas.listarVagasExternas(ctx));
  }

  async candidatarVagaPublica(
    slugEmpresa: string,
    vagaId: Id,
    entrada: CandidaturaPublicaEntrada,
    ipBruto?: string,
  ): Promise<{ id: Id }> {
    await this.verificarAntiAutomacao(entrada, ipBruto);
    const empresaId = await this.resolverEmpresa(slugEmpresa);
    const agora = this.d.relogio.agora();
    return this.d.uow.executar(empresaId, (ctx) => this.d.vagasPublicas.registrarCandidaturaPublica(ctx, vagaId, entrada, agora));
  }

  /** RF-EXT-08 / RN-EXT-04: denúncia anônima fora da intranet, sem sessão nem IP. */
  async registrarDenunciaPublica(slugEmpresa: string, entrada: CriarDenunciaEntrada): Promise<DenunciaPublicaDto> {
    await this.verificarAntiAutomacao(entrada);
    const empresaId = await this.resolverEmpresa(slugEmpresa);
    const protocolo = `DEN-${randomBytes(6).toString('hex').toUpperCase()}`;
    return this.d.uow.executar(empresaId, (ctx) =>
      this.d.repo.criarDenuncia(ctx, protocolo, entrada.categoria, entrada.descricao, entrada.anexo_id ?? null),
    );
  }

  async consultarDenunciaPublica(slugEmpresa: string, protocolo: string): Promise<DenunciaPublicaDto> {
    const empresaId = await this.resolverEmpresa(slugEmpresa);
    return this.d.uow.executar(empresaId, async (ctx) => {
      const d = await this.d.repo.buscarDenunciaPorProtocolo(ctx, protocolo);
      if (!d) throw new ErroNaoEncontrado('Protocolo de denúncia não encontrado.');
      return d;
    });
  }

  listarDenuncias(ator: UsuarioAutenticado, query: ListarDenunciasQuery): Promise<ResultadoPaginado<DenunciaGestaoDto>> {
    return this.executar(ator, async (ctx) => {
      if (!this.podeGerenciar(ator)) throw new ErroProibido();
      return this.d.repo.listarDenuncias(ctx, query);
    });
  }

  atualizarDenuncia(
    ator: UsuarioAutenticado,
    id: Id,
    entrada: AtualizarDenunciaEntrada,
    meta: MetadadosRequisicao,
  ): Promise<DenunciaGestaoDto> {
    return this.executar(ator, async (ctx) => {
      if (!this.podeGerenciar(ator)) throw new ErroProibido();
      const atualizada = await this.d.repo.atualizarDenuncia(ctx, id, entrada);
      if (!atualizada) throw new ErroNaoEncontrado('Denúncia não encontrada.');
      await this.auditar(ctx, meta, 'extranet.denuncia.atualizar', id);
      return atualizada;
    });
  }

  /** RN-EXT-03: expira acesso de usuários externos após 12 meses sem uso. */
  async expirarExternosInativos(empresaId: Id): Promise<number> {
    const limite = new Date(this.d.relogio.agora().getTime() - MESES_EXPIRACAO_EXTERNO_DIAS * DIA_MS);
    return this.d.uow.executar(empresaId, (ctx) => this.d.repo.expirarUsuariosExternosInativos(ctx, limite));
  }
}

export function agendamentoExpiracaoExtranet(
  servico: ServicoExtranet,
  logger: LoggerWorker,
): Agendamento {
  return {
    nome: 'extranet.expirar_externos',
    intervaloMs: 24 * 60 * 60_000,
    async executar(ctx) {
      const qtd = await servico.expirarExternosInativos(ctx.empresaId).catch(() => 0);
      if (qtd > 0) logger.info({ empresaId: ctx.empresaId, expirados: qtd }, 'Usuários externos inativos expirados');
    },
  };
}
