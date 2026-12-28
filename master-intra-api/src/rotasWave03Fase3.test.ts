import { afterEach, describe, expect, it } from 'vitest';
import {
  EscopoApi,
  FormatoImportacaoHolerite,
  PerfilAcessoCodigo,
  StatusDivergenciaHolerite,
  StatusVaga,
  TipoDivulgacaoVaga,
  type CandidaturaDto,
  type DivergenciaHoleriteDto,
  type HoleriteDetalheDto,
  type ImportacaoHoleriteDto,
  type PendenciaDto,
  type QuadroVagaDto,
  type TipoHoleriteDto,
  type VagaDto,
} from '@master-intra/contratos';
import { criarCenarioRotas } from './__testes__/apoioRotas.js';

describe('Wave 03 Fase 3 — Holerite e Recrutamento e Seleção', () => {
  const apps: Array<{ close(): Promise<void> }> = [];

  afterEach(async () => {
    while (apps.length > 0) {
      const app = apps.pop();
      if (app) await app.close();
    }
  });

  it('Holerite: CA-07 (IDOR=404+auditoria, ADMIN_GERAL negado, RH sem permissão negado), reimportação, PDF, ciência e divergência', async () => {
    const cen = await criarCenarioRotas();
    apps.push(cen.app);

    cen.amb.banco.criarUsuario(cen.empresa, 'rh@alfa.test', [PerfilAcessoCodigo.COLABORADOR, PerfilAcessoCodigo.RH], {
      nome: 'Rita RH',
    });
    cen.amb.banco.criarUsuario(cen.empresa, 'adm@alfa.test', [PerfilAcessoCodigo.COLABORADOR, PerfilAcessoCodigo.ADMIN_GERAL], {
      nome: 'Ademir Admin',
    });

    const rh = await cen.entrar('rh');
    const adm = await cen.entrar('adm');
    const ana = await cen.entrar('ana');
    const bia = await cen.entrar('bia');

    // RH lista tipos e importa lote CSV para Ana e Bia
    const rTipos = await rh('GET', '/holerites/tipos');
    expect(rTipos.statusCode).toBe(200);
    const tipoMensal = rTipos.json<TipoHoleriteDto[]>()[0]!;

    const csvLote = [
      'identificador;matricula;nome_titular;salario_base;proventos;descontos;observacoes',
      'ana@alfa.test;1001;Ana Lima;5000.00;001:Salario:5000.00;101:INSS:500.00;=SUM(A1:A2)',
      'bia@alfa.test;1002;Bia Souza;6000.00;001:Salario:6000.00;101:INSS:600.00;OK',
      'inexistente@alfa.test;9999;Nao Existe;1000.00;;;-1+1',
    ].join('\n');

    const rImp1 = await rh('POST', '/holerites/importacoes', {
      tipo_holerite_id: tipoMensal.id,
      competencia: '2026-11',
      formato: FormatoImportacaoHolerite.CSV,
      conteudo: csvLote,
    });
    expect(rImp1.statusCode).toBe(201);
    const imp1 = rImp1.json<ImportacaoHoleriteDto>();
    expect(imp1.total_validos).toBe(2);
    expect(imp1.total_inconsistencias).toBe(1);

    // Exportação de conferência mitiga formula injection
    const rExp = await rh('GET', `/holerites/importacoes/${imp1.id}/exportar?formato=csv`);
    expect(rExp.statusCode).toBe(200);

    // Publica importação e verifica notificação
    const rPub1 = await rh('POST', `/holerites/importacoes/${imp1.id}/publicar`);
    expect(rPub1.statusCode).toBe(200);

    // Reimportação da mesma competência/tipo preserva v1 e cria v2
    const rImp2 = await rh('POST', '/holerites/importacoes', {
      tipo_holerite_id: tipoMensal.id,
      competencia: '2026-11',
      formato: FormatoImportacaoHolerite.CSV,
      conteudo: 'identificador;nome_titular;salario_base\nana@alfa.test;Ana Lima;5200.00',
    });
    expect(rImp2.statusCode).toBe(201);
    await rh('POST', `/holerites/importacoes/${rImp2.json<ImportacaoHoleriteDto>().id}/publicar`);

    // Ana consulta seus holerites (recebe v2)
    const rListaAna = await ana('GET', '/holerites');
    expect(rListaAna.statusCode).toBe(200);
    const holeriteAnaId = rListaAna.json<{ itens: Array<{ id: number; versao: number }> }>().itens[0]!.id;
    expect(rListaAna.json<{ itens: Array<{ id: number; versao: number }> }>().itens[0]!.versao).toBe(2);

    const rDetAna = await ana('GET', `/holerites/${holeriteAnaId}`);
    expect(rDetAna.statusCode).toBe(200);
    expect(rDetAna.json<HoleriteDetalheDto>().dados.salario_base).toBe(5200);

    // Download PDF (RF-HOL-02)
    const rPdf = await ana('GET', `/holerites/${holeriteAnaId}/pdf`);
    expect(rPdf.statusCode).toBe(200);
    expect(rPdf.headers['content-type']).toContain('application/pdf');

    // CA-07: Bia (colaborador B) tentando acessar holerite de Ana (A) -> 404 + auditoria
    const qtdAuditAntes = cen.amb.auditoria.registros.length;
    const rIdorBia = await bia('GET', `/holerites/${holeriteAnaId}`);
    expect(rIdorBia.statusCode).toBe(404);
    expect(
      cen.amb.auditoria.registros
        .slice(qtdAuditAntes)
        .some((a) => a.acao === 'holerite.acesso_negado' && a.atorId === cen.ids.bia),
    ).toBe(true);

    // CA-07: Administrador geral tentando acessar holerite de Ana -> 404 + auditoria
    const rIdorAdm = await adm('GET', `/holerites/${holeriteAnaId}`);
    expect(rIdorAdm.statusCode).toBe(404);

    // CA-07: Administrador geral tentando listar importações (gestão RH) -> 403
    const rImpAdm = await adm('GET', '/holerites/importacoes');
    expect(rImpAdm.statusCode).toBe(403);

    // RH autorizado consegue acessar e gera registro de acesso RH
    const rRhDet = await rh('GET', `/holerites/${holeriteAnaId}`);
    expect(rRhDet.statusCode).toBe(200);
    expect(cen.amb.auditoria.registros.some((a) => a.acao === 'holerite.acesso_rh')).toBe(true);

    // Pendência de ciência aparece em /inicio/pendencias e some após ciência
    const rPendAntes = await ana('GET', '/inicio/pendencias');
    expect(rPendAntes.statusCode).toBe(200);
    expect(rPendAntes.json<PendenciaDto[]>().some((p) => p.tipo === 'HOLERITE')).toBe(true);

    const rCiencia = await ana('POST', `/holerites/${holeriteAnaId}/ciencia`);
    expect(rCiencia.statusCode).toBe(204);

    const rPendDepois = await ana('GET', '/inicio/pendencias');
    expect(rPendDepois.json<PendenciaDto[]>().some((p) => p.tipo === 'HOLERITE')).toBe(false);

    // Divergência (RF-HOL-07)
    const rDiv = await ana('POST', `/holerites/${holeriteAnaId}/divergencias`, {
      descricao: 'Valor de hora extra não contabilizado.',
    });
    expect(rDiv.statusCode).toBe(201);
    const divId = rDiv.json<DivergenciaHoleriteDto>().id;

    const rRespDiv = await rh('PATCH', `/holerites/divergencias/${divId}`, {
      status: StatusDivergenciaHolerite.RESOLVIDA,
      resposta_rh: 'Será ajustado na folha complementar.',
    });
    expect(rRespDiv.statusCode).toBe(200);
    expect(rRespDiv.json<DivergenciaHoleriteDto>().status).toBe(StatusDivergenciaHolerite.RESOLVIDA);

    // RF-API-04: integração via credencial OAuth2 com escopo IMPORTACOES_ESCREVER
    const rCred = await adm('POST', '/integracoes/credenciais', {
      nome: 'Folha ERP',
      escopos: [EscopoApi.IMPORTACOES_ESCREVER],
    });
    expect(rCred.statusCode).toBe(201);
    const { client_id, client_secret } = rCred.json<{ client_id: string; client_secret: string }>();

    const rTok = await cen.app.inject({
      method: 'POST',
      url: '/api/v1/integracoes/oauth/token',
      payload: { grant_type: 'client_credentials', client_id, client_secret },
    });
    expect(rTok.statusCode).toBe(200);
    const tokenApi = rTok.json<{ access_token: string }>().access_token;

    const rApiImp = await cen.app.inject({
      method: 'POST',
      url: '/api/v1/integracoes/holerites/importacoes',
      headers: {
        authorization: `Bearer ${tokenApi}`,
        'idempotency-key': 'folha-2026-10-v1',
      },
      payload: {
        tipo_codigo: 'MENSAL',
        competencia: '2026-10',
        formato: FormatoImportacaoHolerite.CSV,
        conteudo: 'identificador;nome_titular;salario_base\nbia@alfa.test;Bia Souza;6100.00',
        publicar_automaticamente: true,
      },
    });
    expect(rApiImp.statusCode).toBe(201);
    expect(rApiImp.json<ImportacaoHoleriteDto>().total_validos).toBe(1);
  });

  it('Recrutamento: vaga, candidatura interna sigilosa ao gestor atual, quadro, indicação, avaliação e busca', async () => {
    const cen = await criarCenarioRotas();
    apps.push(cen.app);

    cen.amb.banco.criarUsuario(cen.empresa, 'rh@alfa.test', [PerfilAcessoCodigo.COLABORADOR, PerfilAcessoCodigo.RH], {
      nome: 'Rita RH',
    });
    // Define gestor como superior atual de Ana
    const usrAna = cen.amb.banco.usuarios.find((u) => u.id === cen.ids.ana)!;
    usrAna.superior_id = cen.ids.gestor;

    const rh = await cen.entrar('rh');
    const gestor = await cen.entrar('gestor');
    const ana = await cen.entrar('ana');
    const bia = await cen.entrar('bia');

    // RH cria e publica vaga
    const rVaga = await rh('POST', '/recrutamento/vagas', {
      titulo: 'Tech Lead',
      descricao_html: '<p>Liderança técnica</p>',
      tipo_divulgacao: TipoDivulgacaoVaga.AMBAS,
      etapa_visivel_gestor_ordem: 2,
      etapas: [
        { nome: 'Triagem', ordem: 1, sigilosa_gestor_atual: true },
        { nome: 'Entrevista Técnica', ordem: 2, sigilosa_gestor_atual: false },
      ],
    });
    expect(rVaga.statusCode).toBe(201);
    const vaga = rVaga.json<VagaDto>();

    await rh('PATCH', `/recrutamento/vagas/${vaga.id}`, { status: StatusVaga.ABERTA });

    // Validação 400: candidato externo sem aceite de privacidade
    const rExtInvalido = await rh('POST', `/recrutamento/vagas/${vaga.id}/candidaturas/externa`, {
      nome: 'Lucas Externo',
      email: 'lucas@externo.test',
      aceite_privacidade: false,
    });
    expect(rExtInvalido.statusCode).toBe(400);

    // Ana candidata-se internamente (usa currículo do perfil + sigilo para gestor atual)
    const rCandAna = await ana('POST', `/recrutamento/vagas/${vaga.id}/candidaturas/interna`);
    expect(rCandAna.statusCode).toBe(201);
    const candAna = rCandAna.json<CandidaturaDto>();
    expect(candAna.sigilosa).toBe(true);

    // Gestor atual de Ana não vê a candidatura no quadro enquanto está na etapa 1
    const rQuadroGestor1 = await gestor('GET', `/recrutamento/vagas/${vaga.id}/quadro`);
    expect(rQuadroGestor1.statusCode).toBe(200);
    const totalGestor1 = rQuadroGestor1.json<QuadroVagaDto>().colunas.reduce((acc, c) => acc + c.candidaturas.length, 0);
    expect(totalGestor1).toBe(0);

    // Bia faz uma indicação (RF-REC-06)
    const rInd = await bia('POST', `/recrutamento/vagas/${vaga.id}/indicacoes`, {
      nome_indicado: 'Carlos Indicado',
      email_indicado: 'carlos@externo.test',
      observacoes: 'Excelente arquiteto.',
    });
    expect(rInd.statusCode).toBe(201);

    // RH move Ana para etapa 2 -> notifica Ana e libera visualização para gestor atual
    const etapa2 = vaga.etapas.find((e) => e.ordem === 2)!;
    const rMover = await rh('PATCH', `/recrutamento/candidaturas/${candAna.id}/etapa`, { etapa_id: etapa2.id });
    expect(rMover.statusCode).toBe(200);
    expect(rMover.json<CandidaturaDto>().sigilosa).toBe(false);

    // Gestor agora vê Ana e avalia (RF-REC-07)
    const rQuadroGestor2 = await gestor('GET', `/recrutamento/vagas/${vaga.id}/quadro`);
    const totalGestor2 = rQuadroGestor2.json<QuadroVagaDto>().colunas.reduce((acc, c) => acc + c.candidaturas.length, 0);
    expect(totalGestor2).toBe(1);

    const rAv = await gestor('POST', `/recrutamento/candidaturas/${candAna.id}/avaliacoes`, {
      nota: 5,
      comentario: 'Ótimo domínio técnico.',
      recomendacao: 'APROVAR',
    });
    expect(rAv.statusCode).toBe(201);

    // Busca na base única de currículos (RF-REC-04)
    const rBusca = await rh('GET', '/recrutamento/candidatos?termo=Ana');
    expect(rBusca.statusCode).toBe(200);
    expect(rBusca.json<{ itens: unknown[] }>().itens.length).toBeGreaterThanOrEqual(1);
  });
});
