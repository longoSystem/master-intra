import { CategoriaGuarda } from '@master-intra/contratos';
import type { Agendamento, LoggerWorker } from '../../compartilhado/fila/worker.js';
import { prazoGuardaDias, type RepositorioParametros } from '../../compartilhado/parametros/index.js';
import type { ArmazenamentoArquivos } from '../../compartilhado/ports/index.js';
import type { RepositorioLgpd } from './ports.js';

const DIA_MS = 86_400_000;

/** Descarte diário conforme os prazos de guarda configurados (RF-LGP-07). */
export function agendamentoDescarteGuarda(
  repo: RepositorioLgpd,
  parametros: RepositorioParametros,
  armazenamento: ArmazenamentoArquivos,
  logger: LoggerWorker,
): Agendamento {
  return {
    nome: 'lgpd.descarte_guarda',
    intervaloMs: DIA_MS,
    async executar(ctx, agora) {
      const limite = async (categoria: CategoriaGuarda) =>
        new Date(agora.getTime() - (await prazoGuardaDias(parametros, ctx, categoria)) * DIA_MS);
      await repo.descartarRascunhosAntesDe(ctx, await limite(CategoriaGuarda.RASCUNHOS));
      for (const chave of await repo.descartarAnexosExcluidosAntesDe(ctx, await limite(CategoriaGuarda.ANEXOS_EXCLUIDOS))) {
        // Registro já removido; falha ao apagar o binário não deve desfazer o descarte.
        await armazenamento.remover(chave).catch((erro: unknown) => logger.error({ err: erro, chave }, 'falha ao remover arquivo descartado'));
      }
    },
  };
}
