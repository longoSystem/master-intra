import { EscopoApi, EventoWebhook, PerfilAcessoCodigo } from '@master-intra/contratos';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { criarCenarioRotas, DEP_A, type CenarioRotas, type Cliente } from '../../__testes__/apoioRotas.js';
import { assinarWebhook } from './servicoWebhooks.js';

const PNG_1X1 = Buffer.from(
  '89504e470d0a1a0a0000000d49484452000000010000000108060000001f15c4890000000a49444154789c63000100000500010d0a2db40000000049454e44ae426082',
  'hex',
);

describe('rotas da API pública de integração (API)', () => {
  let c: CenarioRotas;
  let adm: Cliente;
  let ana: Cliente;

  beforeEach(async () => {
    c = await criarCenarioRotas();
    c.amb.banco.criarUsuario(c.empresa, 'adm@alfa.test', [PerfilAcessoCodigo.ADMIN_GERAL], { nome: 'Alda Admin', departamento_id: DEP_A });
    [adm, ana] = [await c.entrar('adm'), await c.entrar('ana')];
  });

  afterEach(() => c.app.close());

  async function emitirToken(escopos: EscopoApi[], limite = 100) {
    const cred = await adm('POST', '/integracoes/credenciais', {
      nome: 'ERP Folha',
      escopos,
      limite_por_minuto: limite,
      expira_em: null,
    });
    expect(cred.statusCode, cred.body).toBe(201);
    const { client_id, client_secret } = cred.json<{ client_id: string; client_secret: string }>();

    const tok = await c.app.inject({
      method: 'POST',
      url: '/api/v1/integracoes/oauth/token',
      payload: { grant_type: 'client_credentials', client_id, client_secret },
    });
    expect(tok.statusCode, tok.body).toBe(200);
    return { token: tok.json<{ access_token: string }>().access_token, credId: cred.json<{ id: number }>().id };
  }

  it('RN-API-01/04 + escopo insuficiente (403) + idempotência (RN-API-02)', async () => {
    const { token } = await emitirToken([EscopoApi.USUARIOS_LER, EscopoApi.USUARIOS_ESCREVER]);

    // Escopo insuficiente: tem USUARIOS_*, mas tenta ler /unidades (exige ESTRUTURA_LER) -> 403
    const semEscopo = await c.app.inject({
      method: 'GET',
      url: '/api/v1/integracoes/unidades',
      headers: { authorization: `Bearer ${token}` },
    });
    expect(semEscopo.statusCode).toBe(403);

    // Escrita idempotente: mesma chave não duplica e devolve mesma resposta; corpo diferente -> 409
    const r1 = await c.app.inject({
      method: 'PATCH',
      url: `/api/v1/integracoes/usuarios/${c.ids.ana}`,
      headers: { authorization: `Bearer ${token}`, 'idempotency-key': 'chave-idempotente-1' },
      payload: { nome: 'Ana Integrada' },
    });
    expect(r1.statusCode, r1.body).toBe(200);
    expect(r1.json<{ nome: string }>().nome).toBe('Ana Integrada');

    const r2 = await c.app.inject({
      method: 'PATCH',
      url: `/api/v1/integracoes/usuarios/${c.ids.ana}`,
      headers: { authorization: `Bearer ${token}`, 'idempotency-key': 'chave-idempotente-1' },
      payload: { nome: 'Ana Integrada' },
    });
    expect(r2.statusCode).toBe(200);
    expect(r2.json<{ nome: string }>().nome).toBe('Ana Integrada');

    const conflito = await c.app.inject({
      method: 'PATCH',
      url: `/api/v1/integracoes/usuarios/${c.ids.ana}`,
      headers: { authorization: `Bearer ${token}`, 'idempotency-key': 'chave-idempotente-1' },
      payload: { nome: 'Outro Nome' },
    });
    expect(conflito.statusCode).toBe(409);

    // Limite de chamadas por minuto -> 429
    const { token: tokLimitado } = await emitirToken([EscopoApi.USUARIOS_LER], 1);
    expect(
      (await c.app.inject({ method: 'GET', url: '/api/v1/integracoes/usuarios', headers: { authorization: `Bearer ${tokLimitado}` } })).statusCode,
    ).toBe(200);
    const limitado = await c.app.inject({
      method: 'GET',
      url: '/api/v1/integracoes/usuarios',
      headers: { authorization: `Bearer ${tokLimitado}` },
    });
    expect(limitado.statusCode).toBe(429);
    expect(limitado.headers['retry-after']).toBeDefined();
  });

  it('RF-API-03: valida foto por magic bytes (PNG aceito, texto recusado)', async () => {
    const { token } = await emitirToken([EscopoApi.USUARIOS_ESCREVER]);
    const criarMultipart = (buf: Buffer, limite = '---boundary123') => ({
      headers: {
        authorization: `Bearer ${token}`,
        'idempotency-key': `foto-idempotente-${buf.length}`,
        'content-type': `multipart/form-data; boundary=${limite}`,
      },
      payload: Buffer.concat([
        Buffer.from(`--${limite}\r\nContent-Disposition: form-data; name="file"; filename="avatar.png"\r\nContent-Type: image/png\r\n\r\n`),
        buf,
        Buffer.from(`\r\n--${limite}--\r\n`),
      ]),
    });

    const invalido = await c.app.inject({
      method: 'PUT',
      url: `/api/v1/integracoes/usuarios/${c.ids.ana}/foto`,
      ...criarMultipart(Buffer.from('nao-e-png')),
    });
    expect(invalido.statusCode).toBe(400);

    const valido = await c.app.inject({
      method: 'PUT',
      url: `/api/v1/integracoes/usuarios/${c.ids.ana}/foto`,
      ...criarMultipart(PNG_1X1),
    });
    expect(valido.statusCode, valido.body).toBe(200);
  });

  it('RF-API-06/08/10 + RN-API-03: anti-SSRF, webhook assinado com HMAC-SHA256 e OpenAPI', async () => {
    // Anti-SSRF bloqueia localhost
    const ssrf = await adm('POST', '/integracoes/webhooks', {
      nome: 'Local',
      url: 'http://127.0.0.1:8080/hook',
      eventos: [EventoWebhook.USUARIO_ATUALIZADO],
      ativo: true,
    });
    expect(ssrf.statusCode).toBe(400);

    // Cadastro válido
    const hook = await adm('POST', '/integracoes/webhooks', {
      nome: 'Destino Externo',
      url: 'https://hooks.exemplo.invalid/eventos',
      eventos: [EventoWebhook.USUARIO_ATUALIZADO],
      ativo: true,
    });
    expect(hook.statusCode, hook.body).toBe(201);
    const segredo = hook.json<{ segredo: string }>().segredo;

    // Dispara evento e processa fila
    await c.amb.uow.executar(c.empresa, (ctx) =>
      c.amb.servicos.fase2Pessoas.integracoes.eventos.publicar(ctx, EventoWebhook.USUARIO_ATUALIZADO, { usuario_id: c.ids.ana }),
    );
    await c.processarFila();

    expect(c.amb.pessoas.webhookSaidas).toHaveLength(1);
    const saida = c.amb.pessoas.webhookSaidas[0]!;
    const ts = saida.cabecalhos['X-MasterIntra-Timestamp'] ?? '';
    const sig = saida.cabecalhos['X-MasterIntra-Assinatura'] ?? '';
    expect(sig).toBe(assinarWebhook(segredo, ts, saida.corpo));

    // OpenAPI inclui esquema de segurança de integração
    const openapi = await c.app.inject({ method: 'GET', url: '/api/v1/docs/json' });
    expect(openapi.statusCode).toBe(200);
    expect(openapi.json<{ components: { securitySchemes: Record<string, unknown> } }>().components.securitySchemes['integracao']).toBeDefined();

    // Colaborador comum não acessa administração de integrações
    expect((await ana('GET', '/integracoes/credenciais')).statusCode).toBe(403);
  });
});
