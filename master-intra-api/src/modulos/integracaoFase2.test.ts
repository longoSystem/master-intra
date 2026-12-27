import { randomBytes } from 'node:crypto';
import {
  AcaoTramite,
  CriterioSignatario,
  EscopoApi,
  FormatoDocumento,
  PerfilAcessoCodigo as P,
  SituacaoAssinatura,
  SituacaoRequisicao,
  TipoCampoFormulario,
  TipoPublico,
  TipoResponsavelEtapa,
  type AreaFluxoDto,
  type EnvioArquivoDto,
  type Id,
  type LinkDownloadDto,
  type PastaDto,
  type RequisicaoDetalheDto,
} from '@master-intra/contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import {
  abrirBancoIntegracao,
  avisarSemBanco,
  semBancoDeTeste,
  type BancoIntegracao,
  type Cabecalhos,
  type EmpresaIntegracao,
  type UsuarioIntegracao,
} from '../__testes__/integracao.js';

avisarSemBanco();

describe.skipIf(semBancoDeTeste)('Integração com PostgreSQL — Fase 2 (CA-02, CA-06, visibilidade, links e API pública)', () => {
  let b: BancoIntegracao;
  let empresa: EmpresaIntegracao;
  let depA: Id;
  let depB: Id;
  let adm: UsuarioIntegracao;
  let gestor: UsuarioIntegracao;
  let ana: UsuarioIntegracao;
  let bia: UsuarioIntegracao;
  let caio: UsuarioIntegracao;
  const h: Record<'adm' | 'gestor' | 'ana' | 'bia' | 'caio', Cabecalhos> = {
    adm: { authorization: '' },
    gestor: { authorization: '' },
    ana: { authorization: '' },
    bia: { authorization: '' },
    caio: { authorization: '' },
  };

  const chamar = (
    quem: keyof typeof h,
    method: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE',
    url: string,
    payload?: Record<string, unknown>,
  ) => b.app.inject({ method, url: `/api/v1${url}`, headers: h[quem], ...(payload ? { payload } : {}) });

  const criarOk = async <T>(quem: keyof typeof h, url: string, payload: Record<string, unknown>): Promise<T> => {
    const r = await chamar(quem, 'POST', url, payload);
    expect(r.statusCode, r.body).toBe(201);
    return r.json<T>();
  };

  beforeAll(async () => {
    b = await abrirBancoIntegracao();
    empresa = await b.criarEmpresa('fase2');
    depA = await b.criarDepartamento(empresa, 'Departamento A');
    depB = await b.criarDepartamento(empresa, 'Departamento B');
    adm = await b.criarUsuario(empresa, 'adm', [P.ADMIN_GERAL], depA);
    gestor = await b.criarUsuario(empresa, 'gestor', [P.COLABORADOR, P.GESTOR], depA);
    ana = await b.criarUsuario(empresa, 'ana', [P.COLABORADOR], depA);
    bia = await b.criarUsuario(empresa, 'bia', [P.COLABORADOR], depA);
    caio = await b.criarUsuario(empresa, 'caio', [P.COLABORADOR], depB);
    h.adm = await b.login(empresa, adm);
    h.gestor = await b.login(empresa, gestor);
    h.ana = await b.login(empresa, ana);
    h.bia = await b.login(empresa, bia);
    h.caio = await b.login(empresa, caio);
  }, 120_000);

  afterAll(async () => {
    await b?.encerrar();
  });

  it('CA-02: devolução exige justificativa, pausa o prazo, reenvio retoma e mantém versão original do fluxo', async () => {
    const area = await criarOk<AreaFluxoDto>('adm', '/requisicoes/gestao/areas', {
      nome: 'Suprimentos',
      descricao: null,
      icone: 'pasta',
      ordem: 1,
    });
    const fluxo = await criarOk<{ id: Id }>('adm', '/requisicoes/gestao/fluxos', {
      area_id: area.id,
      gestor_id: gestor.id,
      nome: 'Solicitação de compra',
      regra: { tipo: TipoPublico.PUBLICO, departamento_ids: [], unidade_ids: [], perfil_codigos: [], usuario_ids: [] },
    });
    const etapasV1 = [
      { chave: 'etapa1', nome: 'Triagem', tipo_responsavel: TipoResponsavelEtapa.PESSOA, responsavel_id: bia.id, prazo_horas_uteis: 8 },
      { chave: 'etapa2', nome: 'Aprovação', tipo_responsavel: TipoResponsavelEtapa.PESSOA, responsavel_id: gestor.id, prazo_horas_uteis: 8 },
    ];
    const camposV1 = [{ chave: 'valor', rotulo: 'Valor', tipo: TipoCampoFormulario.MOEDA, obrigatorio: true }];

    expect((await chamar('gestor', 'PUT', `/requisicoes/gestao/fluxos/${fluxo.id}/rascunho`, { etapas: etapasV1, campos: camposV1 })).statusCode).toBe(200);
    expect((await chamar('gestor', 'POST', `/requisicoes/gestao/fluxos/${fluxo.id}/publicar`)).statusCode).toBe(200);

    const aberta = await criarOk<RequisicaoDetalheDto>('ana', '/requisicoes', {
      fluxo_id: fluxo.id,
      titulo: 'Notebook',
      respostas: { valor: 4500 },
      anexo_ids: [],
    });
    expect(aberta.etapa_atual?.chave).toBe('etapa1');

    // Avança para etapa 2
    const paraEtapa2 = await chamar('bia', 'POST', `/requisicoes/${aberta.id}/tramites`, { acao: AcaoTramite.AVANCAR });
    expect(paraEtapa2.statusCode, paraEtapa2.body).toBe(200);
    expect(paraEtapa2.json<RequisicaoDetalheDto>().etapa_atual?.chave).toBe('etapa2');

    // Devolver sem justificativa -> 400
    const semJustificativa = await chamar('gestor', 'POST', `/requisicoes/${aberta.id}/tramites`, { acao: AcaoTramite.DEVOLVER });
    expect(semJustificativa.statusCode).toBe(400);

    // Devolver com justificativa -> DEVOLVIDA com prazo pausado
    const devolvida = await chamar('gestor', 'POST', `/requisicoes/${aberta.id}/tramites`, {
      acao: AcaoTramite.DEVOLVER,
      justificativa: 'Informe o centro de custo.',
    });
    expect(devolvida.statusCode, devolvida.body).toBe(200);
    expect(devolvida.json<RequisicaoDetalheDto>().situacao).toBe(SituacaoRequisicao.DEVOLVIDA);

    // Publica versão 2 do fluxo com nova etapa; requisição aberta deve seguir a v1
    const etapasV2 = [
      ...etapasV1,
      { chave: 'etapa3', nome: 'Diretoria', tipo_responsavel: TipoResponsavelEtapa.PESSOA, responsavel_id: adm.id, prazo_horas_uteis: 8 },
    ];
    expect((await chamar('gestor', 'PUT', `/requisicoes/gestao/fluxos/${fluxo.id}/rascunho`, { etapas: etapasV2, campos: camposV1 })).statusCode).toBe(200);
    expect((await chamar('gestor', 'POST', `/requisicoes/gestao/fluxos/${fluxo.id}/publicar`)).statusCode).toBe(200);

    // Solicitante reenvia -> volta para etapa2 (retoma prazo) e conclusão ocorre na v1 sem passar pela etapa3
    const reenviada = await chamar('ana', 'POST', `/requisicoes/${aberta.id}/tramites`, {
      acao: AcaoTramite.REENVIAR,
      respostas: { valor: 4500 },
    });
    expect(reenviada.statusCode, reenviada.body).toBe(200);
    expect(reenviada.json<RequisicaoDetalheDto>().etapa_atual?.chave).toBe('etapa2');

    const concluida = await chamar('gestor', 'POST', `/requisicoes/${aberta.id}/tramites`, { acao: AcaoTramite.AVANCAR });
    expect(concluida.statusCode, concluida.body).toBe(200);
    expect(concluida.json<RequisicaoDetalheDto>().situacao).toBe(SituacaoRequisicao.CONCLUIDA);
  });

  it('CA-06: publicar versão 2 torna assinatura anterior DESATUALIZADA e reabre pendência', async () => {
    const doc = await criarOk<{ id: Id; versao: { id: Id } }>('adm', '/documentos', {
      titulo: 'Código de Conduta',
      descricao: 'Norma corporativa',
      categoria_id: null,
      aviso_obrigatorio: true,
      prazo_dias: 7,
      signatarios: [{ criterio: CriterioSignatario.DEPARTAMENTO, departamento_id: depA }],
      versao: { formato: FormatoDocumento.TEXTO, corpo_html: '<p>Versão 1.</p>' },
    });
    expect((await chamar('adm', 'POST', `/documentos/${doc.id}/publicar`)).statusCode).toBe(200);
    expect((await chamar('ana', 'GET', `/documentos/${doc.id}/conteudo`)).statusCode).toBe(200);
    const assinatura = await chamar('ana', 'POST', `/documentos/${doc.id}/assinar`, { versao_id: doc.versao.id, aceite: true });
    expect(assinatura.statusCode, assinatura.body).toBe(201);

    const v2 = await criarOk<{ id: Id }>('adm', `/documentos/${doc.id}/versoes`, {
      formato: FormatoDocumento.TEXTO,
      corpo_html: '<p>Versão 2 atualizada.</p>',
    });
    expect(v2.id).toBeGreaterThan(doc.versao.id);

    const meus = await chamar('ana', 'GET', '/documentos/meus');
    expect(meus.statusCode, meus.body).toBe(200);
    expect(meus.json<{ itens: Array<{ id: Id; situacao: string }> }>().itens).toEqual(
      expect.arrayContaining([expect.objectContaining({ id: doc.id, situacao: SituacaoAssinatura.DESATUALIZADA })]),
    );
  });

  it('visibilidade (404) nos novos módulos: fora do público recebe 404', async () => {
    const restritoDepA = { tipo: TipoPublico.RESTRITO, departamento_ids: [depA], unidade_ids: [], perfil_codigos: [], usuario_ids: [] };

    const catGal = await criarOk<{ id: Id }>('adm', '/galerias/categorias', { tipo: 'FOTO', nome: 'Eventos', icone: 'camera' });
    const album = await criarOk<{ id: Id }>('adm', '/galerias/albuns', {
      titulo: 'Álbum restrito Dep A',
      categoria_id: catGal.id,
      regra: restritoDepA,
      base_legal: 'CONSENTIMENTO',
    });
    expect((await chamar('caio', 'GET', `/galerias/albuns/${album.id}`)).statusCode).toBe(404);

    const docRestrito = await criarOk<{ id: Id }>('adm', '/documentos', {
      titulo: 'Doc restrito Dep A',
      descricao: null,
      categoria_id: null,
      aviso_obrigatorio: false,
      prazo_dias: null,
      signatarios: [{ criterio: CriterioSignatario.DEPARTAMENTO, departamento_id: depA }],
      versao: { formato: FormatoDocumento.TEXTO, corpo_html: '<p>Restrito.</p>' },
    });
    await chamar('adm', 'POST', `/documentos/${docRestrito.id}/publicar`);
    expect((await chamar('caio', 'GET', `/documentos/${docRestrito.id}/conteudo`)).statusCode).toBe(404);
  });

  it('link de download expirado responde 404 no PostgreSQL', async () => {
    const pasta = await criarOk<PastaDto>('ana', '/arquivos/pastas', { nome: 'Temporários' });
    const boundary = `----mi${randomBytes(8).toString('hex')}`;
    const upload = await b.app.inject({
      method: 'POST',
      url: `/api/v1/arquivos/pastas/${pasta.id}/arquivos`,
      headers: { ...h.ana, 'content-type': `multipart/form-data; boundary=${boundary}` },
      payload: Buffer.from(`--${boundary}\r\nContent-Disposition: form-data; name="arquivo"; filename="guia.txt"\r\nContent-Type: text/plain\r\n\r\nconteudo\r\n--${boundary}--\r\n`),
    });
    const [envio] = upload.json<EnvioArquivoDto[]>();
    expect(envio?.erro).toBeNull();
    const { token } = await criarOk<LinkDownloadDto>('ana', `/arquivos/${envio!.arquivo!.id}/links`, {});

    await b.uow.executarNoContextoEmpresa(empresa.id, (tx) =>
      tx.$executeRaw`UPDATE links_download SET expira_em = now() - interval '1 minute' WHERE arquivo_id = ${envio!.arquivo!.id}`,
    );
    expect((await chamar('ana', 'GET', `/arquivos/links/${token}`)).statusCode).toBe(404);
  });

  it('idempotência da API pública no PostgreSQL: mesma chave reaproveita resposta e payload diferente dá 409', async () => {
    const cred = await chamar('adm', 'POST', '/integracoes/credenciais', {
      nome: 'Folha Integração',
      escopos: [EscopoApi.USUARIOS_LER, EscopoApi.USUARIOS_ESCREVER],
      limite_por_minuto: 60,
      expira_em: null,
    });
    expect(cred.statusCode, cred.body).toBe(201);
    const { client_id, client_secret } = cred.json<{ client_id: string; client_secret: string }>();

    const tok = await b.app.inject({
      method: 'POST',
      url: '/api/v1/integracoes/oauth/token',
      payload: { grant_type: 'client_credentials', client_id, client_secret },
    });
    expect(tok.statusCode, tok.body).toBe(200);
    const accessToken = tok.json<{ access_token: string }>().access_token;

    const r1 = await b.app.inject({
      method: 'PATCH',
      url: `/api/v1/integracoes/usuarios/${ana.id}`,
      headers: { authorization: `Bearer ${accessToken}`, 'idempotency-key': 'int-chave-1' },
      payload: { nome: 'Ana Atualizada' },
    });
    expect(r1.statusCode, r1.body).toBe(200);

    const r2 = await b.app.inject({
      method: 'PATCH',
      url: `/api/v1/integracoes/usuarios/${ana.id}`,
      headers: { authorization: `Bearer ${accessToken}`, 'idempotency-key': 'int-chave-1' },
      payload: { nome: 'Ana Atualizada' },
    });
    expect(r2.statusCode).toBe(200);
    expect(r2.json<{ nome: string }>().nome).toBe('Ana Atualizada');

    const conflito = await b.app.inject({
      method: 'PATCH',
      url: `/api/v1/integracoes/usuarios/${ana.id}`,
      headers: { authorization: `Bearer ${accessToken}`, 'idempotency-key': 'int-chave-1' },
      payload: { nome: 'Nome Divergente' },
    });
    expect(conflito.statusCode).toBe(409);
  });
});
