import { StatusAntivirus, urlVideoPermitida, type Id, type TipoConteudo } from '@master-intra/contratos';
import type { UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroValidacao } from '../../compartilhado/erros/index.js';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import type { RepositorioConteudos } from './conteudos.js';
import type { AnexoInterno, RepositorioComum } from './ports.js';

export interface AlvoAnexos {
  tipo: TipoConteudo;
  /** `null` na criação. */
  conteudoId: Id | null;
  campo: string;
  limiteBytes?: number;
}

/** Anexos livres do próprio ator ou já vinculados ao mesmo conteúdo; qualquer outro → 400. */
export async function exigirAnexos(repo: RepositorioComum, ctx: ContextoTransacao, ator: UsuarioAutenticado, ids: readonly Id[], alvo: AlvoAnexos): Promise<AnexoInterno[]> {
  const encontrados: AnexoInterno[] = [];
  for (const id of ids) {
    const anexo = await repo.buscarAnexo(ctx, id);
    const doConteudo = anexo !== null && alvo.conteudoId !== null && anexo.recurso_tipo === alvo.tipo && anexo.recurso_id === alvo.conteudoId;
    const livre = anexo !== null && anexo.recurso_id === null && anexo.enviadoPorId === ator.usuarioId;
    if (!anexo || !(doConteudo || livre) || anexo.status_antivirus === StatusAntivirus.INFECTADO || anexo.status_antivirus === StatusAntivirus.ERRO)
      throw new ErroValidacao(undefined, { [alvo.campo]: ['Anexo inválido ou indisponível'] });
    if (alvo.limiteBytes !== undefined && anexo.tamanho_bytes > alvo.limiteBytes)
      throw new ErroValidacao(undefined, { [alvo.campo]: [`O arquivo excede ${Math.floor(alvo.limiteBytes / 1_048_576)} MB`] });
    encontrados.push(anexo);
  }
  return encontrados;
}

export async function vincularAnexos(conteudos: RepositorioConteudos, ctx: ContextoTransacao, ator: UsuarioAutenticado, anexos: readonly AnexoInterno[], tipo: TipoConteudo, conteudoId: Id): Promise<void> {
  for (const a of anexos) {
    if (a.recurso_id !== null) continue;
    if (!(await conteudos.vincularAnexo(ctx, a.id, tipo, conteudoId, ator.usuarioId))) throw new ErroValidacao('Um dos anexos não está mais disponível.');
  }
}

/** Hosts padrão ou configurados pela empresa. */
export function exigirUrlVideo(url: string, hostsExtras: readonly string[], campo = 'url'): string {
  const u = new URL(url);
  const extra = u.protocol === 'https:' && u.username === '' && u.password === '' && u.port === '' && hostsExtras.includes(u.hostname);
  if (!extra && !urlVideoPermitida(url)) throw new ErroValidacao(undefined, { [campo]: ['Use um link de um serviço de vídeo permitido'] });
  return u.toString();
}
