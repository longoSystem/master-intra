import { mkdir, readFile, rm, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { ArmazenamentoArquivos, ArquivoArmazenado } from '../ports/index.js';

/** Driver `local_private`: arquivos fora da pasta pública; chave nunca vira caminho arbitrário. */
export class ArmazenamentoLocalPrivado implements ArmazenamentoArquivos {
  private readonly raiz: string;

  constructor(diretorio: string) {
    this.raiz = path.resolve(diretorio);
  }

  private caminho(chave: string): string {
    if (!/^[a-z0-9][a-z0-9/_.-]{0,250}$/i.test(chave) || chave.includes('..')) throw new Error('Chave de armazenamento inválida');
    const destino = path.resolve(this.raiz, chave);
    if (!destino.startsWith(this.raiz + path.sep)) throw new Error('Chave de armazenamento fora da raiz');
    return destino;
  }

  async salvar(chave: string, conteudo: Buffer, tipoMime: string): Promise<ArquivoArmazenado> {
    const destino = this.caminho(chave);
    await mkdir(path.dirname(destino), { recursive: true });
    await writeFile(destino, conteudo, { flag: 'wx', mode: 0o600 });
    return { chave, tamanhoBytes: conteudo.length, tipoMime };
  }

  ler(chave: string): Promise<Buffer> {
    return readFile(this.caminho(chave));
  }

  async remover(chave: string): Promise<void> {
    await rm(this.caminho(chave), { force: true });
  }
}
