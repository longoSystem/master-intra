import { construirAplicacao } from './aplicacao.js';
import { carregarAmbiente } from './config/ambiente.js';

/**
 * Ponto de entrada: carrega o ambiente, sobe a API (GET /api/v1/saude disponível
 * via módulo `comum`) e encerra de forma graciosa em SIGINT/SIGTERM.
 */
async function iniciar(): Promise<void> {
  const ambiente = carregarAmbiente();
  const app = await construirAplicacao({ ambiente });

  let encerrando = false;
  const encerrar = async (sinal: NodeJS.Signals): Promise<void> => {
    if (encerrando) return;
    encerrando = true;
    app.log.info({ sinal }, 'Encerrando servidor');
    try {
      await app.close();
      process.exit(0);
    } catch (erro) {
      app.log.error({ err: erro }, 'Falha ao encerrar servidor');
      process.exit(1);
    }
  };
  process.on('SIGINT', (s) => void encerrar(s));
  process.on('SIGTERM', (s) => void encerrar(s));

  await app.listen({ port: ambiente.PORT, host: '0.0.0.0' });
}

iniciar().catch((erro: unknown) => {
  const mensagem = erro instanceof Error ? erro.message : 'Erro desconhecido';
  process.stderr.write(`Falha ao iniciar a API: ${mensagem}\n`);
  process.exit(1);
});
