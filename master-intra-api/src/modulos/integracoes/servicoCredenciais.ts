import { randomBytes } from 'node:crypto';
import {
  calcularPaginacaoMeta,
  type CredencialApiDto,
  type CredencialComSegredoDto,
  type CriarCredencialEntrada,
  type EscopoApi,
  type Id,
  type PaginacaoEntrada,
  type RenovarCredencialEntrada,
  type TokenIntegracaoDto,
} from '@master-intra/contratos';
import type { MetadadosRequisicao, UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroConflito, ErroNaoAutenticado, ErroNaoEncontrado, ErroProibido, ErroValidacao } from '../../compartilhado/erros/index.js';
import type { ContextoTransacao, RegistradorAuditoria, Relogio, ResultadoPaginado, UnidadeTrabalho } from '../../compartilhado/ports/index.js';
import { empresaDoTokenOpaco, gerarTokenOpaco, hashTokenOpaco } from '../../compartilhado/seguranca/tokenOpaco.js';
import { hashesIguais } from '../../compartilhado/utilitarios/hash.js';
import type { LimitadorPorMinuto } from './limitador.js';
import type { AcessoIntegracao, CredencialRegistro, RepositorioCredenciais } from './ports.js';

/** RN-API-01: tokens curtos. */
export const VALIDADE_TOKEN_S = 15 * 60;
const INTERVALO_USO_MS = 60_000;
const CREDENCIAL_INVALIDA = 'Credencial de integração inválida, expirada ou revogada.';

export interface DependenciasServicoCredenciais {
  uow: UnidadeTrabalho;
  repo: RepositorioCredenciais;
  auditoria: RegistradorAuditoria;
  relogio: Relogio;
  limitador: LimitadorPorMinuto;
  pepper: string;
}

/** Quem chamou e em qual empresa: basta para registrar a chamada (RF-API-08). */
export interface OrigemChamada {
  empresaId: Id;
  credencialId: Id;
}

const credencialDto = (c: CredencialRegistro): CredencialApiDto => ({
  id: c.id,
  nome: c.nome,
  client_id: c.clientId,
  escopos: [...c.escopos],
  limite_por_minuto: c.limitePorMinuto,
  expira_em: c.expiraEm?.toISOString() ?? null,
  revogada_em: c.revogadaEm?.toISOString() ?? null,
  ultimo_uso_em: c.ultimoUsoEm?.toISOString() ?? null,
  criado_em: c.criadoEm.toISOString(),
});

const vigente = (c: CredencialRegistro, agora: Date): boolean => c.revogadaEm === null && (c.expiraEm === null || c.expiraEm > agora);

/** Contexto da empresa para os casos de uso reutilizados. Sem permissões: o acesso é decidido pelo escopo. */
export const atorDaCredencial = (empresaId: Id, c: Pick<CredencialRegistro, 'criadaPorId'>): UsuarioAutenticado => ({
  usuarioId: c.criadaPorId,
  empresaId,
  sessaoId: 0,
  perfis: [],
  permissoes: [],
  exigeTrocaSenha: false,
});

/** Credenciais exclusivas de integração e tokens OAuth 2.0 (RF-API-01/07, RN-API-01/04). */
export class ServicoCredenciais {
  constructor(private readonly d: DependenciasServicoCredenciais) {}

  private executar<T>(ator: UsuarioAutenticado, op: (ctx: ContextoTransacao) => Promise<T>): Promise<T> {
    return this.d.uow.executar(ator.empresaId, op, { usuarioId: ator.usuarioId });
  }

  private hash(valor: string): string {
    return hashTokenOpaco(valor, this.d.pepper);
  }

  private async exigir(ctx: ContextoTransacao, id: Id): Promise<CredencialRegistro> {
    const c = await this.d.repo.credencial(ctx, id);
    if (!c) throw new ErroNaoEncontrado('Credencial não encontrada.');
    return c;
  }

  private expiracao(valor: string | null): Date | null {
    if (valor === null) return null;
    const data = new Date(valor);
    if (data <= this.d.relogio.agora()) throw new ErroValidacao(undefined, { expira_em: ['Informe uma data futura'] });
    return data;
  }

  // ---------------------------------------------------------------- administração
  listar(ator: UsuarioAutenticado, q: PaginacaoEntrada): Promise<ResultadoPaginado<CredencialApiDto>> {
    return this.executar(ator, async (ctx) => {
      const { itens, total } = await this.d.repo.listarCredenciais(ctx, q);
      return { itens: itens.map(credencialDto), paginacao: calcularPaginacaoMeta(q, total) };
    });
  }

  criar(ator: UsuarioAutenticado, e: CriarCredencialEntrada, meta: MetadadosRequisicao): Promise<CredencialComSegredoDto> {
    const segredo = randomBytes(32).toString('base64url');
    return this.executar(ator, async (ctx) => {
      const id = await this.d.repo.criarCredencial(ctx, {
        nome: e.nome,
        clientId: gerarTokenOpaco(ator.empresaId, 16),
        segredoHash: this.hash(segredo),
        escopos: e.escopos,
        limitePorMinuto: e.limite_por_minuto,
        criadaPorId: ator.usuarioId,
        expiraEm: this.expiracao(e.expira_em),
      });
      await this.d.auditoria.registrar(ctx, { acao: 'CREDENCIAL_API_CRIADA', entidade: 'credenciais_api', entidadeId: id, antesDepois: { depois: { nome: e.nome, escopos: e.escopos } }, ...meta });
      return { ...credencialDto(await this.exigir(ctx, id)), client_secret: segredo };
    });
  }

