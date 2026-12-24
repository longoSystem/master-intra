import { obterClienteTransacao } from '../../compartilhado/bancoDados/unidadeTrabalhoPrisma.js';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import { filtroSqlVisibilidadeConteudo } from '../../compartilhado/visibilidade/filtroSqlVisibilidade.js';
import type { PerfilVisibilidade } from '../../compartilhado/visibilidade/servicoVisibilidade.js';
import type { FonteContadoresInicio } from './ports.js';

export class FonteContadoresInicioPrisma implements FonteContadoresInicio {
  async contarAvisosPendentes(ctx: ContextoTransacao, perfil: PerfilVisibilidade, agora: Date): Promise<number> {
    const [linha] = await obterClienteTransacao(ctx).$queryRaw<{ total: number }[]>`
      SELECT count(*)::int AS total
      FROM conteudos c
      WHERE c.tipo = 'AVISO' AND c.excluido_em IS NULL AND c.arquivado_em IS NULL
        AND c.status = 'PUBLICADO' AND c.publicado_em <= ${agora}
        AND (c.expira_em IS NULL OR c.expira_em > ${agora})
        AND c.autor_id <> ${perfil.usuarioId}
        AND ${filtroSqlVisibilidadeConteudo(perfil, 'c')}
        AND NOT EXISTS (
          SELECT 1 FROM avisos_vistos v
          WHERE v.empresa_id = c.empresa_id AND v.conteudo_id = c.id AND v.usuario_id = ${perfil.usuarioId}
        )`;
    return linha?.total ?? 0;
  }
}
