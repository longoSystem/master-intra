import {
  AcaoTramite,
  StatusRequisicao,
  TipoCampoFormulario,
  TipoConteudo,
  type AbrirRequisicaoEntrada,
  type CampoFormularioDto,
  type EditarRequisicaoEntrada,
  type EtapaFluxoDto,
  type Id,
  type RequisicaoDetalheDto,
  type RespostasFormulario,
  type TramitarRequisicaoEntrada,
} from '@master-intra/contratos';
import type { MetadadosRequisicao, UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroConflito, ErroNaoEncontrado, ErroProibido, ErroValidacao } from '../../compartilhado/erros/index.js';
import type { ArmazenamentoArquivos, CifraCampos, ContextoTransacao } from '../../compartilhado/ports/index.js';
import { sanitizarHtml } from '../../compartilhado/seguranca/sanitizarHtml.js';
import { exigirAnexos, vincularAnexos } from '../comum/anexosConteudo.js';
import { lerImagem, type RepositorioConteudos } from '../comum/conteudos.js';
import type { RepositorioComum } from '../comum/ports.js';
import type { ArquivoParaDownload } from '../comum/servicoAnexos.js';
import { ServicoBaseRequisicoes, type DependenciasBaseRequisicoes } from './apoio.js';
import { tituloSugerido, type ServicoFluxos } from './fluxos/servico.js';
import { idsDeArquivos, lerValor, proximaEtapa, validarRespostas, type Respostas } from './formulario.js';
import type { AcessoRequisicoes, PublicadorEventosRequisicao, RequisicaoRegistro, RespostaGravada, TramiteRegistro, VersaoRegistro } from './ports.js';
import { decisor, etapaAtiva, sensivel } from './regras.js';
import type { Tramitador } from './tramitador.js';

export interface DependenciasServicoRequisicoes extends DependenciasBaseRequisicoes {
  servicoFluxos: ServicoFluxos;
  tramitador: Tramitador;
  anexos: RepositorioComum;
  conteudos: RepositorioConteudos;
  armazenamento: ArmazenamentoArquivos;
  cifra: CifraCampos;
  eventos: PublicadorEventosRequisicao;
}

const DECISOES: readonly AcaoTramite[] = [AcaoTramite.APROVAR, AcaoTramite.REPROVAR, AcaoTramite.DEVOLVER, AcaoTramite.ENCAMINHAR];

/** Respostas em claro, decifradas quando o fluxo é sensível. */
export function abrirRespostas(gravadas: readonly (RespostaGravada & { chave: string })[], cifra: CifraCampos): Respostas {
  const respostas: Respostas = {};
  for (const g of gravadas) {
    const valor = lerValor(g.cifrado === null ? g.valor : JSON.parse(cifra.decifrar(g.cifrado)));
    if (valor !== null) respostas[g.chave] = valor;
  }
  return respostas;
}

/** Abertura e tramitação. A versão do fluxo é fixada na abertura e só uma etapa fica ativa (RN-REQ-01). */
export class ServicoRequisicoes extends ServicoBaseRequisicoes<DependenciasServicoRequisicoes> {
  detalhar(ator: UsuarioAutenticado, id: Id): Promise<RequisicaoDetalheDto> {
    return this.executar(ator, async (ctx) => this.detalhe(ctx, await this.acesso(ctx, ator), id));
  }

  abrir(ator: UsuarioAutenticado, dados: AbrirRequisicaoEntrada, meta: MetadadosRequisicao): Promise<RequisicaoDetalheDto> {
    return this.executar(ator, async (ctx) => {
      const { fluxo, versao } = await this.d.servicoFluxos.liberado(ctx, ator, dados.fluxo_id);
      const respostas = await this.validar(ctx, versao, dados);
      const agora = this.d.relogio.agora();
      const nome = (await this.d.requisicoes.solicitante(ctx, ator.usuarioId))?.nome ?? '';
      const id = await this.d.requisicoes.criar(ctx, {
        fluxoId: fluxo.id,
        versaoId: versao.id,
        solicitanteId: ator.usuarioId,
        titulo: dados.titulo ?? tituloSugerido(fluxo.nome, nome),
        agora,
      });
      const r = await this.exigir(ctx, id);
      await this.gravar(ctx, ator, r, versao, dados, respostas);
      if (dados.enviar) await this.enviar(ctx, r, versao, [], agora);
      await this.auditar(ctx, meta, dados.enviar ? 'requisicao.enviar' : 'requisicao.criar', 'requisicoes', id, { numero: r.numero, fluxo_id: fluxo.id, versao: versao.numero });
      return this.detalhe(ctx, await this.acesso(ctx, ator), id);
    });
  }

