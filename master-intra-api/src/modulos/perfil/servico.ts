import {
  AcaoPermissao,
  calcularPaginacaoMeta,
  FINALIDADE_CAMPOS_SENSIVEIS,
  ModuloCodigo,
  TipoEtiqueta,
  TipoItemCurriculo,
  TipoSolicitacaoLgpd,
  type AtualizarPerfilColaboradorEntrada,
  type BuscaOrganogramaQuery,
  type BuscarTalentosQuery,
  type CampanhaAtualizacaoEntrada,
  type CompletudePerfilDto,
  type Id,
  type ItemCurriculoDto,
  type NoOrganogramaDto,
  type OrganogramaDto,
  type PerfilColaboradorDto,
  type PerfilProprioDto,
  type PrivacidadePerfilDto,
  type SalvarEtiquetasEntrada,
  type SalvarItemCurriculoEntrada,
  type SolicitacaoLgpdDto,
  type SolicitarRemocaoPerfilEntrada,
  type SugestaoEtiquetaDto,
  type SugestoesEtiquetaQuery,
  type TalentoDto,
} from '@master-intra/contratos';
import type { MetadadosRequisicao, UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroNaoEncontrado, ErroValidacao } from '../../compartilhado/erros/index.js';
import type { VerificadorModulo } from '../../compartilhado/http/guardas.js';
import type { ContextoTransacao, Notificador, RegistradorAuditoria, Relogio, ResultadoPaginado, UnidadeTrabalho } from '../../compartilhado/ports/index.js';
import type { DadosPerfilRegistro, ItemCurriculoRegistro, NoOrganogramaRegistro, PessoaRegistro, RepositorioPerfil, SolicitanteLgpd } from './ports.js';

const ENTIDADE_PERFIL = 'perfil_dados_pessoais';
const ENTIDADE_CURRICULO = 'itens_curriculo';
const MIME_CERTIFICADO = /^(application\/pdf|image\/(png|jpe?g|webp))$/;

export interface DependenciasServicoPerfil {
  uow: UnidadeTrabalho;
  repo: RepositorioPerfil;
  verificador: VerificadorModulo;
  notificador: Notificador;
  lgpd: SolicitanteLgpd;
  auditoria: RegistradorAuditoria;
  relogio: Relogio;
}

/** Anos completos entre `inicio` e `agora` (UTC). */
export function anosCompletos(inicio: Date, agora: Date): number {
  let anos = agora.getUTCFullYear() - inicio.getUTCFullYear();
  const antesDoMarco =
    agora.getUTCMonth() < inicio.getUTCMonth() || (agora.getUTCMonth() === inicio.getUTCMonth() && agora.getUTCDate() < inicio.getUTCDate());
  if (antesDoMarco) anos--;
  return Math.max(anos, 0);
}

/** Dia/mês sem ano (RN-ANI-01). */
export function diaMes(data: Date): { dia: number; mes: number } {
  return { dia: data.getUTCDate(), mes: data.getUTCMonth() + 1 };
}

function normalizarEtiquetas(nomes: readonly string[]): string[] {
  const vistos = new Map<string, string>();
  for (const nome of nomes) {
    const limpo = nome.trim().replace(/\s+/g, ' ');
    const chave = limpo.toLocaleLowerCase('pt-BR');
    if (limpo !== '' && !vistos.has(chave)) vistos.set(chave, limpo);
  }
  return [...vistos.values()];
}

/**
 * Perfil do colaborador (RF-PER-01..17). Campos cadastrais (nome, e-mail, lotação,
 * cargo, admissão) são somente leitura aqui — RN-PER-01. A privacidade (RF-PER-15)
 * vale para colegas; o titular e o RH (PER GERENCIAR) veem o perfil completo.
 */
export class ServicoPerfil {
  constructor(private readonly d: DependenciasServicoPerfil) {}

  private executar<T>(ator: UsuarioAutenticado, op: (ctx: ContextoTransacao) => Promise<T>): Promise<T> {
    return this.d.uow.executar(ator.empresaId, op, { usuarioId: ator.usuarioId });
  }

