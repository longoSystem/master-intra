/**
 * Fakes em memória para testes (sem banco). Cada registro carrega `empresaId` e todo
 * repositório filtra por `ctx.empresaId`, simulando o isolamento RLS por tenant.
 */
import { randomBytes } from 'node:crypto';
import {
  AcaoPermissao,
  EscopoPermissao,
  ModuloCodigo,
  PerfilAcessoCodigo,
  SituacaoUsuario,
  TipoUnidade,
  type Id,
  type ModuloCodigo as TipoModulo,
  type MovimentacaoDto,
  type UnidadeDto,
} from '@master-intra/contratos';
import type { PerfilAtribuido, PermissaoEfetiva } from '../compartilhado/autorizacao/tipos.js';
import { ServicoEmailDescartavel } from '../compartilhado/email/servicosEmail.js';
import { criarGuardas } from '../compartilhado/http/guardas.js';
import type {
  CifraCampos,
  ContextoTransacao,
  EntradaAuditoria,
  OpcoesContextoTransacao,
  RegistradorAuditoria,
  Relogio,
  UnidadeTrabalho,
  ValorJson,
} from '../compartilhado/ports/index.js';
import { dataIso } from '../compartilhado/utilitarios/listagem.js';
import type { ServicosAplicacao } from '../composicao.js';
import { comporServicosComunicacao } from '../composicaoComunicacao.js';
import { ProcessadorImagemSharp } from '../compartilhado/arquivos/processadorImagem.js';
import { comporServicosFase2Conhecimento } from '../composicaoFase2Conhecimento.js';
import { comporServicosFase2Requisicoes } from '../composicaoFase2Requisicoes.js';
import { comporServicosFase2Conteudo } from '../composicaoFase2Conteudo.js';
import { comporServicosFase3Comunicacao } from '../composicaoFase3Comunicacao.js';
import {
  DadosFase3Comunicacao,
  RepositorioCanaisMemoria,
  RepositorioChatMemoria,
  RepositorioEngajamentoMemoria,
} from './memoriaFase3Comunicacao.js';
import { comporServicosFase3Pessoas, criarConfirmadorIdentidade } from '../composicaoFase3Pessoas.js';
import {
  DadosFase3Pessoas,
  FonteCurriculoPerfilMemoria,
  RepositorioHoleritesMemoria,
  RepositorioRecrutamentoMemoria,
} from './memoriaFase3Pessoas.js';
import {
  DadosFase2,
  RepositorioCompromissosMemoria,
  RepositorioEventosMemoria,
  RepositorioFotosMemoria,
  RepositorioGaleriasMemoria,
  RepositorioIdeiasMemoria,
  RepositorioRemocaoMemoria,
  RepositorioSorteiosMemoria,
} from './memoriaFase2.js';
import { DadosConhecimento, RepositorioCapacitacaoMemoria, RepositorioConhecimentoMemoria } from './memoriaConhecimento.js';
import { DadosRequisicoes, PublicadorEventosMemoria, RepositorioFluxosMemoria, RepositorioRequisicoesMemoria } from './memoriaRequisicoes.js';
import { comporServicosFase3Operacional } from '../composicaoFase3Operacional.js';
import { CaptchaNuloDev } from '../modulos/extranet/captcha.js';
import {
  DadosWave04Fase3,
  FonteFlagModuloMemoria,
  FonteNoticiasExternasMemoria,
  FonteRegrasBibliotecaMemoria,
  FonteVagasPublicasMemoria,
  RepositorioAuditoriaInternaMemoria,
  RepositorioBibliotecaMemoria,
  RepositorioExtranetMemoria,
  RepositorioHelpDeskMemoria,
} from './memoriaWave04Fase3.js';
import { ContadorConvitesAgenda } from '../modulos/agenda/integracoes.js';
import { comporServicosWave06 } from '../composicaoWave06.js';
import { comporServicosWave07 } from '../composicaoWave07.js';
import {
  DadosWave07,
  RepositorioAgendaMemoria,
  RepositorioDiretorioMemoria,
  RepositorioEnquetesMemoria,
  RepositorioSoftwaresMemoria,
  VerificadorLinksMemoria,
} from './memoriaWave07.js';
import { comporServicosComuns } from '../composicaoServicosComuns.js';
import { AntivirusNulo } from '../compartilhado/arquivos/antivirus.js';
import type { Antivirus } from '../compartilhado/ports/index.js';
import type { AtribuicaoRegistro, AutorizacaoUsuario, RepositorioAcessos } from '../modulos/acessos/ports.js';
import { ServicoPerfis } from '../modulos/acessos/servicoPerfis.js';
import { VerificadorPermissao, type RelacoesUsuarios } from '../modulos/acessos/verificadorPermissao.js';
import type {
  AtualizacaoCredencial,
  CredencialAuth,
  HasherSenha,
  NovaSessao,
  RepositorioAuth,
  ResolvedorEmpresa,
  ServicoTotp,
  SessaoAuth,
  TermoVigente,
  UsuarioAuth,
} from '../modulos/auth/ports.js';
import { ServicoAuth, type ConfiguracaoAuth } from '../modulos/auth/servicoAuth.js';
import type { RepositorioEstrutura } from '../modulos/estrutura/ports.js';
import { ServicoEstrutura } from '../modulos/estrutura/servico.js';
import type {
  AprovacaoPendente,
  DadosUsuario,
  FiltroUsuarios,
  PosicaoUsuario,
  RepositorioUsuarios,
  UsuarioRegistro,
} from '../modulos/usuarios/ports.js';
import { ServicoUsuarios } from '../modulos/usuarios/servico.js';
import type { ServicoSocial } from '../modulos/social/servico.js';
import { ServicoTransferenciaAtividades } from '../modulos/usuarios/transferirAtividades.js';
import {
  ArmazenamentoMemoria,
  DadosWave04,
  FilaMemoria,
  FonteContadoresInicioMemoria,
  FontePerfisMemoria,
  RepositorioAdminMemoria,
  RepositorioComumMemoria,
  RepositorioLgpdMemoria,
  RepositorioNotificacoesMemoria,
  RepositorioParametrosMemoria,
} from './memoriaWave04.js';
import { comporServicosFase2Operacional } from '../composicaoFase2Operacional.js';
import { comporServicosFase2Pessoas } from '../composicaoFase2Pessoas.js';
import { DadosOperacional, RepositorioArquivosMemoria, RepositorioReservasMemoria, RepositorioTarefasMemoria } from './memoriaOperacional.js';
import {
  AnexadorFotoMemoria,
  DadosPessoas,
  DiretorioPessoasMemoria,
  RepositorioAvatarMemoria,
  RepositorioCampanhasMemoria,
  RepositorioCredenciaisMemoria,
  RepositorioDocumentosMemoria,
  RepositorioIndicadoresMemoria,
  RepositorioWebhooksMemoria,
  TransporteWebhookMemoria,
} from './memoriaPessoas.js';
import {
  DadosWave05,
  RepositorioAvisosMemoria,
  RepositorioBannersMemoria,
  RepositorioComunicadosMemoria,
  RepositorioConteudosMemoria,
  RepositorioInstitucionalMemoria,
  RepositorioNoticiasMemoria,
} from './memoriaWave05.js';
import {
  DadosWave06,
  RepositorioAniversariantesMemoria,
  RepositorioFichaMedicaMemoria,
  RepositorioPerfilMemoria,
  RepositorioSocialMemoria,
} from './memoriaWave06.js';

// ------------------------------------------------------------------ infraestrutura

export class RelogioTeste implements Relogio {
  constructor(public atual = new Date('2026-12-23T12:00:00.000Z')) {}
  agora(): Date {
    return new Date(this.atual);
  }
  avancarMinutos(minutos: number): void {
    this.atual = new Date(this.atual.getTime() + minutos * 60_000);
  }
}

export interface ChamadaUow {
  empresaId: Id;
  opcoes: OpcoesContextoTransacao | undefined;
}

/** Executa a operação no "contexto RLS" informado; registra as chamadas para asserções. */
export class UnidadeTrabalhoMemoria implements UnidadeTrabalho {
  readonly chamadas: ChamadaUow[] = [];
  executar<T>(empresaId: Id, operacao: (ctx: ContextoTransacao) => Promise<T>, opcoes?: OpcoesContextoTransacao): Promise<T> {
    this.chamadas.push({ empresaId, opcoes });
    return operacao({ empresaId, usuarioId: opcoes?.usuarioId ?? null });
  }
}

