import {
  StatusAntivirus,
  type Id,
  type PaginacaoEntrada,
  type RegraVisibilidade,
  type SecaoInstitucional,
  type StatusPublicacao,
  type TipoConteudo,
} from '@master-intra/contratos';
import type { UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroConflito, ErroNaoEncontrado, ErroValidacao } from '../../compartilhado/erros/index.js';
import type { ArmazenamentoArquivos, ContextoTransacao } from '../../compartilhado/ports/index.js';
import type { Direcao, PaginaRegistros } from '../../compartilhado/utilitarios/listagem.js';
import type { PerfilVisibilidade, ServicoVisibilidade } from '../../compartilhado/visibilidade/servicoVisibilidade.js';
import type { AnexoInterno, ConteudoAcesso, RepositorioComum } from './ports.js';
import type { ArquivoParaDownload } from './servicoAnexos.js';

/**
 * Persistência compartilhada dos conteúdos publicáveis da Wave 05 (avisos, notícias,
 * páginas institucionais) sobre a tabela `conteudos` + `regras_visibilidade`.
 */
export interface ConteudoRegistro extends ConteudoAcesso {
  resumo: string | null;
  corpoHtml: string | null;
  categoriaId: Id | null;
  categoriaNome: string | null;
  autorNome: string;
  destaque: boolean;
  imagemChave: string | null;
  criadoEm: Date;
  atualizadoEm: Date;
}

export interface DadosConteudo {
  titulo: string;
  resumo: string | null;
  corpoHtml: string | null;
  categoriaId: Id | null;
  status: StatusPublicacao;
  publicadoEm: Date | null;
  expiraEm: Date | null;
  destaque: boolean;
  /** `undefined` mantém a imagem atual. */
  imagemChave?: string | null;
  regra: RegraVisibilidade;
}

export type ColunaOrdenacaoConteudo = 'publicado_em' | 'titulo' | 'criado_em';

export interface FiltroConteudos extends PaginacaoEntrada {
  tipo: TipoConteudo;
  /**
   * Leitor comum: só publicados, vigentes (ou expirados quando `incluirExpirados`) e visíveis
   * ao perfil (RN-GER-02). `null`: visão de gestão (sem filtro de publicação/visibilidade).
   */
  leitor: { perfil: PerfilVisibilidade; incluirExpirados: boolean } | null;
  agora: Date;
  de?: Date | undefined;
  ate?: Date | undefined;
  termo?: string | undefined;
  autorId?: Id | undefined;
  categoriaId?: Id | undefined;
  destaque?: boolean | undefined;
  /** Notícias: idioma do detalhe. */
  idioma?: string | undefined;
  /** Páginas institucionais: seção. */
  secao?: SecaoInstitucional | undefined;
  /** Avisos: vistos (true) ou não vistos (false) pelo usuário. */
  visto?: { usuarioId: Id; visto: boolean } | undefined;
  /** Exclui conteúdos com estes ids (sugestões). */
  excetoId?: Id | undefined;
  ordenarPor: ColunaOrdenacaoConteudo;
  direcao: Direcao;
}

export interface RepositorioConteudos {
  criar(ctx: ContextoTransacao, tipo: TipoConteudo, autorId: Id, dados: DadosConteudo): Promise<Id>;
  atualizar(ctx: ContextoTransacao, id: Id, dados: DadosConteudo): Promise<void>;
  buscar(ctx: ContextoTransacao, tipo: TipoConteudo, id: Id): Promise<ConteudoRegistro | null>;
  listar(ctx: ContextoTransacao, filtro: FiltroConteudos): Promise<PaginaRegistros<ConteudoRegistro>>;
  excluir(ctx: ContextoTransacao, id: Id, quando: Date): Promise<void>;
  /** Vincula um anexo ainda livre do próprio ator ao recurso; `false` se indisponível. */
  vincularAnexo(ctx: ContextoTransacao, anexoId: Id, tipo: TipoConteudo, recursoId: Id, enviadoPorId: Id): Promise<boolean>;
  /** Anexo (não excluído) dono da chave de armazenamento. */
  anexoPorChave(ctx: ContextoTransacao, chave: string): Promise<AnexoInterno | null>;
}