  private auditar(ctx: ContextoTransacao, meta: MetadadosRequisicao, acao: string, entidade: string, id?: Id): Promise<void> {
    return this.d.auditoria.registrar(ctx, { acao, entidade, entidadeId: id, idRequisicao: meta.idRequisicao, ipHash: meta.ipHash });
  }

  private gerencia(ator: UsuarioAutenticado): boolean {
    return this.d.verificador.podeNoModulo(ator, ModuloCodigo.PER, AcaoPermissao.GERENCIAR);
  }

  private async pessoaVisivel(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id): Promise<PessoaRegistro> {
    const pessoa = await this.d.repo.pessoa(ctx, id);
    if (!pessoa || (!pessoa.ativo && pessoa.id !== ator.usuarioId && !this.gerencia(ator))) throw new ErroNaoEncontrado('Perfil não encontrado.');
    return pessoa;
  }

  private itemDto(i: ItemCurriculoRegistro): ItemCurriculoDto {
    return { id: i.id, tipo: i.tipo, ordem: i.ordem, dados: i.dados, atualizado_em: i.atualizadoEm.toISOString() };
  }

  private async montar(ctx: ContextoTransacao, ator: UsuarioAutenticado, pessoa: PessoaRegistro): Promise<{
    dto: PerfilColaboradorDto;
    dados: DadosPerfilRegistro;
    privacidade: PrivacidadePerfilDto;
    curriculo: ItemCurriculoRegistro[];
  }> {
    const proprio = pessoa.id === ator.usuarioId;
    const completo = proprio || this.gerencia(ator);
    const [dados, privacidade, etiquetas, curriculo] = await Promise.all([
      this.d.repo.dadosPerfil(ctx, pessoa.id),
      this.d.repo.privacidade(ctx, pessoa.id),
      this.d.repo.etiquetas(ctx, pessoa.id),
      this.d.repo.curriculo(ctx, pessoa.id),
    ]);
    const exibe = (flag: boolean): boolean => completo || flag;
    const agora = this.d.relogio.agora();
    const dp = dados.dadosPessoais;
    const dto: PerfilColaboradorDto = {
      id: pessoa.id,
      nome: pessoa.nome,
      apelido: dp.apelido ?? null,
      cargo: pessoa.cargo,
      departamento: pessoa.departamento,
      unidade: pessoa.unidade,
      superior: pessoa.superior,
      email: exibe(privacidade.exibir_email) ? pessoa.email : null,
      telefone: exibe(privacidade.exibir_telefone) ? pessoa.telefone : null,
      ramal: pessoa.ramal,
      aniversario: pessoa.nascimento && exibe(privacidade.exibir_aniversario) ? diaMes(pessoa.nascimento) : null,
      tempo_casa_anos: pessoa.admissao && exibe(privacidade.exibir_tempo_casa) ? anosCompletos(pessoa.admissao, agora) : null,
      sobre: dp.sobre ?? null,
      linkedin_url: dp.linkedin_url ?? null,
      cidade: dp.cidade ?? null,
      uf: dp.uf ?? null,
      habilidades: etiquetas.filter((e) => e.tipo === TipoEtiqueta.HABILIDADE).map((e) => e.nome),
      interesses: etiquetas.filter((e) => e.tipo === TipoEtiqueta.INTERESSE).map((e) => e.nome),
      curriculo: exibe(privacidade.exibir_curriculo) ? curriculo.map((i) => this.itemDto(i)) : null,
      proprio,
    };
    return { dto, dados, privacidade, curriculo };
  }

