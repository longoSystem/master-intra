import { randomBytes } from 'node:crypto';
import {
  ModuloCodigo,
  NivelImpactoUrgencia,
  PerfilAcessoCodigo,
  PrioridadeChamado,
  StatusChamado,
  StatusNaoConformidade,
  StatusVaga,
  TipoDivulgacaoVaga,
  TipoObraBiblioteca,
} from '@master-intra/contratos';
import { afterEach, describe, expect, it } from 'vitest';
import { construirAplicacao } from '../aplicacao.js';
import { validarAmbiente } from '../config/ambiente.js';
import { CaptchaFailClosedProducao, criarCaptchaPadrao } from '../modulos/extranet/captcha.js';
import { calcularPrioridadeChamado } from '../modulos/helpdesk/servico.js';
import { criarAmbienteTeste, SENHA_VALIDA } from '../__testes__/memoria.js';

const AMBIENTE_TESTE = validarAmbiente({
  NODE_ENV: 'test',
  DATABASE_URL: 'postgresql://teste:teste@localhost:5432/master-intra-saas?schema=public',
  JWT_ACCESS_SECRET: randomBytes(32).toString('hex'),
  JWT_REFRESH_SECRET: randomBytes(32).toString('hex'),
  FIELD_ENCRYPTION_KEY: randomBytes(32).toString('hex'),
  HASH_PEPPER: randomBytes(32).toString('hex'),
  CORS_ALLOWED_ORIGINS: 'http://localhost:5173',
  WORKER_ENABLED: 'false',
});

