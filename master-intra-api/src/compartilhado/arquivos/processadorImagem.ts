import sharp from 'sharp';

const LADO_MINIATURA = 480;
/** Barra imagens-bomba: 60 megapixels cobrem câmeras comuns. */
const LIMITE_PIXELS = 60_000_000;

export interface ImagemProcessada {
  /** Mesma imagem e formato, orientada e sem EXIF/GPS/XMP/IPTC (RN-GAL-01). */
  conteudo: Buffer;
  tipoMime: string;
  largura: number;
  altura: number;
  miniatura: Buffer;
  tipoMimeMiniatura: string;
}

/** Imagem ilegível ou de formato não aceito: falha definitiva, sem nova tentativa automática. */
export class ErroImagemInvalida extends Error {}

export interface ProcessadorImagem {
  processar(original: Buffer): Promise<ImagemProcessada>;
}

const FORMATOS = { jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp' } as const;
type Formato = keyof typeof FORMATOS;
const formatoAceito = (f: string | undefined): f is Formato => f !== undefined && f in FORMATOS;

/** Adaptador `sharp`: regrava os pixels e não copia metadados (padrão da biblioteca). */
export class ProcessadorImagemSharp implements ProcessadorImagem {
  async processar(original: Buffer): Promise<ImagemProcessada> {
    try {
      const opcoes = { failOn: 'error', limitInputPixels: LIMITE_PIXELS } as const;
      const { format } = await sharp(original, opcoes).metadata();
      if (!formatoAceito(format)) throw new ErroImagemInvalida('Use uma imagem JPG, PNG ou WEBP.');
      const limpa = await sharp(original, opcoes).rotate().toFormat(format, { quality: 90 }).toBuffer({ resolveWithObject: true });
      const miniatura = await sharp(limpa.data, opcoes)
        .resize({ width: LADO_MINIATURA, height: LADO_MINIATURA, fit: 'inside', withoutEnlargement: true })
        .webp({ quality: 78 })
        .toBuffer();
      return {
        conteudo: limpa.data,
        tipoMime: FORMATOS[format],
        largura: limpa.info.width,
        altura: limpa.info.height,
        miniatura,
        tipoMimeMiniatura: 'image/webp',
      };
    } catch (erro) {
      if (erro instanceof ErroImagemInvalida) throw erro;
      throw new ErroImagemInvalida('Não foi possível ler a imagem.');
    }
  }
}
