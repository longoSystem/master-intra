import {
  AcaoPermissao,
  AlvoRemocaoImagem,
  calcularPaginacaoMeta,
  MODULO_DO_CONTEUDO,
  ModuloCodigo,
  StatusPedidoRemocao,
  StatusSolicitacaoLgpd,
  TipoConteudo,
  TipoSolicitacaoLgpd,
  type AnalisarRemocaoEntrada,
  type Id,
  type ListarPedidosRemocaoQuery,
  type PedidoRemocaoDto,
  type PedirRemocaoEntrada,
} from '@master-intra/contratos';
import type { MetadadosRequisicao, UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroConflito, ErroNaoEncontrado } from '../../compartilhado/erros/index.js';
import type { ContextoTransacao, ResultadoPaginado } from '../../compartilhado/ports/index.js';
import type { ConteudoRegistro } from '../comum/conteudos.js';
import type { ServicoFotos } from '../comum/fotos.js';
import { ServicoPublicavel, type DependenciasPublicavel } from '../comum/servicoPublicavel.js';
import type { RepositorioLgpd } from '../lgpd/ports.js';
import { calcularPrazoResposta, formatarProtocolo } from '../lgpd/servico.js';
import type { AlvoRemocao, PedidoRegistro, RepositorioRemocao } from './ports.js';

export interface DependenciasRemocao extends DependenciasPublicavel {
  repo: RepositorioRemocao;
  lgpd: RepositorioLgpd;
  fotosAlbum: ServicoFotos;
  fotosEvento: ServicoFotos;
}

const PENDENTES: readonly StatusPedidoRemocao[] = [StatusPedidoRemocao.PENDENTE, StatusPedidoRemocao.EM_ANALISE];
const LGPD_PENDENTES: readonly StatusSolicitacaoLgpd[] = [StatusSolicitacaoLgpd.ABERTA, StatusSolicitacaoLgpd.EM_ANALISE];

/** Pedido de remoção de imagem: oculta na hora e abre a solicitação LGPD (RF-GAL-09, RN-GAL-02). */
export class ServicoRemocaoImagem extends ServicoPublicavel<DependenciasRemocao> {
  constructor(d: DependenciasRemocao) {
    super(d, ModuloCodigo.GAL, 'pedidos_remocao_imagem');
  }

  pedir(ator: UsuarioAutenticado, e: PedirRemocaoEntrada, meta: MetadadosRequisicao): Promise<PedidoRemocaoDto> {
    return this.executar(ator, async (ctx) => {
      const alvo = await this.d.repo.buscarAlvo(ctx, e.alvo, e.alvo_id);
      const conteudo = alvo && (await this.conteudoVisivel(ctx, ator, alvo));
      if (!alvo?.disponivel || !conteudo) throw new ErroNaoEncontrado('Imagem não encontrada.');
      if ((await this.d.repo.pendentes(ctx, alvo)).some((p) => p.solicitanteId === ator.usuarioId)) throw new ErroConflito('Você já tem um pedido em análise para esta imagem.');
      if (alvo.ocultado) throw new ErroNaoEncontrado('Imagem não encontrada.');

      const agora = this.d.relogio.agora();
      const ano = agora.getUTCFullYear();
      const protocolo = formatarProtocolo(ano, ator.empresaId, await this.d.lgpd.proximoSequencialProtocolo(ctx, ano));
      const tipo = TipoSolicitacaoLgpd.ELIMINACAO;
      const solicitacao = await this.d.lgpd.criarSolicitacao(ctx, {
        titularId: ator.usuarioId,
        tipo,
        descricao: `Remoção de imagem em "${conteudo.titulo}": ${e.motivo}`,
        protocolo,
        prazoEm: calcularPrazoResposta(agora),
      });
      await this.d.auditoria.registrar(ctx, {
        acao: 'lgpd.solicitacao.criar',
        entidade: 'solicitacoes_lgpd',
        entidadeId: solicitacao.id,
        antesDepois: { depois: { tipo, protocolo } },
        idRequisicao: meta.idRequisicao,
        ipHash: meta.ipHash,
      });
      const id = await this.d.repo.criar(ctx, alvo, { solicitanteId: ator.usuarioId, solicitacaoLgpdId: solicitacao.id, motivo: e.motivo });
      await this.d.repo.definirOcultacao(ctx, alvo, agora);
      if (conteudo.autorId !== ator.usuarioId) {
        // Sem identificar o solicitante para o autor do conteúdo.
        await this.notificarPessoas(ctx, null, [conteudo.autorId], 'galeria.remocao.pedida', `Imagem ocultada para análise: ${conteudo.titulo}`, linkDoConteudo(alvo));
      }
      await this.auditar(ctx, meta, 'galeria.remocao.pedir', id);
      return pedidoDto(await this.exigirPedido(ctx, id));
    });
  }

  listar(ator: UsuarioAutenticado, q: ListarPedidosRemocaoQuery): Promise<ResultadoPaginado<PedidoRemocaoDto>> {
    this.exigirAcao(ator, AcaoPermissao.GERENCIAR);
    return this.executar(ator, async (ctx) => {
      const { itens, total } = await this.d.repo.listar(ctx, q);
      return { itens: itens.map(pedidoDto), paginacao: calcularPaginacaoMeta(q, total) };
    });
  }