  /** Só o solicitante, em rascunho ou devolvida. A lista de anexos enviada substitui a atual. */
  editar(ator: UsuarioAutenticado, id: Id, dados: EditarRequisicaoEntrada, meta: MetadadosRequisicao): Promise<RequisicaoDetalheDto> {
    return this.executar(ator, async (ctx) => {
      const acesso = await this.acesso(ctx, ator);
      const { r, tramites } = await this.visivel(ctx, acesso, id, true);
      if (r.solicitante.id !== ator.usuarioId) throw new ErroProibido('Só o solicitante altera a requisição.');
      if (r.status !== StatusRequisicao.RASCUNHO && r.status !== StatusRequisicao.DEVOLVIDA) throw new ErroConflito('A requisição só pode ser alterada em rascunho ou quando devolvida.');
      const versao = await this.versao(ctx, r.versao.id);
      const respostas = await this.validar(ctx, versao, dados);
      if (dados.titulo !== undefined) await this.d.requisicoes.atualizar(ctx, id, { titulo: dados.titulo });
      await this.gravar(ctx, ator, r, versao, dados, respostas);
      if (dados.enviar) await this.enviar(ctx, r, versao, tramites, this.d.relogio.agora());
      await this.auditar(ctx, meta, dados.enviar ? 'requisicao.enviar' : 'requisicao.atualizar', 'requisicoes', id, { numero: r.numero, status_anterior: r.status });
      return this.detalhe(ctx, acesso, id);
    });
  }

  tramitar(ator: UsuarioAutenticado, id: Id, dados: TramitarRequisicaoEntrada, meta: MetadadosRequisicao): Promise<RequisicaoDetalheDto> {
    return this.executar(ator, async (ctx) => {
      const acesso = await this.acesso(ctx, ator);
      const { r } = await this.visivel(ctx, acesso, id, true);
      const [resumo] = await this.resumos(ctx, acesso, [r]);
      if (!resumo?.acoes.includes(dados.acao)) throw this.recusa(r, ator, dados.acao);

      const agora = acesso.agora;
      if (dados.acao === AcaoTramite.ENCAMINHAR) await this.exigirDestino(ctx, r, dados.encaminhado_para_id);
      const texto = 'justificativa' in dados && dados.justificativa ? dados.justificativa : null;
      const identidade = DECISOES.includes(dados.acao) ? decisor(r, acesso) : null;
      await this.d.requisicoes.registrarTramite(ctx, {
        requisicaoId: id,
        etapaId: r.etapaAtual?.id ?? null,
        acao: dados.acao,
        atorId: ator.usuarioId,
        delegadoDeId: identidade && identidade.usuarioId !== ator.usuarioId ? identidade.usuarioId : null,
        encaminhadoParaId: dados.acao === AcaoTramite.ENCAMINHAR ? dados.encaminhado_para_id : null,
        ...(texto !== null && sensivel(r) ? { justificativaCifrada: this.d.cifra.cifrar(texto) } : { justificativa: texto }),
        criadoEm: agora,
      });
      await this.aplicar(ctx, ator, r, dados, agora);
      await this.auditar(ctx, meta, `requisicao.${dados.acao.toLowerCase()}`, 'requisicoes', id, {
        numero: r.numero,
        status_anterior: r.status,
        etapa_id: r.etapaAtual?.id ?? null,
        em_nome_de: identidade?.usuarioId ?? null,
      });
      return this.detalhe(ctx, acesso, id);
    });
  }

