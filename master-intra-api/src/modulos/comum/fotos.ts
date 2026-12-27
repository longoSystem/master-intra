import { createHash, randomUUID } from 'node:crypto';
import { calcularPaginacaoMeta, StatusAntivirus, StatusProcessamentoMidia, type FotoDto, type Id, type PaginacaoEntrada, type ProgressoFotosDto, type ReferenciaDto, type TipoConteudo } from '@master-intra/contratos';
import type { UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroImagemInvalida, type ProcessadorImagem } from '../../compartilhado/arquivos/processadorImagem.js';
import { ErroNaoEncontrado, ErroValidacao } from '../../compartilhado/erros/index.js';
import type { ManipuladorTarefa } from '../../compartilhado/fila/worker.js';
import type { ArmazenamentoArquivos, ContextoTransacao, FilaTarefas, Relogio, ResultadoPaginado } from '../../compartilhado/ports/index.js';
import type { PaginaRegistros } from '../../compartilhado/utilitarios/listagem.js';
import { exigirImagem, lerImagem, type RepositorioConteudos } from './conteudos.js';
import type { RepositorioComum } from './ports.js';
import type { ArquivoParaDownload } from './servicoAnexos.js';

export interface FotoRegistro {
  id: Id;
  /** Id interno do álbum ou do evento. */
  donoId: Id;
  anexoId: Id;
  enviadaPor: ReferenciaDto;
  miniaturaChave: string | null;
  legenda: string | null;
  largura: number | null;
  altura: number | null;
  status: StatusProcessamentoMidia;
  erro: string | null;
  ocultada: boolean;
}

export interface FotoProcessada {
  anexoId: Id;
  chave: string;
  tamanhoBytes: number;
  sha256: string;
  miniaturaChave: string;
  largura: number;
  altura: number;
  quando: Date;
}

/** Fotos de álbum e de evento: mesmo ciclo de vida, tabelas diferentes. */
export interface RepositorioFotos {
  adicionar(ctx: ContextoTransacao, donoId: Id, anexoId: Id, enviadaPorId: Id): Promise<Id>;
  buscar(ctx: ContextoTransacao, id: Id): Promise<FotoRegistro | null>;
  /** `leitorId` nulo = gestão; senão só processadas e visíveis, mais as pendentes do próprio leitor. */
  listar(ctx: ContextoTransacao, donoId: Id, leitorId: Id | null, pagina: PaginacaoEntrada): Promise<PaginaRegistros<FotoRegistro>>;
  progresso(ctx: ContextoTransacao, donoId: Id): Promise<ProgressoFotosDto>;
  naoProcessadas(ctx: ContextoTransacao, donoId: Id): Promise<Id[]>;
  idsDoDono(ctx: ContextoTransacao, donoId: Id): Promise<Id[]>;
  /** Troca o arquivo do anexo pelo limpo e grava miniatura e situação. */
  concluir(ctx: ContextoTransacao, id: Id, foto: FotoProcessada): Promise<void>;
  definirStatus(ctx: ContextoTransacao, id: Id, status: StatusProcessamentoMidia, erro: string | null): Promise<void>;
  legendar(ctx: ContextoTransacao, id: Id, legenda: string | null): Promise<void>;
  excluir(ctx: ContextoTransacao, id: Id, quando: Date): Promise<void>;
}

export const TAREFA_REMOVER_ARQUIVO = 'arquivo.remover';
const MIMES_FOTO: readonly string[] = ['image/jpeg', 'image/png', 'image/webp'];

export interface DependenciasFotos {
  repo: RepositorioFotos;
  conteudos: RepositorioConteudos;
  anexos: RepositorioComum;
  armazenamento: ArmazenamentoArquivos;
  imagens: ProcessadorImagem;
  fila: FilaTarefas;
  relogio: Relogio;
}

/**
 * Envio múltiplo, processamento assíncrono e leitura de fotos (RF-GAL-08, RN-GAL-01).
 * O acesso ao álbum/evento é decidido por quem chama; o original nunca é servido.
 */
export class ServicoFotos {
  constructor(
    private readonly d: DependenciasFotos,
    private readonly tipo: TipoConteudo,
    readonly tarefa: string,
  ) {}