describe('Wave 04 Fase 3 — Help Desk, Biblioteca, Auditoria Interna e Extranet', () => {
  const apps: Awaited<ReturnType<typeof construirAplicacao>>[] = [];

  afterEach(async () => {
    while (apps.length > 0) await apps.pop()?.close();
  });

  async function montar() {
    const env = criarAmbienteTeste();
    const app = await construirAplicacao({ ambiente: AMBIENTE_TESTE, silenciarLogs: true, servicos: env.servicos });
    apps.push(app);
    const empresa = env.banco.criarEmpresa('alfa');
    const depTi = 1;
    const depRh = 2;
    const admin = env.banco.criarUsuario(empresa, 'admin@alfa.test', [PerfilAcessoCodigo.COLABORADOR, PerfilAcessoCodigo.ADMIN_GERAL], {
      departamento_id: depTi,
    });
    const colab = env.banco.criarUsuario(empresa, 'colab@alfa.test', [PerfilAcessoCodigo.COLABORADOR], {
      departamento_id: depRh,
    });
    const atendente = env.banco.criarUsuario(empresa, 'atend@alfa.test', [PerfilAcessoCodigo.COLABORADOR], {
      departamento_id: depTi,
    });
    const externo = env.banco.criarUsuario(empresa, 'externo@parceiro.test', [PerfilAcessoCodigo.EXTERNO], {
      externo: true,
    });
    for (const mod of [ModuloCodigo.HLP, ModuloCodigo.BIB, ModuloCodigo.AUD, ModuloCodigo.EXT]) {
      env.banco.atribuir(empresa, admin, PerfilAcessoCodigo.ADMIN_MODULO, mod);
    }
    env.banco.atribuir(empresa, colab, PerfilAcessoCodigo.ADMIN_MODULO, ModuloCodigo.HLP);
    env.banco.atribuir(empresa, colab, PerfilAcessoCodigo.ADMIN_MODULO, ModuloCodigo.BIB);
    env.banco.atribuir(empresa, colab, PerfilAcessoCodigo.ADMIN_MODULO, ModuloCodigo.AUD);
    env.banco.atribuir(empresa, atendente, PerfilAcessoCodigo.ADMIN_MODULO, ModuloCodigo.HLP);
    env.banco.atribuir(empresa, atendente, PerfilAcessoCodigo.ADMIN_MODULO, ModuloCodigo.AUD);
    env.banco.atribuir(empresa, externo, PerfilAcessoCodigo.ADMIN_MODULO, ModuloCodigo.EXT);

    await app.ready();

    const login = async (email: string) => {
      const r = await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { empresa: 'alfa', email, senha: SENHA_VALIDA } });
      expect(r.statusCode).toBe(200);
      return { authorization: `Bearer ${r.json<{ access_token: string }>().access_token}` };
    };

    return {
      env,
      app,
      empresa,
      depTi,
      depRh,
      admin,
      colab,
      atendente,
      externo,
      login,
      hAdmin: await login('admin@alfa.test'),
      hColab: await login('colab@alfa.test'),
      hAtend: await login('atend@alfa.test'),
      hExterno: await login('externo@parceiro.test'),
    };
  }

  it('Extranet: usuário externo recebe 404 em feed (/social), contatos (/contatos) e perfis (/perfil), mas acessa extranet', async () => {
    const { app, hExterno } = await montar();

    expect((await app.inject({ method: 'GET', url: '/api/v1/social', headers: hExterno })).statusCode).toBe(404);
    expect((await app.inject({ method: 'GET', url: '/api/v1/contatos', headers: hExterno })).statusCode).toBe(404);
    expect((await app.inject({ method: 'GET', url: '/api/v1/perfil/1', headers: hExterno })).statusCode).toBe(404);
    expect((await app.inject({ method: 'GET', url: '/api/v1/extranet/compartilhamentos', headers: hExterno })).statusCode).toBe(200);
    expect((await app.inject({ method: 'GET', url: '/api/v1/extranet/noticias', headers: hExterno })).statusCode).toBe(200);
  });

  it('Extranet: canal de denúncias anônimo não grava usuário nem IP e permite consulta por protocolo', async () => {
    const { app, env, hAdmin } = await montar();

    const criada = await app.inject({
      method: 'POST',
      url: '/api/v1/publico/alfa/denuncias',
      headers: { ...hAdmin, 'x-forwarded-for': '203.0.113.50' },
      payload: {
        categoria: 'CONDUTA',
        descricao: 'Relato detalhado de conduta inadequada no setor.',
      },
    });
    expect(criada.statusCode).toBe(201);
    const body = criada.json<{ protocolo: string; status: string }>();
    expect(body.protocolo).toMatch(/^DEN-/);
    expect(body.status).toBe('RECEBIDA');

    const registro = env.fase3Operacional.denuncias[0] as Record<string, unknown>;
    expect(registro).toBeDefined();
    expect('usuario_id' in registro).toBe(false);
    expect('ip_hash' in registro).toBe(false);
    expect('ip' in registro).toBe(false);

    const consulta = await app.inject({ method: 'GET', url: `/api/v1/publico/alfa/denuncias/${body.protocolo}` });
    expect(consulta.statusCode).toBe(200);
    expect(consulta.json<{ protocolo: string }>().protocolo).toBe(body.protocolo);
  });

  it('Extranet: CaptchaVerifier é fail-closed em produção e Trabalhe Conosco aceita candidatura pública', async () => {
    expect(await criarCaptchaPadrao('production').verificar('qualquer')).toBe(false);
    expect(await new CaptchaFailClosedProducao().verificar('token')).toBe(false);

    const { app, env, empresa, admin } = await montar();
    env.fase3Operacional.vagasExternas.push({
      id: 901,
      empresaId: empresa,
      titulo: 'Dev Backend',
      descricao_html: '<p>Vaga</p>',
      requisitos_html: null,
      tipo_divulgacao: TipoDivulgacaoVaga.EXTERNA,
      departamento_id: null,
      cargo_id: null,
      unidade_id: null,
      gestor_id: admin,
      status: StatusVaga.ABERTA,
      etapa_visivel_gestor_ordem: null,
      publicada_em: new Date().toISOString(),
      encerrada_em: null,
      criado_em: new Date().toISOString(),
      etapas: [{ id: 1, vaga_id: 901, nome: 'Triagem', ordem: 1, sigilosa_gestor_atual: false }],
    });

    const vagasRes = await app.inject({ method: 'GET', url: '/api/v1/publico/alfa/vagas' });
    expect(vagasRes.statusCode).toBe(200);
    expect(vagasRes.json()).toHaveLength(1);

    // Honeypot preenchido deve rejeitar (400)
    const botRes = await app.inject({
      method: 'POST',
      url: '/api/v1/publico/alfa/vagas/901/candidaturas',
      payload: { nome: 'Bot', email: 'bot@teste.local', honeypot: 'preenchido' },
    });
    expect(botRes.statusCode).toBe(400);

    const okRes = await app.inject({
      method: 'POST',
      url: '/api/v1/publico/alfa/vagas/901/candidaturas',
      payload: { nome: 'Candidata Real', email: 'real@teste.local' },
    });
    expect(okRes.statusCode).toBe(201);
  });

  it('Help Desk: fail-closed (404) com flag desligada e pausa SLA enquanto aguarda solicitante', async () => {
    const { app, env, empresa, hAdmin, hColab, hAtend, atendente, login } = await montar();

    // Flag ausente -> 404
    expect((await app.inject({ method: 'GET', url: '/api/v1/helpdesk/chamados', headers: hColab })).statusCode).toBe(404);
    expect(await env.servicos.fase3Operacional.helpdesk.encerrarResolvidosExpirados(empresa)).toBe(0);

    // Liga flag HLP para a empresa
    env.fase3Operacional.flagsModulo.set(`${empresa}:${ModuloCodigo.HLP}:null`, true);
    env.relogio.atual = new Date('2026-12-23T12:00:00.000Z'); // quarta 09h BRT

    expect(calcularPrioridadeChamado(NivelImpactoUrgencia.CRITICO, NivelImpactoUrgencia.ALTO)).toBe(PrioridadeChamado.URGENTE);

    const grpRes = await app.inject({
      method: 'POST',
      url: '/api/v1/helpdesk/grupos',
      headers: hAdmin,
      payload: { nome: 'Suporte TI', membros_ids: [atendente] },
    });
    expect(grpRes.statusCode).toBe(201);
    const grupoId = grpRes.json<{ id: number }>().id;

    const catRes = await app.inject({
      method: 'POST',
      url: '/api/v1/helpdesk/categorias',
      headers: hAdmin,
      payload: { grupo_id: grupoId, nome: 'Acesso', sla_resposta_minutos: 60, sla_solucao_minutos: 240 },
    });
    expect(catRes.statusCode).toBe(201);
    const catId = catRes.json<{ id: number }>().id;

    const aberto = await app.inject({
      method: 'POST',
      url: '/api/v1/helpdesk/chamados',
      headers: hColab,
      payload: {
        grupo_id: grupoId,
        categoria_id: catId,
        titulo: 'Sem acesso VPN',
        descricao_html: '<p>Erro ao conectar</p>',
        impacto: NivelImpactoUrgencia.ALTO,
        urgencia: NivelImpactoUrgencia.ALTO,
      },
    });
    expect(aberto.statusCode).toBe(201);
    const chamado = aberto.json<{ id: number; prioridade: string; sla_solucao_ate: string }>();
    expect(chamado.prioridade).toBe(PrioridadeChamado.ALTA);

    // Pausa aguardando solicitante
    const pausado = await app.inject({ method: 'POST', url: `/api/v1/helpdesk/chamados/${chamado.id}/pausar`, headers: hAtend, payload: {} });
    expect(pausado.statusCode).toBe(200);
    expect(pausado.json<{ status: string }>().status).toBe(StatusChamado.AGUARDANDO_SOLICITANTE);

    // Avança 2 horas úteis (09h -> 11h BRT) e renova token do solicitante
    env.relogio.atual = new Date('2026-12-23T14:00:00.000Z');
    const hColabAtual = await login('colab@alfa.test');

    // Solicitante responde -> retoma automaticamente e desloca SLA
    const inter = await app.inject({
      method: 'POST',
      url: `/api/v1/helpdesk/chamados/${chamado.id}/interacoes`,
      headers: hColabAtual,
      payload: { mensagem: 'Segue print do erro' },
    });
    expect(inter.statusCode).toBe(201);

    const detalhado = await app.inject({ method: 'GET', url: `/api/v1/helpdesk/chamados/${chamado.id}`, headers: hColabAtual });
    expect(detalhado.statusCode).toBe(200);
    const depois = detalhado.json<{ status: string; tempo_pausado_segundos: number; sla_solucao_ate: string }>();
    expect(depois.status).toBe(StatusChamado.EM_ATENDIMENTO);
    expect(depois.tempo_pausado_segundos).toBe(7200);
    expect(Date.parse(depois.sla_solucao_ate)).toBeGreaterThan(Date.parse(chamado.sla_solucao_ate));
  });

  it('Biblioteca: bloqueia novo empréstimo quando leitor possui item em atraso', async () => {
    const { app, env, hAdmin, hColab } = await montar();
    env.relogio.atual = new Date('2026-12-01T12:00:00.000Z');

    const obraRes = await app.inject({
      method: 'POST',
      url: '/api/v1/biblioteca/obras',
      headers: hAdmin,
      payload: { titulo: 'Arquitetura Limpa', autor: 'Autor X', tipo: TipoObraBiblioteca.FISICA },
    });
    expect(obraRes.statusCode).toBe(201);
    const obraId = obraRes.json<{ id: number }>().id;

    const ex1 = (await app.inject({ method: 'POST', url: `/api/v1/biblioteca/obras/${obraId}/exemplares`, headers: hAdmin, payload: { codigo_patrimonio: 'PAT-01' } })).json<{ id: number }>().id;
    const ex2 = (await app.inject({ method: 'POST', url: `/api/v1/biblioteca/obras/${obraId}/exemplares`, headers: hAdmin, payload: { codigo_patrimonio: 'PAT-02' } })).json<{ id: number }>().id;

    const emp1 = await app.inject({ method: 'POST', url: '/api/v1/biblioteca/emprestimos', headers: hColab, payload: { exemplar_id: ex1 } });
    expect(emp1.statusCode).toBe(201);

    // Avança 20 dias (prazo padrão é 15 dias -> atrasado)
    env.relogio.atual = new Date('2026-12-21T12:00:00.000Z');

    const emp2 = await app.inject({ method: 'POST', url: '/api/v1/biblioteca/emprestimos', headers: hColab, payload: { exemplar_id: ex2 } });
    expect(emp2.statusCode).toBe(409);
  });

  it('Auditoria Interna: impede auditor no próprio departamento e impede responsável de encerrar NC', async () => {
    const { app, depTi, depRh, admin, colab, atendente, hAdmin, hColab, hAtend } = await montar();

    const modeloRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auditoria-interna/modelos',
      headers: hAdmin,
      payload: { nome: 'Checklist ISO', perguntas: [{ texto: 'Processo documentado?', peso: 2, ordem: 1 }] },
    });
    expect(modeloRes.statusCode).toBe(201);
    const modeloId = modeloRes.json<{ id: number }>().id;

    // RN-AUD-01: auditor (admin, depTi) não pode auditar depTi
    const autoAud = await app.inject({
      method: 'POST',
      url: '/api/v1/auditoria-interna/auditorias',
      headers: hAdmin,
      payload: { modelo_id: modeloId, departamento_id: depTi, auditor_id: admin, titulo: 'Aud TI', data_prevista: '2026-12-28' },
    });
    expect(autoAud.statusCode).toBe(409);

    // Auditoria válida: admin (depTi) audita depRh
    const audRes = await app.inject({
      method: 'POST',
      url: '/api/v1/auditoria-interna/auditorias',
      headers: hAdmin,
      payload: { modelo_id: modeloId, departamento_id: depRh, auditor_id: admin, titulo: 'Aud RH', data_prevista: '2026-12-28' },
    });
    expect(audRes.statusCode).toBe(201);
    const audId = audRes.json<{ id: number }>().id;

    const ncRes = await app.inject({
      method: 'POST',
      url: `/api/v1/auditoria-interna/auditorias/${audId}/nao-conformidades`,
      headers: hAdmin,
      payload: { descricao: 'Falta evidência de treinamento', responsavel_id: colab, prazo: '2027-01-10' },
    });
    expect(ncRes.statusCode).toBe(201);
    const ncId = ncRes.json<{ id: number }>().id;

    // RN-AUD-02: próprio responsável (colab) não pode verificar eficácia e encerrar NC
    const autoVerif = await app.inject({
      method: 'POST',
      url: `/api/v1/auditoria-interna/nao-conformidades/${ncId}/verificar-eficacia`,
      headers: hColab,
      payload: { eficaz: true },
    });
    expect(autoVerif.statusCode).toBe(403);

    // Terceiro verificador (atendente) verifica eficácia e encerra NC
    expect(atendente).not.toBe(colab);
    const verifOk = await app.inject({
      method: 'POST',
      url: `/api/v1/auditoria-interna/nao-conformidades/${ncId}/verificar-eficacia`,
      headers: hAtend,
      payload: { eficaz: true },
    });
    expect(verifOk.statusCode).toBe(200);
    expect(verifOk.json<{ status: string }>().status).toBe(StatusNaoConformidade.ENCERRADA);
  });
});
