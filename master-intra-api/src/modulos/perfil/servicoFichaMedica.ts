import {
  EscopoConcessaoFicha,
  GrupoSanguineo,
  valoresEnum,
  type ConcessaoFichaDto,
  type ContatoEmergenciaDto,
  type CriarConcessaoFichaEntrada,
  type FichaMedicaDto,
  type Id,
  type SalvarFichaMedicaEntrada,
} from '@master-intra/contratos';
import { z } from 'zod';
import type { MetadadosRequisicao, UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroConflito, ErroNaoEncontrado, ErroValidacao } from '../../compartilhado/erros/index.js';
import type { CifraCampos, ContextoTransacao, RegistradorAuditoria, Relogio, UnidadeTrabalho } from '../../compartilhado/ports/index.js';
import type { CamposCifrados, ConcessaoRegistro, RepositorioFichaMedica, RepositorioPerfil } from './ports.js';

const ENTIDADE_FICHA = 'fichas_medicas';
const ENTIDADE_CONCESSAO = 'autorizacoes_ficha_medica';
const grupoSchema = z.enum(valoresEnum(GrupoSanguineo));

export interface DependenciasServicoFichaMedica {
  uow: UnidadeTrabalho;
  repo: RepositorioFichaMedica;
  perfis: RepositorioPerfil;
  cifra: CifraCampos;
  auditoria: RegistradorAuditoria;
  relogio: Relogio;
}

/**
 * Ficha médica e contatos de emergência (RN-PER-02, decisão 13.7, RNF-SEG-05).
 * Leitura só pelo titular ou por autorizado com concessão vigente — sem bypass para
 * ADMIN/RH/gestor (zero break-glass): qualquer outro leitor recebe 404.
 * Valores são cifrados campo a campo e a auditoria registra apenas metadados (RN-LGP-04).
 */
export class ServicoFichaMedica {
  constructor(private readonly d: DependenciasServicoFichaMedica) {}

  private executar<T>(ator: UsuarioAutenticado, op: (ctx: ContextoTransacao) => Promise<T>): Promise<T> {
    return this.d.uow.executar(ator.empresaId, op, { usuarioId: ator.usuarioId });
  }

  /** Somente metadados: ator (contexto), ficha, ação e data — nunca valores médicos. */
  private auditar(ctx: ContextoTransacao, meta: MetadadosRequisicao, acao: string, entidade: string, id: Id | undefined): Promise<void> {
    return this.d.auditoria.registrar(ctx, { acao, entidade, entidadeId: id, idRequisicao: meta.idRequisicao, ipHash: meta.ipHash });
  }

  private cifrar(valores: Record<string, string | number | null | undefined>): CamposCifrados {
    const campos: CamposCifrados = {};
    for (const [chave, valor] of Object.entries(valores)) if (valor !== null && valor !== undefined) campos[chave] = this.d.cifra.cifrar(String(valor));
    return campos;
  }

  private decifrar(campos: CamposCifrados, chave: string): string | null {
    const valor = campos[chave];
    return valor === undefined ? null : this.d.cifra.decifrar(valor);
  }

  private async ler(ctx: ContextoTransacao, titularId: Id, escopo: EscopoConcessaoFicha | null): Promise<{ dto: FichaMedicaDto; fichaId: Id | undefined }> {
    const veFicha = escopo === null || escopo !== EscopoConcessaoFicha.CONTATOS;
    const veContatos = escopo === null || escopo !== EscopoConcessaoFicha.FICHA;
    const ficha = await this.d.repo.ficha(ctx, titularId);
    const contatos: ContatoEmergenciaDto[] = veContatos
      ? (await this.d.repo.contatos(ctx, titularId)).map((c) => ({ nome: this.decifrar(c, 'nome') ?? '', telefone: this.decifrar(c, 'telefone') ?? '' }))
      : [];
    const peso = ficha && veFicha ? this.decifrar(ficha.campos, 'peso_kg') : null;
    const altura = ficha && veFicha ? this.decifrar(ficha.campos, 'altura_cm') : null;
    const grupo = grupoSchema.safeParse(ficha && veFicha ? this.decifrar(ficha.campos, 'grupo_sanguineo') : null);
    return {
      fichaId: ficha?.id,
      dto: {
        titular_id: titularId,
        escopo,
        peso_kg: peso === null ? null : Number(peso),
        altura_cm: altura === null ? null : Number(altura),
        grupo_sanguineo: grupo.success ? grupo.data : null,
        contatos,
        atualizado_em: ficha ? ficha.atualizadoEm.toISOString() : null,
      },
    };
  }

  minha(ator: UsuarioAutenticado, meta: MetadadosRequisicao): Promise<FichaMedicaDto> {
    return this.executar(ator, async (ctx) => {
      const { dto, fichaId } = await this.ler(ctx, ator.usuarioId, null);
      await this.auditar(ctx, meta, 'ficha_medica.ler', ENTIDADE_FICHA, fichaId);
      return dto;
    });
  }

