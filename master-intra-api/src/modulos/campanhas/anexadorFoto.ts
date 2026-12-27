import { createHash, randomUUID } from 'node:crypto';
import { StatusAntivirus, TipoConteudo, type Id } from '@master-intra/contratos';
import type { ArmazenamentoArquivos, ContextoTransacao } from '../../compartilhado/ports/index.js';
import type { RepositorioComum } from '../comum/ports.js';
import type { AnexadorFoto } from './ports.js';

const MIMES: Readonly<Record<string, string>> = { png: 'image/png', jpg: 'image/jpeg', jpeg: 'image/jpeg', webp: 'image/webp' };

export class AnexadorFotoPerfil implements AnexadorFoto {
  constructor(private readonly d: { anexos: RepositorioComum; armazenamento: ArmazenamentoArquivos }) {}

  /** Cópia própria da publicação: o avatar pode ser trocado depois. Sem o arquivo, a publicação sai sem foto. */
  async anexar(ctx: ContextoTransacao, avatarChave: string, publicacaoId: Id, autorId: Id): Promise<void> {
    const extensao = avatarChave.split('.').pop()?.toLowerCase() ?? '';
    const mime = MIMES[extensao];
    if (mime === undefined) return;
    let conteudo: Buffer;
    try {
      conteudo = await this.d.armazenamento.ler(avatarChave);
    } catch {
      return;
    }
    const chave = `anexos/${ctx.empresaId}/${randomUUID()}.${extensao}`;
    await this.d.armazenamento.salvar(chave, conteudo, mime);
    await this.d.anexos.criarAnexo(ctx, {
      recursoTipo: TipoConteudo.PUBLICACAO_SOCIAL,
      recursoId: publicacaoId,
      enviadoPorId: autorId,
      nomeOriginal: `foto.${extensao}`,
      mimeReal: mime,
      tamanhoBytes: conteudo.length,
      sha256: createHash('sha256').update(conteudo).digest('hex'),
      chave,
      statusAntivirus: StatusAntivirus.NAO_VERIFICADO,
    });
  }
}