  /** RF-PER-17: percentual e o que falta preencher. */
  private completudeDe(pessoa: PessoaRegistro, m: { dto: PerfilColaboradorDto; dados: DadosPerfilRegistro; curriculo: ItemCurriculoRegistro[] }): CompletudePerfilDto {
    const c = m.dados.contato;
    const tem = (tipo: TipoItemCurriculo): boolean => m.curriculo.some((i) => i.tipo === tipo);
    const criterios: [string, boolean][] = [
      ['foto', pessoa.avatarChave !== null],
      ['sobre', (m.dto.sobre ?? '') !== ''],
      ['cidade', (m.dto.cidade ?? '') !== ''],
      ['contato', Boolean(c.telefone_pessoal ?? c.celular_corporativo ?? pessoa.telefone)],
      ['habilidades', m.dto.habilidades.length > 0],
      ['interesses', m.dto.interesses.length > 0],
      ['formacao', tem(TipoItemCurriculo.FORMACAO)],
      ['experiencia', tem(TipoItemCurriculo.EXPERIENCIA)],
    ];
    const feitos = criterios.filter(([, ok]) => ok).length;
    return { percentual: Math.round((feitos / criterios.length) * 100), faltando: criterios.filter(([, ok]) => !ok).map(([nome]) => nome) };
  }

  perfil(ator: UsuarioAutenticado, usuarioId: Id): Promise<PerfilColaboradorDto> {
    return this.executar(ator, async (ctx) => (await this.montar(ctx, ator, await this.pessoaVisivel(ctx, ator, usuarioId))).dto);
  }

  eu(ator: UsuarioAutenticado): Promise<PerfilProprioDto> {
    return this.executar(ator, (ctx) => this.proprio(ctx, ator));
  }

  private async proprio(ctx: ContextoTransacao, ator: UsuarioAutenticado): Promise<PerfilProprioDto> {
    const pessoa = await this.pessoaVisivel(ctx, ator, ator.usuarioId);
    const m = await this.montar(ctx, ator, pessoa);
    return {
      ...m.dto,
      dados_pessoais: m.dados.dadosPessoais,
      contato: m.dados.contato,
      privacidade: m.privacidade,
      completude: this.completudeDe(pessoa, m),
      campos_sensiveis: Object.entries(FINALIDADE_CAMPOS_SENSIVEIS).map(([campo, finalidade]) => ({ campo, finalidade })),
    };
  }

  completude(ator: UsuarioAutenticado): Promise<CompletudePerfilDto> {
    return this.executar(ator, async (ctx) => (await this.proprio(ctx, ator)).completude);
  }

  /** RF-PER-02/03: somente dados pessoais/contato; campos de RH são rejeitados no schema (400). */
  atualizar(ator: UsuarioAutenticado, entrada: AtualizarPerfilColaboradorEntrada, meta: MetadadosRequisicao): Promise<PerfilProprioDto> {
    return this.executar(ator, async (ctx) => {
      const atual = await this.d.repo.dadosPerfil(ctx, ator.usuarioId);
      await this.d.repo.salvarDadosPerfil(ctx, ator.usuarioId, {
        dadosPessoais: { ...atual.dadosPessoais, ...(entrada.dados_pessoais ?? {}) },
        contato: { ...atual.contato, ...(entrada.contato ?? {}) },
      });
      // Auditoria só com metadados: valores pessoais não vão para logs_auditoria.
      await this.auditar(ctx, meta, 'perfil.atualizar', ENTIDADE_PERFIL, ator.usuarioId);
      return this.proprio(ctx, ator);
    });
  }

  privacidade(ator: UsuarioAutenticado): Promise<PrivacidadePerfilDto> {
    return this.executar(ator, (ctx) => this.d.repo.privacidade(ctx, ator.usuarioId));
  }

  salvarPrivacidade(ator: UsuarioAutenticado, entrada: PrivacidadePerfilDto, meta: MetadadosRequisicao): Promise<PrivacidadePerfilDto> {
    return this.executar(ator, async (ctx) => {
      await this.d.repo.salvarPrivacidade(ctx, ator.usuarioId, entrada);
      await this.auditar(ctx, meta, 'perfil.privacidade', 'preferencias_privacidade', ator.usuarioId);
      return this.d.repo.privacidade(ctx, ator.usuarioId);
    });
  }

