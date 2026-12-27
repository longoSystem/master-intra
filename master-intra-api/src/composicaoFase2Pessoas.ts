import type { ProcessadorImagem } from './compartilhado/arquivos/processadorImagem.js';
import type { WorkerFila } from './compartilhado/fila/worker.js';
import type { VerificadorModulo } from './compartilhado/http/guardas.js';
import type { DiretorioPessoas } from './compartilhado/pessoas/diretorio.js';
import type {
  ArmazenamentoArquivos,
  CifraCampos,
  FilaTarefas,
  Notificador,
  PublicadorEventosIntegracao,
  RegistradorAuditoria,
  Relogio,
  ServicoEmail,
  UnidadeTrabalho,
} from './compartilhado/ports/index.js';
import type { PublicadorLinhaDoTempo } from './modulos/aniversariantes/ports.js';
import { AnexadorFotoPerfil } from './modulos/campanhas/anexadorFoto.js';
import type { AnexadorFoto, RepositorioCampanhas } from './modulos/campanhas/ports.js';
import { ServicoCampanhas } from './modulos/campanhas/servico.js';
import type { RepositorioConteudos } from './modulos/comum/conteudos.js';
import type { RepositorioComum } from './modulos/comum/ports.js';
import type { RepositorioDocumentos } from './modulos/documentos/ports.js';
import { ANTECEDENCIA_COBRANCA_MS, provedorPendenciasDocumentos, ServicoDocumentos } from './modulos/documentos/servico.js';
import type { RepositorioIndicadores } from './modulos/indicadores/ports.js';
import { ServicoIndicadores } from './modulos/indicadores/servico.js';
import { agendamentosIndicadores } from './modulos/indicadores/tarefas.js';
import type { ProvedorPendencias } from './modulos/inicio/paginaInicial.js';
import { LimitadorPorMinuto } from './modulos/integracoes/limitador.js';
import type { RepositorioAvatar, RepositorioChamadas, RepositorioCredenciais, RepositorioWebhooks, TransporteWebhook } from './modulos/integracoes/ports.js';
import { ServicoCredenciais } from './modulos/integracoes/servicoCredenciais.js';
import { ServicoRecursosIntegracao, TAREFA_PROCESSAR_IMPORTACAO } from './modulos/integracoes/servicoRecursos.js';
import { PublicadorRequisicaoWebhook, PublicadorWebhooks, ServicoWebhooks, TAREFA_ENTREGAR_WEBHOOK } from './modulos/integracoes/servicoWebhooks.js';
import { criarAgendamentoLembretePrazo } from './modulos/notificacoes/tarefas.js';
import type { PublicadorEventosRequisicao } from './modulos/requisicoes/ports.js';
import type { ServicoEstrutura } from './modulos/estrutura/servico.js';
import type { ServicoUsuarios } from './modulos/usuarios/servico.js';

const MINUTO_MS = 60_000;
const HORA_MS = 60 * MINUTO_MS;

export interface PortsFase2Pessoas {
  uow: UnidadeTrabalho;
  auditoria: RegistradorAuditoria;
  relogio: Relogio;
  verificador: VerificadorModulo;
  notificador: Notificador;
  armazenamento: ArmazenamentoArquivos;
  cifra: CifraCampos;
  fila: FilaTarefas;
  imagens: ProcessadorImagem;
  pessoas: DiretorioPessoas;
  linhaDoTempo: Pick<PublicadorLinhaDoTempo, 'publicarAutomatica'>;
  usuarios: ServicoUsuarios;
  estrutura: ServicoEstrutura;
  transporteWebhook: TransporteWebhook;
  email?: ServicoEmail;
  pepper: string;
  anexadorFoto?: AnexadorFoto;
  repos: {
    comum: RepositorioComum;
    conteudos: RepositorioConteudos;
    documentos: RepositorioDocumentos;
    campanhas: RepositorioCampanhas;
    indicadores: RepositorioIndicadores;
    credenciais: RepositorioCredenciais;
    chamadas: RepositorioChamadas & Pick<RepositorioCredenciais, 'credencial'>;
    avatares: RepositorioAvatar;
    webhooks: RepositorioWebhooks;
  };
}

