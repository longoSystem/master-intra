import { StatusAntivirus, type ArquivoDto } from '@master-intra/contratos';

export type TipoPreVisualizacao = 'pdf' | 'imagem' | 'video' | 'texto' | 'outro';

export function tipoPreVisualizacaoArquivo(mime: string): TipoPreVisualizacao {
  const normalizado = mime.toLowerCase();
  if (normalizado === 'application/pdf') return 'pdf';
  if (normalizado.startsWith('image/')) return 'imagem';
  if (normalizado.startsWith('video/')) return 'video';
  if (normalizado.startsWith('text/')) return 'texto';
  return 'outro';
}

export function arquivoDisponivelParaLeitura(arquivo: Pick<ArquivoDto, 'status_antivirus'>): boolean {
  return (
    arquivo.status_antivirus === StatusAntivirus.LIMPO ||
    arquivo.status_antivirus === StatusAntivirus.NAO_VERIFICADO
  );
}

export function validarNomeItemArquivo(nome: string): boolean {
  const limpo = nome.trim();
  if (limpo.length === 0) return false;
  return !/[\\/:*?"<>|\p{Cc}]/u.test(limpo);
}
