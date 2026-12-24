import { randomBytes } from 'node:crypto';
import { PerfilAcessoCodigo, type Id } from '@master-intra/contratos';
import type { FastifyInstance } from 'fastify';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { SENHA_VALIDA, criarAmbienteTeste, type AmbienteTeste } from '../__testes__/memoria.js';
import { regraDepartamento } from '../__testes__/memoriaWave04.js';
import { construirAplicacao } from '../aplicacao.js';
import { validarAmbiente } from '../config/ambiente.js';

const ambiente = validarAmbiente({
  NODE_ENV: 'test',
  DATABASE_URL: 'postgresql://teste:teste@localhost:5432/master-intra-saas?schema=public',
  JWT_ACCESS_SECRET: randomBytes(32).toString('hex'),
  JWT_REFRESH_SECRET: randomBytes(32).toString('hex'),
  FIELD_ENCRYPTION_KEY: randomBytes(32).toString('hex'),
  HASH_PEPPER: randomBytes(32).toString('hex'),
  CORS_ALLOWED_ORIGINS: 'http://localhost:5173',
  WORKER_ENABLED: 'false',
});

type Cabecalho = { authorization: string };
type Opcao = { id: Id; texto: string; correta: boolean | null };
type Detalhe = { id: Id; perguntas: { id: Id; opcoes: Opcao[] }[] };
const PUBLICO = { visibilidade: 'PUBLICO', criterios: [] };

function opcaoId(d: Detalhe, pergunta: number, opcao: number): Id {
  const id = d.perguntas[pergunta]?.opcoes[opcao]?.id;
  if (id === undefined) throw new Error('opção inexistente');
  return id;
}

