import { createHash, randomUUID } from 'node:crypto';
import { StatusAntivirus, TipoConteudo, type Id } from '@master-intra/contratos';
import type { ArmazenamentoArquivos, ContextoTransacao, Relogio } from '../../compartilhado/ports/index.js';
import type { RepositorioConteudos } from '../comum/conteudos.js';
import type { RepositorioComum } from '../comum/ports.js';
import type { RepositorioSocial } from '../social/ports.js';
import type { DivulgadorFeed } from './ports.js';

export interface DependenciasDivulgador {
  social: RepositorioSocial;
  conteudos: RepositorioConteudos;
  anexos: RepositorioComum;
  armazenamento: ArmazenamentoArquivos;
  relogio: Relogio;
}

/** RF-EVE-12: publica o sorteio na linha do tempo, idempotente pela chave. */
export class DivulgadorFeedSocial implements DivulgadorFeed {
  constructor(private readonly d: DependenciasDivulgador) {}

  async divulgar(ctx: ContextoTransacao, p: Parameters<DivulgadorFeed['divulgar']>[1]): Promise<void> {
    if (await this.d.social.existeChaveAutomatica(ctx, p.chave)) return;
    const id = await this.d.social.criar(ctx, {
      autorId: p.autorId,
      alvoId: null,
      texto: p.texto,
      mencoes: [],
      regra: p.regra,
      publicadoEm: this.d.relogio.agora(),
      chaveAutomatica: p.chave,
    });
    if (p.imagemChave !== null) await this.copiarImagem(ctx, p.imagemChave, id, p.autorId);
  }

  /** Cópia própria da publicação: a chave de armazenamento é única e a capa pode ser trocada depois. */
  private async copiarImagem(ctx: ContextoTransacao, origem: string, publicacaoId: Id, autorId: Id): Promise<void> {
    const capa = await this.d.conteudos.anexoPorChave(ctx, origem);
    if (capa?.status_antivirus !== StatusAntivirus.LIMPO && capa?.status_antivirus !== StatusAntivirus.NAO_VERIFICADO) return;
    const chave = `anexos/${ctx.empresaId}/${randomUUID()}.${origem.split('.').pop() ?? 'img'}`;
    const conteudo = await this.d.armazenamento.ler(origem);
    await this.d.armazenamento.salvar(chave, conteudo, capa.mime_real);
    await this.d.anexos.criarAnexo(ctx, {
      recursoTipo: TipoConteudo.PUBLICACAO_SOCIAL,
      recursoId: publicacaoId,
      enviadoPorId: autorId,
      nomeOriginal: capa.nome_original,
      mimeReal: capa.mime_real,
      tamanhoBytes: conteudo.length,
      sha256: createHash('sha256').update(conteudo).digest('hex'),
      chave,
      statusAntivirus: capa.status_antivirus,
    });
  }
}
