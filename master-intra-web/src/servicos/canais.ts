import {
  blogSchema,
  hotsiteSchema,
  newsletterSchema,
  postBlogSchema,
  respostaPaginadaSchema,
  tvItemSchema,
  tvLocalSchema,
  tvPlaylistRespostaSchema,
  tvProgramacaoSchema,
  type BlogDto,
  type CriarPostBlogEntrada,
  type EnviarNewsletterEntrada,
  type HotsiteDto,
  type NewsletterDto,
  type PaginacaoMeta,
  type PostBlogDto,
  type SalvarBlogEntrada,
  type SalvarHotsiteEntrada,
  type SalvarNewsletterEntrada,
  type SalvarTvItemEntrada,
  type SalvarTvLocalEntrada,
  type SalvarTvProgramacaoEntrada,
  type TvItemDto,
  type TvLocalDto,
  type TvPlaylistResposta,
  type TvProgramacaoDto,
} from '@master-intra/contratos';
import { z } from 'zod';
import { clienteHttp } from '@/servicos/clienteHttp';

const tokenDispositivoSchema = z.object({ token: z.string() });

// ---------------------------------------------------------------------------
// Blogs (RF-CAN-02)
// ---------------------------------------------------------------------------

export async function listarBlogs(pagina = 1, termo = ''): Promise<{ itens: BlogDto[]; paginacao: PaginacaoMeta }> {
  const params: Record<string, string | number> = { pagina, por_pagina: 20 };
  if (termo.trim()) params['termo'] = termo.trim();
  const { data } = await clienteHttp.get<unknown>('/canais/blogs', { params });
  return respostaPaginadaSchema(blogSchema).parse(data);
}

export async function criarBlog(entrada: SalvarBlogEntrada): Promise<BlogDto> {
  const { data } = await clienteHttp.post<unknown>('/canais/blogs', entrada);
  return blogSchema.parse(data);
}

export async function atualizarBlog(id: number, entrada: SalvarBlogEntrada): Promise<BlogDto> {
  const { data } = await clienteHttp.put<unknown>(`/canais/blogs/${id}`, entrada);
  return blogSchema.parse(data);
}

export async function listarPostsBlog(blogId: number, pagina = 1): Promise<{ itens: PostBlogDto[]; paginacao: PaginacaoMeta }> {
  const { data } = await clienteHttp.get<unknown>(`/canais/blogs/${blogId}/posts`, { params: { pagina, por_pagina: 20 } });
  return respostaPaginadaSchema(postBlogSchema).parse(data);
}

export async function publicarPostBlog(blogId: number, entrada: CriarPostBlogEntrada): Promise<PostBlogDto> {
  const { data } = await clienteHttp.post<unknown>(`/canais/blogs/${blogId}/posts`, entrada);
  return postBlogSchema.parse(data);
}

// ---------------------------------------------------------------------------
// Hotsites (RF-CAN-03)
// ---------------------------------------------------------------------------

export async function listarHotsites(pagina = 1, termo = ''): Promise<{ itens: HotsiteDto[]; paginacao: PaginacaoMeta }> {
  const params: Record<string, string | number> = { pagina, por_pagina: 20 };
  if (termo.trim()) params['termo'] = termo.trim();
  const { data } = await clienteHttp.get<unknown>('/canais/hotsites', { params });
  return respostaPaginadaSchema(hotsiteSchema).parse(data);
}

export async function criarHotsite(entrada: SalvarHotsiteEntrada): Promise<HotsiteDto> {
  const { data } = await clienteHttp.post<unknown>('/canais/hotsites', entrada);
  return hotsiteSchema.parse(data);
}

export async function atualizarHotsite(id: number, entrada: SalvarHotsiteEntrada): Promise<HotsiteDto> {
  const { data } = await clienteHttp.put<unknown>(`/canais/hotsites/${id}`, entrada);
  return hotsiteSchema.parse(data);
}

