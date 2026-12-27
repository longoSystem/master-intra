import { CanalNotificacao, CategoriaGuarda, type Id, type ModuloCodigo } from '@master-intra/contratos';
import type { Agendamento, ManipuladorTarefa } from '../../compartilhado/fila/worker.js';
import { prazoGuardaDias, type RepositorioParametros } from '../../compartilhado/parametros/index.js';
import type { ContextoTransacao, FilaTarefas, Notificador, ServicoEmail } from '../../compartilhado/ports/index.js';
import { MAX_TENTATIVAS_EMAIL, TAREFA_EMAIL_NOTIFICACAO } from './notificador.js';
import type { RepositorioNotificacoes } from './ports.js';

const DIA_MS = 24 * 60 * 60 * 1000;

export function escaparHtml(texto: string): string {
  return texto.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c] ?? c);
}

/** Envio do e-mail enfileirado; exceção → nova tentativa com backoff (até 5). */
export function manipuladorEmailNotificacao(repo: RepositorioNotificacoes, email: ServicoEmail, urlPublica: string): ManipuladorTarefa {
  return async (ctx, carga) => {
    const usuarioId = carga['usuario_id'];
    const assunto = carga['assunto'];
    const texto = carga['texto'];
    const link = carga['link'];
    if (typeof usuarioId !== 'number' || typeof assunto !== 'string') return;
    const [contato] = await repo.contatosEmail(ctx, [usuarioId]);
    if (!contato) return; // usuário inativo/anonimizado: descarta
    const corpo = typeof texto === 'string' ? texto : '';
    const url = typeof link === 'string' && link.startsWith('/') ? `${urlPublica.replace(/\/$/, '')}${link}` : null;
    await email.enviar({
      para: [contato.email],
      assunto,
      texto: [corpo, url ?? ''].filter(Boolean).join('\n\n'),
      html: `<p>${escaparHtml(corpo)}</p>${url ? `<p><a href="${escaparHtml(url)}">Abrir no MasterIntra</a></p>` : ''}`,
    });
  };
}

/** Expurgo diário de notificações além do prazo de guarda (padrão 12 meses). */
export function agendamentoExpurgoNotificacoes(repo: RepositorioNotificacoes, parametros: RepositorioParametros): Agendamento {
  return {
    nome: 'notificacoes.expurgo',
    intervaloMs: DIA_MS,
    async executar(ctx, agora) {
      const dias = await prazoGuardaDias(parametros, ctx, CategoriaGuarda.NOTIFICACOES);
      const antesDe = new Date(agora.getTime() - dias * DIA_MS);
      for (const usuarioId of await repo.usuariosDaEmpresa(ctx)) await repo.expurgarComoUsuario(ctx, usuarioId, antesDe);
    },
  };
}

/** Resumo diário (RF-NOT-08): um e-mail com o total de não lidas das últimas 24 h. */
export function agendamentoResumoDiario(repo: RepositorioNotificacoes, fila: FilaTarefas): Agendamento {
  return {
    nome: 'notificacoes.resumo_diario',
    intervaloMs: DIA_MS,
    async executar(ctx, agora) {
      const prefs = await repo.listarPreferencias(ctx, []);
      const usuarios = [...new Set(prefs.filter((p) => p.canal === CanalNotificacao.RESUMO_DIARIO && p.ativo).map((p) => p.usuarioId))];
      const desde = new Date(agora.getTime() - DIA_MS);
      for (const usuarioId of usuarios) {
        const total = await repo.contarNaoLidasDesde(ctx, usuarioId, desde);
        if (total === 0) continue;
        await fila.enfileirar(ctx, {
          tipo: TAREFA_EMAIL_NOTIFICACAO,
          maxTentativas: MAX_TENTATIVAS_EMAIL,
          carga: {
            usuario_id: usuarioId,
            assunto: 'Seu resumo diário de notificações',
            texto: `Você tem ${total} notificação(ões) não lida(s) nas últimas 24 horas.`,
            link: '/notificacoes',
          },
        });
      }
    },
  };
}

/** Item com prazo próximo, já com destinatários filtrados por visibilidade pela fonte. */
export interface LembretePrazo {
  modulo: ModuloCodigo;
  tipo: string;
  titulo: string;
  texto?: string;
  link: string | null;
  destinatarios: readonly Id[];
  /** Agrupa lembretes repetidos do mesmo item (não duplica enquanto não lido). */
  chave: string;
  /** Aviso obrigatório: ignora a preferência de silenciar (RF-NOT-07). */
  obrigatorio?: boolean;
}

export interface OpcoesLembretePrazo {
  nome: string;
  intervaloMs: number;
  /** Antecedência do lembrete em relação ao prazo. */
  antecedenciaMs: number;
  buscarPendentes(ctx: ContextoTransacao, agora: Date, limite: Date): Promise<LembretePrazo[]>;
}

/** Agendador reutilizável de lembretes de prazo (RF-NOT-07): qualquer módulo fornece a fonte. */
export function criarAgendamentoLembretePrazo(notificador: Notificador, opcoes: OpcoesLembretePrazo): Agendamento {
  return {
    nome: opcoes.nome,
    intervaloMs: opcoes.intervaloMs,
    async executar(ctx, agora) {
      const pendentes = await opcoes.buscarPendentes(ctx, agora, new Date(agora.getTime() + opcoes.antecedenciaMs));
      for (const p of pendentes) {
        await notificador.notificar(ctx, {
          modulo: p.modulo,
          tipo: p.tipo,
          titulo: p.titulo,
          texto: p.texto ?? null,
          link: p.link,
          autorId: null,
          destinatarios: p.destinatarios,
          chaveAgrupamento: `lembrete:${p.chave}`,
          ...(p.obrigatorio ? { obrigatorio: true } : {}),
        });
      }
    },
  };
}
