import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import type { PerfilVisibilidade } from '../../compartilhado/visibilidade/servicoVisibilidade.js';

/** Port: contagens da página inicial, sempre filtradas pela visibilidade do usuário (CA-04). */
export interface FonteContadoresInicio {
  /** Avisos publicados, visíveis ao usuário, de outros autores e ainda não vistos. */
  contarAvisosPendentes(ctx: ContextoTransacao, perfil: PerfilVisibilidade, agora: Date): Promise<number>;
}
