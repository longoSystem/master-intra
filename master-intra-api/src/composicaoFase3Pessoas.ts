import type { AcaoPermissao, Id, ModuloCodigo } from '@master-intra/contratos';
import type { UsuarioAutenticado } from './compartilhado/autorizacao/tipos.js';
import type { LoggerWorker, WorkerFila } from './compartilhado/fila/worker.js';
import type { VerificadorModulo } from './compartilhado/http/guardas.js';
import type {
  CifraCampos,
  Notificador,
  RegistradorAuditoria,
  Relogio,
  ServicoEmail,
  UnidadeTrabalho,
} from './compartilhado/ports/index.js';
import type { HasherSenha } from './modulos/auth/ports.js';
import { ParserHoleriteCsv, ParserHoleriteXml } from './modulos/holerites/parsers.js';
import { GeradorPdfHoleritePdfKit } from './modulos/holerites/pdfHolerite.js';
import type { ConfirmadorIdentidade, RepositorioHolerites } from './modulos/holerites/ports.js';
import { provedorPendenciasHolerite, ServicoHolerites } from './modulos/holerites/servico.js';
import type { ProvedorPendencias } from './modulos/inicio/paginaInicial.js';
import type { FonteCurriculoPerfil, RepositorioRecrutamento } from './modulos/recrutamento/ports.js';
import {
  agendamentoDescarteCurriculos,
  provedorPendenciasRecrutamento,
  ServicoRecrutamento,
} from './modulos/recrutamento/servico.js';

export interface FonteSessaoCredencial {
  buscarSessao(
    ctx: Parameters<UnidadeTrabalho['executar']>[1] extends (ctx: infer C) => unknown ? C : never,
    sessaoId: Id,
  ): Promise<{ usuarioId: Id; criadoEm: Date; revogadaEm: Date | null } | null>;
  buscarCredencial(
    ctx: Parameters<UnidadeTrabalho['executar']>[1] extends (ctx: infer C) => unknown ? C : never,
    usuarioId: Id,
  ): Promise<{ senhaHash: string | null } | null>;
}

export function criarConfirmadorIdentidade(
  uow: UnidadeTrabalho,
  fonte: FonteSessaoCredencial,
  hasher: HasherSenha,
): ConfirmadorIdentidade {
  return {
    async idadeSessaoMinutos(empresaId, usuarioId, sessaoId, agora) {
      return uow.executar(
        empresaId,
        async (ctx) => {
          const s = await fonte.buscarSessao(ctx, sessaoId);
          if (!s || s.usuarioId !== usuarioId || s.revogadaEm) return null;
          return (agora.getTime() - s.criadoEm.getTime()) / 60_000;
        },
        { usuarioId, escopoAmpliado: ['sessoes'] },
      );
    },
    async verificarSenha(empresaId, usuarioId, senha) {
      return uow.executar(
        empresaId,
        async (ctx) => {
          const c = await fonte.buscarCredencial(ctx, usuarioId);
          if (!c?.senhaHash) return false;
          return hasher.verificar(c.senhaHash, senha);
        },
        { usuarioId, escopoAmpliado: ['credenciais_usuario'] },
      );
    },
  };
}

export interface PortsFase3Pessoas {
  uow: UnidadeTrabalho;
  auditoria: RegistradorAuditoria;
  relogio: Relogio;
  cifra: CifraCampos;
  verificador: VerificadorModulo & {
    pode(
      sujeito: UsuarioAutenticado,
      modulo: ModuloCodigo,
      acao: AcaoPermissao,
      recurso?: { nome?: string; donoId?: Id },
    ): Promise<boolean>;
  };
  notificador: Notificador;
  email: ServicoEmail;
  identidade: ConfirmadorIdentidade;
  segredoReautenticacao: string;
  minutosReautenticacao?: number | undefined;
  repos: {
    holerites: RepositorioHolerites;
    recrutamento: RepositorioRecrutamento;
    fonteCurriculo: FonteCurriculoPerfil;
  };
}

export interface ServicosFase3Pessoas {
  holerites: ServicoHolerites;
  recrutamento: ServicoRecrutamento;
  provedores: readonly ProvedorPendencias[];
}

export function comporServicosFase3Pessoas(p: PortsFase3Pessoas): ServicosFase3Pessoas {
  const base = { uow: p.uow, auditoria: p.auditoria, relogio: p.relogio };
  const holerites = new ServicoHolerites({
    ...base,
    repo: p.repos.holerites,
    parsers: [new ParserHoleriteCsv(), new ParserHoleriteXml()],
    cifra: p.cifra,
    pdf: new GeradorPdfHoleritePdfKit(),
    identidade: p.identidade,
    verificador: p.verificador,
    notificador: p.notificador,
    segredoReautenticacao: p.segredoReautenticacao,
    minutosReautenticacao: p.minutosReautenticacao,
  });
  const recrutamento = new ServicoRecrutamento({
    ...base,
    repo: p.repos.recrutamento,
    fonteCurriculo: p.repos.fonteCurriculo,
    verificador: p.verificador,
    notificador: p.notificador,
    email: p.email,
  });
  return {
    holerites,
    recrutamento,
    provedores: [provedorPendenciasHolerite(holerites), provedorPendenciasRecrutamento(recrutamento)],
  };
}

export function registrarTarefasFase3Pessoas(
  worker: WorkerFila,
  servicos: ServicosFase3Pessoas,
  logger: LoggerWorker,
): void {
  worker.agendar(agendamentoDescarteCurriculos(servicos.recrutamento, logger));
}
