import {
  PerfilAcessoCodigo,
  type AreaConhecimentoDto,
  type CertificadoDto,
  type CursoDetalheDto,
  type CursoResumoDto,
  type LinhaEquipeCapacitacaoDto,
  type PainelCapacitacaoDto,
  type TrilhaDto,
} from '@master-intra/contratos';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { DEP_A, DEP_B, criarCenarioRotas, type CenarioRotas, type Cliente } from '../../__testes__/apoioRotas.js';
import { regraDepartamento } from '../../__testes__/memoriaWave04.js';

const DIA_MIN = 24 * 60;
const TEXTO = (titulo: string) => ({ titulo, tipo: 'TEXTO', corpo_html: '<p>Leia com atenção</p>' });

describe('Rotas HTTP — capacitação', () => {
  let c: CenarioRotas;
  let rh: Cliente;
  let gestor: Cliente;
  let ana: Cliente;
  let caio: Cliente;
  let areaId: number;

  beforeEach(async () => {
    c = await criarCenarioRotas();
    c.amb.banco.criarUsuario(c.empresa, 'rh@alfa.test', [PerfilAcessoCodigo.COLABORADOR, PerfilAcessoCodigo.RH], { nome: 'Rita Humanos', departamento_id: DEP_A });
    c.amb.banco.usuario(c.ids.ana).superior_id = c.ids.gestor;
    await entrarTodos();
    areaId = (await rh('POST', '/capacitacao/areas', { nome: 'Segurança', icone: 'escudo', ordem: 1 })).json<AreaConhecimentoDto>().id;
  });
  afterEach(() => c.app.close());

  async function entrarTodos(): Promise<void> {
    [rh, gestor, ana, caio] = (await Promise.all(['rh', 'gestor', 'ana', 'caio'].map((u) => c.entrar(u)))) as [Cliente, Cliente, Cliente, Cliente];
  }
  const dados = (extra: Record<string, unknown> = {}) => ({
    nome: 'Segurança da informação', formato: 'COMPLETO', area_id: areaId, inicio_em: '2026-12-01T12:00:00.000Z', carga_horaria_segundos: 7200, local: 'PRESENCIAL', visibilidade: 'PUBLICA', ...extra,
  });
  async function ok<T>(r: ReturnType<Cliente>, status = 200): Promise<T> {
    const resposta = await r;
    expect(resposta.statusCode, resposta.body).toBe(status);
    return resposta.json<T>();
  }
  const status = async (r: ReturnType<Cliente>): Promise<number> => (await r).statusCode;
  const criar = (extra: Record<string, unknown> = {}) => ok<CursoDetalheDto>(rh('POST', '/capacitacao/cursos', dados(extra)), 201);
  const publicar = (id: number) => ok<CursoDetalheDto>(rh('POST', `/capacitacao/cursos/${id}/publicar`));
  /** Completo, publicado, com duas aulas e, opcionalmente, avaliação de uma questão. */
  async function cursoCompleto(extra: Record<string, unknown> = {}, maxTentativas?: number): Promise<{ id: number; aulas: number[] }> {
    const { id } = await criar(extra);
    const detalhe = await ok<CursoDetalheDto>(rh('PUT', `/capacitacao/cursos/${id}/grade`, { modulos: [{ titulo: 'Módulo 1', aulas: [TEXTO('Aula 1'), TEXTO('Aula 2')] }] }));
    if (maxTentativas !== undefined) await ok(rh('PUT', `/capacitacao/cursos/${id}/avaliacao`, avaliacao(maxTentativas)));
    await publicar(id);
    return { id, aulas: detalhe.modulos.flatMap((m) => m.aulas.map((a) => a.id)) };
  }
  const avaliacao = (max: number, enunciado = 'Senha se compartilha?') => ({
    titulo: 'Prova', nota_minima: 70, max_tentativas: max, questoes: [{ enunciado, tipo: 'UNICA_ESCOLHA', opcoes: [{ texto: 'Não', correta: true }, { texto: 'Sim', correta: false }] }],
  });
  const verAula = (quem: Cliente, id: number, aula: number) => quem('POST', `/capacitacao/cursos/${id}/aulas/${aula}/progresso`, { tempo_segundos: 60, concluida: true });
  async function responder(quem: Cliente, id: number, certa: boolean) {
    const prova = await ok<{ questoes: { id: number; opcoes: { id: number; texto: string }[] }[] }>(quem('GET', `/capacitacao/cursos/${id}/avaliacao`));
    expect(JSON.stringify(prova)).not.toContain('correta');
    const respostas = prova.questoes.map((q) => ({ questao_id: q.id, opcoes: q.opcoes.filter((o) => (o.texto === 'Não') === certa).map((o) => o.id) }));
    return quem('POST', `/capacitacao/cursos/${id}/avaliacao/tentativas`, { respostas });
  }
  const certificados = (quem: Cliente) => ok<CertificadoDto[]>(quem('GET', '/capacitacao/certificados'));

  it('exige sessão e permissão, e valida a entrada', async () => {
    expect((await c.app.inject({ method: 'GET', url: '/api/v1/capacitacao/painel' })).statusCode).toBe(401);
    expect(await status(ana('POST', '/capacitacao/cursos', dados()))).toBe(403);
    for (const invalido of [{ carga_horaria_segundos: null }, { local: 'ONLINE' }, { visibilidade: 'PRIVADA' }, { visibilidade: 'CONVIDADOS' }, { certificado_segunda_pagina: true }, { area_id: 999_999 }])
      expect(await status(rh('POST', '/capacitacao/cursos', dados(invalido))), JSON.stringify(invalido)).toBe(400);
    const { id } = await criar();
    expect(await status(rh('POST', `/capacitacao/cursos/${id}/publicar`))).toBe(409);
    expect(await status(ana('GET', `/capacitacao/cursos/${id}`))).toBe(404);
  });

  it('RN-CAP-01: sem 100% ou sem aprovação não há conclusão nem certificado', async () => {
    const { id, aulas } = await cursoCompleto({}, 2);
    const [a1, a2] = aulas as [number, number];
    expect(await status(verAula(ana, id, a1))).toBe(409);
    await ok(ana('POST', `/capacitacao/cursos/${id}/iniciar`));
    expect(await ok(verAula(ana, id, a1))).toMatchObject({ situacao: 'EM_ANDAMENTO', progresso: 50 });
    expect(await status(ana('POST', `/capacitacao/cursos/${id}/concluir`))).toBe(409);
    expect(await status(ana('GET', `/capacitacao/cursos/${id}/avaliacao`))).toBe(409);
    expect(await ok(ana('GET', `/capacitacao/cursos/${id}`))).toMatchObject({ proxima_aula_id: a2, certificado_id: null });

    await ok(verAula(ana, id, a2));
    expect(await status(ana('POST', `/capacitacao/cursos/${id}/concluir`))).toBe(409);
    expect(await ok(responder(ana, id, false))).toMatchObject({ numero: 1, nota: 0, aprovado: false, tentativas_restantes: 1 });
    expect(await certificados(ana)).toEqual([]);
    expect(c.amb.conhecimento.certificados).toHaveLength(0);

    expect(await ok(responder(ana, id, true))).toMatchObject({ numero: 2, nota: 100, aprovado: true, matricula: { situacao: 'CONCLUIDO', progresso: 100 } });
    expect(await certificados(ana)).toMatchObject([{ curso: 'Segurança da informação', carga_horaria_segundos: 7200 }]);
    expect(await status(ana('POST', `/capacitacao/cursos/${id}/avaliacao/tentativas`, { respostas: [] }))).toBe(409);
    // RF-CAP-14
    expect(JSON.stringify(c.amb.w06.curriculo)).toContain('Segurança da informação');
  });

  it('RF-CAP-11: esgotar as tentativas reprova; questões respondidas não mudam', async () => {
    const { id, aulas } = await cursoCompleto({}, 1);
    await ok(ana('POST', `/capacitacao/cursos/${id}/iniciar`));
    for (const a of aulas) await ok(verAula(ana, id, a));
    expect(await ok(responder(ana, id, false))).toMatchObject({ tentativas_restantes: 0, matricula: { situacao: 'REPROVADO' } });
    expect(await status(responder(ana, id, true))).toBe(409);
    expect(await status(rh('PUT', `/capacitacao/cursos/${id}/avaliacao`, avaliacao(2, 'Outra pergunta?')))).toBe(409);
    expect(await status(rh('DELETE', `/capacitacao/cursos/${id}/avaliacao`))).toBe(409);
    expect(await status(rh('PUT', `/capacitacao/cursos/${id}/grade`, { modulos: [{ titulo: 'Novo', aulas: [TEXTO('Outra')] }] }))).toBe(409);
    await ok(rh('PUT', `/capacitacao/cursos/${id}/avaliacao`, avaliacao(2)));
    expect(await ok(responder(ana, id, true))).toMatchObject({ aprovado: true });
  });

  it('RF-CAP-07/08 e RN-CAP-03: certificado imutável, PDF restrito e verificação pública mínima', async () => {
    const { id } = await criar({ formato: 'RAPIDO', certificado_segunda_pagina: true, certificado_descricao: 'Conteúdo programático' });
    await publicar(id);
    expect(await status(ana('POST', `/capacitacao/cursos/${id}/concluir`))).toBe(409);
    await ok(ana('POST', `/capacitacao/cursos/${id}/iniciar`));
    await ok(ana('POST', `/capacitacao/cursos/${id}/concluir`));
    await ok(ana('POST', `/capacitacao/cursos/${id}/concluir`));
    const [certificado, ...outros] = await certificados(ana);
    if (!certificado) throw new Error('certificado não emitido');
    expect(outros).toEqual([]);

    const pdf = await ana('GET', `/capacitacao/certificados/${certificado.id}/arquivo`);
    expect(pdf.headers['content-type']).toContain('application/pdf');
    expect(pdf.rawPayload.subarray(0, 5).toString()).toBe('%PDF-');
    expect(pdf.rawPayload.toString('latin1')).toContain('/Count 2');
    expect(await status(caio('GET', `/capacitacao/certificados/${certificado.id}/arquivo`))).toBe(404);

    await ok(rh('PUT', `/capacitacao/cursos/${id}`, dados({ formato: 'RAPIDO', nome: 'Nome novo', carga_horaria_segundos: 60 })));
    const verificar = (codigo: string) => c.app.inject({ method: 'GET', url: `/api/v1/publico/certificados/${codigo}` });
    const publica = await verificar(certificado.codigo_verificacao);
    expect(publica.statusCode, publica.body).toBe(200);
    expect(publica.json()).toEqual({
      curso: 'Segurança da informação',
      carga_horaria_segundos: 7200,
      concluido_em: certificado.concluido_em,
      emitido_em: certificado.emitido_em,
      titular_iniciais: 'A. L.',
    });
    expect(publica.body).not.toMatch(/Ana|Lima|alfa/);
    expect((await verificar(`${c.empresa}.${'x'.repeat(32)}`)).statusCode).toBe(404);
    expect((await verificar('sem-prefixo-de-empresa-valido')).statusCode).toBe(404);
    expect((await verificar('curto')).statusCode).toBe(400);
  });

  it('RF-CAP-05 e CA-04: curso privado e por convite só para o público; demais recebem 404', async () => {
    const privado = await criar({ formato: 'RAPIDO', visibilidade: 'PRIVADA', regra: regraDepartamento(DEP_B) });
    const convite = await criar({ formato: 'RAPIDO', nome: 'Curso por convite', visibilidade: 'CONVIDADOS', convidados_ids: [c.ids.ana] });
    await publicar(privado.id);
    await publicar(convite.id);
    const ids = async (quem: Cliente) => (await ok<{ itens: CursoResumoDto[] }>(quem('GET', '/capacitacao/cursos'))).itens.map((i) => i.id);
    expect([await ids(ana), await ids(caio)]).toEqual([[convite.id], [privado.id]]);
    for (const [metodo, caminho] of [['GET', ''], ['POST', '/inscrever'], ['POST', '/iniciar'], ['GET', '/avaliacao']] as const) expect(await status(ana(metodo, `/capacitacao/cursos/${privado.id}${caminho}`))).toBe(404);
    expect(await status(caio('GET', `/capacitacao/cursos/${convite.id}`))).toBe(404);
    // Quem administra vê o curso, mas não participa fora do público (o autor sempre está nele).
    c.amb.banco.criarUsuario(c.empresa, 'admin@alfa.test', [PerfilAcessoCodigo.ADMIN_GERAL], { nome: 'Davi Admin', departamento_id: DEP_A });
    const admin = await c.entrar('admin');
    expect(await status(admin('GET', `/capacitacao/cursos/${privado.id}`))).toBe(200);
    expect(await status(admin('POST', `/capacitacao/cursos/${privado.id}/inscrever`))).toBe(403);
    expect((await ok<CursoDetalheDto>(ana('GET', `/capacitacao/cursos/${convite.id}`))).gestao).toBeNull();
  });

  it('RF-CAP-01/02/03: painel por situação e filtros', async () => {
    const rapido = await criar({ formato: 'RAPIDO', nome: 'Pílula de ergonomia' });
    await publicar(rapido.id);
    const { id } = await cursoCompleto();
    await ok(ana('POST', `/capacitacao/cursos/${id}/inscrever`));
    const grupos = async () => Object.fromEntries((await ok<PainelCapacitacaoDto>(ana('GET', '/capacitacao/painel'))).grupos.map((g) => [g.grupo, g.itens.map((i) => i.id)]));
    expect(await grupos()).toEqual({ PENDENTES: [id], INICIADOS: [], OBRIGATORIOS: [], CONCLUIDOS: [], RAPIDOS: [rapido.id] });
    await ok(ana('POST', `/capacitacao/cursos/${id}/iniciar`));
    expect(await grupos()).toMatchObject({ PENDENTES: [], INICIADOS: [id] });
    const filtrar = async (q: string) => (await ok<{ itens: CursoResumoDto[] }>(ana('GET', `/capacitacao/cursos?${q}`))).itens.map((i) => i.id);
    expect(await filtrar('formato=RAPIDO')).toEqual([rapido.id]);
    expect(await filtrar('busca=informa')).toEqual([id]);
    expect(await filtrar('grupo=INICIADOS')).toEqual([id]);
    const futuro = await criar({ formato: 'RAPIDO', inicio_em: '2027-02-01T12:00:00.000Z' });
    await publicar(futuro.id);
    expect(await status(ana('POST', `/capacitacao/cursos/${futuro.id}/iniciar`))).toBe(409);
  });

  it('RF-CAP-10: a trilha sequencial libera um curso por vez', async () => {
    const [a, b] = [await criar({ formato: 'RAPIDO', nome: 'Básico' }), await criar({ formato: 'RAPIDO', nome: 'Avançado' })];
    await publicar(a.id);
    await publicar(b.id);
    const corpo = { titulo: 'Trilha de segurança', cursos_ids: [a.id, b.id] };
    expect(await status(ana('POST', '/capacitacao/trilhas', corpo))).toBe(403);
    const { id } = await ok<TrilhaDto>(rh('POST', '/capacitacao/trilhas', corpo), 201);
    expect(await status(ana('POST', `/capacitacao/cursos/${b.id}/iniciar`))).toBe(409);
    await ok(ana('POST', `/capacitacao/cursos/${a.id}/iniciar`));
    await ok(ana('POST', `/capacitacao/cursos/${a.id}/concluir`));
    expect(await ok(ana('GET', `/capacitacao/trilhas/${id}`))).toMatchObject({ progresso: 50, cursos: [{ concluido: true, liberado: true }, { concluido: false, liberado: true }] });
    await ok(ana('POST', `/capacitacao/cursos/${b.id}/iniciar`));
  });

  it('RF-CAP-12 e RN-CAP-02: obrigatório por departamento, com pendência e aviso ao superior no vencimento', async () => {
    const { id } = await cursoCompleto();
    const regras = { regras: [{ departamento_id: DEP_A, prazo_dias: 10 }] };
    expect(await status(gestor('PUT', `/capacitacao/cursos/${id}/obrigatoriedades`, regras))).toBe(403);
    expect(await status(rh('PUT', `/capacitacao/cursos/${id}/obrigatoriedades`, { regras: [{ departamento_id: 999_999, prazo_dias: 10 }] }))).toBe(400);
    await ok(rh('PUT', `/capacitacao/cursos/${id}/obrigatoriedades`, regras));
    expect(await ok(ana('GET', '/capacitacao/pendencias'))).toMatchObject([{ tipo: 'CURSO', id, prazo: '2027-01-02T12:00:00.000Z' }]);
    expect(await ok(caio('GET', '/capacitacao/pendencias'))).toEqual([]);
    expect(c.amb.w04.dados.notificacoes.some((n) => n.usuarioId === c.ids.ana && n.tipo === 'capacitacao.obrigatorio')).toBe(true);

    // Mudança de departamento: o job diário inclui quem chegou.
    const { cursos, aprendizagem } = c.amb.servicos.fase2Conhecimento;
    c.amb.banco.usuario(c.ids.caio).departamento_id = DEP_A;
    await c.amb.uow.executar(c.empresa, (ctx) => cursos.sincronizarTodos(ctx));
    expect(await ok(caio('GET', '/capacitacao/pendencias'))).toHaveLength(1);

    const lembretes = () =>
      c.amb.uow.executar(c.empresa, async (ctx) => {
        const agora = c.amb.relogio.agora();
        return (await aprendizagem.lembretes(ctx, agora, new Date(agora.getTime() + 7 * DIA_MIN * 60_000))).filter((l) => l.chave.includes(`:${c.ids.ana}:`));
      });
    expect(await lembretes()).toEqual([]);
    c.amb.relogio.avancarMinutos(5 * DIA_MIN);
    expect(await lembretes()).toMatchObject([{ tipo: 'capacitacao.a_vencer', destinatarios: [c.ids.ana] }]);
    c.amb.relogio.avancarMinutos(6 * DIA_MIN);
    expect((await lembretes()).map((l) => [l.tipo, l.destinatarios])).toEqual([['capacitacao.vencido', [c.ids.ana]], ['capacitacao.vencido', [c.ids.gestor]]]);
  });

  it('RF-CAP-13: gestor vê e exporta só a própria equipe; colaborador recebe 403', async () => {
    const { id } = await cursoCompleto();
    for (const quem of [ana, caio]) await ok(quem('POST', `/capacitacao/cursos/${id}/iniciar`));
    const nomes = async (quem: Cliente, q = '') => (await ok<{ itens: LinhaEquipeCapacitacaoDto[] }>(quem('GET', `/capacitacao/equipe${q}`))).itens.map((l) => l.usuario.nome);
    expect(await nomes(gestor)).toEqual(['Ana Lima']);
    expect(await nomes(rh)).toEqual(['Ana Lima', 'Caio Rocha']);
    expect(await nomes(gestor, `?usuario_id=${c.ids.caio}`)).toEqual([]);
    expect(await status(ana('GET', '/capacitacao/equipe'))).toBe(403);
    expect(await status(ana('GET', '/capacitacao/equipe/exportar'))).toBe(403);
    const csv = await gestor('GET', '/capacitacao/equipe/exportar?formato=csv');
    expect(csv.statusCode).toBe(200);
    expect(csv.body).toContain('Ana Lima');
    expect(csv.body).not.toContain('Caio Rocha');
    expect(JSON.stringify(c.amb.auditoria.registros)).toContain('capacitacao.equipe.exportar');
  });
});