  /** Aceitar elimina a imagem e atende todos os pedidos abertos sobre ela; recusar reexibe se não restar outro. */
  analisar(ator: UsuarioAutenticado, id: Id, e: AnalisarRemocaoEntrada, meta: MetadadosRequisicao): Promise<PedidoRemocaoDto> {
    this.exigirAcao(ator, AcaoPermissao.GERENCIAR);
    return this.d.uow.executar(
      ator.empresaId,
      async (ctx) => {
        const referencia = await this.exigirPedido(ctx, id);
        const alvo = await this.d.repo.buscarAlvo(ctx, referencia.alvo, referencia.alvoId);
        // Relido após travar o alvo: duas análises simultâneas não decidem o mesmo pedido.
        const pedido = await this.exigirPedido(ctx, id);
        if (!PENDENTES.includes(pedido.status)) throw new ErroConflito('O pedido já foi analisado.');
        const abertos = alvo ? await this.d.repo.pendentes(ctx, alvo) : [{ id, solicitanteId: pedido.solicitante.id, solicitacaoLgpdId: pedido.solicitacaoLgpdId }];
        const decididos = e.aceitar ? abertos : abertos.filter((p) => p.id === id);
        const quando = this.d.relogio.agora();
        const status = e.aceitar ? StatusPedidoRemocao.ACEITO : StatusPedidoRemocao.RECUSADO;
        for (const p of decididos) {
          await this.d.repo.responder(ctx, p.id, { status, analisadoPorId: ator.usuarioId, resposta: e.resposta, quando });
          await this.encerrarLgpd(ctx, ator, p.solicitacaoLgpdId, e, quando);
          await this.auditar(ctx, meta, e.aceitar ? 'galeria.remocao.aceitar' : 'galeria.remocao.recusar', p.id);
        }
        if (alvo && e.aceitar) await this.eliminar(ctx, alvo, quando);
        else if (alvo && abertos.length === decididos.length) await this.d.repo.definirOcultacao(ctx, alvo, null);
        await this.notificarPessoas(
          ctx,
          null,
          decididos.map((p) => p.solicitanteId),
          'galeria.remocao.analisada',
          e.aceitar ? 'Seu pedido de remoção de imagem foi aceito' : 'Seu pedido de remoção de imagem foi recusado',
          '/lgpd',
          e.resposta,
        );
        return pedidoDto(await this.exigirPedido(ctx, id));
      },
      { usuarioId: ator.usuarioId, escopoAmpliado: ['solicitacoes_lgpd'] },
    );
  }

  private async exigirPedido(ctx: ContextoTransacao, id: Id): Promise<PedidoRegistro> {
    const pedido = await this.d.repo.buscar(ctx, id);
    if (!pedido) throw new ErroNaoEncontrado();
    return pedido;
  }

  /** O alvo pode ser de EVE ou GAL: vale a permissão do módulo dono do conteúdo. */
  private async conteudoVisivel(ctx: ContextoTransacao, ator: UsuarioAutenticado, alvo: AlvoRemocao): Promise<ConteudoRegistro | null> {
    const conteudo = await this.d.conteudos.buscar(ctx, alvo.tipo, alvo.conteudoId);
    if (!conteudo || conteudo.autorId === ator.usuarioId) return conteudo;
    const pode = (acao: AcaoPermissao) => this.d.verificador.podeNoModulo(ator, MODULO_DO_CONTEUDO[alvo.tipo], acao);
    return pode(AcaoPermissao.GERENCIAR) || (pode(AcaoPermissao.VISUALIZAR) && (await this.noPublico(ctx, ator, conteudo))) ? conteudo : null;
  }

  private async eliminar(ctx: ContextoTransacao, alvo: AlvoRemocao, quando: Date): Promise<void> {
    if (alvo.alvo === AlvoRemocaoImagem.VIDEO) {
      if (alvo.anexoId !== null) await this.d.fotosAlbum.eliminarAnexo(ctx, alvo.anexoId);
      return this.d.conteudos.excluir(ctx, alvo.conteudoId, quando);
    }
    const fotos = alvo.alvo === AlvoRemocaoImagem.FOTO_ALBUM ? this.d.fotosAlbum : this.d.fotosEvento;
    await fotos.excluir(ctx, alvo.internoId);
  }

  private async encerrarLgpd(ctx: ContextoTransacao, ator: UsuarioAutenticado, solicitacaoId: Id | null, e: AnalisarRemocaoEntrada, quando: Date): Promise<void> {
    const solicitacao = solicitacaoId === null ? null : await this.d.lgpd.buscarSolicitacao(ctx, solicitacaoId);
    // O DPO pode já tê-la encerrado por conta própria.
    if (!solicitacao || !LGPD_PENDENTES.includes(solicitacao.status)) return;
    await this.d.lgpd.atualizarSolicitacao(ctx, solicitacao.id, {
      status: e.aceitar ? StatusSolicitacaoLgpd.ATENDIDA : StatusSolicitacaoLgpd.NEGADA,
      responsavelId: ator.usuarioId,
      resposta: e.resposta,
      respondidaEm: quando,
    });
  }
}

function linkDoConteudo(a: AlvoRemocao): string {
  if (a.tipo === TipoConteudo.EVENTO) return `/eventos/${a.conteudoId}`;
  return a.tipo === TipoConteudo.ALBUM ? `/galerias/albuns/${a.conteudoId}` : `/galerias/videos/${a.conteudoId}`;
}

function pedidoDto(p: PedidoRegistro): PedidoRemocaoDto {
  return {
    id: p.id,
    alvo: p.alvo,
    alvo_id: p.alvoId,
    conteudo_id: p.conteudoId,
    conteudo_titulo: p.conteudoTitulo,
    solicitante: p.solicitante,
    motivo: p.motivo,
    base_legal: p.baseLegal,
    status: p.status,
    solicitacao_lgpd_id: p.solicitacaoLgpdId,
    resposta: p.resposta,
    analisado_em: p.analisadoEm?.toISOString() ?? null,
    criado_em: p.criadoEm.toISOString(),
  };
}