export class AuditoriaMemoria implements RegistradorAuditoria {
  readonly registros: (EntradaAuditoria & { empresaId: Id })[] = [];
  registrar(ctx: ContextoTransacao, entrada: EntradaAuditoria): Promise<void> {
    this.registros.push({ empresaId: ctx.empresaId, ...entrada });
    return Promise.resolve();
  }
  acoes(): string[] {
    return this.registros.map((r) => r.acao);
  }
}

export const hasherTeste: HasherSenha = {
  gerar: (senha) => Promise.resolve(`hash:${senha}`),
  verificar: (hash, senha) => Promise.resolve(hash === `hash:${senha}`),
};

export const CODIGO_TOTP_VALIDO = '123456';
export const totpTeste: ServicoTotp = {
  gerarSegredo: () => 'SEGREDOTESTE',
  uri: (conta, emissor, segredo) => `otpauth://totp/${emissor}:${conta}?secret=${segredo}`,
  verificar: (codigo) => codigo === CODIGO_TOTP_VALIDO,
};

export const cifraTeste: CifraCampos = {
  cifrar: (texto) => `cifrado:${texto}`,
  decifrar: (texto) => texto.replace(/^cifrado:/, ''),
};

// ------------------------------------------------------------------ banco em memória

type DoTenant<T> = T & { empresaId: Id };

export interface UsuarioMemoria extends UsuarioRegistro {
  empresaId: Id;
  anonimizadoEm: Date | null;
}

interface SessaoMemoria extends SessaoAuth {
  empresaId: Id;
  refreshHash: string;
  motivo: string | null;
}

interface AtribuicaoMemoria extends AtribuicaoRegistro {
  empresaId: Id;
  permissoes: PermissaoEfetiva[];
}

export const SENHA_VALIDA = 'Horizonte-Azul-2026!';

export function permissao(modulo: TipoModulo, recurso: string, acao: AcaoPermissao, escopo: EscopoPermissao): PermissaoEfetiva {
  return { modulo, recurso, acao, escopo };
}

/** Permissões mínimas por perfil usadas nos testes (subconjunto da matriz 3.3). */
export const PERMISSOES_PERFIL: Record<string, PermissaoEfetiva[]> = {
  [PerfilAcessoCodigo.COLABORADOR]: [
    permissao(ModuloCodigo.EST, 'GERAL', AcaoPermissao.VISUALIZAR, EscopoPermissao.TODOS),
    permissao(ModuloCodigo.HOL, 'GERAL', AcaoPermissao.PROPRIOS, EscopoPermissao.PROPRIOS),
    permissao(ModuloCodigo.PER, 'FICHA_MEDICA', AcaoPermissao.PROPRIOS, EscopoPermissao.PROPRIOS),
    permissao(ModuloCodigo.AVI, 'GERAL', AcaoPermissao.VISUALIZAR, EscopoPermissao.TODOS),
    permissao(ModuloCodigo.NTC, 'GERAL', AcaoPermissao.VISUALIZAR, EscopoPermissao.TODOS),
    permissao(ModuloCodigo.NOT, 'GERAL', AcaoPermissao.PROPRIOS, EscopoPermissao.PROPRIOS),
    permissao(ModuloCodigo.INI, 'GERAL', AcaoPermissao.VISUALIZAR, EscopoPermissao.TODOS),
    permissao(ModuloCodigo.LGP, 'GERAL', AcaoPermissao.PROPRIOS, EscopoPermissao.PROPRIOS),
    permissao(ModuloCodigo.COM, 'GERAL', AcaoPermissao.VISUALIZAR, EscopoPermissao.TODOS),
    permissao(ModuloCodigo.INS, 'GERAL', AcaoPermissao.VISUALIZAR, EscopoPermissao.TODOS),
    permissao(ModuloCodigo.CAN, 'GERAL', AcaoPermissao.VISUALIZAR, EscopoPermissao.TODOS),
    // Wave 06 — perfil próprio, linha do tempo e aniversariantes.
    permissao(ModuloCodigo.PER, 'GERAL', AcaoPermissao.PROPRIOS, EscopoPermissao.PROPRIOS),
    permissao(ModuloCodigo.SOC, 'GERAL', AcaoPermissao.VISUALIZAR, EscopoPermissao.TODOS),
    permissao(ModuloCodigo.SOC, 'GERAL', AcaoPermissao.CRIAR, EscopoPermissao.TODOS),
    permissao(ModuloCodigo.ANI, 'GERAL', AcaoPermissao.VISUALIZAR, EscopoPermissao.TODOS),
    permissao(ModuloCodigo.ANI, 'GERAL', AcaoPermissao.CRIAR, EscopoPermissao.TODOS),
    // Wave 07 — matriz 3.3: colaborador visualiza/participa de enquetes, contatos e softwares.
    permissao(ModuloCodigo.ENQ, 'GERAL', AcaoPermissao.VISUALIZAR, EscopoPermissao.TODOS),
    permissao(ModuloCodigo.CTT, 'GERAL', AcaoPermissao.VISUALIZAR, EscopoPermissao.TODOS),
    permissao(ModuloCodigo.SOF, 'GERAL', AcaoPermissao.VISUALIZAR, EscopoPermissao.TODOS),
    // Fase 2 — matriz 3.3: eventos e galerias (visualiza), ideias (envia) e agenda própria.
    permissao(ModuloCodigo.EVE, 'GERAL', AcaoPermissao.VISUALIZAR, EscopoPermissao.TODOS),
    permissao(ModuloCodigo.GAL, 'GERAL', AcaoPermissao.VISUALIZAR, EscopoPermissao.TODOS),
    permissao(ModuloCodigo.IDE, 'GERAL', AcaoPermissao.VISUALIZAR, EscopoPermissao.TODOS),
    permissao(ModuloCodigo.IDE, 'GERAL', AcaoPermissao.CRIAR, EscopoPermissao.TODOS),
    permissao(ModuloCodigo.AGE, 'GERAL', AcaoPermissao.PROPRIOS, EscopoPermissao.PROPRIOS),
    permissao(ModuloCodigo.BAS, 'GERAL', AcaoPermissao.VISUALIZAR, EscopoPermissao.TODOS),
    permissao(ModuloCodigo.BAS, 'GERAL', AcaoPermissao.CRIAR, EscopoPermissao.TODOS),
    permissao(ModuloCodigo.CAP, 'GERAL', AcaoPermissao.VISUALIZAR, EscopoPermissao.TODOS),
    permissao(ModuloCodigo.REQ, 'GERAL', AcaoPermissao.CRIAR, EscopoPermissao.TODOS),
    permissao(ModuloCodigo.REQ, 'GERAL', AcaoPermissao.PROPRIOS, EscopoPermissao.PROPRIOS),
    // Reservas e tarefas próprias; arquivos conforme as permissões de cada pasta.
    ...[ModuloCodigo.RES, ModuloCodigo.TAR].flatMap((m) => [
      permissao(m, 'GERAL', AcaoPermissao.CRIAR, EscopoPermissao.TODOS),
      permissao(m, 'GERAL', AcaoPermissao.PROPRIOS, EscopoPermissao.PROPRIOS),
    ]),
    permissao(ModuloCodigo.ARQ, 'GERAL', AcaoPermissao.VISUALIZAR, EscopoPermissao.TODOS),
    permissao(ModuloCodigo.ARQ, 'GERAL', AcaoPermissao.CRIAR, EscopoPermissao.TODOS),
    permissao(ModuloCodigo.DOC, 'GERAL', AcaoPermissao.PROPRIOS, EscopoPermissao.PROPRIOS),
    // Fase 3 (Wave 02) — Chat e Engajamento para todos os colaboradores.
    permissao(ModuloCodigo.CHT, 'GERAL', AcaoPermissao.VISUALIZAR, EscopoPermissao.TODOS),
    permissao(ModuloCodigo.CHT, 'GERAL', AcaoPermissao.CRIAR, EscopoPermissao.TODOS),
    permissao(ModuloCodigo.ENG, 'GERAL', AcaoPermissao.VISUALIZAR, EscopoPermissao.TODOS),
    permissao(ModuloCodigo.ENG, 'GERAL', AcaoPermissao.CRIAR, EscopoPermissao.TODOS),
  ],
  [PerfilAcessoCodigo.GESTOR]: [
    permissao(ModuloCodigo.RES, 'GERAL', AcaoPermissao.APROVAR, EscopoPermissao.TODOS),
    permissao(ModuloCodigo.TAR, 'GERAL', AcaoPermissao.GERENCIAR, EscopoPermissao.AREA),
    permissao(ModuloCodigo.BAS, 'GERAL', AcaoPermissao.APROVAR, EscopoPermissao.TODOS),
    permissao(ModuloCodigo.CAP, 'GERAL', AcaoPermissao.VISUALIZAR, EscopoPermissao.EQUIPE),
    permissao(ModuloCodigo.ADM, 'USUARIOS', AcaoPermissao.VISUALIZAR, EscopoPermissao.EQUIPE),
    permissao(ModuloCodigo.EVE, 'GERAL', AcaoPermissao.CRIAR, EscopoPermissao.TODOS),
    permissao(ModuloCodigo.ENQ, 'GERAL', AcaoPermissao.CRIAR, EscopoPermissao.TODOS),
    permissao(ModuloCodigo.DOC, 'GERAL', AcaoPermissao.VISUALIZAR, EscopoPermissao.EQUIPE),
    permissao(ModuloCodigo.IND, 'GERAL', AcaoPermissao.VISUALIZAR, EscopoPermissao.EQUIPE),
    permissao(ModuloCodigo.REC, 'GERAL', AcaoPermissao.VISUALIZAR, EscopoPermissao.TODOS),
    permissao(ModuloCodigo.REC, 'GERAL', AcaoPermissao.CRIAR, EscopoPermissao.TODOS),
  ],
  [PerfilAcessoCodigo.ADMIN_GERAL]: [
    ...[ModuloCodigo.RES, ModuloCodigo.TAR, ModuloCodigo.ARQ, ModuloCodigo.DOC, ModuloCodigo.CPA, ModuloCodigo.IND, ModuloCodigo.API, ModuloCodigo.CHT, ModuloCodigo.CAN, ModuloCodigo.ENG].map((m) =>
      permissao(m, 'GERAL', AcaoPermissao.GERENCIAR, EscopoPermissao.TODOS),
    ),
    permissao(ModuloCodigo.REQ, 'GERAL', AcaoPermissao.GERENCIAR, EscopoPermissao.TODOS),
    permissao(ModuloCodigo.BAS, 'GERAL', AcaoPermissao.GERENCIAR, EscopoPermissao.TODOS),
    permissao(ModuloCodigo.CAP, 'GERAL', AcaoPermissao.GERENCIAR, EscopoPermissao.TODOS),
    permissao(ModuloCodigo.EST, 'GERAL', AcaoPermissao.GERENCIAR, EscopoPermissao.TODOS),
    permissao(ModuloCodigo.ADM, 'USUARIOS', AcaoPermissao.GERENCIAR, EscopoPermissao.TODOS),
    permissao(ModuloCodigo.ADM, 'PERFIS', AcaoPermissao.GERENCIAR, EscopoPermissao.TODOS),
    permissao(ModuloCodigo.ADM, 'GERAL', AcaoPermissao.GERENCIAR, EscopoPermissao.TODOS),
    permissao(ModuloCodigo.LGP, 'GERAL', AcaoPermissao.VISUALIZAR, EscopoPermissao.TODOS),
    permissao(ModuloCodigo.INI, 'GERAL', AcaoPermissao.GERENCIAR, EscopoPermissao.TODOS),
    permissao(ModuloCodigo.SOC, 'GERAL', AcaoPermissao.GERENCIAR, EscopoPermissao.TODOS),
    permissao(ModuloCodigo.ENQ, 'GERAL', AcaoPermissao.GERENCIAR, EscopoPermissao.TODOS),
    permissao(ModuloCodigo.CTT, 'GERAL', AcaoPermissao.GERENCIAR, EscopoPermissao.TODOS),
    permissao(ModuloCodigo.SOF, 'GERAL', AcaoPermissao.GERENCIAR, EscopoPermissao.TODOS),
    permissao(ModuloCodigo.EVE, 'GERAL', AcaoPermissao.GERENCIAR, EscopoPermissao.TODOS),
    permissao(ModuloCodigo.GAL, 'GERAL', AcaoPermissao.GERENCIAR, EscopoPermissao.TODOS),
    permissao(ModuloCodigo.IDE, 'GERAL', AcaoPermissao.GERENCIAR, EscopoPermissao.TODOS),
  ],
  [PerfilAcessoCodigo.DPO]: [permissao(ModuloCodigo.LGP, 'GERAL', AcaoPermissao.GERENCIAR, EscopoPermissao.TODOS)],
  // Wave 05 — matriz 3.3: GESTOR cria avisos/comunicados; COMUNICACAO gerencia a comunicação oficial.
  [PerfilAcessoCodigo.RH]: [
    permissao(ModuloCodigo.BAS, 'GERAL', AcaoPermissao.APROVAR, EscopoPermissao.TODOS),
    permissao(ModuloCodigo.CAP, 'GERAL', AcaoPermissao.GERENCIAR, EscopoPermissao.TODOS),
    permissao(ModuloCodigo.AVI, 'GERAL', AcaoPermissao.CRIAR, EscopoPermissao.TODOS),
    permissao(ModuloCodigo.COM, 'GERAL', AcaoPermissao.CRIAR, EscopoPermissao.TODOS),
    permissao(ModuloCodigo.PER, 'GERAL', AcaoPermissao.GERENCIAR, EscopoPermissao.TODOS),
    permissao(ModuloCodigo.ENQ, 'GERAL', AcaoPermissao.CRIAR, EscopoPermissao.TODOS),
    permissao(ModuloCodigo.HOL, 'GERAL', AcaoPermissao.GERENCIAR, EscopoPermissao.TODOS),
    permissao(ModuloCodigo.REC, 'GERAL', AcaoPermissao.GERENCIAR, EscopoPermissao.TODOS),
  ],
  [PerfilAcessoCodigo.COMUNICACAO]: [ModuloCodigo.AVI, ModuloCodigo.COM, ModuloCodigo.NTC, ModuloCodigo.INS, ModuloCodigo.CAN, ModuloCodigo.SOC, ModuloCodigo.ENQ, ModuloCodigo.EVE, ModuloCodigo.GAL, ModuloCodigo.IDE, ModuloCodigo.CPA].map((m) =>
    permissao(m, 'GERAL', AcaoPermissao.GERENCIAR, EscopoPermissao.TODOS),
  ),
};

