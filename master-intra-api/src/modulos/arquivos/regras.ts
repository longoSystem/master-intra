import { BeneficiarioArquivo, CategoriaArquivo, NivelPermissaoArquivo, type Id, type PermissaoArquivoDto } from '@master-intra/contratos';
import type { PerfilVisibilidade } from '../../compartilhado/visibilidade/servicoVisibilidade.js';
import type { ArquivoRegistro, PastaRegistro } from './ports.js';

const ORDEM: readonly NivelPermissaoArquivo[] = [NivelPermissaoArquivo.VER, NivelPermissaoArquivo.BAIXAR, NivelPermissaoArquivo.EDITAR, NivelPermissaoArquivo.GERENCIAR];
/** O tsvector do PostgreSQL tem teto de 1 MB. */
const LIMITE_TEXTO = 200_000;

export const atende = (nivel: NivelPermissaoArquivo, minimo: NivelPermissaoArquivo): boolean => ORDEM.indexOf(nivel) >= ORDEM.indexOf(minimo);

export function beneficia(p: PermissaoArquivoDto, perfil: PerfilVisibilidade): boolean {
  switch (p.beneficiario) {
    case BeneficiarioArquivo.TODOS:
      return true;
    case BeneficiarioArquivo.USUARIO:
      return p.beneficiario_id === perfil.usuarioId;
    case BeneficiarioArquivo.DEPARTAMENTO:
      return p.beneficiario_id !== null && p.beneficiario_id === perfil.departamentoId;
    case BeneficiarioArquivo.CARGO:
      return p.beneficiario_id !== null && p.beneficiario_id === perfil.cargoId;
    case BeneficiarioArquivo.SEGMENTO:
      return p.beneficiario_id !== null && perfil.segmentoIds.includes(p.beneficiario_id);
  }
}

/** Maior nível entre as permissões que alcançam a pessoa. */
export function maiorNivel(permissoes: readonly PermissaoArquivoDto[], perfil: PerfilVisibilidade): NivelPermissaoArquivo | null {
  let maior: NivelPermissaoArquivo | null = null;
  for (const p of permissoes) if (beneficia(p, perfil) && (maior === null || atende(p.nivel, maior))) maior = p.nivel;
  return maior;
}

/**
 * RN-ARQ-01: a pasta herda da pasta acima até a primeira que redefine as permissões (ou a raiz).
 * Quem criou uma pasta desse trecho gerencia o que há nela. `perfil` nulo = gestão do módulo.
 */
export class AcessoArquivos {
  private readonly porId: Map<Id, PastaRegistro>;
  private readonly niveis = new Map<Id, NivelPermissaoArquivo | null>();

  constructor(
    readonly pastas: readonly PastaRegistro[],
    readonly perfil: PerfilVisibilidade | null,
  ) {
    this.porId = new Map(pastas.map((p) => [p.id, p]));
  }

  obter(id: Id): PastaRegistro | null {
    return this.porId.get(id) ?? null;
  }

  nivelPasta(id: Id): NivelPermissaoArquivo | null {
    const calculado = this.niveis.get(id);
    if (calculado !== undefined) return calculado;
    const pasta = this.porId.get(id);
    let nivel: NivelPermissaoArquivo | null = null;
    if (pasta) {
      if (this.perfil === null || pasta.criadoPor.id === this.perfil.usuarioId) nivel = NivelPermissaoArquivo.GERENCIAR;
      else if (pasta.herda && pasta.pastaPaiId !== null) nivel = this.nivelPasta(pasta.pastaPaiId);
      else nivel = maiorNivel(pasta.permissoes, this.perfil);
    }
    this.niveis.set(id, nivel);
    return nivel;
  }

  nivelArquivo(a: Pick<ArquivoRegistro, 'criadoPor' | 'herda' | 'permissoes' | 'pastaId'>): NivelPermissaoArquivo | null {
    if (this.perfil === null || a.criadoPor.id === this.perfil.usuarioId) return NivelPermissaoArquivo.GERENCIAR;
    return a.herda ? this.nivelPasta(a.pastaId) : maiorNivel(a.permissoes, this.perfil);
  }

  visiveis(): Id[] {
    return this.pastas.filter((p) => this.nivelPasta(p.id) !== null).map((p) => p.id);
  }

  /** A pasta e tudo o que está abaixo dela. */
  subarvore(id: Id): Id[] {
    const ids = [id];
    for (let i = 0; i < ids.length; i += 1) for (const p of this.pastas) if (p.pastaPaiId === ids[i]) ids.push(p.id);
    return ids;
  }

  /** Da raiz até a pasta, parando na primeira que a pessoa não vê. */
  caminho(id: Id): PastaRegistro[] {
    const caminho: PastaRegistro[] = [];
    for (let p = this.obter(id); p !== null && this.nivelPasta(p.id) !== null; p = p.pastaPaiId === null ? null : this.obter(p.pastaPaiId)) caminho.unshift(p);
    return caminho;
  }
}

export function categoriaDe(mime: string): CategoriaArquivo {
  if (mime === 'application/pdf') return CategoriaArquivo.PDF;
  if (mime.startsWith('image/')) return CategoriaArquivo.IMAGEM;
  if (mime.startsWith('video/')) return CategoriaArquivo.VIDEO;
  if (mime.startsWith('text/')) return CategoriaArquivo.TEXTO;
  return CategoriaArquivo.OUTRO;
}

export const preVisualizavel = (mime: string): boolean => categoriaDe(mime) !== CategoriaArquivo.OUTRO;

/** RF-ARQ-06: só texto puro e CSV; PDF e Office exigiriam uma biblioteca de extração. */
export function extrairTexto(mime: string, conteudo: Buffer): string | null {
  if (categoriaDe(mime) !== CategoriaArquivo.TEXTO) return null;
  const utf8 = conteudo.toString('utf8');
  return (utf8.includes('\uFFFD') ? conteudo.toString('latin1') : utf8).replaceAll('\0', '').slice(0, LIMITE_TEXTO);
}

export interface Intervalo {
  inicio: number;
  /** Inclusivo. */
  fim: number;
}

/** Cabeçalho `Range` de um trecho; `null` = responder inteiro; `INVALIDO` = 416. */
export function lerIntervalo(cabecalho: string | undefined, total: number): Intervalo | null | 'INVALIDO' {
  const m = /^bytes=(\d*)-(\d*)$/.exec(cabecalho ?? '');
  if (!m || (m[1] === '' && m[2] === '')) return null;
  const inicio = m[1] === '' ? Math.max(0, total - Number(m[2])) : Number(m[1]);
  const fim = m[1] === '' || m[2] === '' ? total - 1 : Math.min(Number(m[2]), total - 1);
  return inicio > fim || inicio >= total ? 'INVALIDO' : { inicio, fim };
}