  renovar(ator: UsuarioAutenticado, id: Id, e: RenovarCredencialEntrada, meta: MetadadosRequisicao): Promise<CredencialComSegredoDto> {
    const segredo = randomBytes(32).toString('base64url');
    return this.executar(ator, async (ctx) => {
      if ((await this.exigir(ctx, id)).revogadaEm !== null) throw new ErroConflito('Credencial revogada não pode ser renovada. Crie outra.');
      await this.d.repo.renovarCredencial(ctx, id, { segredoHash: this.hash(segredo), expiraEm: this.expiracao(e.expira_em) });
      await this.d.repo.revogarTokens(ctx, id, this.d.relogio.agora());
      await this.d.auditoria.registrar(ctx, { acao: 'CREDENCIAL_API_RENOVADA', entidade: 'credenciais_api', entidadeId: id, ...meta });
      return { ...credencialDto(await this.exigir(ctx, id)), client_secret: segredo };
    });
  }

  revogar(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<CredencialApiDto> {
    return this.executar(ator, async (ctx) => {
      const atual = await this.exigir(ctx, id);
      if (atual.revogadaEm === null) {
        const agora = this.d.relogio.agora();
        await this.d.repo.revogarCredencial(ctx, id, ator.usuarioId, agora);
        await this.d.repo.revogarTokens(ctx, id, agora);
        await this.d.auditoria.registrar(ctx, { acao: 'CREDENCIAL_API_REVOGADA', entidade: 'credenciais_api', entidadeId: id, ...meta });
      }
      return credencialDto(await this.exigir(ctx, id));
    });
  }

  // ---------------------------------------------------------------- OAuth 2.0 client credentials
  /** `identificada` informa a origem assim que o client_id é reconhecido, mesmo se o segredo falhar. */
  emitirToken(
    clientId: string,
    segredo: string,
    escopo: string | undefined,
    identificada: (origem: OrigemChamada) => void,
  ): Promise<TokenIntegracaoDto> {
    const empresaId = empresaDoTokenOpaco(clientId);
    if (empresaId === null) return Promise.reject(new ErroNaoAutenticado(CREDENCIAL_INVALIDA));
    return this.d.uow.executar(empresaId, async (ctx) => {
      const agora = this.d.relogio.agora();
      const c = await this.d.repo.credencialPorClientId(ctx, clientId);
      if (c) identificada({ empresaId, credencialId: c.id });
      if (!c || !hashesIguais(c.segredoHash, this.hash(segredo)) || !vigente(c, agora)) throw new ErroNaoAutenticado(CREDENCIAL_INVALIDA);
      const pedidos = [...new Set((escopo ?? '').split(' ').filter((s) => s !== ''))];
      const escopos = pedidos.length === 0 ? [...c.escopos] : c.escopos.filter((s) => pedidos.includes(s));
      if (pedidos.length > escopos.length && pedidos.length > 0) throw new ErroValidacao(undefined, { scope: ['Escopo não autorizado para esta credencial'] });
      const token = gerarTokenOpaco(empresaId);
      const limite = agora.getTime() + VALIDADE_TOKEN_S * 1000;
      const expiraEm = new Date(c.expiraEm === null ? limite : Math.min(limite, c.expiraEm.getTime()));
      await this.d.repo.criarToken(ctx, { credencialId: c.id, hash: this.hash(token), escopos, expiraEm });
      return { access_token: token, token_type: 'Bearer', expires_in: Math.floor((expiraEm.getTime() - agora.getTime()) / 1000), scope: escopos.join(' ') };
    });
  }

  /** Valida o token e consome uma chamada do limite; `aguardarS` ≠ null = limite atingido. */
  async autenticar(token: string): Promise<{ acesso: AcessoIntegracao; aguardarS: number | null }> {
    const empresaId = empresaDoTokenOpaco(token);
    if (empresaId === null) throw new ErroNaoAutenticado(CREDENCIAL_INVALIDA);
    return this.d.uow.executar(empresaId, async (ctx) => {
      const agora = this.d.relogio.agora();
      const t = await this.d.repo.tokenPorHash(ctx, this.hash(token));
      const c = t && t.revogadoEm === null && t.expiraEm > agora ? await this.d.repo.credencial(ctx, t.credencialId) : null;
      if (!t || !c || !vigente(c, agora)) throw new ErroNaoAutenticado(CREDENCIAL_INVALIDA);
      const aguardarS = this.d.limitador.consumir(c.id, c.limitePorMinuto, agora);
      if (c.ultimoUsoEm === null || agora.getTime() - c.ultimoUsoEm.getTime() >= INTERVALO_USO_MS) await this.d.repo.registrarUso(ctx, c.id, agora);
      return { acesso: { credencialId: c.id, escopos: t.escopos, ator: atorDaCredencial(empresaId, c) }, aguardarS };
    });
  }

  exigirEscopo(acesso: AcessoIntegracao, escopo: EscopoApi): void {
    if (!acesso.escopos.includes(escopo)) throw new ErroProibido(`O token não tem o escopo ${escopo}.`);
  }
}