export class BancoMemoria {
  private seq = 1000;
  readonly empresas: { id: Id; slug: string; ativa: boolean; limiteUnidades: number }[] = [];
  readonly usuarios: UsuarioMemoria[] = [];
  readonly credenciais: DoTenant<CredencialAuth>[] = [];
  readonly sessoes: SessaoMemoria[] = [];
  readonly tokens: DoTenant<{ id: Id; usuarioId: Id; hash: string; expiraEm: Date; usadoEm: Date | null }>[] = [];
  readonly termos: DoTenant<TermoVigente>[] = [];
  readonly aceites: DoTenant<{ usuarioId: Id; termoId: Id }>[] = [];
  readonly atribuicoes: AtribuicaoMemoria[] = [];
  readonly concessoesFicha: DoTenant<{ titularId: Id; autorizadoId: Id }>[] = [];
  readonly unidades: DoTenant<UnidadeDto>[] = [];
  readonly movimentacoes: DoTenant<MovimentacaoDto & { usuarioId: Id }>[] = [];
  readonly aprovacoes: DoTenant<{ id: string; tipo: string; carga: ValorJson; concluida: boolean }>[] = [];

  proximoId(): Id {
    return ++this.seq;
  }

  criarEmpresa(slug: string, limiteUnidades = 5): Id {
    const id = this.proximoId();
    this.empresas.push({ id, slug, ativa: true, limiteUnidades });
    return id;
  }

  /** Cria usuário com credencial (senha válida) e perfis. */
  criarUsuario(
    empresaId: Id,
    email: string,
    perfis: readonly string[] = [PerfilAcessoCodigo.COLABORADOR],
    extra: Partial<UsuarioMemoria> & { credencial?: Partial<CredencialAuth> | null } = {},
  ): Id {
    const id = this.proximoId();
    const { credencial, ...resto } = extra;
    this.usuarios.push({
      id,
      empresaId,
      nome: `Pessoa ${id}`,
      email,
      matricula: null,
      nascimento: null,
      admissao: null,
      situacao: SituacaoUsuario.ATIVO,
      superior_id: null,
      unidade_id: null,
      departamento_id: null,
      cargo_id: null,
      ramal: null,
      telefone: null,
      externo: false,
      desligado_em: null,
      criado_em: '2026-01-01T00:00:00.000Z',
      cpfCifrado: null,
      cpfHash: null,
      unidadesAcesso: [],
      anonimizadoEm: null,
      ...resto,
    });
    if (credencial !== null) {
      this.credenciais.push({
        empresaId,
        usuarioId: id,
        senhaHash: `hash:${SENHA_VALIDA}`,
        exigeTrocaSenha: false, senhaAlteradaEm: null,
        mfaSegredoCifrado: null,
        mfaAtivo: false,
        tentativasFalhas: 0,
        bloqueadoAte: null,
        ...credencial,
      });
    }
    for (const codigo of perfis) this.atribuir(empresaId, id, codigo);
    return id;
  }