  async anexar(ctx: ContextoTransacao, ator: UsuarioAutenticado, conteudoId: Id, donoId: Id, anexoIds: readonly Id[]): Promise<void> {
    for (const anexoId of anexoIds) {
      const anexo = await exigirImagem(this.d.anexos, ctx, ator, anexoId, 'anexo_ids');
      const aceita = MIMES_FOTO.includes(anexo.mime_real) && (await this.d.conteudos.vincularAnexo(ctx, anexoId, this.tipo, conteudoId, ator.usuarioId));
      if (!aceita) throw new ErroValidacao(undefined, { anexo_ids: ['Use fotos JPG, PNG ou WEBP ainda não utilizadas'] });
      await this.enfileirar(ctx, await this.d.repo.adicionar(ctx, donoId, anexoId, ator.usuarioId));
    }
  }

  async listar(ctx: ContextoTransacao, donoId: Id, leitorId: Id | null, q: PaginacaoEntrada): Promise<ResultadoPaginado<FotoDto>> {
    const { itens, total } = await this.d.repo.listar(ctx, donoId, leitorId, q);
    return { itens: itens.map(fotoDto), paginacao: calcularPaginacaoMeta(q, total) };
  }

  progresso(ctx: ContextoTransacao, donoId: Id): Promise<ProgressoFotosDto> {
    return this.d.repo.progresso(ctx, donoId);
  }

  async exigir(ctx: ContextoTransacao, donoId: Id, fotoId: Id): Promise<FotoRegistro> {
    const foto = await this.d.repo.buscar(ctx, fotoId);
    if (foto?.donoId !== donoId) throw new ErroNaoEncontrado('Foto não encontrada.');
    return foto;
  }

  async ler(ctx: ContextoTransacao, donoId: Id, fotoId: Id, gestor: boolean, miniatura: boolean): Promise<ArquivoParaDownload> {
    const foto = await this.exigir(ctx, donoId, fotoId);
    if (foto.status !== StatusProcessamentoMidia.PROCESSADA || (foto.ocultada && !gestor)) throw new ErroNaoEncontrado('Foto não encontrada.');
    if (!miniatura || foto.miniaturaChave === null) return lerImagem(await this.d.anexos.buscarAnexo(ctx, foto.anexoId), this.d.armazenamento);
    return { nome: `foto-${foto.id}.webp`, tipoMime: 'image/webp', conteudo: await this.d.armazenamento.ler(foto.miniaturaChave) };
  }

  async legendar(ctx: ContextoTransacao, donoId: Id, fotoId: Id, legenda: string | null): Promise<FotoDto> {
    const foto = await this.exigir(ctx, donoId, fotoId);
    await this.d.repo.legendar(ctx, fotoId, legenda);
    return fotoDto({ ...foto, legenda });
  }

  /** Exclusão lógica dos registros; o arquivo e a miniatura são apagados em seguida pela fila. */
  async excluir(ctx: ContextoTransacao, fotoId: Id): Promise<void> {
    const foto = await this.d.repo.buscar(ctx, fotoId);
    if (!foto) return;
    await this.d.repo.excluir(ctx, foto.id, this.d.relogio.agora());
    await this.eliminarAnexo(ctx, foto.anexoId);
    if (foto.miniaturaChave !== null) await this.removerArquivo(ctx, foto.miniaturaChave);
  }

  async excluirTodas(ctx: ContextoTransacao, donoId: Id): Promise<void> {
    for (const id of await this.d.repo.idsDoDono(ctx, donoId)) await this.excluir(ctx, id);
  }

  /** Imagem de pessoas não espera o prazo de guarda; a linha do anexo fica, pois a mídia a referencia. */
  async eliminarAnexo(ctx: ContextoTransacao, anexoId: Id): Promise<void> {
    const anexo = await this.d.anexos.buscarAnexo(ctx, anexoId);
    if (!anexo) return;
    await this.d.anexos.excluirAnexo(ctx, anexoId, this.d.relogio.agora());
    await this.removerArquivo(ctx, anexo.chave);
  }

