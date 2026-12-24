/** Tema em runtime a partir da configuração da empresa (RNF-USA-06, RF-ADM-07). */

export interface Rgb {
  readonly r: number;
  readonly g: number;
  readonly b: number;
}

export interface TemaEmpresa {
  readonly corPrimaria: string;
  readonly corDestaque: string;
}

/** Padrão do MasterIntra (INDICE_VISUAL_REFERENCIAS §1). */
export const TEMA_PADRAO: TemaEmpresa = { corPrimaria: '#4338CA', corDestaque: '#0D9488' };

/** Contraste mínimo WCAG AA para texto normal. */
export const CONTRASTE_MINIMO = 4.5;

const BRANCO: Rgb = { r: 255, g: 255, b: 255 };

export function hexParaRgb(hex: string): Rgb | null {
  const limpo = hex.trim().replace(/^#/, '');
  const completo = limpo.length === 3 ? limpo.split('').map((c) => c + c).join('') : limpo;
  if (!/^[0-9a-fA-F]{6}$/.test(completo)) return null;
  const valor = Number.parseInt(completo, 16);
  return { r: (valor >> 16) & 255, g: (valor >> 8) & 255, b: valor & 255 };
}

function canal(c: number): number {
  const s = c / 255;
  return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
}

export function luminancia({ r, g, b }: Rgb): number {
  return 0.2126 * canal(r) + 0.7152 * canal(g) + 0.0722 * canal(b);
}

export function razaoContraste(a: Rgb, b: Rgb): number {
  const [claro, escuro] = [luminancia(a), luminancia(b)].sort((x, y) => y - x) as [number, number];
  return (claro + 0.05) / (escuro + 0.05);
}

/** Mistura `cor` com `alvo` (0 = cor, 1 = alvo). */
export function misturar(cor: Rgb, alvo: Rgb, peso: number): Rgb {
  const m = (x: number, y: number): number => Math.round(x + (y - x) * peso);
  return { r: m(cor.r, alvo.r), g: m(cor.g, alvo.g), b: m(cor.b, alvo.b) };
}

/** Escurece a cor até atingir contraste AA com o branco (texto branco sobre a cor e cor sobre branco). */
export function garantirContraste(cor: Rgb): Rgb {
  let atual = cor;
  for (let passo = 0; passo < 20 && razaoContraste(atual, BRANCO) < CONTRASTE_MINIMO; passo++) {
    atual = misturar(atual, { r: 0, g: 0, b: 0 }, 0.08);
  }
  return atual;
}

export function rgbParaVariavel({ r, g, b }: Rgb): string {
  return `${r} ${g} ${b}`;
}

/** Calcula as variáveis CSS do tema, corrigindo cores sem contraste suficiente. */
export function variaveisTema(tema: TemaEmpresa): Record<string, string> {
  const primaria = garantirContraste(hexParaRgb(tema.corPrimaria) ?? (hexParaRgb(TEMA_PADRAO.corPrimaria) as Rgb));
  const destaque = garantirContraste(hexParaRgb(tema.corDestaque) ?? (hexParaRgb(TEMA_PADRAO.corDestaque) as Rgb));
  return {
    '--cor-primaria': rgbParaVariavel(primaria),
    '--cor-primaria-forte': rgbParaVariavel(misturar(primaria, { r: 0, g: 0, b: 0 }, 0.18)),
    '--cor-primaria-suave': rgbParaVariavel(misturar(primaria, BRANCO, 0.92)),
    '--cor-destaque': rgbParaVariavel(destaque),
    '--cor-destaque-suave': rgbParaVariavel(misturar(destaque, BRANCO, 0.93)),
  };
}

export function aplicarTema(tema: TemaEmpresa, alvo: HTMLElement = document.documentElement): void {
  for (const [nome, valor] of Object.entries(variaveisTema(tema))) alvo.style.setProperty(nome, valor);
}
