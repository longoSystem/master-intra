import type { Id, ResultadoTransferencia, TransferirAtividadesEntrada } from '@master-intra/contratos';
import type { MetadadosRequisicao, UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroConflito, ErroNaoEncontrado, ErroValidacao } from '../../compartilhado/erros/index.js';
import type { RegistradorAuditoria, UnidadeTrabalho } from '../../compartilhado/ports/index.js';
import type { RepositorioUsuarios, TransferidorAtividades } from './ports.js';

const PROFUNDIDADE_MAXIMA_HIERARQUIA = 500;

/**
 * RF-ADM-10 — caso de uso reutilizável: transfere, numa única transação, tudo o que os
 * transferidores registrados (subordinados, responsabilidade de departamentos e, nas próximas
 * waves, comunicados/aprovações) atribuem à pessoa de origem.
 */
export class ServicoTransferenciaAtividades {
  constructor(
    private readonly uow: UnidadeTrabalho,
    private readonly repo: Pick<RepositorioUsuarios, 'buscar' | 'usuarioAtivo' | 'superiorDe'>,
    private readonly transferidores: readonly TransferidorAtividades[],
    private readonly auditoria: RegistradorAuditoria,
  ) {}

  transferir(ator: UsuarioAutenticado, origemId: Id, entrada: TransferirAtividadesEntrada, meta: MetadadosRequisicao): Promise<ResultadoTransferencia> {
    return this.uow.executar(
      ator.empresaId,
      async (ctx) => {
        if (!(await this.repo.buscar(ctx, origemId))) throw new ErroNaoEncontrado();
        const destinoId = entrada.destino_id;
        if (destinoId === origemId) throw new ErroValidacao(undefined, { destino_id: ['O destino deve ser outra pessoa.'] });
        if (!(await this.repo.usuarioAtivo(ctx, destinoId))) throw new ErroValidacao(undefined, { destino_id: ['Destino inexistente ou inativo.'] });
        // Evita ciclo: o destino não pode estar abaixo da origem na hierarquia.
        let atual = await this.repo.superiorDe(ctx, destinoId);
        for (let i = 0; atual !== null && i < PROFUNDIDADE_MAXIMA_HIERARQUIA; i++) {
          if (atual === origemId) throw new ErroConflito('O destino não pode estar subordinado à pessoa de origem.');
          atual = await this.repo.superiorDe(ctx, atual);
        }
        const itens: ResultadoTransferencia['itens'] = [];
        for (const t of this.transferidores) itens.push({ tipo: t.tipo, quantidade: await t.transferir(ctx, origemId, destinoId) });
        await this.auditoria.registrar(ctx, {
          acao: 'ATIVIDADES_TRANSFERIDAS',
          entidade: 'usuarios',
          entidadeId: origemId,
          antesDepois: { destino_id: destinoId, itens: itens.map((i) => ({ tipo: i.tipo, quantidade: i.quantidade })) },
          ...meta,
        });
        return { itens };
      },
      { usuarioId: ator.usuarioId },
    );
  }
}
