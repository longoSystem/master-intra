import type { Component } from 'vue';
import { AlertOctagon, CircleCheck, Clock, Inbox, Megaphone, XCircle } from 'lucide-vue-next';
import type { GravidadeIncidente, StatusIncidenteLgpd, StatusSolicitacaoLgpd } from '@master-intra/contratos';

export type TomStatusLgpd = 'info' | 'alerta' | 'sucesso' | 'perigo' | 'neutro';

/** Status sempre com ícone + texto (nunca só cor). */
export const VISUAL_SOLICITACAO: Readonly<Record<StatusSolicitacaoLgpd, { tom: TomStatusLgpd; icone: Component }>> = {
  ABERTA: { tom: 'info', icone: Inbox },
  EM_ANALISE: { tom: 'alerta', icone: Clock },
  ATENDIDA: { tom: 'sucesso', icone: CircleCheck },
  NEGADA: { tom: 'perigo', icone: XCircle },
  CANCELADA: { tom: 'neutro', icone: XCircle },
};

export const VISUAL_INCIDENTE: Readonly<Record<StatusIncidenteLgpd, { tom: TomStatusLgpd; icone: Component }>> = {
  ABERTO: { tom: 'perigo', icone: AlertOctagon },
  EM_ANALISE: { tom: 'alerta', icone: Clock },
  COMUNICADO: { tom: 'info', icone: Megaphone },
  ENCERRADO: { tom: 'sucesso', icone: CircleCheck },
};

export const TOM_GRAVIDADE: Readonly<Record<GravidadeIncidente, TomStatusLgpd>> = {
  BAIXA: 'neutro',
  MEDIA: 'info',
  ALTA: 'alerta',
  CRITICA: 'perigo',
};