  atribuir(empresaId: Id, usuarioId: Id, codigo: string, modulo: TipoModulo | null = null): void {
    this.atribuicoes.push({
      id: this.proximoId(),
      empresaId,
      usuarioId,
      perfilId: Object.keys(PERMISSOES_PERFIL).indexOf(codigo) + 1,
      codigo,
      nome: codigo,
      modulo,
      permissoes: PERMISSOES_PERFIL[codigo] ?? [],
    });
  }

  usuario(id: Id): UsuarioMemoria {
    const u = this.usuarios.find((x) => x.id === id);
    if (!u) throw new Error(`usuário ${id} inexistente`);
    return u;
  }

  credencial(usuarioId: Id): DoTenant<CredencialAuth> | undefined {
    return this.credenciais.find((c) => c.usuarioId === usuarioId);
  }

  autorizacao(empresaId: Id, usuarioId: Id): AutorizacaoUsuario {
    const vinculos = this.atribuicoes.filter((a) => a.empresaId === empresaId && a.usuarioId === usuarioId);
    const perfis: PerfilAtribuido[] = vinculos.map((a) => ({ perfilId: a.perfilId, codigo: a.codigo, nome: a.nome, modulo: a.modulo }));
    return { perfis, permissoes: vinculos.flatMap((a) => a.permissoes) };
  }
}

function usuarioAuth(u: UsuarioMemoria): UsuarioAuth {
  return {
    id: u.id,
    nome: u.nome,
    email: u.email,
    situacao: u.situacao,
    desligadoEm: u.desligado_em ? new Date(u.desligado_em) : null,
    anonimizadoEm: u.anonimizadoEm,
  };
}

function semEmpresa<T extends object>(registro: T & { empresaId: Id }): T {
  const { empresaId: _e, ...resto } = registro;
  return resto as unknown as T;
}

// ------------------------------------------------------------------ repositórios

export class ResolvedorMemoria implements ResolvedorEmpresa {
  constructor(private readonly banco: BancoMemoria) {}
  resolverSlug(slug: string): Promise<Id | null> {
    return Promise.resolve(this.banco.empresas.find((e) => e.slug === slug)?.id ?? null);
  }
}

export class RepositorioAuthMemoria implements RepositorioAuth {
  constructor(private readonly b: BancoMemoria) {}

  private usuarioDo(ctx: ContextoTransacao, id: Id): UsuarioMemoria | undefined {
    return this.b.usuarios.find((u) => u.empresaId === ctx.empresaId && u.id === id);
  }
  private sessoesDo(ctx: ContextoTransacao): SessaoMemoria[] {
    return this.b.sessoes.filter((s) => s.empresaId === ctx.empresaId);
  }

  empresaAtiva(ctx: ContextoTransacao): Promise<boolean> {
    return Promise.resolve(this.b.empresas.some((e) => e.id === ctx.empresaId && e.ativa));
  }
  buscarUsuarioPorEmail(ctx: ContextoTransacao, email: string): Promise<UsuarioAuth | null> {
    const u = this.b.usuarios.find((x) => x.empresaId === ctx.empresaId && x.email === email);
    return Promise.resolve(u ? usuarioAuth(u) : null);
  }
  buscarUsuario(ctx: ContextoTransacao, id: Id): Promise<UsuarioAuth | null> {
    const u = this.usuarioDo(ctx, id);
    return Promise.resolve(u ? usuarioAuth(u) : null);
  }
  buscarCredencial(ctx: ContextoTransacao, usuarioId: Id): Promise<CredencialAuth | null> {
    const c = this.b.credenciais.find((x) => x.empresaId === ctx.empresaId && x.usuarioId === usuarioId);
    return Promise.resolve(c ? semEmpresa<CredencialAuth>({ ...c }) : null);
  }
  atualizarCredencial(ctx: ContextoTransacao, usuarioId: Id, dados: AtualizacaoCredencial): Promise<void> {
    let c = this.b.credenciais.find((x) => x.empresaId === ctx.empresaId && x.usuarioId === usuarioId);
    if (!c && dados.senhaHash !== undefined) {
      c = {
        empresaId: ctx.empresaId,
        usuarioId,
        senhaHash: null,
        exigeTrocaSenha: false, senhaAlteradaEm: null,
        mfaSegredoCifrado: null,
        mfaAtivo: false,
        tentativasFalhas: 0,
        bloqueadoAte: null,
      };
      this.b.credenciais.push(c);
    }
    if (c) {
      const { ultimoLoginEm: _u, ...campos } = dados;
      Object.assign(c, campos);
    }
    return Promise.resolve();
  }
  concluirPrimeiroAcesso(ctx: ContextoTransacao, usuarioId: Id): Promise<void> {
    const u = this.usuarioDo(ctx, usuarioId);
    if (u?.situacao === SituacaoUsuario.PRIMEIRO_ACESSO) u.situacao = SituacaoUsuario.ATIVO;
    return Promise.resolve();
  }

  criarSessao(ctx: ContextoTransacao, dados: NovaSessao): Promise<SessaoAuth> {
    const agora = new Date(dados.expiraEm.getTime() - 1);
    const s: SessaoMemoria = {
      id: this.b.proximoId(),
      empresaId: ctx.empresaId,
      usuarioId: dados.usuarioId,
      familiaId: dados.familiaId,
      dispositivo: dados.dispositivo,
      refreshHash: dados.refreshHash,
      criadoEm: agora,
      ultimoUsoEm: agora,
      expiraEm: dados.expiraEm,
      revogadaEm: null,
      motivo: null,
    };
    this.b.sessoes.push(s);
    return Promise.resolve({ ...s });
  }
  buscarSessaoPorHash(ctx: ContextoTransacao, refreshHash: string): Promise<SessaoAuth | null> {
    const s = this.sessoesDo(ctx).find((x) => x.refreshHash === refreshHash);
    return Promise.resolve(s ? { ...s } : null);
  }
  buscarSessao(ctx: ContextoTransacao, id: Id): Promise<SessaoAuth | null> {
    const s = this.sessoesDo(ctx).find((x) => x.id === id);
    return Promise.resolve(s ? { ...s } : null);
  }
  tocarSessao(ctx: ContextoTransacao, id: Id, ultimoUsoEm: Date, expiraEm: Date): Promise<void> {
    const s = this.sessoesDo(ctx).find((x) => x.id === id);
    if (s) Object.assign(s, { ultimoUsoEm, expiraEm });
    return Promise.resolve();
  }
  private revogar(s: SessaoMemoria, quando: Date, motivo: string): void {
    if (s.revogadaEm) return;
    s.revogadaEm = quando;
    s.motivo = motivo;
  }
  revogarSessao(ctx: ContextoTransacao, id: Id, quando: Date, motivo: string): Promise<void> {
    const s = this.sessoesDo(ctx).find((x) => x.id === id);
    if (s) this.revogar(s, quando, motivo);
    return Promise.resolve();
  }
  revogarFamilia(ctx: ContextoTransacao, familiaId: string, quando: Date, motivo: string): Promise<void> {
    for (const s of this.sessoesDo(ctx).filter((x) => x.familiaId === familiaId)) this.revogar(s, quando, motivo);
    return Promise.resolve();
  }
  revogarSessoesUsuario(ctx: ContextoTransacao, usuarioId: Id, quando: Date, motivo: string, excetoSessaoId?: Id): Promise<number> {
    const alvo = this.sessoesDo(ctx).filter((s) => s.usuarioId === usuarioId && !s.revogadaEm && s.id !== excetoSessaoId);
    for (const s of alvo) this.revogar(s, quando, motivo);
    return Promise.resolve(alvo.length);
  }
  listarSessoesAtivas(ctx: ContextoTransacao, usuarioId: Id, agora: Date): Promise<SessaoAuth[]> {
    return Promise.resolve(this.sessoesDo(ctx).filter((s) => s.usuarioId === usuarioId && !s.revogadaEm && s.expiraEm > agora));
  }