export interface ServicosFase2Pessoas {
  documentos: ServicoDocumentos;
  campanhas: ServicoCampanhas;
  indicadores: ServicoIndicadores;
  integracoes: {
    credenciais: ServicoCredenciais;
    recursos: ServicoRecursosIntegracao;
    webhooks: ServicoWebhooks;
    eventos: PublicadorEventosIntegracao;
    eventosRequisicao: PublicadorEventosRequisicao;
  };
  provedores: ProvedorPendencias[];
}

export function comporServicosFase2Pessoas(p: PortsFase2Pessoas): ServicosFase2Pessoas {
  const { repos } = p;
  const eventos = new PublicadorWebhooks({ repo: repos.webhooks, fila: p.fila, relogio: p.relogio });
  const eventosRequisicao = new PublicadorRequisicaoWebhook(eventos);

  const documentos = new ServicoDocumentos({
    uow: p.uow,
    repo: repos.documentos,
    pessoas: p.pessoas,
    anexos: repos.comum,
    conteudos: repos.conteudos,
    armazenamento: p.armazenamento,
    notificador: p.notificador,
    eventos,
    auditoria: p.auditoria,
    relogio: p.relogio,
  });

  const campanhas = new ServicoCampanhas({
    uow: p.uow,
    repo: repos.campanhas,
    pessoas: p.pessoas,
    linhaDoTempo: p.linhaDoTempo,
    fotos: p.anexadorFoto ?? new AnexadorFotoPerfil({ anexos: repos.comum, armazenamento: p.armazenamento }),
    auditoria: p.auditoria,
    relogio: p.relogio,
  });

  const indicadores = new ServicoIndicadores({
    uow: p.uow,
    repo: repos.indicadores,
    pessoas: p.pessoas,
    auditoria: p.auditoria,
    relogio: p.relogio,
    ...(p.email ? { email: p.email } : {}),
  });

  const credenciais = new ServicoCredenciais({
    uow: p.uow,
    repo: repos.credenciais,
    auditoria: p.auditoria,
    relogio: p.relogio,
    limitador: new LimitadorPorMinuto(),
    pepper: p.pepper,
  });

  const recursos = new ServicoRecursosIntegracao({
    uow: p.uow,
    repo: repos.chamadas,
    avatares: repos.avatares,
    usuarios: p.usuarios,
    armazenamento: p.armazenamento,
    imagens: p.imagens,
    fila: p.fila,
    eventos,
    auditoria: p.auditoria,
    relogio: p.relogio,
  });

  const webhooks = new ServicoWebhooks({
    uow: p.uow,
    repo: repos.webhooks,
    fila: p.fila,
    transporte: p.transporteWebhook,
    cifra: p.cifra,
    auditoria: p.auditoria,
    relogio: p.relogio,
  });

  return {
    documentos,
    campanhas,
    indicadores,
    integracoes: { credenciais, recursos, webhooks, eventos, eventosRequisicao },
    provedores: [provedorPendenciasDocumentos(documentos)],
  };
}

/** Tarefas e agendamentos de Documentos, Campanhas, Indicadores e Integrações. */
export function registrarTarefasFase2Pessoas(worker: WorkerFila, s: ServicosFase2Pessoas, p: Pick<PortsFase2Pessoas, 'notificador'>): WorkerFila {
  worker
    .registrar(TAREFA_PROCESSAR_IMPORTACAO, (ctx, carga) => s.integracoes.recursos.processarImportacao(ctx, carga))
    .registrar(TAREFA_ENTREGAR_WEBHOOK, (ctx, carga) => s.integracoes.webhooks.entregar(ctx, carga))
    .agendar(
      criarAgendamentoLembretePrazo(p.notificador, {
        nome: 'documentos.cobranca',
        intervaloMs: HORA_MS,
        antecedenciaMs: ANTECEDENCIA_COBRANCA_MS,
        buscarPendentes: (ctx, agora, limite) => s.documentos.lembretes(ctx, agora, limite),
      }),
    )
    .agendar({
      nome: 'campanhas.rotina',
      intervaloMs: 15 * MINUTO_MS,
      executar: (ctx, agora) => s.campanhas.rotina(ctx, agora),
    });
  for (const a of agendamentosIndicadores(s.indicadores)) worker.agendar(a);
  return worker;
}
