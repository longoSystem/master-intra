import { regraSegmentoSchema, type Id } from '@master-intra/contratos';
import { obterClienteTransacao } from '../bancoDados/unidadeTrabalhoPrisma.js';
import type { ContextoTransacao, Relogio } from '../ports/index.js';
import { avaliarRegra } from '../../modulos/estrutura/avaliadorRegra.js';
import type { FontePerfilVisibilidade, PerfilVisibilidade } from './servicoVisibilidade.js';

/** Perfis de visibilidade a partir de `usuarios`, `segmento_membros` (MANUAL) e segmentos por REGRA. */
export class FontePerfilVisibilidadePrisma implements FontePerfilVisibilidade {
  constructor(private readonly relogio: Relogio) {}

  async perfil(contexto: ContextoTransacao, usuarioId: Id): Promise<PerfilVisibilidade | null> {
    const [perfil] = await this.perfis(contexto, [usuarioId]);
    return perfil ?? null;
  }

  async perfis(contexto: ContextoTransacao, usuarioIds?: readonly Id[]): Promise<PerfilVisibilidade[]> {
    const tx = obterClienteTransacao(contexto);
    const usuarios = await tx.usuario.findMany({
      where: { situacao: 'ATIVO', anonimizado_em: null, ...(usuarioIds ? { id: { in: [...usuarioIds] } } : {}) },
      select: {
        id: true, nome: true, email: true, unidade_id: true, departamento_id: true, cargo_id: true, admissao: true,
        usuario_perfis: { select: { perfil_id: true } },
      },
    });
    if (usuarios.length === 0) return [];
    const ids = usuarios.map((u) => u.id);
    const [membros, segmentosRegra] = await Promise.all([
      tx.segmentoMembro.findMany({ where: { usuario_id: { in: ids }, segmento: { excluido_em: null } }, select: { usuario_id: true, segmento_id: true } }),
      tx.segmento.findMany({ where: { tipo: 'REGRA', excluido_em: null }, select: { id: true, regra: true } }),
    ]);
    const regras = segmentosRegra.flatMap((s) => {
      const r = regraSegmentoSchema.safeParse(s.regra);
      return r.success ? [{ id: s.id, regra: r.data }] : [];
    });
    const agora = this.relogio.agora();
    return usuarios.map((u) => {
      const manuais = membros.filter((m) => m.usuario_id === u.id).map((m) => m.segmento_id);
      const segmentavel = {
        id: u.id, nome: u.nome, email: u.email, unidadeId: u.unidade_id, departamentoId: u.departamento_id,
        cargoId: u.cargo_id, admissao: u.admissao, perfilIds: u.usuario_perfis.map((p) => p.perfil_id),
      };
      const porRegra = regras.filter((r) => avaliarRegra(r.regra, segmentavel, agora)).map((r) => r.id);
      return {
        usuarioId: u.id,
        unidadeId: u.unidade_id,
        departamentoId: u.departamento_id,
        cargoId: u.cargo_id,
        segmentoIds: [...new Set([...manuais, ...porRegra])],
      };
    });
  }
}
