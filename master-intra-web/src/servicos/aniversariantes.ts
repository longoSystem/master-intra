import { z } from 'zod';
import {
  aniversarianteSchema,
  aniversarioContatoSchema,
  aniversarioEmpresaSchema,
  mensagemAniversarioSchema,
  type AniversarianteDto,
  type AniversarioContatoDto,
  type AniversarioEmpresaDto,
  type FiltroAniversariantes,
  type MensagemAniversarioDto,
  type TipoMensagemAniversario,
} from '@master-intra/contratos';
import { clienteHttp } from '@/servicos/clienteHttp';

export interface FiltroPeriodoAniversario {
  readonly filtro: FiltroAniversariantes;
  readonly mes?: number | null;
}

function parametros(f: FiltroPeriodoAniversario): Record<string, string | number> {
  const params: Record<string, string | number> = { filtro: f.filtro };
  if (f.filtro === 'POR_MES' && f.mes) params['mes'] = f.mes;
  return params;
}

/** RF-ANI-01/02 (RN-ANI-01: a API nunca envia ano nem idade). */
export async function listarAniversariantes(f: FiltroPeriodoAniversario): Promise<AniversarianteDto[]> {
  const { data } = await clienteHttp.get<unknown>('/aniversariantes', { params: parametros(f) });
  return z.array(aniversarianteSchema).parse(data);
}

/** RF-ANI-04. */
export async function listarTempoDeCasa(f: FiltroPeriodoAniversario): Promise<AniversarioEmpresaDto[]> {
  const { data } = await clienteHttp.get<unknown>('/aniversariantes/tempo-de-casa', { params: parametros(f) });
  return z.array(aniversarioEmpresaSchema).parse(data);
}

/** RF-ANI-05. */
export async function listarAniversariosContatos(f: FiltroPeriodoAniversario): Promise<AniversarioContatoDto[]> {
  const { data } = await clienteHttp.get<unknown>('/aniversariantes/contatos', { params: parametros(f) });
  return z.array(aniversarioContatoSchema).parse(data);
}

/** RF-ANI-03: a mensagem vira publicação na linha do tempo do homenageado. */
export async function enviarParabens(usuarioId: number, tipo: TipoMensagemAniversario, texto: string): Promise<MensagemAniversarioDto> {
  const { data } = await clienteHttp.post<unknown>(`/aniversariantes/${usuarioId}/mensagens`, { tipo, texto });
  return mensagemAniversarioSchema.parse(data);
}
