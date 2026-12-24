import {
  feedSchema,
  publicacaoSchema,
  type CriarPublicacaoEntrada,
  type FeedDto,
  type PublicacaoDto,
} from '@master-intra/contratos';
import { clienteHttp } from '@/servicos/clienteHttp';

/** RF-SOC-04 / RF-INI-08: feed por cursor (tela completa na wave 11). */
export async function buscarFeed(cursor?: string, limite = 10, usuarioId?: number): Promise<FeedDto> {
  const params: Record<string, string | number> = { limite };
  if (cursor) params['cursor'] = cursor;
  if (usuarioId !== undefined) params['usuario_id'] = usuarioId;
  const { data } = await clienteHttp.get<unknown>('/social/feed', { params });
  return feedSchema.parse(data);
}

export async function publicar(entrada: CriarPublicacaoEntrada): Promise<PublicacaoDto> {
  const { data } = await clienteHttp.post<unknown>('/social/publicacoes', entrada);
  return publicacaoSchema.parse(data);
}