  baixarAnexo(ator: UsuarioAutenticado, id: Id, anexoId: Id): Promise<ArquivoParaDownload> {
    return this.executar(ator, async (ctx) => {
      await this.visivel(ctx, await this.acesso(ctx, ator), id);
      const anexo = (await this.d.requisicoes.anexos(ctx, id)).find((a) => a.id === anexoId);
      if (!anexo) throw new ErroNaoEncontrado('Anexo não encontrado.');
      return lerImagem(anexo, this.d.armazenamento);
    });
  }

  // ------------------------------------------------------------- transições
  private async aplicar(ctx: ContextoTransacao, ator: UsuarioAutenticado, r: RequisicaoRegistro, dados: TramitarRequisicaoEntrada, agora: Date): Promise<void> {
    const { requisicoes, tramitador } = this.d;
    const encerrada = { etapaAtualId: null, responsavelAtualId: null, prazoEm: null, pausadoEm: null, ultimaMovimentacaoEm: agora };
    const avisarSolicitante = (tipo: string, texto: string): Promise<void> => tramitador.avisar(ctx, r, { tipo, texto, autorId: ator.usuarioId, destinatarios: [r.solicitante.id] });

    switch (dados.acao) {
      case AcaoTramite.APROVAR: {
        const versao = await this.versao(ctx, r.versao.id);
        const atual = this.etapa(versao, r.etapaAtual?.id);
        const respostas = abrirRespostas(await requisicoes.respostas(ctx, [r.id]), this.d.cifra);
        const proxima = proximaEtapa(versao.etapas, atual, respostas);
        if (proxima) {
          await tramitador.entregar(ctx, r, proxima, ator.usuarioId, agora);
          return avisarSolicitante('requisicao.aprovada_etapa', `A etapa "${atual.nome}" foi aprovada.`);
        }
        await requisicoes.atualizar(ctx, r.id, { ...encerrada, status: StatusRequisicao.CONCLUIDA, concluidaEm: agora });
        await this.d.eventos.concluida(ctx, { requisicaoId: r.id, numero: r.numero, fluxoId: r.fluxo.id, solicitanteId: r.solicitante.id, concluidaEm: agora });
        return avisarSolicitante('requisicao.concluida', 'A requisição foi concluída.');
      }
      case AcaoTramite.REPROVAR:
        await requisicoes.atualizar(ctx, r.id, { ...encerrada, status: StatusRequisicao.REPROVADA });
        return avisarSolicitante('requisicao.reprovada', 'A requisição foi reprovada. Consulte a justificativa.');
      case AcaoTramite.DEVOLVER:
        // Mantém prazo e responsável para o reenvio retomar de onde parou (RN-REQ-03).
        await requisicoes.atualizar(ctx, r.id, { status: StatusRequisicao.DEVOLVIDA, etapaAtualId: null, pausadoEm: agora, ultimaMovimentacaoEm: agora });
        return avisarSolicitante('requisicao.devolvida', 'A requisição foi devolvida para ajuste. Consulte a justificativa.');
      case AcaoTramite.ENCAMINHAR:
        await requisicoes.atualizar(ctx, r.id, { responsavelAtualId: dados.encaminhado_para_id, ultimaMovimentacaoEm: agora });
        return tramitador.avisarResponsaveis(ctx, r.id, ator.usuarioId, 'requisicao.para_decidir', agora);
      case AcaoTramite.COMENTAR: {
        await requisicoes.atualizar(ctx, r.id, { ultimaMovimentacaoEm: agora });
        const destinatarios = [...new Set([r.solicitante.id, ...(await tramitador.responsaveis(ctx, r, agora))])];
        return tramitador.avisar(ctx, r, { tipo: 'requisicao.comentario', texto: 'Há um novo comentário.', autorId: ator.usuarioId, destinatarios });
      }
      case AcaoTramite.CANCELAR: {
        const destinatarios = [...new Set([r.solicitante.id, ...(await tramitador.responsaveis(ctx, r, agora))])];
        await requisicoes.atualizar(ctx, r.id, { ...encerrada, status: StatusRequisicao.CANCELADA });
        return tramitador.avisar(ctx, r, { tipo: 'requisicao.cancelada', texto: 'A requisição foi cancelada.', autorId: ator.usuarioId, destinatarios });
      }
      case AcaoTramite.ARQUIVAR:
        return requisicoes.atualizar(ctx, r.id, { status: StatusRequisicao.ARQUIVADA, arquivadaEm: agora, ultimaMovimentacaoEm: agora });
    }
  }