describe('Rotas HTTP — Wave 07 (enquetes/quiz, contatos, softwares)', () => {
  let app: FastifyInstance;
  let amb: AmbienteTeste;
  let empresa: Id;
  let ana: Id;
  const DEP_A = 901;
  const DEP_B = 902;

  beforeEach(async () => {
    amb = criarAmbienteTeste();
    empresa = amb.banco.criarEmpresa('alfa');
    amb.banco.criarUsuario(empresa, 'admin@alfa.test', [PerfilAcessoCodigo.COLABORADOR, PerfilAcessoCodigo.ADMIN_GERAL], { nome: 'Admin Geral' });
    amb.banco.criarUsuario(empresa, 'gestor@alfa.test', [PerfilAcessoCodigo.COLABORADOR, PerfilAcessoCodigo.GESTOR], { departamento_id: DEP_A, nome: 'Gabriel Gestor' });
    ana = amb.banco.criarUsuario(empresa, 'ana@alfa.test', [PerfilAcessoCodigo.COLABORADOR], { departamento_id: DEP_A, nome: 'Ana Lima', telefone: '11988887777' });
    amb.banco.criarUsuario(empresa, 'bia@alfa.test', [PerfilAcessoCodigo.COLABORADOR], { departamento_id: DEP_A, nome: 'Bia Souza' });
    amb.banco.criarUsuario(empresa, 'caio@alfa.test', [PerfilAcessoCodigo.COLABORADOR], { departamento_id: DEP_B, nome: 'Caio Rocha' });
    app = await construirAplicacao({ ambiente, silenciarLogs: true, servicos: amb.servicos });
    await app.ready();
  });

  afterEach(async () => {
    await app.close();
  });

  async function login(email: string): Promise<Cabecalho> {
    const r = await app.inject({ method: 'POST', url: '/api/v1/auth/login', payload: { empresa: 'alfa', email, senha: SENHA_VALIDA } });
    expect(r.statusCode).toBe(200);
    return { authorization: `Bearer ${r.json<{ access_token: string }>().access_token}` };
  }

  async function criarEnquete(h: Cabecalho, extra: Record<string, unknown> = {}): Promise<Detalhe> {
    const r = await app.inject({
      method: 'POST',
      url: '/api/v1/enquetes',
      headers: h,
      payload: {
        titulo: 'Melhor dia para o encontro',
        anonima: true,
        multipla_escolha: false,
        regra: PUBLICO,
        perguntas: [{ texto: 'Qual dia você prefere?', opcoes: [{ texto: 'Terça' }, { texto: 'Quinta' }] }],
        ...extra,
      },
    });
    expect(r.statusCode).toBe(201);
    return r.json<Detalhe>();
  }

  it('CA-05: voto anônimo sem vínculo participante↔opção (persistência, resultado e exportação); voto duplicado → 409', async () => {
    const hGestor = await login('gestor@alfa.test');
    const enquete = await criarEnquete(hGestor);
    const hAna = await login('ana@alfa.test');
    const terca = opcaoId(enquete, 0, 0);

    const voto = await app.inject({ method: 'POST', url: `/api/v1/enquetes/${enquete.id}/votar`, headers: hAna, payload: { opcao_ids: [terca] } });
    expect(voto.statusCode).toBe(201);

    // Participação registrada, mas o voto não guarda o usuário.
    expect(amb.w07.dados.participacoes.filter((p) => p.conteudoId === enquete.id).map((p) => p.usuarioId)).toEqual([ana]);
    const votos = amb.w07.dados.votos.filter((v) => v.conteudoId === enquete.id);
    expect(votos).toHaveLength(1);
    expect(votos[0]?.usuarioId).toBeNull();

    const repetido = await app.inject({ method: 'POST', url: `/api/v1/enquetes/${enquete.id}/votar`, headers: hAna, payload: { opcao_ids: [terca] } });
    expect(repetido.statusCode).toBe(409);

    // Resultado do autor: totais e %, sem segmentação (anônima).
    const resultado = await app.inject({ method: 'GET', url: `/api/v1/enquetes/${enquete.id}/resultado`, headers: hGestor });
    expect(resultado.statusCode).toBe(200);
    const corpo = resultado.json<{ total_participantes: number; segmentado: boolean; segmentos: unknown[]; perguntas: { opcoes: { votos: number; percentual: number }[] }[] }>();
    expect(corpo.total_participantes).toBe(1);
    expect(corpo.segmentado).toBe(false);
    expect(corpo.segmentos).toEqual([]);
    expect(corpo.perguntas[0]?.opcoes[0]).toMatchObject({ votos: 1, percentual: 100 });
    expect(resultado.body).not.toContain('Ana Lima');

    // Exportação só agregada, sem votantes.
    const csv = await app.inject({ method: 'GET', url: `/api/v1/enquetes/${enquete.id}/resultado/exportar?formato=csv`, headers: hGestor });
    expect(csv.statusCode).toBe(200);
    expect(csv.headers['x-content-type-options']).toBe('nosniff');
    expect(csv.body).not.toContain('Ana Lima');
    expect(csv.body).not.toContain('ana@alfa.test');
    expect(JSON.stringify(amb.auditoria.registros)).not.toContain(String(terca));
  });

  it('enquetes: após o 1º voto pergunta/alternativas/anonimato são imutáveis (409); 404 invisível; 403 sem permissão; 400 inválido', async () => {
    const hGestor = await login('gestor@alfa.test');
    const enquete = await criarEnquete(hGestor);
    const hBia = await login('bia@alfa.test');
    expect((await app.inject({ method: 'POST', url: `/api/v1/enquetes/${enquete.id}/votar`, headers: hBia, payload: { opcao_ids: [opcaoId(enquete, 0, 1)] } })).statusCode).toBe(201);

    const alterar = await app.inject({
      method: 'PUT',
      url: `/api/v1/enquetes/${enquete.id}`,
      headers: hGestor,
      payload: { titulo: 'Melhor dia para o encontro', anonima: false, multipla_escolha: false, regra: PUBLICO, perguntas: [{ texto: 'Qual dia você prefere?', opcoes: [{ texto: 'Terça' }, { texto: 'Quinta' }] }] },
    });
    expect(alterar.statusCode).toBe(409);

    // Enquete restrita ao DEP_A: Caio (DEP_B) não enxerga → 404 (inclusive para votar).
    const restrita = await criarEnquete(hGestor, { titulo: 'Pesquisa do departamento', regra: regraDepartamento(DEP_A) });
    const hCaio = await login('caio@alfa.test');
    expect((await app.inject({ method: 'GET', url: `/api/v1/enquetes/${restrita.id}`, headers: hCaio })).statusCode).toBe(404);
    expect((await app.inject({ method: 'POST', url: `/api/v1/enquetes/${restrita.id}/votar`, headers: hCaio, payload: { opcao_ids: [opcaoId(restrita, 0, 0)] } })).statusCode).toBe(404);
    const listaCaio = await app.inject({ method: 'GET', url: '/api/v1/enquetes?filtro=TODAS', headers: hCaio });
    expect(listaCaio.json<{ itens: { id: Id }[] }>().itens.map((e) => e.id)).not.toContain(restrita.id);

    // Colaborador não cria enquete → 403; corpo inválido → 400.
    expect((await app.inject({ method: 'POST', url: '/api/v1/enquetes', headers: hCaio, payload: { titulo: 'Tentativa', regra: PUBLICO, perguntas: [{ texto: 'Pergunta?', opcoes: [{ texto: 'A' }, { texto: 'B' }] }] } })).statusCode).toBe(403);
    expect((await app.inject({ method: 'POST', url: '/api/v1/enquetes', headers: hGestor, payload: { titulo: 'Sem perguntas', regra: PUBLICO, perguntas: [] } })).statusCode).toBe(400);

    // Filtro Abertas/Fechadas.
    expect((await app.inject({ method: 'POST', url: `/api/v1/enquetes/${enquete.id}/encerrar`, headers: hGestor })).statusCode).toBe(200);
    const fechadas = await app.inject({ method: 'GET', url: '/api/v1/enquetes?filtro=FECHADAS', headers: hBia });
    expect(fechadas.json<{ itens: { id: Id }[] }>().itens.map((e) => e.id)).toEqual([enquete.id]);
  });

  it('quiz: pontuação do participante e ranking só para o criador', async () => {
    const hGestor = await login('gestor@alfa.test');
    const quiz = await criarEnquete(hGestor, {
      titulo: 'Quiz de integração',
      tipo: 'QUIZ',
      anonima: false,
      perguntas: [
        { texto: 'Quantos dias tem uma semana?', opcoes: [{ texto: 'Sete', correta: true }, { texto: 'Cinco' }] },
        { texto: 'Qual a cor do céu limpo?', opcoes: [{ texto: 'Verde' }, { texto: 'Azul', correta: true }] },
      ],
    });
    const hAna = await login('ana@alfa.test');
    const r = await app.inject({ method: 'POST', url: `/api/v1/enquetes/${quiz.id}/votar`, headers: hAna, payload: { opcao_ids: [opcaoId(quiz, 0, 0), opcaoId(quiz, 1, 0)] } });
    expect(r.statusCode).toBe(201);
    expect(r.json<{ pontuacao: { acertos: number; total: number; percentual: number } }>().pontuacao).toEqual({ acertos: 1, total: 2, percentual: 50 });

    const ranking = await app.inject({ method: 'GET', url: `/api/v1/enquetes/${quiz.id}/ranking`, headers: hGestor });
    expect(ranking.statusCode).toBe(200);
    expect(ranking.body).toContain('Ana Lima');
    expect((await app.inject({ method: 'GET', url: `/api/v1/enquetes/${quiz.id}/ranking`, headers: hAna })).statusCode).toBe(403);
  });

  it('contatos: guia A–Z com privacidade respeitada; agenda externa com alerta de duplicidade e importação CSV', async () => {
    amb.w06.privacidades.set(`${empresa}:${ana}`, { exibir_aniversario: true, exibir_tempo_casa: true, exibir_telefone: false, exibir_email: false, exibir_curriculo: true });
    const hBia = await login('bia@alfa.test');
    const guia = await app.inject({ method: 'GET', url: '/api/v1/contatos/colaboradores?escopo=MEU_DEPARTAMENTO', headers: hBia });
    expect(guia.statusCode).toBe(200);
    const corpo = guia.json<{ itens: { id: Id; email: string | null; telefone: string | null }[]; letras: string[] }>();
    expect(corpo.letras).toEqual(['A', 'B', 'G']);
    const anaNoGuia = corpo.itens.find((c) => c.id === ana);
    expect(anaNoGuia).toMatchObject({ email: null, telefone: null });
    expect(guia.body).not.toContain('ana@alfa.test');
    expect(guia.body).not.toContain('Caio Rocha');
    // Filtro por e-mail não revela quem ocultou.
    const porEmail = await app.inject({ method: 'GET', url: '/api/v1/contatos/colaboradores?email=ana%40alfa', headers: hBia });
    expect(porEmail.json<{ itens: unknown[] }>().itens).toHaveLength(0);

    // Agenda: colaborador não grava (403); admin grava e recebe alerta de duplicidade normalizado.
    const contato = { tipo: 'FORNECEDOR', nome: 'Fornecedor Exemplo', email: 'Contato@Exemplo.test', telefone: '(11) 3333-4444' };
    expect((await app.inject({ method: 'POST', url: '/api/v1/contatos/externos', headers: hBia, payload: { ...contato, telefone: '1133334444' } })).statusCode).toBe(403);
    const hAdmin = await login('admin@alfa.test');
    const primeiro = await app.inject({ method: 'POST', url: '/api/v1/contatos/externos', headers: hAdmin, payload: { ...contato, telefone: '1133334444' } });
    expect(primeiro.statusCode).toBe(201);
    expect(primeiro.json<{ duplicados: unknown[] }>().duplicados).toEqual([]);
    const segundo = await app.inject({ method: 'POST', url: '/api/v1/contatos/externos', headers: hAdmin, payload: { tipo: 'CLIENTE', nome: 'Outro Nome', email: 'contato@exemplo.test' } });
    expect(segundo.statusCode).toBe(201);
    const dup = segundo.json<{ duplicados: { contato_id: Id; motivo: string }[] }>().duplicados;
    expect(dup).toEqual([{ contato_id: primeiro.json<{ contato: { id: Id } }>().contato.id, nome: 'Fornecedor Exemplo', motivo: 'EMAIL' }]);

    // Dados complementares exigem finalidade (400).
    const semFinalidade = await app.inject({ method: 'POST', url: '/api/v1/contatos/externos', headers: hAdmin, payload: { tipo: 'OUTROS', nome: 'Com Extras', dados_complementares: { notas: 'x' } } });
    expect(semFinalidade.statusCode).toBe(400);

    // Importação: duplicado (telefone) é pulado; linha inválida reportada.
    const csv = 'tipo;nome;email;telefone\nCLIENTE;Cliente Novo;novo@exemplo.test;11955554444\nCLIENTE;Repetido;;1133334444\nCLIENTE;;sem@nome.test;\n';
    const imp = await app.inject({ method: 'POST', url: '/api/v1/contatos/externos/importar', headers: hAdmin, payload: { csv } });
    expect(imp.statusCode).toBe(200);
    const res = imp.json<{ importados: number; invalidos: { linha: number }[]; duplicados: { linha: number; importado: boolean; motivo: string }[] }>();
    expect(res.importados).toBe(1);
    expect(res.duplicados).toEqual([expect.objectContaining({ linha: 3, importado: false, motivo: 'TELEFONE' })]);
    expect(res.invalidos.map((i) => i.linha)).toEqual([4]);

    const exportado = await app.inject({ method: 'GET', url: '/api/v1/contatos/externos/exportar?formato=csv', headers: hAdmin });
    expect(exportado.statusCode).toBe(200);
    expect(exportado.body).toContain('Cliente Novo');
  });

  it('softwares: rejeita URL não HTTPS (400), aceita host interno, visibilidade 404, favoritos, mais acessados e alerta de link quebrado', async () => {
    const hAdmin = await login('admin@alfa.test');
    const base = { nome: 'Portal de Chamados', regra: PUBLICO };
    expect((await app.inject({ method: 'POST', url: '/api/v1/softwares', headers: hAdmin, payload: { ...base, url: 'http://externo.exemplo.test' } })).statusCode).toBe(400);
    expect((await app.inject({ method: 'POST', url: '/api/v1/softwares', headers: hAdmin, payload: { ...base, url: 'https://user:senha@exemplo.test' } })).statusCode).toBe(400);
    expect((await app.inject({ method: 'POST', url: '/api/v1/softwares', headers: hAdmin, payload: { ...base, url: 'javascript:alert(1)' } })).statusCode).toBe(400);
    const interno = await app.inject({ method: 'POST', url: '/api/v1/softwares', headers: hAdmin, payload: { ...base, url: 'http://intranet.local/chamados' } });
    expect(interno.statusCode).toBe(201);

    const cat = await app.inject({ method: 'POST', url: '/api/v1/softwares/categorias', headers: hAdmin, payload: { nome: 'Produtividade' } });
    expect(cat.statusCode).toBe(201);
    const catId = cat.json<{ id: Id }>().id;
    const publico = await app.inject({ method: 'POST', url: '/api/v1/softwares', headers: hAdmin, payload: { nome: 'Editor Online', url: 'https://editor.exemplo.test', categoria_id: catId, regra: PUBLICO } });
    const restrito = await app.inject({ method: 'POST', url: '/api/v1/softwares', headers: hAdmin, payload: { nome: 'Sistema Financeiro', url: 'https://fin.exemplo.test', categoria_id: catId, regra: regraDepartamento(DEP_A) } });
    const idPublico = publico.json<{ id: Id }>().id;
    const idRestrito = restrito.json<{ id: Id }>().id;

    const hCaio = await login('caio@alfa.test');
    expect((await app.inject({ method: 'GET', url: `/api/v1/softwares/${idRestrito}`, headers: hCaio })).statusCode).toBe(404);
    expect((await app.inject({ method: 'POST', url: `/api/v1/softwares/${idRestrito}/acesso`, headers: hCaio })).statusCode).toBe(404);
    expect((await app.inject({ method: 'POST', url: '/api/v1/softwares', headers: hCaio, payload: { ...base, url: 'https://x.exemplo.test' } })).statusCode).toBe(403);
    const cats = await app.inject({ method: 'GET', url: '/api/v1/softwares/categorias', headers: hCaio });
    expect(cats.json<{ id: Id; total: number }[]>().find((c) => c.id === catId)?.total).toBe(1);

    expect((await app.inject({ method: 'PUT', url: `/api/v1/softwares/${idPublico}/favorito`, headers: hCaio })).statusCode).toBe(204);
    const acesso = await app.inject({ method: 'POST', url: `/api/v1/softwares/${idPublico}/acesso`, headers: hCaio });
    expect(acesso.json<{ url: string; acessos: number }>()).toEqual({ url: 'https://editor.exemplo.test/', acessos: 1 });
    const favs = await app.inject({ method: 'GET', url: '/api/v1/softwares?favoritos=true', headers: hCaio });
    expect(favs.json<{ itens: { id: Id; favorito: boolean; regra: unknown }[] }>().itens).toEqual([expect.objectContaining({ id: idPublico, favorito: true, regra: null })]);
    const top = await app.inject({ method: 'GET', url: '/api/v1/softwares/mais-acessados', headers: hCaio });
    expect(top.json<{ id: Id }[]>().map((s) => s.id)).toEqual([idPublico]);

    // RF-SOF-07: verificação periódica marca o link e alerta o admin (fake sem rede).
    amb.w07.links.quebrados.add('https://fin.exemplo.test/');
    await amb.uow.executar(empresa, (ctx) => amb.servicos.wave07.softwares.verificarLinks(ctx, amb.relogio.agora()));
    expect(amb.w07.dados.softwares.find((s) => s.id === idRestrito)?.linkOk).toBe(false);
    expect(amb.w07.dados.softwares.find((s) => s.id === idPublico)?.linkOk).toBe(true);
    const notif = await app.inject({ method: 'GET', url: '/api/v1/notificacoes', headers: hAdmin });
    expect(notif.body).toContain('Links de softwares indisponíveis');
  });
});
