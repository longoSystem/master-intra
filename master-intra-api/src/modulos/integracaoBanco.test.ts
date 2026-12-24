import { PerfilAcessoCodigo as P, type Id } from '@master-intra/contratos';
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

const DIA_MS = 86_400_000;
const emDias = (d: number): Date => new Date(Date.now() + d * DIA_MS);

interface Destinatario {
  usuario: { id: Id };
  pendente: boolean;
  lido_em: string | null;
  respondido_em: string | null;
}
interface DetalheComunicado {
  status: string;
  destinatarios: Destinatario[];
}
interface Pagina {
  itens: { id: Id; protocolo?: string; prazo_em?: string; atrasada?: boolean }[];
  paginacao: { total: number };
}

describe.skipIf(semBancoDeTeste)('Integração com PostgreSQL (RLS + critérios de aceite da Fase 1)', () => {
  let b: BancoIntegracao;
  let a: EmpresaIntegracao;
  let outra: EmpresaIntegracao;
  let depA: Id;
  let depB: Id;
  let depOutra: Id;
  let rh: UsuarioIntegracao;
  let comunicacao: UsuarioIntegracao;
  let dpo: UsuarioIntegracao;
  let ana: UsuarioIntegracao;
  let bruno: UsuarioIntegracao;
  let caio: UsuarioIntegracao;
  let alheio: UsuarioIntegracao;
  let h: Record<'rh' | 'comunicacao' | 'dpo' | 'ana' | 'bruno' | 'caio' | 'alheio', Cabecalhos>;

  beforeAll(async () => {
    b = await abrirBancoIntegracao();
    a = await b.criarEmpresa('a');
    outra = await b.criarEmpresa('b', 3);
    depA = await b.criarDepartamento(a, 'Departamento A');
    depB = await b.criarDepartamento(a, 'Departamento B');
    depOutra = await b.criarDepartamento(outra, 'Departamento alheio');
    rh = await b.criarUsuario(a, 'rh', [P.COLABORADOR, P.RH], depA);
    comunicacao = await b.criarUsuario(a, 'comunicacao', [P.COLABORADOR, P.COMUNICACAO], depA);
    dpo = await b.criarUsuario(a, 'dpo', [P.COLABORADOR, P.DPO], depB);
    ana = await b.criarUsuario(a, 'ana', [P.COLABORADOR], depA);
    bruno = await b.criarUsuario(a, 'bruno', [P.COLABORADOR], depB);
    caio = await b.criarUsuario(a, 'caio', [P.COLABORADOR], depB);
    alheio = await b.criarUsuario(outra, 'alheio', [P.COLABORADOR, P.ADMIN_GERAL], depOutra);
    h = {
      rh: await b.login(a, rh),
      comunicacao: await b.login(a, comunicacao),
      dpo: await b.login(a, dpo),
      ana: await b.login(a, ana),
      bruno: await b.login(a, bruno),
      caio: await b.login(a, caio),
      alheio: await b.login(outra, alheio),
    };
  });

  afterAll(async () => {
    await b?.encerrar();
  });

  const get = (url: string, headers: Cabecalhos) => b.app.inject({ method: 'GET', url: `/api/v1${url}`, headers });
  const post = (url: string, headers: Cabecalhos, payload: object) => b.app.inject({ method: 'POST', url: `/api/v1${url}`, headers, payload });

  async function criarOk(url: string, headers: Cabecalhos, payload: object): Promise<Id> {
    const r = await post(url, headers, payload);
    expect(r.statusCode, r.body).toBe(201);
    return r.json<{ id: Id }>().id;
  }

  const publicar = (id: Id) => b.uow.executar(a.id, (ctx) => b.servicos.comunicacao.comunicados.publicar(ctx, id));

  async function enviarComunicado(destinatarios: object, limite: Date | null = emDias(1)): Promise<Id> {
    const finalidade = await b.uow.executarNoContextoEmpresa(a.id, (tx) => tx.finalidadeComunicado.findFirstOrThrow());
    const id = await criarOk('/comunicados', h.rh, {
      assunto: 'Nova escala de plantão',
      corpo_html: '<p>Confirme a leitura.</p>',
      finalidade_id: finalidade.id,
      limite_retorno: limite?.toISOString() ?? null,
      destinatarios,
    });
    await publicar(id);
    return id;
  }

  const eventosConclusao = (id: Id) =>
    b.uow.executarNoContextoEmpresa(a.id, (tx) => tx.comunicadoEvento.findMany({ where: { comunicado_id: id, tipo: 'CONCLUIDO' } }));

  const regraDepA = () => ({ visibilidade: 'PRIVADO', criterios: [{ criterio: 'DEPARTAMENTO', ids: [depA] }] });

  describe('CA-01 — comunicado com prazo', () => {
    it('mostra a pendência com o limite, atualiza a leitura e esconde a cópia oculta', async () => {
      const id = await enviarComunicado({ responsaveis: [ana.id, bruno.id], copias_ocultas: [caio.id] });

      const pendentes = (await get('/comunicados/pendentes-login', h.ana)).json<{ exibir_janela: boolean; itens: { id: Id; limite_retorno: string }[] }>();
      expect(pendentes.exibir_janela).toBe(true);
      expect(new Date(pendentes.itens.find((i) => i.id === id)?.limite_retorno ?? 0).getTime()).toBeGreaterThan(Date.now());

      expect((await post(`/comunicados/${id}/posicionamentos`, h.ana, { tipo: 'LIDO' })).statusCode).toBe(200);
      const doEmissor = (await get(`/comunicados/${id}`, h.rh)).json<DetalheComunicado>();
      const linhaAna = doEmissor.destinatarios.find((d) => d.usuario.id === ana.id);
      expect(linhaAna?.pendente).toBe(false);
      expect(linhaAna?.respondido_em).toBeTruthy();
      expect(doEmissor.destinatarios.find((d) => d.usuario.id === bruno.id)?.pendente).toBe(true);
      expect(doEmissor.destinatarios.map((d) => d.usuario.id)).toContain(caio.id);

      for (const url of [`/comunicados/${id}`, `/comunicados/${id}/destinatarios`]) {
        const corpo = (await get(url, h.ana)).body;
        expect(corpo).not.toContain(caio.nome);
      }
    });
  });

  describe('CA-04 — conteúdo restrito ao departamento A', () => {
    it('responde 404 no endereço direto e some da busca, das listas e dos contadores', async () => {
      const termo = 'Xilofone';
      const categoria = await criarOk('/categorias', h.comunicacao, { modulo: 'NTC', nome: 'Geral' });
      const antes = (await get('/inicio/contadores', h.bruno)).json<{ avisos: number }>().avisos;
      const antesAna = (await get('/inicio/contadores', h.ana)).json<{ avisos: number }>().avisos;

      const noticia = await criarOk('/noticias', h.comunicacao, { titulo: `${termo} restrito`, corpo_html: '<p>Texto</p>', categoria_id: categoria, regra: regraDepA() });
      const aviso = await criarOk('/avisos', h.comunicacao, { titulo: `${termo} aviso`, corpo_html: '<p>Texto</p>', regra: regraDepA() });

      for (const url of [`/noticias/${noticia}`, `/avisos/${aviso}`, `/conteudos/${noticia}/comentarios`, `/conteudos/${noticia}/reacoes`]) {
        expect((await get(url, h.ana)).statusCode, url).toBe(200);
        expect((await get(url, h.bruno)).statusCode, url).toBe(404);
        expect((await get(url, h.alheio)).statusCode, url).toBe(404);
      }

      const buscaAna = await get(`/busca?q=${termo}`, h.ana);
      expect(buscaAna.statusCode, buscaAna.body).toBe(200);
      expect(buscaAna.json<Pagina>().paginacao.total).toBe(2);
      for (const url of [`/busca?q=${termo}`, `/noticias?busca=${termo}`, '/avisos?aba=TODOS']) {
        const pagina = (await get(url, h.bruno)).json<Pagina>();
        expect(pagina.itens.map((i) => i.id), url).not.toEqual(expect.arrayContaining([noticia]));
        expect(pagina.itens.map((i) => i.id), url).not.toEqual(expect.arrayContaining([aviso]));
        expect(pagina.paginacao.total, url).toBe(0);
      }
      expect((await get('/inicio/contadores', h.bruno)).json<{ avisos: number }>().avisos).toBe(antes);
      expect((await get('/inicio/contadores', h.ana)).json<{ avisos: number }>().avisos).toBe(antesAna + 1);
    });
  });

  describe('CA-05 — enquete anônima', () => {
    it('não permite ligar pessoa e voto na exportação, na auditoria nem no banco (inclusive xmin/ordem física)', async () => {
      const id = await criarOk('/enquetes', h.comunicacao, {
        titulo: 'Pesquisa anônima',
        anonima: true,
        regra: { visibilidade: 'PUBLICO', criterios: [] },
        perguntas: [{ texto: 'Prefere qual turno?', opcoes: [{ texto: 'Manhã' }, { texto: 'Tarde' }] }],
      });
      const detalhe = (await get(`/enquetes/${id}`, h.ana)).json<{ perguntas: { opcoes: { id: Id }[] }[] }>();
      const [manha, tarde] = (detalhe.perguntas[0]?.opcoes ?? []).map((o) => o.id);
      const escolhas: [Cabecalhos, Id | undefined][] = [
        [h.ana, manha],
        [h.bruno, tarde],
        [h.caio, manha],
        [h.dpo, manha],
      ];
      const respostas = await Promise.all(escolhas.map(([quem, opcao]) => post(`/enquetes/${id}/votar`, quem, { opcao_ids: [opcao] })));
      expect(respostas.map((r) => r.statusCode)).toEqual([201, 201, 201, 201]);
      expect((await post(`/enquetes/${id}/votar`, h.ana, { opcao_ids: [tarde] })).statusCode).toBe(409);

      const { colunas, votos, ligados, auditoria } = await b.uow.executarNoContextoEmpresa(a.id, async (tx) => ({
        colunas: await tx.$queryRaw<{ column_name: string }[]>`
          SELECT column_name::text FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'enquete_votos'`,
        votos: await tx.enqueteVoto.findMany({ where: { opcao: { enquete: { conteudo_id: id } } } }),
        // xmin distinto por voto permitiria casá-lo com a participação gravada na mesma transação.
        ligados: await tx.$queryRaw<{ transacoes: number }[]>`
          SELECT count(DISTINCT v.xmin::text)::int AS transacoes FROM enquete_votos v
          JOIN enquete_opcoes o ON o.id = v.opcao_id JOIN enquetes e ON e.id = o.enquete_id WHERE e.conteudo_id = ${id}`,
        auditoria: await tx.logAuditoria.findMany({ where: { acao: 'enquete.participar', entidade_id: String(id) } }),
      }));
      expect(colunas.map((c) => c.column_name).sort()).toEqual(['empresa_id', 'id', 'opcao_id', 'usuario_id']);
      expect(votos).toHaveLength(4);
      expect(votos.every((v) => v.usuario_id === null)).toBe(true);
      expect(votos.filter((v) => v.opcao_id === manha)).toHaveLength(3);
      expect(ligados[0]?.transacoes).toBe(1);
      expect(auditoria).toHaveLength(4);
      expect(auditoria.every((l) => l.antes_depois === null)).toBe(true);

      const csv = await get(`/enquetes/${id}/resultado/exportar?formato=csv`, h.comunicacao);
      expect(csv.statusCode).toBe(200);
      for (const pessoa of [ana, bruno, caio, dpo]) expect(csv.body).not.toContain(pessoa.nome);
    });
  });

  describe('CA-08 — pedido LGPD', () => {
    it('entrega protocolo ao titular e prazo ao encarregado; terceiros não veem', async () => {
      const r = await post('/lgpd/solicitacoes', h.ana, { tipo: 'ELIMINACAO', descricao: 'Pedido de teste' });
      expect(r.statusCode, r.body).toBe(201);
      const pedido = r.json<{ id: Id; protocolo: string; prazo_em: string }>();
      expect(pedido.protocolo).toMatch(/\S{6,}/);
      expect(Math.round((new Date(pedido.prazo_em).getTime() - Date.now()) / DIA_MS)).toBe(15);

      const visto = (await get('/lgpd/solicitacoes', h.dpo)).json<Pagina>().itens.find((i) => i.id === pedido.id);
      expect(visto).toMatchObject({ protocolo: pedido.protocolo, prazo_em: pedido.prazo_em, atrasada: false });
      expect((await get('/lgpd/solicitacoes', h.bruno)).statusCode).toBe(403);
      const semContextoDoTitular = await b.uow.executarNoContextoEmpresa(a.id, (tx) => tx.solicitacaoLgpd.count(), { usuarioId: bruno.id });
      expect(semContextoDoTitular).toBe(0);
    });
  });

  describe('datas e horas vindas do banco', () => {
    it('serializa notificação lida, consentimento revogado e incidente encerrado', async () => {
      const lista = (await get('/notificacoes', h.ana)).json<{ itens: { id: Id }[] }>();
      expect((await post(`/notificacoes/${lista.itens[0]?.id}/lida`, h.ana, {})).statusCode).toBe(204);
      const relida = await get('/notificacoes', h.ana);
      expect(relida.statusCode, relida.body).toBe(200);
      expect(relida.body).toMatch(/"lida_em":"\d{4}-\d{2}-\d{2}T/);

      const [base] = (await get('/lgpd/consentimentos', h.ana)).json<{ base_legal_id: Id }[]>();
      const consentir = (concedido: boolean) =>
        b.app.inject({ method: 'PUT', url: '/api/v1/lgpd/consentimentos', headers: h.ana, payload: { base_legal_id: base?.base_legal_id, concedido } });
      expect((await consentir(true)).statusCode).toBe(200);
      const revogado = await consentir(false);
      expect(revogado.statusCode, revogado.body).toBe(200);
      expect(revogado.body).toMatch(/"revogado_em":"\d{4}-\d{2}-\d{2}T/);

      const incidente = await criarOk('/lgpd/incidentes', h.dpo, { titulo: 'Incidente', descricao: 'Fictício', gravidade: 'BAIXA', detectado_em: emDias(-1).toISOString() });
      const encerrado = await b.app.inject({
        method: 'PATCH',
        url: `/api/v1/lgpd/incidentes/${incidente}`,
        headers: h.dpo,
        payload: { status: 'ENCERRADO', comunicado_anpd_em: emDias(0).toISOString() },
      });
      expect(encerrado.statusCode, encerrado.body).toBe(200);
    });
  });

  describe('RLS com o papel de runtime', () => {
    const tabelas = async (): Promise<string[]> => {
      const linhas = await b.prisma.$queryRaw<{ tabela: string }[]>`
        SELECT c.table_name::text AS tabela FROM information_schema.columns c
          JOIN information_schema.tables t USING (table_schema, table_name)
         WHERE c.table_schema = current_schema() AND c.column_name = 'empresa_id' AND t.table_type = 'BASE TABLE'`;
      return linhas.map((l) => l.tabela);
    };
    // Identificadores vêm do catálogo do próprio banco, nunca de entrada externa.
    const contar = (tabela: string, filtro = 'true') => `SELECT count(*)::int AS n FROM "${tabela}" WHERE ${filtro}`;

    it('toda tabela multiempresa tem RLS habilitada e forçada', async () => {
      const semRls = await b.prisma.$queryRaw<{ relname: string }[]>`
        SELECT c.relname::text FROM pg_class c JOIN pg_attribute a ON a.attrelid = c.oid AND a.attname = 'empresa_id' AND NOT a.attisdropped
         WHERE c.relkind = 'r' AND c.relnamespace = current_schema()::regnamespace AND NOT (c.relrowsecurity AND c.relforcerowsecurity)`;
      expect(semRls).toEqual([]);
    });

    it('sem app.empresa_id_atual nenhuma tabela devolve linhas (exceto a resolução de slug no login)', async () => {
      const lista = (await tabelas()).filter((t) => t !== 'empresa_identificadores');
      expect(lista.length).toBeGreaterThan(50);
      const vazadas: string[] = [];
      for (const t of [...lista, 'empresas']) {
        const [linha] = await b.prisma.$queryRawUnsafe<{ n: number }[]>(contar(t));
        if (linha?.n !== 0) vazadas.push(t);
      }
      expect(vazadas).toEqual([]);
    });

    it('o contexto da empresa A não lê nem grava dados da empresa B', async () => {
      const lista = (await tabelas()).filter((t) => t !== 'empresa_identificadores');
      await b.uow.executarNoContextoEmpresa(a.id, async (tx) => {
        expect(await tx.usuario.count()).toBeGreaterThan(0);
        for (const t of lista) {
          const [linha] = await tx.$queryRawUnsafe<{ n: number }[]>(contar(t, `empresa_id <> ${a.id}`));
          expect(linha?.n, t).toBe(0);
        }
        expect((await tx.usuario.updateMany({ where: { id: alheio.id }, data: { ramal: '9999' } })).count).toBe(0);
      });
      await expect(
        b.uow.executarNoContextoEmpresa(a.id, (tx) => tx.departamento.create({ data: { empresa_id: outra.id, nome: 'Invasor' } })),
      ).rejects.toThrow(/row-level security/);
    });

    it('rejeita FK cruzada entre empresas', async () => {
      await expect(
        b.uow.executarNoContextoEmpresa(a.id, (tx) => tx.usuario.update({ where: { id: ana.id }, data: { departamento_id: depOutra } })),
      ).rejects.toThrow(/[Ff]oreign key/);
    });

    it('respeita o limite de unidades sob concorrência', async () => {
      const criar = (n: number) =>
        b.uow.executarNoContextoEmpresa(outra.id, (tx) =>
          tx.unidade.create({ data: { empresa_id: outra.id, tipo: 'FILIAL', matriz_id: outra.matrizId, nome: `Filial ${n}` } }),
        );
      const resultados = await Promise.allSettled([1, 2, 3, 4, 5, 6].map(criar));
      expect(resultados.filter((r) => r.status === 'fulfilled')).toHaveLength(2);
      expect(await b.uow.executarNoContextoEmpresa(outra.id, (tx) => tx.unidade.count({ where: { excluido_em: null } }))).toBe(3);
    });
  });

  describe('ficha médica — só titular ou concessão vigente', () => {
    it('nega sem usuário no contexto, a terceiros e a concessões revogadas ou expiradas', async () => {
      const salvo = await b.app.inject({ method: 'PUT', url: '/api/v1/perfil/ficha-medica', headers: h.ana, payload: { peso_kg: 70, contatos: [] } });
      expect(salvo.statusCode, salvo.body).toBe(200);

      const lerNoBanco = (usuarioId?: Id) =>
        b.uow.executarNoContextoEmpresa(a.id, (tx) => tx.fichaMedica.count({ where: { usuario_id: ana.id } }), usuarioId === undefined ? {} : { usuarioId });
      const url = `/perfil/${ana.id}/ficha-medica`;
      const conceder = (autorizado: Id, expira: Date | null) =>
        b.uow.executarNoContextoEmpresa(
          a.id,
          (tx) =>
            tx.autorizacaoFichaMedica.create({
              data: { empresa_id: a.id, titular_id: ana.id, autorizado_id: autorizado, escopo: 'FICHA', concedido_em: emDias(-5), expira_em: expira },
            }),
          { usuarioId: ana.id },
        );

      expect(await lerNoBanco(ana.id)).toBe(1);
      expect(await lerNoBanco()).toBe(0);
      for (const [quem, cab] of [[bruno, h.bruno], [rh, h.rh], [dpo, h.dpo]] as const) {
        expect(await lerNoBanco(quem.id)).toBe(0);
        expect((await get(url, cab)).statusCode).toBe(404);
      }

      const concessao = await conceder(bruno.id, emDias(5));
      expect(await lerNoBanco(bruno.id)).toBe(1);
      expect((await get(url, h.bruno)).json<{ peso_kg: number }>().peso_kg).toBe(70);

      expect((await post(`/perfil/ficha-medica/concessoes/${concessao.id}/revogar`, h.ana, {})).statusCode).toBe(200);
      expect(await lerNoBanco(bruno.id)).toBe(0);
      expect((await get(url, h.bruno)).statusCode).toBe(404);

      await conceder(caio.id, emDias(-1));
      expect(await lerNoBanco(caio.id)).toBe(0);
      expect((await get(url, h.caio)).statusCode).toBe(404);
    });
  });

  describe('decisão 13.6 — conclusão atômica e idempotente', () => {
    it('respostas simultâneas concluem uma única vez e repetir não muda o estado', async () => {
      const id = await enviarComunicado({ responsaveis: [ana.id, bruno.id, caio.id] });
      await Promise.all([publicar(id), publicar(id)]);
      const respostas = await Promise.all([h.ana, h.bruno, h.caio].map((cab) => post(`/comunicados/${id}/posicionamentos`, cab, { tipo: 'LIDO' })));
      expect(respostas.map((r) => r.statusCode)).toEqual([200, 200, 200]);
      const detalhe = (await get(`/comunicados/${id}`, h.rh)).json<DetalheComunicado>();
      expect(detalhe.status).toBe('CONCLUIDO');
      expect(detalhe.destinatarios).toHaveLength(3);
      await post(`/comunicados/${id}/posicionamentos`, h.ana, { tipo: 'LIDO' });
      const eventos = await eventosConclusao(id);
      expect(eventos).toHaveLength(1);
      expect(eventos[0]?.detalhes).toMatchObject({ motivo: 'TODOS_RESPONDERAM' });
    });

    it('prazo vencido conclui uma única vez mesmo com rotinas simultâneas', async () => {
      const id = await enviarComunicado({ responsaveis: [ana.id] });
      await b.uow.executarNoContextoEmpresa(a.id, (tx) =>
        tx.comunicado.update({ where: { id }, data: { enviado_em: emDias(-2), limite_retorno: emDias(-1) } }),
      );
      const rotina = () => b.uow.executar(a.id, (ctx) => b.servicos.comunicacao.comunicados.concluirExpirados(ctx));
      await Promise.all([rotina(), rotina(), rotina()]);
      const eventos = await eventosConclusao(id);
      expect(eventos).toHaveLength(1);
      expect(eventos[0]?.detalhes).toMatchObject({ motivo: 'PRAZO_EXPIRADO' });
    });
  });

  describe('SQL real de todas as consultas', () => {
    it('nenhum GET publicado no OpenAPI responde 5xx', async () => {
      const admin = await b.criarUsuario(a, 'admin', [P.COLABORADOR, P.ADMIN_GERAL, P.RH, P.COMUNICACAO, P.DPO], depA);
      const cab = await b.login(a, admin);
      const obrigatorios: Record<string, string> = { q: 'Xilofone', termo: 'teste', formato: 'csv' };
      const rotas = Object.entries(b.app.swagger().paths ?? {}).flatMap(([rota, operacoes]) => (operacoes && 'get' in operacoes ? [rota] : []));
      expect(rotas.length).toBeGreaterThan(80);
      let chamadas = 0;
      const chamar = (url: string) =>
        b.app.inject({ method: 'GET', url, query: obrigatorios, headers: cab, remoteAddress: `10.8.${Math.floor((chamadas += 1) / 100)}.1` });
      /** Primeiro id devolvido pela listagem que antecede o parâmetro (dados reais exercitam a serialização). */
      const idReal = async (lista: string): Promise<string> => {
        if (!rotas.includes(lista) || lista.includes('{')) return '1';
        return /"id":(\d+)/.exec((await chamar(lista)).body)?.[1] ?? '1';
      };
      const falhas: string[] = [];
      for (const rota of rotas) {
        let url = rota.replace(/\{slug\}/, a.slug).replace(/\{\w*usuario\w*\}/i, String(ana.id));
        const lista = url.slice(0, url.indexOf('/{'));
        if (url.includes('{')) url = url.replace(/\{\w+\}/, await idReal(lista)).replace(/\{\w+\}/g, '1');
        const r = await chamar(url);
        // 503 = dependência opcional desligada (ex.: e-mail), não erro de consulta.
        if (r.statusCode >= 500 && r.statusCode !== 503) falhas.push(`${r.statusCode} ${rota}`);
      }
      expect(falhas).toEqual([]);
    }, 90_000);
  });

  describe('RF-ADM-08 — parâmetros de segurança', () => {
    it('o que a empresa salva no painel passa a valer no próximo login', async () => {
      const chefe = await b.criarUsuario(outra, 'chefe', [P.COLABORADOR, P.ADMIN_GERAL], depOutra);
      const r = await b.app.inject({
        method: 'PUT',
        url: '/api/v1/admin/seguranca',
        headers: await b.login(outra, chefe),
        payload: {
          sessao_inatividade_minutos: 10,
          senha_tamanho_minimo: 12,
          senha_expira_dias: 30,
          tentativas_bloqueio: 3,
          mfa_obrigatorio_administradores: false,
        },
      });
      expect(r.statusCode).toBe(200);
      await b.login(outra, chefe);
      const [linha] = await b.uow.executarNoContextoEmpresa(
        outra.id,
        (tx) => tx.$queryRaw<{ minutos: number; troca: boolean }[]>`
          SELECT round(extract(epoch FROM s.expira_em - now()) / 60)::int AS minutos, c.exige_troca_senha AS troca
          FROM sessoes s JOIN credenciais_usuario c ON c.empresa_id = s.empresa_id AND c.usuario_id = s.usuario_id
          WHERE s.usuario_id = ${chefe.id} ORDER BY s.id DESC LIMIT 1`,
        { usuarioId: chefe.id },
      );
      // Senha inicial nunca trocada: vencida assim que a empresa liga a expiração.
      expect(linha).toEqual({ minutos: 10, troca: true });
    });
  });

  describe('auditoria append-only', () => {
    // WHERE false: o privilégio é verificado do mesmo jeito e nenhuma linha estaria em risco.
    it.each([
      ['UPDATE', 'UPDATE logs_auditoria SET acao = acao WHERE false'],
      ['DELETE', 'DELETE FROM logs_auditoria WHERE false'],
      ['UPDATE (eventos)', 'UPDATE comunicado_eventos SET ator_id = ator_id WHERE false'],
      ['DELETE (eventos)', 'DELETE FROM comunicado_eventos WHERE false'],
    ])('nega %s ao papel de runtime', async (_rotulo, sql) => {
      await expect(b.uow.executarNoContextoEmpresa(a.id, (tx) => tx.$executeRawUnsafe(sql))).rejects.toThrow(/permission denied/);
    });
  });
});