  private async enviar(ctx: ContextoTransacao, r: RequisicaoRegistro, versao: VersaoRegistro, tramites: readonly TramiteRegistro[], agora: Date): Promise<void> {
    const reenvio = r.status === StatusRequisicao.DEVOLVIDA;
    if (!reenvio && !(await this.d.fluxos.buscarFluxo(ctx, r.fluxo.id))?.ativo) throw new ErroConflito('O fluxo está desativado.');
    const etapa = this.etapa(versao, reenvio ? etapaAtiva(r, tramites)?.id : versao.etapas[0]?.id);
    await this.d.requisicoes.registrarTramite(ctx, {
      requisicaoId: r.id,
      etapaId: etapa.id,
      acao: reenvio ? AcaoTramite.REENVIAR : AcaoTramite.ENVIAR,
      atorId: r.solicitante.id,
      criadoEm: agora,
    });
    // O título pode ter mudado nesta mesma edição.
    const atual = await this.exigir(ctx, r.id);
    await (reenvio ? this.d.tramitador.retomar(ctx, atual, etapa, r.solicitante.id, agora) : this.d.tramitador.entregar(ctx, atual, etapa, r.solicitante.id, agora));
  }

  private recusa(r: RequisicaoRegistro, ator: UsuarioAutenticado, acao: AcaoTramite): Error {
    if (DECISOES.includes(acao)) {
      if (r.solicitante.id === ator.usuarioId) return new ErroProibido('O solicitante não decide a própria requisição.');
      if (r.status === StatusRequisicao.EM_ANDAMENTO) return new ErroProibido('A etapa atual não está sob a sua responsabilidade.');
    }
    return new ErroConflito('A ação não está disponível na situação atual da requisição.');
  }

  private async exigirDestino(ctx: ContextoTransacao, r: RequisicaoRegistro, usuarioId: Id): Promise<void> {
    if (usuarioId === r.solicitante.id) throw new ErroValidacao(undefined, { encaminhado_para_id: ['O solicitante não decide a própria requisição'] });
    if (usuarioId === r.responsavelAtual?.id) throw new ErroValidacao(undefined, { encaminhado_para_id: ['Já é o responsável atual'] });
    await this.exigirAtivo(ctx, usuarioId, 'encaminhado_para_id');
  }

  // ------------------------------------------------------------- formulário
  private async validar(ctx: ContextoTransacao, versao: VersaoRegistro, dados: { respostas: RespostasFormulario; enviar: boolean }): Promise<Respostas> {
    const { respostas } = validarRespostas(versao.campos, dados.respostas, !dados.enviar);
    for (const c of versao.campos) {
      const valor = respostas[c.chave];
      if (c.tipo === TipoCampoFormulario.USUARIO && typeof valor === 'number') await this.exigirAtivo(ctx, valor, `respostas.${c.chave}`);
    }
    return respostas;
  }

  private async gravar(ctx: ContextoTransacao, ator: UsuarioAutenticado, r: RequisicaoRegistro, versao: VersaoRegistro, dados: EditarRequisicaoEntrada, respostas: Respostas): Promise<void> {
    await this.gravarAnexos(ctx, ator, r, versao.campos, dados.anexo_ids, respostas);
    const html = dados.observacoes_html === null ? null : sanitizarHtml(dados.observacoes_html);
    const cifrar = sensivel(r);
    await this.d.requisicoes.atualizar(ctx, r.id, {
      observacoesHtml: cifrar ? null : html,
      observacoesCifradas: cifrar && html !== null ? this.d.cifra.cifrar(html) : null,
      ultimaMovimentacaoEm: this.d.relogio.agora(),
    });
    const gravadas = versao.campos.flatMap((c): RespostaGravada[] => {
      const valor = respostas[c.chave];
      if (valor === undefined) return [];
      return [cifrar ? { campoId: c.id, valor: null, cifrado: this.d.cifra.cifrar(JSON.stringify(valor)) } : { campoId: c.id, valor, cifrado: null }];
    });
    await this.d.requisicoes.substituirRespostas(ctx, r.id, gravadas);
  }

