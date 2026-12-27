import { AcaoPermissao, ModuloCodigo, TipoConteudo, VisibilidadeCurso, type CursoResumoDto, type Id } from '@master-intra/contratos';
import type { UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroNaoEncontrado, ErroProibido } from '../../compartilhado/erros/index.js';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import type { ConteudoRegistro } from '../comum/conteudos.js';
import { ServicoPublicavel, type DependenciasPublicavel } from '../comum/servicoPublicavel.js';
import type { RepositorioAreas } from '../conhecimento/ports.js';
import type { RepositorioPerfil } from '../perfil/ports.js';
import type { CursoRegistro, LeitorCursos, MatriculaRegistro, RepositorioCursos, RepositorioMatriculas, RepositorioTrilhas } from './ports.js';
import { matriculaDto } from './regras.js';

export interface DependenciasCapacitacao extends DependenciasPublicavel {
  cursos: RepositorioCursos;
  matriculas: RepositorioMatriculas;
  trilhas: RepositorioTrilhas;
  areas: RepositorioAreas;
  curriculo: Pick<RepositorioPerfil, 'curriculo' | 'criarItemCurriculo'>;
}

export interface AcessoCurso {
  conteudo: ConteudoRegistro;
  curso: CursoRegistro;
  gestor: boolean;
  /** Pertence ao público: gestor de fora administra, mas não se inscreve. */
  participa: boolean;
}

export const TIPO_CURSO = TipoConteudo.CURSO;
export const linkCurso = (id: Id): string => `/capacitacao/cursos/${id}`;

export function cursoDto(c: CursoRegistro, matricula: MatriculaRegistro | null, agora: Date): CursoResumoDto {
  return {
    id: c.id,
    nome: c.titulo,
    formato: c.formato,
    area: c.area,
    instrutor: c.instrutor,
    inicio_em: c.inicioEm.toISOString(),
    carga_horaria_segundos: c.cargaHorariaSegundos,
    local: c.local,
    possui_capa: c.imagemChave !== null,
    publicado: c.publicado,
    matricula: matricula && matriculaDto(matricula, agora),
  };
}

/** Acesso ao curso, comum à gestão, à aprendizagem e às trilhas. */
export abstract class ServicoCapacitacaoBase extends ServicoPublicavel<DependenciasCapacitacao> {
  constructor(d: DependenciasCapacitacao, entidade: string) {
    super(d, ModuloCodigo.CAP, entidade);
  }

  /** Gestor, público do curso ou convidado; senão 404 (CA-04). */
  protected async acessarCurso(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id): Promise<AcessoCurso> {
    const conteudo = await this.d.conteudos.buscar(ctx, TIPO_CURSO, id);
    const curso = conteudo && (await this.d.cursos.buscar(ctx, id));
    if (!conteudo || !curso) throw new ErroNaoEncontrado();
    const gestor = this.pode(ator, AcaoPermissao.GERENCIAR);
    const participa = (await this.noPublico(ctx, ator, conteudo)) || (await this.convidado(ctx, ator, conteudo, curso));
    if (!gestor && !participa) throw new ErroNaoEncontrado();
    return { conteudo, curso, gestor, participa };
  }

  protected async acessarParticipacao(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id): Promise<AcessoCurso> {
    const acesso = await this.acessarCurso(ctx, ator, id);
    if (!acesso.participa) throw new ErroProibido();
    return acesso;
  }

  /** `participante`: aplica o público mesmo para o gestor. */
  protected async quemLe(ctx: ContextoTransacao, ator: UsuarioAutenticado, participante = false): Promise<LeitorCursos> {
    return { leitor: participante ? await this.perfil(ctx, ator) : await this.leitor(ctx, ator), usuarioId: ator.usuarioId, agora: this.d.relogio.agora() };
  }

  /** Não há critério de visibilidade por pessoa: o convite vem de `curso_convidados`. */
  private async convidado(ctx: ContextoTransacao, ator: UsuarioAutenticado, conteudo: ConteudoRegistro, curso: CursoRegistro): Promise<boolean> {
    if (curso.visibilidade !== VisibilidadeCurso.CONVIDADOS || conteudo.status !== 'PUBLICADO' || conteudo.arquivadoEm !== null) return false;
    return (await this.d.cursos.convidados(ctx, curso.cursoId)).some((u) => u.id === ator.usuarioId);
  }
}