  salvarEtiquetas(ator: UsuarioAutenticado, entrada: SalvarEtiquetasEntrada, meta: MetadadosRequisicao): Promise<string[]> {
    return this.executar(ator, async (ctx) => {
      const nomes = normalizarEtiquetas(entrada.nomes);
      await this.d.repo.substituirEtiquetas(ctx, ator.usuarioId, entrada.tipo, nomes);
      await this.auditar(ctx, meta, 'perfil.etiquetas', 'usuario_etiquetas', ator.usuarioId);
      return (await this.d.repo.etiquetas(ctx, ator.usuarioId)).filter((e) => e.tipo === entrada.tipo).map((e) => e.nome);
    });
  }

  /** RF-PER-04/05: habilidades mais usadas no departamento; interesses mais usados na empresa. */
  sugestoes(ator: UsuarioAutenticado, query: SugestoesEtiquetaQuery): Promise<SugestaoEtiquetaDto[]> {
    return this.executar(ator, async (ctx) => {
      const pessoa = await this.d.repo.pessoa(ctx, ator.usuarioId);
      const departamento = query.tipo === TipoEtiqueta.HABILIDADE ? (pessoa?.departamento?.id ?? null) : null;
      return this.d.repo.sugestoesEtiqueta(ctx, query.tipo, departamento, query.termo, query.limite);
    });
  }

  // ---------------------------------------------------------------- currículo

  private async validarCertificado(ctx: ContextoTransacao, ator: UsuarioAutenticado, entrada: SalvarItemCurriculoEntrada): Promise<void> {
    if (entrada.dados.tipo !== TipoItemCurriculo.CURSO_PALESTRA) return;
    const anexoId = entrada.dados.certificado_anexo_id ?? null;
    if (anexoId === null) return;
    const anexo = await this.d.repo.anexoDoUsuario(ctx, anexoId, ator.usuarioId);
    if (!anexo || !MIME_CERTIFICADO.test(anexo.mime))
      throw new ErroValidacao(undefined, { 'dados.certificado_anexo_id': ['Envie o certificado em PDF ou imagem'] });
  }

  private async itemProprio(ctx: ContextoTransacao, ator: UsuarioAutenticado, id: Id): Promise<ItemCurriculoRegistro> {
    const item = await this.d.repo.itemCurriculo(ctx, id);
    if (!item || item.usuarioId !== ator.usuarioId) throw new ErroNaoEncontrado('Item de currículo não encontrado.');
    return item;
  }

  criarItemCurriculo(ator: UsuarioAutenticado, entrada: SalvarItemCurriculoEntrada, meta: MetadadosRequisicao): Promise<ItemCurriculoDto> {
    return this.executar(ator, async (ctx) => {
      await this.validarCertificado(ctx, ator, entrada);
      const id = await this.d.repo.criarItemCurriculo(ctx, ator.usuarioId, entrada.ordem, entrada.dados);
      await this.auditar(ctx, meta, 'perfil.curriculo.criar', ENTIDADE_CURRICULO, id);
      return this.itemDto(await this.itemProprio(ctx, ator, id));
    });
  }

  atualizarItemCurriculo(ator: UsuarioAutenticado, id: Id, entrada: SalvarItemCurriculoEntrada, meta: MetadadosRequisicao): Promise<ItemCurriculoDto> {
    return this.executar(ator, async (ctx) => {
      const item = await this.itemProprio(ctx, ator, id);
      if (item.tipo !== entrada.dados.tipo) throw new ErroValidacao(undefined, { 'dados.tipo': ['O tipo do item não pode ser alterado'] });
      await this.validarCertificado(ctx, ator, entrada);
      await this.d.repo.atualizarItemCurriculo(ctx, id, entrada.ordem, entrada.dados);
      await this.auditar(ctx, meta, 'perfil.curriculo.atualizar', ENTIDADE_CURRICULO, id);
      return this.itemDto(await this.itemProprio(ctx, ator, id));
    });
  }