  /** Leitura por terceiro: exige concessão vigente; caso contrário 404 (inclusive ADMIN/RH/gestor). */
  deTitular(ator: UsuarioAutenticado, titularId: Id, meta: MetadadosRequisicao): Promise<FichaMedicaDto> {
    if (titularId === ator.usuarioId) return this.minha(ator, meta);
    return this.executar(ator, async (ctx) => {
      const escopo = await this.d.repo.concessaoVigente(ctx, titularId, ator.usuarioId, this.d.relogio.agora());
      if (escopo === null) throw new ErroNaoEncontrado('Ficha médica não encontrada.');
      const { dto, fichaId } = await this.ler(ctx, titularId, escopo);
      await this.auditar(ctx, meta, 'ficha_medica.ler_autorizado', ENTIDADE_FICHA, fichaId);
      return dto;
    });
  }

  salvar(ator: UsuarioAutenticado, entrada: SalvarFichaMedicaEntrada, meta: MetadadosRequisicao): Promise<FichaMedicaDto> {
    return this.executar(ator, async (ctx) => {
      const fichaId = await this.d.repo.salvarFicha(
        ctx,
        ator.usuarioId,
        this.cifrar({ peso_kg: entrada.peso_kg, altura_cm: entrada.altura_cm, grupo_sanguineo: entrada.grupo_sanguineo }),
      );
      await this.d.repo.substituirContatos(
        ctx,
        ator.usuarioId,
        entrada.contatos.map((c) => this.cifrar({ nome: c.nome, telefone: c.telefone })),
      );
      await this.auditar(ctx, meta, 'ficha_medica.atualizar', ENTIDADE_FICHA, fichaId);
      return (await this.ler(ctx, ator.usuarioId, null)).dto;
    });
  }

  // ---------------------------------------------------------------- concessões

  private concessaoDto(c: ConcessaoRegistro): ConcessaoFichaDto {
    const agora = this.d.relogio.agora().getTime();
    return {
      id: c.id,
      autorizado: c.autorizado,
      escopo: c.escopo,
      concedido_em: c.concedidoEm.toISOString(),
      expira_em: c.expiraEm?.toISOString() ?? null,
      revogado_em: c.revogadoEm?.toISOString() ?? null,
      vigente: c.revogadoEm === null && (c.expiraEm === null || c.expiraEm.getTime() > agora),
    };
  }

  concessoes(ator: UsuarioAutenticado): Promise<ConcessaoFichaDto[]> {
    return this.executar(ator, async (ctx) => (await this.d.repo.concessoes(ctx, ator.usuarioId)).map((c) => this.concessaoDto(c)));
  }

  conceder(ator: UsuarioAutenticado, entrada: CriarConcessaoFichaEntrada, meta: MetadadosRequisicao): Promise<ConcessaoFichaDto> {
    return this.executar(ator, async (ctx) => {
      if (entrada.autorizado_id === ator.usuarioId) throw new ErroValidacao(undefined, { autorizado_id: ['O titular não precisa de concessão'] });
      const agora = this.d.relogio.agora();
      const expiraEm = entrada.expira_em ? new Date(entrada.expira_em) : null;
      if (expiraEm && expiraEm.getTime() <= agora.getTime()) throw new ErroValidacao(undefined, { expira_em: ['A expiração deve ser futura'] });
      // Pessoa de outra empresa não é visível pela RLS → mesma resposta de inexistente/inativa.
      const autorizado = await this.d.perfis.pessoa(ctx, entrada.autorizado_id);
      if (!autorizado || !autorizado.ativo) throw new ErroValidacao(undefined, { autorizado_id: ['Colaborador não encontrado ou inativo'] });
      if (await this.d.repo.existeConcessaoAtiva(ctx, ator.usuarioId, entrada.autorizado_id, agora))
        throw new ErroConflito('Já existe uma concessão ativa para este colaborador. Revogue-a antes de criar outra.');
      const id = await this.d.repo.criarConcessao(ctx, { titularId: ator.usuarioId, autorizadoId: entrada.autorizado_id, escopo: entrada.escopo, expiraEm, concedidoEm: agora });
      await this.auditar(ctx, meta, 'ficha_medica.conceder', ENTIDADE_CONCESSAO, id);
      const criada = await this.d.repo.concessao(ctx, id);
      if (!criada) throw new ErroNaoEncontrado();
      return this.concessaoDto(criada);
    });
  }

  revogar(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<ConcessaoFichaDto> {
    return this.executar(ator, async (ctx) => {
      const c = await this.d.repo.concessao(ctx, id);
      if (!c || c.titularId !== ator.usuarioId) throw new ErroNaoEncontrado('Concessão não encontrada.');
      if (c.revogadoEm === null) {
        await this.d.repo.revogarConcessao(ctx, id, this.d.relogio.agora());
        await this.auditar(ctx, meta, 'ficha_medica.revogar', ENTIDADE_CONCESSAO, id);
      }
      const atual = await this.d.repo.concessao(ctx, id);
      if (!atual) throw new ErroNaoEncontrado();
      return this.concessaoDto(atual);
    });
  }
}
