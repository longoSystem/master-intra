import { TipoAutomacaoPublicacao, variaveisDesconhecidas, type VariavelModelo } from '@master-intra/contratos';

export function formatarMinutosParaHora(minutos: number): string {
  const limitado = Math.max(0, Math.min(1439, Math.floor(minutos)));
  const hh = String(Math.floor(limitado / 60)).padStart(2, '0');
  const mm = String(limitado % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

export function converterHoraParaMinutosDia(hora: string): number {
  const partes = /^(\d{2}):(\d{2})$/.exec(hora.trim());
  if (!partes) return 540;
  const h = Number(partes[1]);
  const m = Number(partes[2]);
  if (h < 0 || h > 23 || m < 0 || m > 59) return 540;
  return h * 60 + m;
}

export function inserirVariavelModelo(textoAtual: string, variavel: VariavelModelo): string {
  const marcador = `{{${variavel}}}`;
  if (textoAtual.trim().length === 0) return marcador;
  return `${textoAtual} ${marcador}`;
}

export function validarVariaveisModelo(tipo: TipoAutomacaoPublicacao, titulo: string, html: string): string[] {
  const invalidas = new Set<string>([
    ...variaveisDesconhecidas(tipo, titulo),
    ...variaveisDesconhecidas(tipo, html),
  ]);
  return [...invalidas];
}