  excluirItemCurriculo(ator: UsuarioAutenticado, id: Id, meta: MetadadosRequisicao): Promise<void> {
    return this.executar(ator, async (ctx) => {
      await this.itemProprio(ctx, ator, id);
      await this.d.repo.excluirItemCurriculo(ctx, id);
      await this.auditar(ctx, meta, 'perfil.curriculo.excluir', ENTIDADE_CURRICULO, id);
    });
  }

  // ---------------------------------------------------------------- organograma

  private noDto(n: NoOrganogramaRegistro): NoOrganogramaDto {
    return { id: n.id, nome: n.nome, cargo: n.cargo, departamento: n.departamento, subordinados_total: n.subordinadosTotal };
  }

  /** RF-PER-07..09: superior, a pessoa e subordinados diretos; defensivo contra ciclos (RN-PER-04). */
  organograma(ator: UsuarioAutenticado, usuarioId: Id): Promise<OrganogramaDto> {
    return this.executar(ator, async (ctx) => {
      const pessoa = await this.d.repo.no(ctx, usuarioId);
      if (!pessoa) throw new ErroNaoEncontrado('Pessoa não encontrada.');
      const superior = pessoa.superiorId === null || pessoa.superiorId === pessoa.id ? null : await this.d.repo.no(ctx, pessoa.superiorId);
      const subordinados = (await this.d.repo.subordinados(ctx, pessoa.id)).filter((s) => s.id !== pessoa.id && s.id !== superior?.id);
      return {
        superior: superior ? this.noDto(superior) : null,
        pessoa: this.noDto(pessoa),
        subordinados: subordinados.map((s) => this.noDto(s)),
        alerta_sem_superior: superior === null,
      };
    });
  }

  buscarOrganograma(ator: UsuarioAutenticado, query: BuscaOrganogramaQuery): Promise<NoOrganogramaDto[]> {
    return this.executar(ator, async (ctx) => (await this.d.repo.buscarPessoas(ctx, query.termo, query.limite)).map((n) => this.noDto(n)));
  }

  // ---------------------------------------------------------------- RH (RF-PER-12)

  buscarTalentos(ator: UsuarioAutenticado, query: BuscarTalentosQuery): Promise<ResultadoPaginado<TalentoDto>> {
    return this.executar(ator, async (ctx) => {
      const pagina = await this.d.repo.buscarTalentos(ctx, query);
      return { itens: pagina.itens, paginacao: calcularPaginacaoMeta(query, pagina.total) };
    });
  }

  campanhaAtualizacao(ator: UsuarioAutenticado, entrada: CampanhaAtualizacaoEntrada, meta: MetadadosRequisicao): Promise<{ notificados: number }> {
    return this.executar(ator, async (ctx) => {
      const destinatarios = (await this.d.repo.ativos(ctx, entrada.departamento_ids)).filter((id) => id !== ator.usuarioId);
      await this.d.notificador.notificar(ctx, {
        modulo: ModuloCodigo.PER,
        tipo: 'perfil.campanha_atualizacao',
        titulo: 'Atualize seu perfil',
        texto: entrada.mensagem,
        link: '/perfil/eu',
        autorId: ator.usuarioId,
        destinatarios,
        chaveAgrupamento: 'perfil.campanha_atualizacao',
      });
      await this.auditar(ctx, meta, 'perfil.campanha_atualizacao', ENTIDADE_PERFIL);
      return { notificados: destinatarios.length };
    });
  }

  /** RF-PER-16: a remoção é tratada pelo fluxo LGPD (solicitação de eliminação). */
  solicitarRemocao(ator: UsuarioAutenticado, entrada: SolicitarRemocaoPerfilEntrada, meta: MetadadosRequisicao): Promise<SolicitacaoLgpdDto> {
    return this.d.lgpd.criarSolicitacao(ator, { tipo: TipoSolicitacaoLgpd.ELIMINACAO, descricao: entrada.descricao ?? null }, meta);
  }
}
