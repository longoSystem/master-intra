/** Formatações e máscaras exclusivas da tela (a API recebe e devolve dados limpos). */

/** RN-INI-02: contadores acima de 99 aparecem como "99+". */
export function formatarContador(valor: number): string {
  if (!Number.isFinite(valor) || valor <= 0) return '0';
  return valor > 99 ? '99+' : String(Math.floor(valor));
}

/** Fuso padrão da unidade quando ainda não houver preferência (RN-GER-04). */
export const FUSO_PADRAO = 'America/Sao_Paulo';

export function formatarDataHora(iso: string | null | undefined, fuso: string = FUSO_PADRAO): string {
  if (!iso) return '';
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) return '';
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeStyle: 'short', timeZone: fuso }).format(data);
}

export function formatarData(iso: string | null | undefined, fuso: string = FUSO_PADRAO): string {
  if (!iso) return '';
  const data = new Date(iso);
  if (Number.isNaN(data.getTime())) return '';
  return new Intl.DateTimeFormat('pt-BR', { dateStyle: 'short', timeZone: fuso }).format(data);
}

/** "há 5 min", "há 2 h", senão data curta. */
export function formatarRelativo(iso: string, agora: Date = new Date(), fuso: string = FUSO_PADRAO): string {
  const data = new Date(iso);
  const segundos = Math.round((agora.getTime() - data.getTime()) / 1000);
  if (Number.isNaN(segundos)) return '';
  const rtf = new Intl.RelativeTimeFormat('pt-BR', { numeric: 'auto', style: 'short' });
  if (segundos < 60) return rtf.format(-Math.max(segundos, 0), 'second');
  if (segundos < 3600) return rtf.format(-Math.floor(segundos / 60), 'minute');
  if (segundos < 86_400) return rtf.format(-Math.floor(segundos / 3600), 'hour');
  if (segundos < 7 * 86_400) return rtf.format(-Math.floor(segundos / 86_400), 'day');
  return formatarData(iso, fuso);
}

export function somenteDigitos(valor: string): string {
  return valor.replace(/\D/g, '');
}

/** Aplica um padrão em que `#` representa um dígito. */
export function aplicarMascara(valor: string, padrao: string): string {
  const digitos = somenteDigitos(valor);
  let saida = '';
  let i = 0;
  for (const simbolo of padrao) {
    if (i >= digitos.length) break;
    if (simbolo === '#') {
      saida += digitos[i];
      i++;
    } else {
      saida += simbolo;
    }
  }
  return saida;
}

export const MASCARAS = {
  CPF: '###.###.###-##',
  TELEFONE_FIXO: '(##) ####-####',
  CELULAR: '(##) #####-####',
  CEP: '#####-###',
} as const;
export type TipoMascara = 'CPF' | 'TELEFONE' | 'CEP';

export function mascarar(valor: string, tipo: TipoMascara): string {
  if (tipo === 'CPF') return aplicarMascara(valor, MASCARAS.CPF);
  if (tipo === 'CEP') return aplicarMascara(valor, MASCARAS.CEP);
  return aplicarMascara(valor, somenteDigitos(valor).length > 10 ? MASCARAS.CELULAR : MASCARAS.TELEFONE_FIXO);
}

export const TAMANHO_MAXIMO_MASCARA: Record<TipoMascara, number> = { CPF: 11, TELEFONE: 11, CEP: 8 };

/** Iniciais para avatar sem foto (RF-PER-01). */
export function iniciais(nome: string): string {
  const partes = nome.trim().split(/\s+/).filter(Boolean);
  const primeira = partes[0]?.[0] ?? '';
  const ultima = partes.length > 1 ? (partes[partes.length - 1]?.[0] ?? '') : '';
  return (primeira + ultima).toUpperCase() || '?';
}

/** Paleta com contraste AA para texto branco. */
const CORES_AVATAR = ['#4338CA', '#0F766E', '#B45309', '#BE123C', '#6D28D9', '#0369A1', '#15803D', '#A21CAF'] as const;

/** Cor estável derivada do nome. */
export function corAvatar(semente: string): string {
  let hash = 0;
  for (const ch of semente) hash = (hash * 31 + ch.charCodeAt(0)) >>> 0;
  return CORES_AVATAR[hash % CORES_AVATAR.length] ?? CORES_AVATAR[0];
}

export function formatarTamanhoArquivo(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}

/** Data civil AAAA-MM-DD exibida como DD/MM/AAAA sem conversão de fuso. */
export function formatarDataCivil(data: string | null | undefined): string {
  const partes = /^(\d{4})-(\d{2})-(\d{2})/.exec(data ?? '');
  return partes ? `${partes[3]}/${partes[2]}/${partes[1]}` : '';
}