/** Imagem enviada pelo próprio ator, livre, image/* e não reprovada no antivírus. */
export async function exigirImagem(anexos: RepositorioComum, ctx: ContextoTransacao, ator: UsuarioAutenticado, anexoId: Id, campo: string): Promise<AnexoInterno> {
  const anexo = await anexos.buscarAnexo(ctx, anexoId);
  const valido =
    anexo !== null &&
    anexo.enviadoPorId === ator.usuarioId &&
    anexo.recurso_id === null &&
    anexo.mime_real.startsWith('image/') &&
    anexo.status_antivirus !== StatusAntivirus.INFECTADO &&
    anexo.status_antivirus !== StatusAntivirus.ERRO;
  if (!anexo || !valido) throw new ErroValidacao(undefined, { [campo]: ['Imagem inválida ou indisponível'] });
  return anexo;
}

/** Lê uma imagem pela chave aplicando a regra do antivírus (PENDENTE → 409). */
export async function lerImagem(anexo: AnexoInterno | null, armazenamento: ArmazenamentoArquivos): Promise<ArquivoParaDownload> {
  if (!anexo) throw new ErroNaoEncontrado('Imagem não encontrada.');
  if (anexo.status_antivirus === StatusAntivirus.PENDENTE) throw new ErroConflito('O arquivo ainda está em verificação.');
  if (anexo.status_antivirus !== StatusAntivirus.LIMPO && anexo.status_antivirus !== StatusAntivirus.NAO_VERIFICADO) {
    throw new ErroNaoEncontrado('Imagem não encontrada.');
  }
  return { nome: anexo.nome_original, tipoMime: anexo.mime_real, conteudo: await armazenamento.ler(anexo.chave) };
}

/**
 * Status/datas de publicação a partir da entrada (vazio = agora). O agendamento é
 * gravado como PUBLICADO com `publicado_em` futuro: todas as leituras já exigem
 * `publicado_em <= agora`, então não há job de virada (ver `statusExibido`).
 */
export function publicacaoDe(publicar: boolean, publicadoEm: string | null | undefined, agora: Date): { status: StatusPublicacao; publicadoEm: Date | null } {
  if (!publicar) return { status: 'RASCUNHO', publicadoEm: publicadoEm ? new Date(publicadoEm) : null };
  return { status: 'PUBLICADO', publicadoEm: publicadoEm ? new Date(publicadoEm) : agora };
}

/** Status exibido: PUBLICADO com data futura aparece como AGENDADO. */
export function statusExibido(c: Pick<ConteudoAcesso, 'status' | 'publicadoEm'>, agora: Date): StatusPublicacao {
  return c.status === 'PUBLICADO' && c.publicadoEm !== null && c.publicadoEm.getTime() > agora.getTime() ? 'AGENDADO' : c.status;
}

/**
 * Leitor comum (sem gestão): publicado, já liberado, não arquivado, visível ao perfil (RN-GER-02).
 * `incluirExpirados`: aviso expirado segue consultável, só sai do contador (RF-AVI).
 */
export function leitorPode(
  c: ConteudoAcesso,
  perfil: PerfilVisibilidade | null,
  visibilidade: ServicoVisibilidade,
  agora: Date,
  incluirExpirados: boolean,
): boolean {
  if (perfil === null || c.status !== 'PUBLICADO' || c.arquivadoEm !== null) return false;
  if (c.publicadoEm === null || c.publicadoEm.getTime() > agora.getTime()) return false;
  if (!incluirExpirados && c.expiraEm !== null && c.expiraEm.getTime() <= agora.getTime()) return false;
  return visibilidade.visivel(c.regra, perfil, { autorId: c.autorId });
}

export const expirado = (c: Pick<ConteudoAcesso, 'expiraEm'>, agora: Date): boolean => c.expiraEm !== null && c.expiraEm.getTime() <= agora.getTime();