  criarTokenRecuperacao(ctx: ContextoTransacao, usuarioId: Id, hash: string, expiraEm: Date): Promise<void> {
    this.b.tokens.push({ empresaId: ctx.empresaId, id: this.b.proximoId(), usuarioId, hash, expiraEm, usadoEm: null });
    return Promise.resolve();
  }
  invalidarTokensRecuperacao(ctx: ContextoTransacao, usuarioId: Id, quando: Date): Promise<void> {
    for (const t of this.b.tokens.filter((x) => x.empresaId === ctx.empresaId && x.usuarioId === usuarioId && !x.usadoEm)) t.usadoEm = quando;
    return Promise.resolve();
  }
  buscarTokenRecuperacao(ctx: ContextoTransacao, hash: string) {
    const t = this.b.tokens.find((x) => x.empresaId === ctx.empresaId && x.hash === hash);
    return Promise.resolve(t ? { id: t.id, usuarioId: t.usuarioId, expiraEm: t.expiraEm, usadoEm: t.usadoEm } : null);
  }
  marcarTokenUsado(ctx: ContextoTransacao, id: Id, quando: Date): Promise<void> {
    const t = this.b.tokens.find((x) => x.empresaId === ctx.empresaId && x.id === id);
    if (t) t.usadoEm = quando;
    return Promise.resolve();
  }

  listarTermosPendentes(ctx: ContextoTransacao, usuarioId: Id): Promise<TermoVigente[]> {
    const aceitos = new Set(this.b.aceites.filter((a) => a.empresaId === ctx.empresaId && a.usuarioId === usuarioId).map((a) => a.termoId));
    return Promise.resolve(this.b.termos.filter((t) => t.empresaId === ctx.empresaId && !aceitos.has(t.id)).map((t) => semEmpresa<TermoVigente>(t)));
  }
  registrarAceites(ctx: ContextoTransacao, usuarioId: Id, termoIds: readonly Id[]): Promise<void> {
    for (const termoId of termoIds) this.b.aceites.push({ empresaId: ctx.empresaId, usuarioId, termoId });
    return Promise.resolve();
  }
  listarModulosAtivos() {
    return Promise.resolve([]);
  }
  buscarConfiguracaoLogin() {
    return Promise.resolve(null);
  }
}

const NAO_USADO = (): never => {
  throw new Error('Método não utilizado nos testes.');
};

/** Acessos: autorização/atribuições a partir do banco em memória (demais métodos não usados). */
export class RepositorioAcessosMemoria implements RepositorioAcessos {
  constructor(private readonly b: BancoMemoria) {}
  carregarAutorizacao(ctx: ContextoTransacao, usuarioId: Id): Promise<AutorizacaoUsuario> {
    return Promise.resolve(this.b.autorizacao(ctx.empresaId, usuarioId));
  }
  listarAtribuicoes(ctx: ContextoTransacao, usuarioId: Id): Promise<AtribuicaoRegistro[]> {
    return Promise.resolve(
      this.b.atribuicoes.filter((a) => a.empresaId === ctx.empresaId && a.usuarioId === usuarioId).map(({ empresaId: _e, permissoes: _p, ...a }) => a),
    );
  }
  contarAdminsGeraisAtivos(ctx: ContextoTransacao, ignorarUsuarioId?: Id): Promise<number> {
    const ids = new Set(
      this.b.atribuicoes
        .filter((a) => a.empresaId === ctx.empresaId && a.codigo === PerfilAcessoCodigo.ADMIN_GERAL && a.usuarioId !== ignorarUsuarioId)
        .map((a) => a.usuarioId)
        .filter((id) => this.b.usuario(id).situacao === SituacaoUsuario.ATIVO),
    );
    return Promise.resolve(ids.size);
  }
  usuarioExiste(ctx: ContextoTransacao, usuarioId: Id): Promise<boolean> {
    return Promise.resolve(this.b.usuarios.some((u) => u.empresaId === ctx.empresaId && u.id === usuarioId));
  }
  listarCatalogo = NAO_USADO;
  listarPerfis = NAO_USADO;
  buscarPerfil = NAO_USADO;
  criarPerfil = NAO_USADO;
  atualizarPerfil = NAO_USADO;
  definirExclusaoPerfil = NAO_USADO;
  contarUsuariosAtivosComPerfil = NAO_USADO;
  atribuirPerfil = NAO_USADO;
  removerAtribuicao = NAO_USADO;
}

export class RelacoesMemoria implements RelacoesUsuarios {
  constructor(private readonly b: BancoMemoria) {}
  ehSubordinado(empresaId: Id, gestorId: Id, alvoId: Id): Promise<boolean> {
    let atual = this.b.usuarios.find((u) => u.empresaId === empresaId && u.id === alvoId)?.superior_id ?? null;
    for (let i = 0; atual !== null && i < 100; i++) {
      if (atual === gestorId) return Promise.resolve(true);
      const proximo: Id | null = this.b.usuarios.find((u) => u.empresaId === empresaId && u.id === atual)?.superior_id ?? null;
      atual = proximo;
    }
    return Promise.resolve(false);
  }
  mesmoDepartamento(empresaId: Id, a: Id, b: Id): Promise<boolean> {
    const da = this.b.usuarios.find((u) => u.empresaId === empresaId && u.id === a)?.departamento_id ?? null;
    const db = this.b.usuarios.find((u) => u.empresaId === empresaId && u.id === b)?.departamento_id ?? null;
    return Promise.resolve(da !== null && da === db);
  }
  possuiConcessaoFichaMedica(empresaId: Id, titularId: Id, autorizadoId: Id): Promise<boolean> {
    return Promise.resolve(
      this.b.concessoesFicha.some((c) => c.empresaId === empresaId && c.titularId === titularId && c.autorizadoId === autorizadoId),
    );
  }
}

export class RepositorioUsuariosMemoria implements RepositorioUsuarios {
  constructor(private readonly b: BancoMemoria) {}

  private doTenant(ctx: ContextoTransacao): UsuarioMemoria[] {
    return this.b.usuarios.filter((u) => u.empresaId === ctx.empresaId && u.anonimizadoEm === null);
  }
  private registro(u: UsuarioMemoria): UsuarioRegistro {
    const { empresaId: _e, anonimizadoEm: _a, ...r } = u;
    return { ...r, unidadesAcesso: [...r.unidadesAcesso] };
  }

