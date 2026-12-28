import { randomBytes } from 'node:crypto';
import { PerfilAcessoCodigo, type Id } from '@master-intra/contratos';
import type { FastifyInstance, LightMyRequestResponse } from 'fastify';
import { construirAplicacao } from '../aplicacao.js';
import { validarAmbiente } from '../config/ambiente.js';
import { manipuladoresAgenda } from '../modulos/agenda/tarefas.js';
import { manipuladorFotos, manipuladorRemoverArquivo } from '../modulos/comum/fotos.js';
import { TAREFA_PROCESSAR_IMPORTACAO } from '../modulos/integracoes/servicoRecursos.js';
import { TAREFA_ENTREGAR_WEBHOOK } from '../modulos/integracoes/servicoWebhooks.js';
import { TAREFA_ENVIAR_NEWSLETTER } from '../modulos/canais/servico.js';
import { SENHA_VALIDA, criarAmbienteTeste, type AmbienteTeste } from './memoria.js';

export const PUBLICO = { visibilidade: 'PUBLICO', criterios: [] };
export const DEP_A = 901;
export const DEP_B = 902;

type Metodo = 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
/** Requisição autenticada; o caminho é relativo a `/api/v1`. */
export type Cliente = (metodo: Metodo, caminho: string, payload?: Record<string, unknown>) => Promise<LightMyRequestResponse>;

export interface CenarioRotas {
  app: FastifyInstance;
  amb: AmbienteTeste;
  empresa: Id;
  ids: { com: Id; gestor: Id; ana: Id; bia: Id; caio: Id };
  /** Parte do e-mail antes de `@alfa.test`: chave de `ids` ou usuário criado pelo teste. */
  entrar(usuario: string): Promise<Cliente>;
  /** Executa as tarefas enfileiradas, como o worker faria. */
  processarFila(): Promise<void>;
}

/** Empresa com Comunicação, um gestor e três colaboradores (Caio em outro departamento). */
export async function criarCenarioRotas(): Promise<CenarioRotas> {
  const ambiente = validarAmbiente({
    NODE_ENV: 'test',
    DATABASE_URL: 'postgresql://teste:teste@localhost:5432/master-intra-saas?schema=public',
    JWT_ACCESS_SECRET: randomBytes(32).toString('hex'),
    JWT_REFRESH_SECRET: randomBytes(32).toString('hex'),
    FIELD_ENCRYPTION_KEY: randomBytes(32).toString('hex'),
    HASH_PEPPER: randomBytes(32).toString('hex'),
    CORS_ALLOWED_ORIGINS: 'http://localhost:5173',
    WORKER_ENABLED: 'false',
  });
  const amb = criarAmbienteTeste();
  const empresa = amb.banco.criarEmpresa('alfa');
  const { COLABORADOR, COMUNICACAO, GESTOR } = PerfilAcessoCodigo;
  const criar = (login: string, nome: string, departamento_id: Id, extra: PerfilAcessoCodigo[] = []) =>
    amb.banco.criarUsuario(empresa, `${login}@alfa.test`, [COLABORADOR, ...extra], { nome, departamento_id });
  const ids = {
    com: criar('com', 'Carla Comunicação', DEP_A, [COMUNICACAO]),
    gestor: criar('gestor', 'Gabriel Gestor', DEP_A, [GESTOR]),
    ana: criar('ana', 'Ana Lima', DEP_A),
    bia: criar('bia', 'Bia Souza', DEP_A),
    caio: criar('caio', 'Caio Rocha', DEP_B),
  };
  const app = await construirAplicacao({ ambiente, silenciarLogs: true, servicos: amb.servicos });
  await app.ready();
  const s = amb.servicos.fase2Conteudo;
  const manipuladores = new Map([
    manipuladorFotos(s.fotosEvento),
    manipuladorFotos(s.fotosAlbum),
    manipuladorRemoverArquivo(amb.w04.armazenamento),
    ...manipuladoresAgenda(s.agenda, s.reservas),
    [TAREFA_PROCESSAR_IMPORTACAO, (ctx, carga) => amb.servicos.fase2Pessoas.integracoes.recursos.processarImportacao(ctx, carga)],
    [TAREFA_ENTREGAR_WEBHOOK, (ctx, carga) => amb.servicos.fase2Pessoas.integracoes.webhooks.entregar(ctx, carga)],
    [TAREFA_ENVIAR_NEWSLETTER, (ctx, carga) => amb.servicos.fase3Comunicacao.canais.processarEnvioNewsletter(ctx, carga)],
  ]);

  return {
    app,
    amb,
    empresa,
    ids,
    async entrar(usuario) {
      const r = await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { empresa: 'alfa', email: `${usuario}@alfa.test`, senha: SENHA_VALIDA } });
      if (r.statusCode !== 200) throw new Error(`login falhou: ${r.body}`);
      const headers = { authorization: `Bearer ${r.json<{ access_token: string }>().access_token}` };
      return (method, caminho, payload) => app.inject({ method, url: `/api/v1${caminho}`, headers, ...(payload ? { payload } : {}) });
    },
    async processarFila() {
      for (let t = amb.w04.fila.tarefas.shift(); t; t = amb.w04.fila.tarefas.shift()) {
        const manipulador = manipuladores.get(t.tipo);
        if (manipulador) await amb.uow.executar(t.empresaId, (ctx) => manipulador(ctx, t.carga));
      }
    },
  };
}
