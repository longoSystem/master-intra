import { extrairErro } from '@/servicos/erros';

/** Formata minutos desde 00:00 no fuso da unidade como HH:mm. */
export function formatarMinutosHora(minutos: number): string {
  const clamped = Math.max(0, Math.min(1440, Math.floor(minutos)));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/** Converte HH:mm em minutos desde 00:00. */
export function converterHoraParaMinutos(hora: string): number | null {
  const match = /^(\d{2}):(\d{2})$/.exec(hora.trim());
  if (!match) return null;
  const h = Number(match[1]);
  const m = Number(match[2]);
  if (h < 0 || h > 24 || m < 0 || m > 59 || (h === 24 && m > 0)) return null;
  return h * 60 + m;
}

/** CA-03: detecta conflito 409 quando outra pessoa confirmou o mesmo horário antes. */
export function ehConflitoReserva(erro: unknown): boolean {
  return extrairErro(erro).status === 409;
}

/** Valida se a repetição possui data final válida (>= data inicial). */
export function validarRepeticaoReserva(dataInicial: string, repetir: boolean, dataFinal: string | null): string | null {
  if (!repetir) return null;
  if (!dataFinal) return 'Informe a data final da repetição.';
  if (dataFinal < dataInicial) return 'A data final da repetição deve ser igual ou posterior à data inicial.';
  return null;
}

export function mesAtualIso(agora: Date = new Date()): string {
  const ano = agora.getFullYear();
  const mes = String(agora.getMonth() + 1).padStart(2, '0');
  return `${ano}-${mes}`;
}

export function hojeCivilIso(agora: Date = new Date()): string {
  const ano = agora.getFullYear();
  const mes = String(agora.getMonth() + 1).padStart(2, '0');
  const dia = String(agora.getDate()).padStart(2, '0');
  return `${ano}-${mes}-${dia}`;
}

export function somarMesIso(mesIso: string, delta: number): string {
  const match = /^(\d{4})-(\d{2})$/.exec(mesIso);
  if (!match) return mesAtualIso();
  const d = new Date(Number(match[1]), Number(match[2]) - 1 + delta, 1);
  return mesAtualIso(d);
}