  listar(ctx: ContextoTransacao, filtro: FiltroUsuarios) {
    const itens = this.doTenant(ctx)
      .filter((u) => (filtro.situacao ? u.situacao === filtro.situacao : true))
      .map((u) => {
        const { cpfCifrado: _c, cpfHash: _h, unidadesAcesso: _u, ...dto } = this.registro(u);
        return dto;
      });
    return Promise.resolve({ itens, total: itens.length });
  }
  buscar(ctx: ContextoTransacao, id: Id): Promise<UsuarioRegistro | null> {
    const u = this.doTenant(ctx).find((x) => x.id === id);
    return Promise.resolve(u ? this.registro(u) : null);
  }
  listarParaImportacao(ctx: ContextoTransacao): Promise<UsuarioRegistro[]> {
    return Promise.resolve(this.doTenant(ctx).map((u) => this.registro(u)));
  }
  camposEmUso(ctx: ContextoTransacao, dados: { email?: string; cpfHash?: string | null; matricula?: string | null }, ignorarId?: Id) {
    const outros = this.doTenant(ctx).filter((u) => u.id !== ignorarId);
    const emUso: string[] = [];
    if (dados.email !== undefined && outros.some((u) => u.email === dados.email)) emUso.push('email');
    if (dados.cpfHash && outros.some((u) => u.cpfHash === dados.cpfHash)) emUso.push('cpf');
    if (dados.matricula && outros.some((u) => u.matricula === dados.matricula)) emUso.push('matricula');
    return Promise.resolve(emUso);
  }
  criar(ctx: ContextoTransacao, dados: DadosUsuario & { nome: string; email: string }): Promise<Id> {
    const id = this.b.criarUsuario(ctx.empresaId, dados.email, [], { credencial: null, situacao: SituacaoUsuario.PRIMEIRO_ACESSO });
    this.aplicar(this.b.usuario(id), dados);
    return Promise.resolve(id);
  }
  private aplicar(u: UsuarioMemoria, d: DadosUsuario): void {
    if (d.nome !== undefined) u.nome = d.nome;
    if (d.email !== undefined) u.email = d.email;
    if (d.cpfCifrado !== undefined) u.cpfCifrado = d.cpfCifrado;
    if (d.cpfHash !== undefined) u.cpfHash = d.cpfHash;
    if (d.matricula !== undefined) u.matricula = d.matricula;
    if (d.nascimento !== undefined) u.nascimento = dataIso(d.nascimento);
    if (d.admissao !== undefined) u.admissao = dataIso(d.admissao);
    if (d.superiorId !== undefined) u.superior_id = d.superiorId;
    if (d.unidadeId !== undefined) u.unidade_id = d.unidadeId;
    if (d.departamentoId !== undefined) u.departamento_id = d.departamentoId;
    if (d.cargoId !== undefined) u.cargo_id = d.cargoId;
    if (d.ramal !== undefined) u.ramal = d.ramal;
    if (d.telefone !== undefined) u.telefone = d.telefone;
    if (d.externo !== undefined) u.externo = d.externo;
  }
  atualizar(ctx: ContextoTransacao, id: Id, dados: DadosUsuario): Promise<void> {
    const u = this.doTenant(ctx).find((x) => x.id === id);
    if (u) this.aplicar(u, dados);
    return Promise.resolve();
  }
  definirUnidadesAcesso(ctx: ContextoTransacao, id: Id, unidadeIds: readonly Id[]): Promise<void> {
    const u = this.doTenant(ctx).find((x) => x.id === id);
    if (u) u.unidadesAcesso = [...unidadeIds];
    return Promise.resolve();
  }
  definirSituacao(ctx: ContextoTransacao, id: Id, situacao: UsuarioRegistro['situacao']): Promise<void> {
    const u = this.doTenant(ctx).find((x) => x.id === id);
    if (u) u.situacao = situacao;
    // Espelha fn_revogar_concessoes_usuario (gatilho do banco).
    if (situacao === SituacaoUsuario.INATIVO || situacao === SituacaoUsuario.BLOQUEADO) {
      for (let i = this.b.concessoesFicha.length - 1; i >= 0; i--) {
        const c = this.b.concessoesFicha[i];
        if (c && c.empresaId === ctx.empresaId && (c.titularId === id || c.autorizadoId === id)) this.b.concessoesFicha.splice(i, 1);
      }
    }
    return Promise.resolve();
  }
  superiorDe(ctx: ContextoTransacao, id: Id): Promise<Id | null> {
    return Promise.resolve(this.doTenant(ctx).find((x) => x.id === id)?.superior_id ?? null);
  }
  usuarioAtivo(ctx: ContextoTransacao, id: Id): Promise<boolean> {
    const u = this.doTenant(ctx).find((x) => x.id === id);
    return Promise.resolve(u !== undefined && u.situacao !== SituacaoUsuario.INATIVO && u.situacao !== SituacaoUsuario.BLOQUEADO);
  }
  registrarMovimentacao(ctx: ContextoTransacao, usuarioId: Id, p: PosicaoUsuario, vigenteDesde: Date): Promise<void> {
    const desde = dataIso(vigenteDesde) ?? '';
    for (const m of this.b.movimentacoes.filter((x) => x.empresaId === ctx.empresaId && x.usuarioId === usuarioId && x.vigente_ate === null)) {
      m.vigente_ate = desde < m.vigente_desde ? m.vigente_desde : desde;
    }
    this.b.movimentacoes.push({
      empresaId: ctx.empresaId,
      usuarioId,
      id: this.b.proximoId(),
      cargo_id: p.cargoId,
      departamento_id: p.departamentoId,
      unidade_id: p.unidadeId,
      superior_id: p.superiorId,
      vigente_desde: desde,
      vigente_ate: null,
    });
    return Promise.resolve();
  }
  listarMovimentacoes(ctx: ContextoTransacao, usuarioId: Id): Promise<MovimentacaoDto[]> {
    return Promise.resolve(
      this.b.movimentacoes
        .filter((m) => m.empresaId === ctx.empresaId && m.usuarioId === usuarioId)
        .map(({ empresaId: _e, usuarioId: _u, ...m }) => m),
    );
  }
  revogarSessoes(ctx: ContextoTransacao, usuarioId: Id, quando: Date, motivo: string): Promise<number> {
    return new RepositorioAuthMemoria(this.b).revogarSessoesUsuario(ctx, usuarioId, quando, motivo);
  }
  criarAprovacao(ctx: ContextoTransacao, id: string, tipo: string, carga: ValorJson): Promise<void> {
    this.b.aprovacoes.push({ empresaId: ctx.empresaId, id, tipo, carga, concluida: false });
    return Promise.resolve();
  }
  buscarAprovacao(ctx: ContextoTransacao, id: string, tipo: string): Promise<AprovacaoPendente | null> {
    const a = this.b.aprovacoes.find((x) => x.empresaId === ctx.empresaId && x.id === id && x.tipo === tipo && !x.concluida);
    if (!a || typeof a.carga !== 'object' || a.carga === null || Array.isArray(a.carga)) return Promise.resolve(null);
    const { solicitante_id: solicitante, assinatura } = a.carga;
    if (typeof solicitante !== 'number' || typeof assinatura !== 'string') return Promise.resolve(null);
    return Promise.resolve({ solicitanteId: solicitante, assinatura });
  }
  concluirAprovacao(ctx: ContextoTransacao, id: string): Promise<void> {
    const a = this.b.aprovacoes.find((x) => x.empresaId === ctx.empresaId && x.id === id);
    if (a) a.concluida = true;
    return Promise.resolve();
  }
}

/** Estrutura: apenas unidades (demais métodos não exercitados nos testes). */
export function repositorioEstruturaMemoria(b: BancoMemoria): RepositorioEstrutura {
  const doTenant = (ctx: ContextoTransacao) => b.unidades.filter((u) => u.empresaId === ctx.empresaId);
  const parcial: Pick<
    RepositorioEstrutura,
    'limiteUnidades' | 'contarUnidadesAtivas' | 'buscarUnidade' | 'criarUnidade' | 'definirExclusao' | 'contarVinculos' | 'meuCargo'
  > = {
    limiteUnidades: (ctx) => Promise.resolve(b.empresas.find((e) => e.id === ctx.empresaId)?.limiteUnidades ?? 0),
    contarUnidadesAtivas: (ctx) => Promise.resolve(doTenant(ctx).filter((u) => u.ativo).length),
    buscarUnidade: (ctx, id) => Promise.resolve(doTenant(ctx).find((u) => u.id === id) ?? null),
    criarUnidade: (ctx, dados) => {
      const unidade: UnidadeDto = {
        id: b.proximoId(),
        tipo: dados.tipo,
        matriz_id: dados.matriz_id ?? null,
        nome: dados.nome,
        logradouro: dados.logradouro ?? null,
        numero: dados.numero ?? null,
        complemento: dados.complemento ?? null,
        bairro: dados.bairro ?? null,
        cidade: dados.cidade ?? null,
        uf: dados.uf ?? null,
        cep: dados.cep ?? null,
        fuso_horario: dados.fuso_horario ?? 'America/Sao_Paulo',
        ativo: true,
        criado_em: new Date().toISOString(),
      };
      b.unidades.push({ empresaId: ctx.empresaId, ...unidade });
      return Promise.resolve(unidade);
    },
    definirExclusao: (ctx, _entidade, id, excluidoEm) => {
      const u = doTenant(ctx).find((x) => x.id === id);
      if (u) u.ativo = excluidoEm === null;
      return Promise.resolve();
    },
    contarVinculos: (ctx, _entidade, id) =>
      Promise.resolve(b.usuarios.filter((u) => u.empresaId === ctx.empresaId && u.unidadesAcesso.includes(id)).length),
    meuCargo: () => Promise.resolve({ cargo: null, departamento: null, unidade: null, superior: null }),
  };
  return parcial as RepositorioEstrutura;
}

export function unidadeMatriz(b: BancoMemoria, empresaId: Id, nome = 'Sede'): Id {
  const id = b.proximoId();
  b.unidades.push({
    empresaId,
    id,
    tipo: TipoUnidade.MATRIZ,
    matriz_id: null,
    nome,
    logradouro: null,
    numero: null,
    complemento: null,
    bairro: null,
    cidade: null,
    uf: null,
    cep: null,
    fuso_horario: 'America/Sao_Paulo',
    ativo: true,
    criado_em: '2026-01-01T00:00:00.000Z',
  });
  return id;
}

// ------------------------------------------------------------------ composição

export const CONFIG_AUTH_TESTE: ConfiguracaoAuth = {
  segredoAcesso: randomBytes(32).toString('hex'),
  segredoRefresh: randomBytes(32).toString('hex'),
  validadeAcessoSegundos: 900,
  ociosidadeAdminMinutos: 30,
  ociosidadePadraoMinutos: 480,
  maxTentativas: 3,
  bloqueioMinutos: 15,
  recuperacaoMinutos: 30,
  emissorMfa: 'MasterIntra',
  pepper: randomBytes(16).toString('hex'),
  urlWeb: 'https://intra.exemplo.test',
  ssoHabilitado: false,
};

