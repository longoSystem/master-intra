import type { AlbumDetalheDto, FotoDto, Id, PedidoRemocaoDto } from '@master-intra/contratos';
import sharp from 'sharp';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DEP_A, PUBLICO, criarCenarioRotas, type CenarioRotas, type Cliente } from '../../__testes__/apoioRotas.js';
import { regraDepartamento } from '../../__testes__/memoriaWave04.js';

describe('Rotas HTTP — galerias', () => {
  let c: CenarioRotas;
  let com: Cliente;
  let ana: Cliente;
  let caio: Cliente;
  let categoriaFoto: Id;

  beforeEach(async () => {
    c = await criarCenarioRotas();
    com = await c.entrar('com');
    ana = await c.entrar('ana');
    caio = await c.entrar('caio');
    const r = await com('POST', '/galerias/categorias', { tipo: 'FOTO', nome: 'Confraternizações', icone: 'camera' });
    expect(r.statusCode, r.body).toBe(201);
    categoriaFoto = r.json<{ id: Id }>().id;
  });
  afterEach(() => c.app.close());

  const midia = (extra: Record<string, unknown> = {}) => ({ titulo: 'Festa da equipe', categoria_id: categoriaFoto, regra: PUBLICO, base_legal: 'CONSENTIMENTO', ...extra });

  async function enviarImagem(nome: string, conteudo: Buffer): Promise<Id> {
    const chave = `anexos/${c.empresa}/${nome}`;
    await c.amb.w04.armazenamento.salvar(chave, conteudo, 'image/png');
    return c.amb.w05.criarImagem(c.empresa, c.ids.com, chave);
  }
  const comLocalizacao = () =>
    sharp({ create: { width: 1200, height: 800, channels: 3, background: '#336699' } })
      .withExif({ IFD0: { Copyright: 'x' }, IFD3: { GPSLatitudeRef: 'S', GPSLatitude: '23/1 33/1 0/1' } })
      .png()
      .toBuffer();
  async function criarAlbum(extra: Record<string, unknown> = {}): Promise<Id> {
    const r = await com('POST', '/galerias/albuns', midia(extra));
    expect(r.statusCode, r.body).toBe(201);
    return r.json<AlbumDetalheDto>().id;
  }
  const fotos = async (quem: Cliente, album: Id) => (await quem('GET', `/galerias/albuns/${album}/fotos`)).json<{ itens: FotoDto[] }>().itens;

  it('RF-GAL-04/08: processa o lote sem a localização, gera miniatura e permite reprocessar a falha', async () => {
    const original = await comLocalizacao();
    expect((await sharp(original).metadata()).exif).toBeDefined();
    const album = await criarAlbum({ fotos_anexo_ids: [await enviarImagem('boa.png', original), await enviarImagem('ruim.png', Buffer.from('não é imagem'))] });
    const progresso = async () => (await com('GET', `/galerias/albuns/${album}/fotos/progresso`)).json<Record<string, number>>();
    expect(await progresso()).toEqual({ total: 2, processadas: 0, pendentes: 2, falhas: 0 });
    expect(await fotos(ana, album)).toEqual([]);

    await c.processarFila();
    expect(await progresso()).toEqual({ total: 2, processadas: 1, pendentes: 0, falhas: 1 });
    const visiveis = await fotos(ana, album);
    expect(visiveis).toMatchObject([{ status_processamento: 'PROCESSADA', largura: 1200, altura: 800 }]);
    const base = `/galerias/albuns/${album}/fotos/${visiveis[0]?.id}`;
    const arquivo = await ana('GET', `${base}/arquivo`);
    expect(arquivo.statusCode).toBe(200);
    expect((await sharp(arquivo.rawPayload).metadata()).exif).toBeUndefined();
    const miniatura = await sharp((await ana('GET', `${base}/miniatura`)).rawPayload).metadata();
    expect(miniatura.width).toBeLessThan(1200);

    expect((await com('POST', `/galerias/albuns/${album}/fotos/reprocessar`)).statusCode).toBeLessThan(300);
    expect(await progresso()).toMatchObject({ pendentes: 1, falhas: 0 });
  });

  it('RF-GAL-09: o pedido de remoção oculta a foto até a análise; recusar reexibe e aceitar elimina', async () => {
    const album = await criarAlbum({ fotos_anexo_ids: [await enviarImagem('a.png', await comLocalizacao())] });
    await c.processarFila();
    const foto = (await fotos(ana, album))[0]?.id;
    const pedir = () => ana('POST', '/galerias/pedidos-remocao', { alvo: 'FOTO_ALBUM', alvo_id: foto, motivo: 'Não autorizei o uso' });
    const analisar = (id: Id, aceitar: boolean) => com('POST', `/galerias/pedidos-remocao/${id}/analise`, { aceitar, resposta: 'Pedido analisado' });

    const primeiro = await pedir();
    expect(primeiro.statusCode, primeiro.body).toBe(201);
    expect(primeiro.json()).toMatchObject({ status: 'PENDENTE', base_legal: 'CONSENTIMENTO' });
    expect((await pedir()).statusCode).toBe(409);
    expect(await fotos(caio, album)).toEqual([]);
    expect((await caio('GET', `/galerias/albuns/${album}/fotos/${foto}/arquivo`)).statusCode).toBe(404);
    expect([403, 404]).toContain((await ana('GET', '/galerias/pedidos-remocao')).statusCode);

    expect((await analisar(primeiro.json<PedidoRemocaoDto>().id, false)).json()).toMatchObject({ status: 'RECUSADO' });
    expect(await fotos(caio, album)).toHaveLength(1);

    const segundo = (await pedir()).json<PedidoRemocaoDto>().id;
    expect((await analisar(segundo, true)).json()).toMatchObject({ status: 'ACEITO' });
    expect((await analisar(segundo, true)).statusCode).toBe(409);
    expect(await fotos(com, album)).toEqual([]);
    await c.processarFila();
    expect([...c.amb.w04.armazenamento.arquivos.keys()].filter((k) => k.startsWith('anexos/'))).toEqual([]);
  });

  it('excluir o álbum apaga do armazenamento as fotos e as miniaturas', async () => {
    const guardados = () => [...c.amb.w04.armazenamento.arquivos.keys()].filter((k) => k.startsWith('anexos/'));
    const album = await criarAlbum({ fotos_anexo_ids: [await enviarImagem('a.png', await comLocalizacao())] });
    await c.processarFila();
    expect(guardados()).toHaveLength(2);
    expect((await com('DELETE', `/galerias/albuns/${album}`)).statusCode).toBeLessThan(300);
    await c.processarFila();
    expect(guardados()).toEqual([]);
  });

  it('RN-GAL-01: álbum restrito não aparece nem abre para quem está fora do público', async () => {
    const album = await criarAlbum({ regra: regraDepartamento(DEP_A) });
    expect((await ana('GET', `/galerias/albuns/${album}`)).statusCode).toBe(200);
    expect((await caio('GET', `/galerias/albuns/${album}`)).statusCode).toBe(404);
    expect((await caio('GET', `/galerias/albuns/${album}/fotos`)).statusCode).toBe(404);
    expect((await caio('GET', '/galerias/albuns')).json()).toMatchObject({ paginacao: { total: 0 } });
    expect((await com('GET', '/galerias/albuns?meus=true')).json()).toMatchObject({ paginacao: { total: 1 } });
    expect((await ana('GET', '/galerias/albuns?meus=true')).json()).toMatchObject({ paginacao: { total: 0 } });
  });

  it('RF-GAL-06/07: vídeo só por provedor permitido e em categoria de vídeo; criação exige permissão', async () => {
    const categoria_id = (await com('POST', '/galerias/categorias', { tipo: 'VIDEO', nome: 'Treinos', icone: 'video' })).json<{ id: Id }>().id;
    const video = (url: string, extra = {}) => ({ ...midia({ categoria_id, ...extra }), origem: 'LINK', url });
    const permitido = 'https://vimeo.com/123456';
    expect((await com('POST', '/galerias/videos', video(permitido))).statusCode).toBe(201);
    expect((await com('POST', '/galerias/videos', video('https://exemplo.test/v'))).statusCode).toBe(400);
    expect((await com('POST', '/galerias/videos', video(permitido, { categoria_id: categoriaFoto }))).statusCode).toBe(400);
    expect([403, 404]).toContain((await ana('POST', '/galerias/videos', video(permitido))).statusCode);
    expect((await com('DELETE', `/galerias/categorias/${categoria_id}`)).statusCode).toBe(409);
  });
});