  private async gravarAnexos(ctx: ContextoTransacao, ator: UsuarioAutenticado, r: RequisicaoRegistro, campos: readonly CampoFormularioDto[], livres: readonly Id[], respostas: Respostas): Promise<void> {
    if (livres.length > 0 && !r.fluxo.permiteAnexos) throw new ErroValidacao(undefined, { anexo_ids: ['Este fluxo não aceita anexos'] });
    const alvo = { tipo: TipoConteudo.REQUISICAO, conteudoId: r.id };
    const usados = [
      ...(await exigirAnexos(this.d.anexos, ctx, ator, [...new Set(livres)], { ...alvo, campo: 'anexo_ids' })),
      ...(await exigirAnexos(this.d.anexos, ctx, ator, [...new Set(idsDeArquivos(campos, respostas))], { ...alvo, campo: 'respostas' })),
    ];
    const ids = new Set(usados.map((a) => a.id));
    for (const a of await this.d.requisicoes.anexos(ctx, r.id)) if (!ids.has(a.id)) await this.d.anexos.excluirAnexo(ctx, a.id, this.d.relogio.agora());
    await vincularAnexos(this.d.conteudos, ctx, ator, [...new Map(usados.map((a) => [a.id, a])).values()], TipoConteudo.REQUISICAO, r.id);
  }

  // ------------------------------------------------------------- leitura
  private async detalhe(ctx: ContextoTransacao, acesso: AcessoRequisicoes, id: Id): Promise<RequisicaoDetalheDto> {
    const { r, tramites } = await this.visivel(ctx, acesso, id);
    const [resumo] = await this.resumos(ctx, acesso, [r]);
    if (!resumo) throw new ErroNaoEncontrado('Requisição não encontrada.');
    const { cifra } = this.d;
    return {
      ...resumo,
      sensibilidade: r.fluxo.sensibilidade,
      permite_anexos: r.fluxo.permiteAnexos,
      observacoes_html: r.observacoesCifradas === null ? r.observacoesHtml : cifra.decifrar(r.observacoesCifradas),
      campos: (await this.versao(ctx, r.versao.id)).campos,
      respostas: abrirRespostas(await this.d.requisicoes.respostas(ctx, [id]), cifra),
      anexos: (await this.d.requisicoes.anexos(ctx, id)).map((a) => ({ id: a.id, nome: a.nome_original, tipo_mime: a.mime_real, tamanho_bytes: a.tamanho_bytes })),
      tramites: tramites.map((t) => ({
        id: t.id,
        acao: t.acao,
        etapa: t.etapa,
        ator: t.ator,
        delegado_de: t.delegadoDe,
        encaminhado_para: t.encaminhadoPara,
        justificativa: t.justificativaCifrada === null ? t.justificativa : cifra.decifrar(t.justificativaCifrada),
        criado_em: t.criadoEm.toISOString(),
      })),
    };
  }

  private async exigir(ctx: ContextoTransacao, id: Id): Promise<RequisicaoRegistro> {
    const r = await this.d.requisicoes.buscar(ctx, id);
    if (!r) throw new ErroNaoEncontrado('Requisição não encontrada.');
    return r;
  }

  private etapa(versao: VersaoRegistro, id: Id | undefined): EtapaFluxoDto {
    const etapa = versao.etapas.find((e) => e.id === id);
    if (!etapa) throw new ErroConflito('A etapa não existe nesta versão do fluxo.');
    return etapa;
  }
}