export interface AmbienteTeste {
  banco: BancoMemoria;
  relogio: RelogioTeste;
  uow: UnidadeTrabalhoMemoria;
  auditoria: AuditoriaMemoria;
  email: ServicoEmailDescartavel;
  verificador: VerificadorPermissao;
  servicos: ServicosAplicacao;
  w04: Wave04Teste;
  w05: DadosWave05;
  w06: DadosWave06;
  w07: Wave07Teste;
  /** Eventos/sorteios, galerias, agenda e ideias. */
  f2: DadosFase2;
  conhecimento: DadosConhecimento;
  requisicoes: DadosRequisicoes;
  /** Reservas, tarefas e arquivos. */
  operacional: DadosOperacional;
  /** Documentos, campanhas, indicadores e integrações. */
  pessoas: DadosPessoas;
  /** Fase 3 (Wave 02): chat, canais e engajamento. */
  fase3Comunicacao: DadosFase3Comunicacao;
  /** Fase 3 (Wave 03): holerites e recrutamento. */
  fase3Pessoas: DadosFase3Pessoas;
  /** Fase 3 (Wave 04): help desk, biblioteca, auditoria interna e extranet. */
  fase3Operacional: DadosWave04Fase3;
}

/** Fakes da Wave 07 (estado + verificador de links sem rede). */
export interface Wave07Teste {
  dados: DadosWave07;
  links: VerificadorLinksMemoria;
}

/** Fakes da Wave 04 expostos para preparar cenários e fazer asserções. */
export interface Wave04Teste {
  dados: DadosWave04;
  notificacoes: RepositorioNotificacoesMemoria;
  lgpd: RepositorioLgpdMemoria;
  parametros: RepositorioParametrosMemoria;
  fila: FilaMemoria;
  armazenamento: ArmazenamentoMemoria;
  antivirus: { atual: Antivirus };
}

