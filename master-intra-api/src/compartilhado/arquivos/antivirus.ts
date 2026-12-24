import { Socket } from 'node:net';
import type { Antivirus, ResultadoAntivirus } from '../ports/index.js';

/** Driver `none`: não há motor — o arquivo fica NAO_VERIFICADO (nunca "LIMPO" sem varredura). */
export class AntivirusNulo implements Antivirus {
  async verificar(): Promise<ResultadoAntivirus> {
    return { status: 'NAO_VERIFICADO' };
  }
}

/** Driver `clamav` (opcional): protocolo INSTREAM do clamd. Falha de rede → PENDENTE (reprocessa via fila). */
export class AntivirusClamav implements Antivirus {
  constructor(
    private readonly host: string,
    private readonly porta: number,
    private readonly tempoLimiteMs = 15_000,
  ) {}

  verificar(conteudo: Buffer): Promise<ResultadoAntivirus> {
    return new Promise((resolver) => {
      const socket = new Socket();
      const partes: Buffer[] = [];
      const concluir = (resultado: ResultadoAntivirus): void => {
        socket.destroy();
        resolver(resultado);
      };
      socket.setTimeout(this.tempoLimiteMs, () => concluir({ status: 'PENDENTE' }));
      socket.on('error', () => concluir({ status: 'PENDENTE' }));
      socket.on('data', (d) => partes.push(d));
      socket.on('end', () => {
        const resposta = Buffer.concat(partes).toString('utf8').replace(/\0/g, '').trim();
        if (/OK$/.test(resposta)) return concluir({ status: 'LIMPO' });
        const ameaca = /: (.+) FOUND$/.exec(resposta)?.[1];
        concluir(ameaca ? { status: 'INFECTADO', ameaca } : { status: 'PENDENTE' });
      });
      socket.connect(this.porta, this.host, () => {
        socket.write('zINSTREAM\0');
        const bloco = 64 * 1024;
        for (let i = 0; i < conteudo.length; i += bloco) {
          const parte = conteudo.subarray(i, i + bloco);
          const tamanho = Buffer.alloc(4);
          tamanho.writeUInt32BE(parte.length, 0);
          socket.write(tamanho);
          socket.write(parte);
        }
        socket.write(Buffer.alloc(4));
      });
    });
  }
}