export async function detalharHotsitePorSlug(slug: string): Promise<HotsiteDto> {
  const { data } = await clienteHttp.get<unknown>(`/canais/hotsites/slug/${encodeURIComponent(slug)}`);
  return hotsiteSchema.parse(data);
}

// ---------------------------------------------------------------------------
// Newsletters (RF-CAN-04/05)
// ---------------------------------------------------------------------------

export async function listarNewsletters(pagina = 1): Promise<{ itens: NewsletterDto[]; paginacao: PaginacaoMeta }> {
  const { data } = await clienteHttp.get<unknown>('/canais/newsletters', { params: { pagina, por_pagina: 20 } });
  return respostaPaginadaSchema(newsletterSchema).parse(data);
}

export async function criarNewsletter(entrada: SalvarNewsletterEntrada): Promise<NewsletterDto> {
  const { data } = await clienteHttp.post<unknown>('/canais/newsletters', entrada);
  return newsletterSchema.parse(data);
}

export async function detalharNewsletter(id: number): Promise<NewsletterDto> {
  const { data } = await clienteHttp.get<unknown>(`/canais/newsletters/${id}`);
  return newsletterSchema.parse(data);
}

export async function enviarNewsletterAgora(id: number, entrada: EnviarNewsletterEntrada = {}): Promise<NewsletterDto> {
  const { data } = await clienteHttp.post<unknown>(`/canais/newsletters/${id}/enviar`, entrada);
  return newsletterSchema.parse(data);
}

// ---------------------------------------------------------------------------
// TV Corporativa (RF-CAN-06/07/08)
// ---------------------------------------------------------------------------

export async function listarTvLocais(pagina = 1): Promise<{ itens: TvLocalDto[]; paginacao: PaginacaoMeta }> {
  const { data } = await clienteHttp.get<unknown>('/canais/tv/locais', { params: { pagina, por_pagina: 50 } });
  return respostaPaginadaSchema(tvLocalSchema).parse(data);
}

export async function criarTvLocal(entrada: SalvarTvLocalEntrada): Promise<TvLocalDto> {
  const { data } = await clienteHttp.post<unknown>('/canais/tv/locais', entrada);
  return tvLocalSchema.parse(data);
}

export async function emitirTokenDispositivoTv(localId: number): Promise<string> {
  const { data } = await clienteHttp.post<unknown>(`/canais/tv/locais/${localId}/token`);
  return tokenDispositivoSchema.parse(data).token;
}

export async function listarTvProgramacoes(tvLocalId?: number, pagina = 1): Promise<{ itens: TvProgramacaoDto[]; paginacao: PaginacaoMeta }> {
  const params: Record<string, number> = { pagina, por_pagina: 50 };
  if (tvLocalId !== undefined) params['tv_local_id'] = tvLocalId;
  const { data } = await clienteHttp.get<unknown>('/canais/tv/programacoes', { params });
  return respostaPaginadaSchema(tvProgramacaoSchema).parse(data);
}

export async function criarTvProgramacao(entrada: SalvarTvProgramacaoEntrada): Promise<TvProgramacaoDto> {
  const { data } = await clienteHttp.post<unknown>('/canais/tv/programacoes', entrada);
  return tvProgramacaoSchema.parse(data);
}

export async function adicionarTvItem(entrada: SalvarTvItemEntrada): Promise<TvItemDto> {
  const { data } = await clienteHttp.post<unknown>('/canais/tv/itens', entrada);
  return tvItemSchema.parse(data);
}

/** Endpoint público (sem sessão) para o player de TV em tela cheia (RF-CAN-08). */
export async function obterPlaylistTvPorToken(token: string): Promise<TvPlaylistResposta> {
  const { data } = await clienteHttp.get<unknown>('/publico/canais/tv/playlist', { params: { token } });
  return tvPlaylistRespostaSchema.parse(data);
}