/** Monta todos os serviços da aplicação sobre o banco em memória (mesma DI da produção). */
export function criarAmbienteTeste(banco = new BancoMemoria()): AmbienteTeste {
  const relogio = new RelogioTeste();
  const uow = new UnidadeTrabalhoMemoria();
  const auditoria = new AuditoriaMemoria();
  const email = new ServicoEmailDescartavel(true);
  const acessos = new RepositorioAcessosMemoria(banco);
  const verificador = new VerificadorPermissao(new RelacoesMemoria(banco));
  const parametros = new RepositorioParametrosMemoria();
  const auth = new ServicoAuth({
    uow,
    repositorio: new RepositorioAuthMemoria(banco),
    acessos,
    parametros,
    hasher: hasherTeste,
    totp: totpTeste,
    cifra: cifraTeste,
    resolvedor: new ResolvedorMemoria(banco),
    email,
    auditoria,
    relogio,
    config: CONFIG_AUTH_TESTE,
  });
  const perfis = new ServicoPerfis(uow, acessos, auditoria, relogio);
  const repoUsuarios = new RepositorioUsuariosMemoria(banco);
  const dados = new DadosWave04(banco, relogio);
  const antivirus: { atual: Antivirus } = { atual: new AntivirusNulo() };
  const w04: Wave04Teste = {
    dados,
    notificacoes: new RepositorioNotificacoesMemoria(dados),
    lgpd: new RepositorioLgpdMemoria(dados),
    parametros,
    fila: new FilaMemoria(),
    armazenamento: new ArmazenamentoMemoria(),
    antivirus,
  };
  const repoAdmin = new RepositorioAdminMemoria(dados, auditoria);
  const w05 = new DadosWave05(dados);
  const f2 = new DadosFase2(w05);
  const compromissos = new RepositorioCompromissosMemoria(f2);
  const comuns = comporServicosComuns({
    uow,
    auditoria,
    relogio,
    verificador,
    cifra: cifraTeste,
    logger: { info: () => undefined, error: () => undefined },
    regrasUpload: { extensoesPermitidas: ['pdf', 'png', 'jpg', 'jpeg', 'txt', 'csv'], tamanhoMaximoBytes: 1024 * 1024 },
    armazenamento: w04.armazenamento,
    antivirus: { verificar: (conteudo) => antivirus.atual.verificar(conteudo) },
    fila: w04.fila,
    isolador: w04.fila,
    perfis: new FontePerfisMemoria(dados),
    parametros: w04.parametros,
    convitesAgenda: new ContadorConvitesAgenda(compromissos),
    repos: {
      comum: new RepositorioComumMemoria(dados),
      notificacoes: w04.notificacoes,
      inicio: new FonteContadoresInicioMemoria(dados),
      lgpd: w04.lgpd,
      admin: repoAdmin,
    },
  });
  const comunicacao = comporServicosComunicacao({
    uow,
    auditoria,
    relogio,
    verificador,
    armazenamento: w04.armazenamento,
    fila: w04.fila,
    perfis: new FontePerfisMemoria(dados),
    notificador: comuns.notificador,
    empresas: new ResolvedorMemoria(banco),
    repos: {
      comum: new RepositorioComumMemoria(dados),
      conteudos: new RepositorioConteudosMemoria(w05),
      comunicados: new RepositorioComunicadosMemoria(w05),
      avisos: new RepositorioAvisosMemoria(w05),
      noticias: new RepositorioNoticiasMemoria(w05),
      institucional: new RepositorioInstitucionalMemoria(w05),
      banners: new RepositorioBannersMemoria(w05),
    },
  });
  const w06 = new DadosWave06(dados);
  const w07: Wave07Teste = { dados: new DadosWave07(w05, w06), links: new VerificadorLinksMemoria() };
  const wave07 = comporServicosWave07({
    uow,
    auditoria,
    relogio,
    verificador,
    perfis: new FontePerfisMemoria(dados),
    notificador: comuns.notificador,
    softwares: { hostsInternos: ['intranet.local'], timeoutLinkMs: 1000, verificadorLinks: w07.links },
    repos: {
      conteudos: new RepositorioConteudosMemoria(w05),
      enquetes: new RepositorioEnquetesMemoria(w07.dados),
      diretorio: new RepositorioDiretorioMemoria(w07.dados),
      agenda: new RepositorioAgendaMemoria(w07.dados, () => relogio.agora()),
      softwares: new RepositorioSoftwaresMemoria(w07.dados),
    },
  });
  const social = new RepositorioSocialMemoria(w06);
  const operacional = new DadosOperacional(f2);
  const fase2Operacional = comporServicosFase2Operacional({
    uow,
    auditoria,
    relogio,
    verificador,
    perfis: new FontePerfisMemoria(dados),
    notificador: comuns.notificador,
    armazenamento: w04.armazenamento,
    fila: w04.fila,
    feriados: compromissos,
    envioAnexos: comuns.anexos,
    pepper: CONFIG_AUTH_TESTE.pepper,
    repos: {
      comum: new RepositorioComumMemoria(dados),
      conteudos: new RepositorioConteudosMemoria(w05),
      reservas: new RepositorioReservasMemoria(operacional),
      tarefas: new RepositorioTarefasMemoria(operacional),
      arquivos: new RepositorioArquivosMemoria(operacional),
    },
  });
  const fase2Conteudo = comporServicosFase2Conteudo({
    tarefas: fase2Operacional.tarefas,
    uow,
    auditoria,
    relogio,
    verificador,
    perfis: new FontePerfisMemoria(dados),
    notificador: comuns.notificador,
    armazenamento: w04.armazenamento,
    fila: w04.fila,
    imagens: new ProcessadorImagemSharp(),
    pepper: CONFIG_AUTH_TESTE.pepper,
    repos: {
      comum: new RepositorioComumMemoria(dados),
      conteudos: new RepositorioConteudosMemoria(w05),
      lgpd: w04.lgpd,
      social,
      eventos: new RepositorioEventosMemoria(f2),
      sorteios: new RepositorioSorteiosMemoria(f2),
      fotosEvento: new RepositorioFotosMemoria(f2, f2.fotosEvento),
      galerias: new RepositorioGaleriasMemoria(f2),
      fotosAlbum: new RepositorioFotosMemoria(f2, f2.fotosAlbum),
      remocao: new RepositorioRemocaoMemoria(f2),
      compromissos,
      ideias: new RepositorioIdeiasMemoria(f2),
    },
  });
  const repoPerfil = new RepositorioPerfilMemoria(w06);
  const conhecimento = new DadosConhecimento(f2);
  const repoConhecimento = new RepositorioConhecimentoMemoria(conhecimento);
  const repoCapacitacao = new RepositorioCapacitacaoMemoria(conhecimento);
  const fase2Conhecimento = comporServicosFase2Conhecimento({
    uow,
    auditoria,
    relogio,
    verificador,
    perfis: new FontePerfisMemoria(dados),
    notificador: comuns.notificador,
    armazenamento: w04.armazenamento,
    parametros: w04.parametros,
    imagens: new ProcessadorImagemSharp(),
    repos: {
      comum: new RepositorioComumMemoria(dados),
      conteudos: new RepositorioConteudosMemoria(w05),
      areas: repoConhecimento,
      conhecimento: repoConhecimento,
      cursos: repoCapacitacao,
      matriculas: repoCapacitacao,
      trilhas: repoCapacitacao,
      curriculo: repoPerfil,
    },
  });
  const requisicoes = new DadosRequisicoes(f2);
  const pessoas = new DadosPessoas(banco);
  const estrutura = new ServicoEstrutura(uow, repositorioEstruturaMemoria(banco), auditoria, relogio);
  const usuarios = new ServicoUsuarios({
    uow,
    repo: repoUsuarios,
    acessos,
    perfis,
    verificador,
    cifra: cifraTeste,
    auditoria,
    relogio,
    pepper: CONFIG_AUTH_TESTE.pepper,
  });
  let socialRef: Pick<ServicoSocial, 'publicarAutomatica' | 'publicarNoContexto'> | undefined;
  const repoCredenciais = new RepositorioCredenciaisMemoria(pessoas);
  const fase2Pessoas = comporServicosFase2Pessoas({
    uow,
    auditoria,
    relogio,
    verificador,
    notificador: comuns.notificador,
    armazenamento: w04.armazenamento,
    cifra: cifraTeste,
    fila: w04.fila,
    imagens: new ProcessadorImagemSharp(),
    pessoas: new DiretorioPessoasMemoria(banco),
    linhaDoTempo: {
      publicarAutomatica: (ctx, entrada) => {
        if (!socialRef) throw new Error('ServicoSocial não inicializado.');
        return socialRef.publicarAutomatica(ctx, entrada);
      },
    },
    usuarios,
    estrutura,
    transporteWebhook: new TransporteWebhookMemoria(pessoas),
    email,
    pepper: CONFIG_AUTH_TESTE.pepper,
    anexadorFoto: new AnexadorFotoMemoria(),
    repos: {
      comum: new RepositorioComumMemoria(dados),
      conteudos: new RepositorioConteudosMemoria(w05),
      documentos: new RepositorioDocumentosMemoria(pessoas),
      campanhas: new RepositorioCampanhasMemoria(pessoas),
      indicadores: new RepositorioIndicadoresMemoria(pessoas),
      credenciais: repoCredenciais,
      chamadas: repoCredenciais,
      avatares: new RepositorioAvatarMemoria(banco),
      webhooks: new RepositorioWebhooksMemoria(pessoas),
    },
  });
  const fase2Requisicoes = comporServicosFase2Requisicoes({
    uow,
    auditoria,
    relogio,
    verificador,
    perfis: new FontePerfisMemoria(dados),
    notificador: comuns.notificador,
    armazenamento: w04.armazenamento,
    cifra: cifraTeste,
    feriados: compromissos,
    eventos: new PublicadorEventosMemoria(requisicoes),
    repos: {
      comum: new RepositorioComumMemoria(dados),
      conteudos: new RepositorioConteudosMemoria(w05),
      fluxos: new RepositorioFluxosMemoria(requisicoes),
      requisicoes: new RepositorioRequisicoesMemoria(requisicoes),
    },
  });
  const dadosFase3Com = new DadosFase3Comunicacao();
  const fase3Comunicacao = comporServicosFase3Comunicacao({
    uow,
    auditoria,
    relogio,
    verificador,
    perfis: new FontePerfisMemoria(dados),
    notificador: comuns.notificador,
    fila: w04.fila,
    email,
    segredoAssinatura: CONFIG_AUTH_TESTE.pepper,
    urlPublicaApi: 'https://api.teste.local',
    linhaDoTempo: {
      publicarNoContexto: (ctx, entrada) => {
        if (!socialRef) throw new Error('ServicoSocial não inicializado.');
        return socialRef.publicarNoContexto(ctx, entrada);
      },
    },
    repos: {
      chat: new RepositorioChatMemoria(dadosFase3Com, banco, w04.dados),
      canais: new RepositorioCanaisMemoria(dadosFase3Com, banco, w04.dados),
      engajamento: new RepositorioEngajamentoMemoria(dadosFase3Com, banco, w04.dados),
    },
  });
  const dadosFase3Pessoas = new DadosFase3Pessoas();
  const fonteUsuarios = {
    usuariosPorEmpresa: (empresaId: Id) =>
      banco.usuarios
        .filter((u) => u.empresaId === empresaId && u.anonimizadoEm === null)
        .map((u) => ({
          id: u.id,
          nome: u.nome,
          email: u.email,
          matricula: u.matricula,
          superiorId: u.superior_id,
        })),
  };
  const fase3Pessoas = comporServicosFase3Pessoas({
    uow,
    auditoria,
    relogio,
    cifra: cifraTeste,
    verificador,
    notificador: comuns.notificador,
    email,
    identidade: criarConfirmadorIdentidade(uow, new RepositorioAuthMemoria(banco), hasherTeste),
    segredoReautenticacao: CONFIG_AUTH_TESTE.segredoAcesso,
    repos: {
      holerites: new RepositorioHoleritesMemoria(dadosFase3Pessoas, fonteUsuarios),
      recrutamento: new RepositorioRecrutamentoMemoria(dadosFase3Pessoas, fonteUsuarios),
      fonteCurriculo: new FonteCurriculoPerfilMemoria(fonteUsuarios),
    },
  });
  const dadosWave04Fase3 = new DadosWave04Fase3();
  const fase3Operacional = comporServicosFase3Operacional({
    uow,
    auditoria,
    relogio,
    verificador,
    notificador: comuns.notificador,
    email,
    anexos: new RepositorioComumMemoria(dados),
    armazenamento: w04.armazenamento,
    feriados: compromissos,
    conhecimento: fase2Conhecimento.conhecimento,
    resolvedor: new ResolvedorMemoria(banco),
    captcha: new CaptchaNuloDev(),
    hasher: hasherTeste,
    repos: {
      helpdesk: new RepositorioHelpDeskMemoria(dadosWave04Fase3, banco),
      flags: new FonteFlagModuloMemoria(dadosWave04Fase3, banco),
      biblioteca: new RepositorioBibliotecaMemoria(dadosWave04Fase3, banco),
      regrasBiblioteca: new FonteRegrasBibliotecaMemoria(dadosWave04Fase3),
      auditoriaInterna: new RepositorioAuditoriaInternaMemoria(dadosWave04Fase3, banco),
      extranet: new RepositorioExtranetMemoria(dadosWave04Fase3, banco),
      vagasPublicas: new FonteVagasPublicasMemoria(dadosWave04Fase3),
      noticiasExternas: new FonteNoticiasExternasMemoria(dadosWave04Fase3),
    },
  });
  const wave06 = comporServicosWave06({
    uow,
    auditoria,
    relogio,
    verificador,
    cifra: cifraTeste,
    perfis: new FontePerfisMemoria(dados),
    notificador: comuns.notificador,
    parametros: w04.parametros,
    lgpd: comuns.lgpd,
    menu: repoAdmin,
    comunicacao,
    enquetes: wave07.criadorEnquetes,
    contatos: wave07.fonteContatos,
    provedores: [
      ...fase2Conteudo.provedores,
      ...fase2Conhecimento.provedores,
      ...fase2Requisicoes.provedores,
      ...fase2Operacional.provedores,
      ...fase2Pessoas.provedores,
      ...fase3Comunicacao.provedores,
      ...fase3Pessoas.provedores,
      ...fase3Operacional.provedores,
    ],
    repos: {
      perfil: repoPerfil,
      fichaMedica: new RepositorioFichaMedicaMemoria(w06),
      social,
      aniversariantes: new RepositorioAniversariantesMemoria(w06),
    },
  });
  socialRef = wave06.social;
  const servicos: ServicosAplicacao = {
    auth,
    perfis,
    estrutura,
    usuarios,
    transferencia: new ServicoTransferenciaAtividades(uow, repoUsuarios, [], auditoria),
    guardas: criarGuardas(auth, verificador),
    verificador,
    pepper: CONFIG_AUTH_TESTE.pepper,
    comuns,
    comunicacao,
    wave06,
    wave07,
    fase2Conteudo,
    fase2Conhecimento,
    fase2Requisicoes,
    fase2Operacional,
    fase2Pessoas,
    fase3Comunicacao,
    fase3Pessoas,
    fase3Operacional,
  };
  return { banco, relogio, uow, auditoria, email, verificador, servicos, w04, w05, w06, w07, f2, conhecimento, requisicoes, operacional, pessoas, fase3Comunicacao: dadosFase3Com, fase3Pessoas: dadosFase3Pessoas, fase3Operacional: dadosWave04Fase3 };
}

export const CLIENTE_TESTE = { idRequisicao: 'req-teste', ipHash: null, dispositivo: 'vitest' };