  /** Reenfileira falhas e pendências paradas; processar é idempotente. */
  async reprocessar(ctx: ContextoTransacao, donoId: Id): Promise<ProgressoFotosDto> {
    for (const id of await this.d.repo.naoProcessadas(ctx, donoId)) {
      await this.d.repo.definirStatus(ctx, id, StatusProcessamentoMidia.PENDENTE, null);
      await this.enfileirar(ctx, id);
    }
    return this.progresso(ctx, donoId);
  }

  async processar(ctx: ContextoTransacao, fotoId: Id): Promise<void> {
    const foto = await this.d.repo.buscar(ctx, fotoId);
    if (foto?.status !== StatusProcessamentoMidia.PENDENTE) return;
    const anexo = await this.d.anexos.buscarAnexo(ctx, foto.anexoId);
    if (anexo?.status_antivirus === StatusAntivirus.PENDENTE) throw new Error('foto aguardando antivírus');
    if (!anexo || (anexo.status_antivirus !== StatusAntivirus.LIMPO && anexo.status_antivirus !== StatusAntivirus.NAO_VERIFICADO)) {
      return this.d.repo.definirStatus(ctx, fotoId, StatusProcessamentoMidia.FALHOU, 'Arquivo reprovado na verificação de segurança.');
    }
    try {
      const imagem = await this.d.imagens.processar(await this.d.armazenamento.ler(anexo.chave));
      const extensao = anexo.chave.split('.').pop() ?? 'img';
      const chave = `anexos/${ctx.empresaId}/${randomUUID()}.${extensao}`;
      const miniaturaChave = `anexos/${ctx.empresaId}/${randomUUID()}.webp`;
      await this.d.armazenamento.salvar(chave, imagem.conteudo, imagem.tipoMime);
      await this.d.armazenamento.salvar(miniaturaChave, imagem.miniatura, imagem.tipoMimeMiniatura);
      await this.d.repo.concluir(ctx, fotoId, {
        anexoId: foto.anexoId,
        chave,
        tamanhoBytes: imagem.conteudo.length,
        sha256: createHash('sha256').update(imagem.conteudo).digest('hex'),
        miniaturaChave,
        largura: imagem.largura,
        altura: imagem.altura,
        quando: this.d.relogio.agora(),
      });
      // Só depois do commit: se a transação falhar, o banco ainda aponta para o original.
      await this.removerArquivo(ctx, anexo.chave);
    } catch (erro) {
      if (!(erro instanceof ErroImagemInvalida)) throw erro;
      await this.d.repo.definirStatus(ctx, fotoId, StatusProcessamentoMidia.FALHOU, erro.message);
    }
  }

  private async removerArquivo(ctx: ContextoTransacao, chave: string): Promise<void> {
    await this.d.fila.enfileirar(ctx, { tipo: TAREFA_REMOVER_ARQUIVO, carga: { chave } });
  }

  private async enfileirar(ctx: ContextoTransacao, fotoId: Id): Promise<void> {
    await this.d.fila.enfileirar(ctx, { tipo: this.tarefa, carga: { foto_id: fotoId } });
  }
}

export function fotoDto(f: FotoRegistro): FotoDto {
  return {
    id: f.id,
    legenda: f.legenda,
    status_processamento: f.status,
    erro: f.erro,
    largura: f.largura,
    altura: f.altura,
    enviada_por: f.enviadaPor,
    ocultada: f.ocultada,
  };
}

export function manipuladorFotos(servico: ServicoFotos): [string, ManipuladorTarefa] {
  return [
    servico.tarefa,
    (ctx, carga) => {
      const id = carga['foto_id'];
      if (typeof id !== 'number') throw new Error('carga inválida: foto_id');
      return servico.processar(ctx, id);
    },
  ];
}

export function manipuladorRemoverArquivo(armazenamento: ArmazenamentoArquivos): [string, ManipuladorTarefa] {
  return [
    TAREFA_REMOVER_ARQUIVO,
    async (ctx, carga) => {
      const chave = carga['chave'];
      if (typeof chave !== 'string' || !chave.startsWith(`anexos/${ctx.empresaId}/`)) throw new Error('carga inválida: chave');
      await armazenamento.remover(chave);
    },
  ];
}
