import {
  CriterioSignatario,
  FormatoDocumento,
  PerfilAcessoCodigo,
  SituacaoAssinatura,
} from '@master-intra/contratos';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { criarCenarioRotas, DEP_A, type CenarioRotas, type Cliente } from '../../__testes__/apoioRotas.js';

describe('rotas de documentos para assinatura (DOC)', () => {
  let c: CenarioRotas;
  let adm: Cliente;
  let ana: Cliente;
  let bia: Cliente;
  let caio: Cliente;

  beforeEach(async () => {
    c = await criarCenarioRotas();
    c.amb.banco.criarUsuario(c.empresa, 'adm@alfa.test', [PerfilAcessoCodigo.ADMIN_GERAL], { nome: 'Alda Admin', departamento_id: DEP_A });
    [adm, ana, bia, caio] = [await c.entrar('adm'), await c.entrar('ana'), await c.entrar('bia'), await c.entrar('caio')];
  });

  afterEach(() => c.app.close());

  it('CA-06 + RN-DOC-01..04: exige abertura antes de assinar, gera comprovante e nova versão desatualiza assinatura', async () => {
    // Cria rascunho em texto para o departamento A
    const criado = await adm('POST', '/documentos', {
      titulo: 'Política de Segurança',
      descricao: 'Norma interna',
      categoria_id: null,
      aviso_obrigatorio: true,
      prazo_dias: 7,
      signatarios: [{ criterio: CriterioSignatario.DEPARTAMENTO, departamento_id: DEP_A }],
      versao: { formato: FormatoDocumento.TEXTO, corpo_html: '<p>Leia com atenção.</p>' },
    });
    expect(criado.statusCode, criado.body).toBe(201);
    const docId = criado.json<{ id: number; versao: { id: number } }>().id;
    const v1Id = criado.json<{ versao: { id: number } }>().versao.id;

    // Publica
    const pub = await adm('POST', `/documentos/${docId}/publicar`);
    expect(pub.statusCode, pub.body).toBe(200);

    // Caio (DEP_B) não está no público -> 404
    expect((await caio('GET', `/documentos/${docId}/conteudo`)).statusCode).toBe(404);

    // Ana lista seus documentos -> NAO_ASSINADO e entra em Minhas pendências
    const meusAntes = await ana('GET', '/documentos/meus');
    expect(meusAntes.statusCode).toBe(200);
    expect(meusAntes.json<{ itens: Array<{ id: number; situacao: string }> }>().itens).toEqual([
      expect.objectContaining({ id: docId, situacao: SituacaoAssinatura.NAO_ASSINADO }),
    ]);

    // RN-DOC-02: tentar assinar sem abrir falha com 409
    const semAbrir = await ana('POST', `/documentos/${docId}/assinar`, { versao_id: v1Id, aceite: true });
    expect(semAbrir.statusCode).toBe(409);

    // Abre o documento (registra abertura) e assina
    const aberto = await ana('GET', `/documentos/${docId}/conteudo`);
    expect(aberto.statusCode).toBe(200);
    expect(aberto.json<{ aberto: boolean }>().aberto).toBe(true);

    const assinado = await ana('POST', `/documentos/${docId}/assinar`, { versao_id: v1Id, aceite: true });
    expect(assinado.statusCode, assinado.body).toBe(201);
    const { codigo_verificacao, hash_documento } = assinado.json<{ codigo_verificacao: string; hash_documento: string }>();
    expect(hash_documento).toHaveLength(64);

    // RF-DOC-07: comprovante JSON e PDF
    const compJson = await ana('GET', `/documentos/comprovantes/${codigo_verificacao}`);
    expect(compJson.statusCode).toBe(200);
    const compPdf = await ana('GET', `/documentos/comprovantes/${codigo_verificacao}/arquivo`);
    expect(compPdf.statusCode).toBe(200);
    expect(compPdf.rawPayload.subarray(0, 4).toString('utf8')).toBe('%PDF');

    // Bia (outro colaborador) não vê comprovante de Ana -> 404
    expect((await bia('GET', `/documentos/comprovantes/${codigo_verificacao}`)).statusCode).toBe(404);

    // CA-06 / RN-DOC-01: publicar versão 2 torna assinatura de Ana DESATUALIZADA e reabre pendência
    const v2 = await adm('POST', `/documentos/${docId}/versoes`, {
      formato: FormatoDocumento.TEXTO,
      corpo_html: '<p>Versão 2 atualizada.</p>',
    });
    expect(v2.statusCode, v2.body).toBe(201);

    const meusDepois = await ana('GET', '/documentos/meus');
    expect(meusDepois.json<{ itens: Array<{ id: number; situacao: string }> }>().itens).toEqual([
      expect.objectContaining({ id: docId, situacao: SituacaoAssinatura.DESATUALIZADO }),
    ]);

    const compDesatualizado = await ana('GET', `/documentos/comprovantes/${codigo_verificacao}`);
    expect(compDesatualizado.json<{ desatualizada: boolean }>().desatualizada).toBe(true);

    // RF-DOC-06: relatório de assinaturas
    const rel = await adm('GET', `/documentos/${docId}/assinaturas`);
    expect(rel.statusCode).toBe(200);
    expect(rel.json<{ itens: Array<{ situacao: string }> }>().itens.some((i) => i.situacao === SituacaoAssinatura.DESATUALIZADO)).toBe(true);
  });

  it('valida permissão (403) e entrada inválida (400)', async () => {
    expect((await ana('GET', '/documentos')).statusCode).toBe(403);
    expect((await adm('POST', '/documentos', { titulo: 'X' })).statusCode).toBe(400);
  });
});
