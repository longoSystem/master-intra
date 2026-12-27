import { randomBytes } from 'node:crypto';
import { PerfilAcessoCodigo, type ArquivoDto, type ConteudoPastaDto, type EnvioArquivoDto, type ItemLixeiraDto, type LinkDownloadDto, type PastaDto, type VersaoArquivoDto } from '@master-intra/contratos';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { criarCenarioRotas, type CenarioRotas, type Cliente } from '../../__testes__/apoioRotas.js';
import { SENHA_VALIDA } from '../../__testes__/memoria.js';

describe('rotas de arquivos', () => {
  let c: CenarioRotas;
  let adm: Cliente;
  let ana: Cliente;
  let bia: Cliente;
  let caio: Cliente;
  let tokenAna: string;

  beforeEach(async () => {
    c = await criarCenarioRotas();
    c.amb.banco.criarUsuario(c.empresa, 'adm@alfa.test', [PerfilAcessoCodigo.ADMIN_GERAL], { nome: 'Alda Admin' });
    [adm, ana, bia, caio] = [await c.entrar('adm'), await c.entrar('ana'), await c.entrar('bia'), await c.entrar('caio')];
    const login = await c.app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { empresa: 'alfa', email: 'ana@alfa.test', senha: SENHA_VALIDA } });
    tokenAna = login.json<{ access_token: string }>().access_token;
  });
  afterEach(() => c.app.close());

  const enviar = async (pastaId: number, arquivos: [nome: string, conteudo: string][], token = tokenAna) => {
    const fronteira = `----mi${randomBytes(8).toString('hex')}`;
    const partes = arquivos.map(([nome, conteudo]) => `--${fronteira}\r\nContent-Disposition: form-data; name="arquivo"; filename="${nome}"\r\nContent-Type: text/plain\r\n\r\n${conteudo}\r\n`);
    return c.app.inject({
      method: 'POST',
      url: `/api/v1/arquivos/pastas/${pastaId}/arquivos`,
      headers: { authorization: `Bearer ${token}`, 'content-type': `multipart/form-data; boundary=${fronteira}` },
      payload: Buffer.from(`${partes.join('')}--${fronteira}--\r\n`),
    });
  };
  const enviarUm = async (pastaId: number, nome = 'plano.txt', conteudo = 'primeira versão'): Promise<ArquivoDto> => {
    const r = await enviar(pastaId, [[nome, conteudo]]);
    expect(r.statusCode, r.body).toBeLessThan(300);
    const [envio] = r.json<EnvioArquivoDto[]>();
    expect(envio?.erro).toBeNull();
    return envio!.arquivo!;
  };
  const criarPasta = async (nome: string, pai: number | null = null, cliente = ana): Promise<PastaDto> => {
    const r = await cliente('POST', '/arquivos/pastas', { nome, pasta_pai_id: pai });
    expect(r.statusCode, r.body).toBe(201);
    return r.json<PastaDto>();
  };
  const permitir = (pastaId: number, permissoes: unknown[], herda = false, cliente = ana) => cliente('PUT', `/arquivos/pastas/${pastaId}/permissoes`, { herda, permissoes });
  const paraBia = (nivel: string) => ({ beneficiario: 'USUARIO', beneficiario_id: c.ids.bia, nivel });

  it('RN-ARQ-01: subpastas e arquivos herdam a permissão até que um nível a interrompa', async () => {
    const raiz = await criarPasta('Projetos');
    const meio = await criarPasta('2026', raiz.id);
    const folha = await criarPasta('Contratos', meio.id);
    const arquivo = await enviarUm(folha.id);
    const ver = async (cliente: Cliente) => [
      (await cliente('GET', `/arquivos/conteudo?pasta_id=${folha.id}`)).statusCode,
      (await cliente('GET', `/arquivos/${arquivo.id}`)).statusCode,
    ];
    expect(await ver(bia)).toEqual([404, 404]);

    expect((await permitir(raiz.id, [paraBia('BAIXAR')])).statusCode).toBeLessThan(300);
    expect(await ver(bia)).toEqual([200, 200]);
    expect(await ver(caio)).toEqual([404, 404]);
    expect((await bia('GET', `/arquivos/${arquivo.id}`)).json()).toMatchObject({ nivel: 'BAIXAR', herda_permissoes: true });
    // Nível insuficiente em item visível: 403.
    expect((await bia('PUT', `/arquivos/${arquivo.id}`, { nome: 'outro.txt' })).statusCode).toBe(403);
    expect((await permitir(raiz.id, [paraBia('GERENCIAR')], false, bia)).statusCode).toBe(403);

    // A pasta do meio deixa de herdar: só o departamento do Caio enxerga dali para baixo.
    await permitir(meio.id, [{ beneficiario: 'DEPARTAMENTO', beneficiario_id: 902, nivel: 'VER' }]);
    expect(await ver(bia)).toEqual([404, 404]);
    expect(await ver(caio)).toEqual([200, 200]);
    expect((await caio('GET', `/arquivos/${arquivo.id}/download`)).statusCode).toBe(403);

    // Permissão própria do arquivo prevalece sobre a da pasta.
    expect((await ana('PUT', `/arquivos/${arquivo.id}/permissoes`, { herda: false, permissoes: [paraBia('VER')] })).statusCode).toBeLessThan(300);
    expect(await ver(bia)).toEqual([404, 200]);
    expect(await ver(caio)).toEqual([200, 404]);
    expect((await bia('GET', '/arquivos/conteudo')).json<ConteudoPastaDto>().arquivos.map((a) => a.id)).toEqual([arquivo.id]);

    // Voltar a herdar restaura o acesso.
    await permitir(meio.id, [], true);
    await ana('PUT', `/arquivos/${arquivo.id}/permissoes`, { herda: true, permissoes: [] });
    expect(await ver(bia)).toEqual([200, 200]);
    expect((await permitir(meio.id, [paraBia('VER')], true)).statusCode).toBe(400);
  });

  it('RN-ARQ-03: link de download expira e só serve a quem o gerou', async () => {
    const pasta = await criarPasta('Compartilhada');
    await permitir(pasta.id, [paraBia('BAIXAR')]);
    const arquivo = await enviarUm(pasta.id);
    const criado = await ana('POST', `/arquivos/${arquivo.id}/links`, { validade_minutos: 5 });
    expect(criado.statusCode, criado.body).toBe(201);
    const { token } = criado.json<LinkDownloadDto>();
    expect(JSON.stringify(c.amb.operacional.links)).not.toContain(token);
    expect((await ana('GET', `/arquivos/links/${token}`)).body).toBe('primeira versão');
    // Bia pode baixar o arquivo, mas não com o link da Ana.
    expect((await bia('GET', `/arquivos/links/${token}`)).statusCode).toBe(404);
    expect((await ana('GET', `/arquivos/links/${'x'.repeat(token.length)}`)).statusCode).toBe(404);
    c.amb.relogio.avancarMinutos(6);
    expect((await ana('GET', `/arquivos/links/${token}`)).statusCode).toBe(404);
  });

  it('RN-ARQ-03: perder a permissão invalida o link ainda vigente', async () => {
    const pasta = await criarPasta('Compartilhada');
    await permitir(pasta.id, [paraBia('BAIXAR')]);
    const arquivo = await enviarUm(pasta.id);
    const { token } = (await bia('POST', `/arquivos/${arquivo.id}/links`, {})).json<LinkDownloadDto>();
    expect((await bia('GET', `/arquivos/links/${token}`)).statusCode).toBe(200);
    await permitir(pasta.id, []);
    expect((await bia('GET', `/arquivos/links/${token}`)).statusCode).toBe(404);
  });

  it('RF-ARQ-03/05/07: envio múltiplo, versões, restauração e registro de downloads', async () => {
    const pasta = await criarPasta('Docs');
    const varios = (await enviar(pasta.id, [['a.txt', 'um'], ['b.exe', 'MZ'], ['c.txt', 'três']])).json<EnvioArquivoDto[]>();
    expect(varios.map((v) => v.erro === null)).toEqual([true, false, true]);

    const { id } = varios[0]!.arquivo!;
    expect(await enviarUm(pasta.id, 'a.txt', 'dois')).toMatchObject({ id, versao_atual: 2 });
    expect((await ana('GET', `/arquivos/${id}/download`)).body).toBe('dois');
    expect((await ana('GET', `/arquivos/${id}/download?versao=1`)).body).toBe('um');
    expect((await ana('POST', `/arquivos/${id}/versoes/1/restaurar`)).statusCode).toBeLessThan(300);
    expect((await ana('GET', `/arquivos/${id}/download`)).body).toBe('um');
    const versoes = (await ana('GET', `/arquivos/${id}/versoes`)).json<VersaoArquivoDto[]>();
    expect(versoes.map((v) => [v.numero, v.atual, v.restaurada_de_numero])).toEqual([[3, true, 1], [2, false, null], [1, false, null]]);
    expect((await ana('GET', `/arquivos/${id}/downloads`)).json()).toMatchObject({ paginacao: { total: 3 } });
    expect((await ana('POST', `/arquivos/${id}/versoes/9/restaurar`)).statusCode).toBe(404);
  });

  it('RF-ARQ-04: pré-visualiza por streaming, com intervalo', async () => {
    const arquivo = await enviarUm((await criarPasta('Docs')).id, 'a.txt', 'abcdef');
    const url = `/api/v1/arquivos/${arquivo.id}/pre-visualizacao`;
    const inteiro = await c.app.inject({ url, headers: { authorization: `Bearer ${tokenAna}` } });
    expect([inteiro.statusCode, inteiro.body]).toEqual([200, 'abcdef']);
    const parte = await c.app.inject({ url, headers: { authorization: `Bearer ${tokenAna}`, range: 'bytes=1-3' } });
    expect([parte.statusCode, parte.body, parte.headers['content-range']]).toEqual([206, 'bcd', 'bytes 1-3/6']);
    expect((await caio('GET', `/arquivos/${arquivo.id}/pre-visualizacao`)).statusCode).toBe(404);
  });

  it('RF-ARQ-06: a busca acha pelo nome e respeita a permissão', async () => {
    const pasta = await criarPasta('Privada');
    await enviarUm(pasta.id, 'orçamento.txt', 'valores');
    const achar = async (cliente: Cliente) => (await cliente('GET', '/arquivos?busca=or%C3%A7amento')).json<{ paginacao: { total: number } }>().paginacao.total;
    expect([await achar(ana), await achar(bia), await achar(adm)]).toEqual([1, 0, 1]);
    expect((await ana('GET', '/arquivos?tipo=OUTRA')).statusCode).toBe(400);
  });

  it('RF-ARQ-08: lixeira restaura e expurga após 30 dias', async () => {
    const pasta = await criarPasta('Antiga');
    const arquivo = await enviarUm(pasta.id);
    expect((await caio('DELETE', `/arquivos/pastas/${pasta.id}`)).statusCode).toBe(404);
    const excluirPasta = async () => expect((await ana('DELETE', `/arquivos/pastas/${pasta.id}`)).statusCode).toBeLessThan(300);
    const lixeira = async (cliente: Cliente) => (await cliente('GET', '/arquivos/lixeira')).json<{ itens: ItemLixeiraDto[] }>().itens;
    await excluirPasta();
    expect((await ana('GET', `/arquivos/${arquivo.id}`)).statusCode).toBe(404);
    expect(await lixeira(bia)).toHaveLength(0);
    const [item] = await lixeira(ana);
    expect(item).toMatchObject({ tipo: 'PASTA', nome: 'Antiga', expurgar_em: '2027-01-22T12:00:00.000Z' });
    expect((await bia('POST', `/arquivos/lixeira/${item!.id}/restaurar`)).statusCode).toBe(404);
    expect((await ana('POST', `/arquivos/lixeira/${item!.id}/restaurar`)).statusCode).toBeLessThan(300);
    expect((await ana('GET', `/arquivos/${arquivo.id}`)).statusCode).toBe(200);

    await excluirPasta();
    const expurgar = () => c.amb.uow.executar(c.empresa, (ctx) => c.amb.servicos.fase2Operacional.arquivos.expurgar(ctx, c.amb.relogio.agora()));
    const naFila = () => c.amb.w04.fila.tarefas.length;
    const antes = naFila();
    c.amb.relogio.avancarMinutos(29 * 1440);
    await expurgar();
    expect(naFila()).toBe(antes);
    c.amb.relogio.avancarMinutos(1440);
    await expurgar();
    expect(naFila()).toBeGreaterThan(antes);
    expect(c.amb.operacional.lixeira.filter((l) => l.restauradoEm === null)).toHaveLength(0);
  });

  it('rejeita nome inválido, nome repetido e ciclo de pastas', async () => {
    const pai = await criarPasta('Pai');
    const filha = await criarPasta('Filha', pai.id);
    expect((await ana('POST', '/arquivos/pastas', { nome: 'a/b' })).statusCode).toBe(400);
    expect((await ana('POST', '/arquivos/pastas', { nome: 'Filha', pasta_pai_id: pai.id })).statusCode).toBe(409);
    expect((await ana('PUT', `/arquivos/pastas/${pai.id}`, { pasta_pai_id: filha.id })).statusCode).toBeGreaterThanOrEqual(400);
    expect((await bia('POST', '/arquivos/pastas', { nome: 'Intrusa', pasta_pai_id: pai.id })).statusCode).toBe(404);
  });
});
