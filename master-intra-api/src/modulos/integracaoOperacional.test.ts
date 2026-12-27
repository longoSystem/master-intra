import { randomBytes } from 'node:crypto';
import {
  PerfilAcessoCodigo as P,
  type AreaTarefaDto,
  type EnvioArquivoDto,
  type Id,
  type LinkDownloadDto,
  type PastaDto,
  type QuadroTarefasDto,
  type RecursoDto,
  type ReservaDto,
  type ReservasCriadasDto,
  type TarefaDetalheDto,
} from '@master-intra/contratos';
import { afterAll, beforeAll, describe, expect, it } from 'vitest';
import { abrirBancoIntegracao, avisarSemBanco, semBancoDeTeste, type BancoIntegracao, type Cabecalhos, type EmpresaIntegracao, type UsuarioIntegracao } from '../__testes__/integracao.js';

avisarSemBanco();

/** Dia local futuro: as reservas usam o relógio real. */
const emDias = (d: number): string => new Date(Date.now() + d * 86_400_000).toISOString().slice(0, 10);

describe.skipIf(semBancoDeTeste)('integração: reservas, tarefas e arquivos no PostgreSQL', () => {
  let b: BancoIntegracao;
  let empresa: EmpresaIntegracao;
  let ana: UsuarioIntegracao;
  let bia: UsuarioIntegracao;
  const h: Record<'adm' | 'ana' | 'bia' | 'gestor', Cabecalhos> = { adm: { authorization: '' }, ana: { authorization: '' }, bia: { authorization: '' }, gestor: { authorization: '' } };
  let gestorId: Id;

  const chamar = (quem: keyof typeof h, method: 'GET' | 'POST' | 'PUT' | 'DELETE', caminho: string, payload?: Record<string, unknown>) =>
    b.app.inject({ method, url: `/api/v1${caminho}`, headers: h[quem], ...(payload ? { payload } : {}) });
  const criar = async <T>(quem: keyof typeof h, caminho: string, payload: Record<string, unknown>): Promise<T> => {
    const r = await chamar(quem, 'POST', caminho, payload);
    expect(r.statusCode, r.body).toBe(201);
    return r.json<T>();
  };

  beforeAll(async () => {
    b = await abrirBancoIntegracao();
    empresa = await b.criarEmpresa('operacional');
    const dep = await b.criarDepartamento(empresa, 'Operações');
    const adm = await b.criarUsuario(empresa, 'adm', [P.ADMIN_GERAL], dep);
    ana = await b.criarUsuario(empresa, 'ana', [P.COLABORADOR], dep);
    bia = await b.criarUsuario(empresa, 'bia', [P.COLABORADOR], dep);
    const gestor = await b.criarUsuario(empresa, 'gestor', [P.COLABORADOR, P.GESTOR], dep);
    gestorId = gestor.id;
    [h.adm, h.ana, h.bia, h.gestor] = [await b.login(empresa, adm), await b.login(empresa, ana), await b.login(empresa, bia), await b.login(empresa, gestor)];
  }, 120_000);
  afterAll(() => b?.encerrar());

  const criarRecurso = async (nome: string, extra: Record<string, unknown> = {}): Promise<RecursoDto> => {
    const tipo = await criar<{ id: Id }>('adm', '/reservas/tipos', { nome: `Tipo ${nome}`, icone: 'sala' });
    return criar<RecursoDto>('adm', '/reservas/recursos', {
      tipo_id: tipo.id,
      nome,
      abertura_minutos: 480,
      fechamento_minutos: 1080,
      intervalo_minutos: 60,
      dias_semana: [0, 1, 2, 3, 4, 5, 6],
      ...extra,
    });
  };

  it('CA-03/RN-RES-01: duas confirmações simultâneas do mesmo horário: só uma vence', async () => {
    const recurso = await criarRecurso('Sala concorrida');
    for (let rodada = 0; rodada < 5; rodada += 1) {
      const pedido = { recurso_id: recurso.id, data: emDias(5 + rodada), horarios: [540, 600], finalidade: 'Disputa' };
      const respostas = await Promise.all([chamar('ana', 'POST', '/reservas', pedido), chamar('bia', 'POST', '/reservas', { ...pedido, horarios: [600, 660] })]);
      expect(respostas.map((r) => r.statusCode).sort(), respostas.map((r) => r.body).join('\n')).toEqual([201, 409]);
    }
    const gravadas = await b.uow.executarNoContextoEmpresa(empresa.id, (tx) => tx.reserva.count({ where: { recurso_id: recurso.id } }));
    expect(gravadas).toBe(5);
  });

  it('CA-03: a constraint de exclusão barra o segundo pedido mesmo sem a checagem prévia da aplicação', async () => {
    const recurso = await criarRecurso('Sala direta');
    const { reservas } = await criar<ReservasCriadasDto>('ana', '/reservas', { recurso_id: recurso.id, data: emDias(6), horarios: [480], finalidade: 'Base' });
    const repetir = b.uow.executarNoContextoEmpresa(
      empresa.id,
      (tx) => tx.$executeRaw`
        INSERT INTO reserva_slots (empresa_id, reserva_id, recurso_id, inicio_em, fim_em, status)
        SELECT empresa_id, reserva_id, recurso_id, inicio_em, fim_em, status FROM reserva_slots WHERE reserva_id = ${reservas[0]!.id}`,
    );
    await expect(repetir).rejects.toThrow(/horário escolhido|ex_reserva_slots_recurso_id_periodo/);
  });

  it('aprovação e cancelamento: o horário cancelado volta a ficar livre', async () => {
    const recurso = await criarRecurso('Sala com dono', { responsaveis_ids: [bia.id] });
    const pedido = { recurso_id: recurso.id, data: emDias(7), horarios: [480], finalidade: 'Reunião' };
    const reserva = (await criar<ReservasCriadasDto>('ana', '/reservas', pedido)).reservas[0]!;
    expect(reserva.status).toBe('AGUARDANDO');
    expect((await chamar('gestor', 'GET', `/reservas/${reserva.id}`)).statusCode).toBe(404);
    const aprovada = await chamar('bia', 'POST', `/reservas/${reserva.id}/decisao`, { aprovar: true });
    expect(aprovada.json<ReservaDto>(), aprovada.body).toMatchObject({ status: 'APROVADA' });
    expect((await chamar('gestor', 'POST', '/reservas', pedido)).statusCode).toBe(409);
    expect((await chamar('ana', 'POST', `/reservas/${reserva.id}/cancelar`, {})).statusCode).toBe(200);
    expect((await chamar('gestor', 'POST', '/reservas', pedido)).statusCode).toBe(201);
    const livres = await chamar('ana', 'GET', `/reservas/recursos?data=${pedido.data}&inicio_minutos=480&fim_minutos=540`);
    expect(livres.json<{ itens: RecursoDto[] }>().itens.map((r) => r.id)).not.toContain(recurso.id);
    const painel = await chamar('adm', 'GET', `/reservas/painel?de=${emDias(0)}&ate=${emDias(30)}`);
    expect(painel.statusCode, painel.body).toBe(200);
    // Os agendamentos rodam contra o banco sem erro.
    await b.uow.executar(empresa.id, (ctx) => b.servicos.fase2Operacional.reservas.virar(ctx, new Date()));
  });

  it('tarefas: totais da área, horas e ordem do quadro persistidos', async () => {
    const area = await criar<AreaTarefaDto>('gestor', '/tarefas/areas', { nome: 'Obra', responsavel_id: gestorId, participantes_ids: [ana.id, bia.id] });
    const ids: Id[] = [];
    for (const titulo of ['A', 'B', 'C']) ids.push((await criar<TarefaDetalheDto>('ana', '/tarefas', { titulo, area_id: area.id, entrega_em: emDias(-2) })).id);
    expect((await chamar('ana', 'POST', `/tarefas/${ids[0]}/situacao`, { situacao: 'A_FAZER', posicao: 0 })).statusCode).toBe(200);
    const quadro = (await chamar('bia', 'GET', `/tarefas/quadro?area_id=${area.id}`)).json<QuadroTarefasDto>();
    expect(quadro.find((q) => q.situacao === 'A_FAZER')?.tarefas.map((t) => t.titulo)).toEqual(['A', 'C', 'B']);

    expect((await chamar('bia', 'POST', `/tarefas/${ids[1]}/assumir`)).statusCode).toBe(200);
    await criar('bia', `/tarefas/${ids[1]}/horas`, { data: emDias(-1), minutos: 45 });
    expect((await chamar('bia', 'POST', `/tarefas/${ids[1]}/situacao`, { situacao: 'CONCLUIDA' })).statusCode).toBe(200);
    expect((await chamar('ana', 'GET', `/tarefas/areas/${area.id}`)).json()).toMatchObject({
      minutos_executados: 45,
      totais: { a_fazer: 2, em_andamento: 0, concluidas: 1, vencidas: 2, nao_atribuidas: 2, arquivadas: 0 },
    });
    for (const caminho of ['/tarefas?caixa=TODAS', '/tarefas/resumo', `/tarefas/areas/${area.id}/atividades`, '/inicio/pendencias']) {
      const r = await chamar('bia', 'GET', caminho);
      expect(r.statusCode, r.body).toBe(200);
    }
  });

  it('arquivos: herança, versão, busca com acento, link, lixeira e expurgo', async () => {
    const pasta = await criar<PastaDto>('ana', '/arquivos/pastas', { nome: 'Relatórios' });
    const filha = await criar<PastaDto>('ana', '/arquivos/pastas', { nome: 'Mensais', pasta_pai_id: pasta.id });
    const enviar = async (nome: string, conteudo: string) => {
      const f = `----mi${randomBytes(8).toString('hex')}`;
      const r = await b.app.inject({
        method: 'POST',
        url: `/api/v1/arquivos/pastas/${filha.id}/arquivos`,
        headers: { ...h.ana, 'content-type': `multipart/form-data; boundary=${f}` },
        payload: Buffer.from(`--${f}\r\nContent-Disposition: form-data; name="arquivo"; filename="${nome}"\r\nContent-Type: text/plain\r\n\r\n${conteudo}\r\n--${f}--\r\n`),
      });
      const [envio] = r.json<EnvioArquivoDto[]>();
      expect(envio?.erro, r.body).toBeNull();
      return envio!.arquivo!;
    };
    const arquivo = await enviar('Balanço.txt', 'faturamento trimestral');
    expect(await enviar('balanço.txt', 'faturamento anual')).toMatchObject({ id: arquivo.id, versao_atual: 2 });

    const total = async (quem: keyof typeof h, busca: string) => {
      const r = await chamar(quem, 'GET', `/arquivos?busca=${encodeURIComponent(busca)}`);
      expect(r.statusCode, r.body).toBe(200);
      return r.json<{ paginacao: { total: number } }>().paginacao.total;
    };
    expect([await total('ana', 'balanco'), await total('ana', 'anual'), await total('bia', 'balanco')]).toEqual([1, 1, 0]);
    expect((await chamar('bia', 'GET', `/arquivos/${arquivo.id}`)).statusCode).toBe(404);
    await chamar('ana', 'PUT', `/arquivos/pastas/${pasta.id}/permissoes`, { herda: false, permissoes: [{ beneficiario: 'USUARIO', beneficiario_id: bia.id, nivel: 'BAIXAR' }] });
    expect((await chamar('bia', 'GET', `/arquivos/${arquivo.id}/download`)).body).toBe('faturamento anual');
    expect(await total('bia', 'balanco')).toBe(1);

    const { token } = await criar<LinkDownloadDto>('ana', `/arquivos/${arquivo.id}/links`, {});
    expect((await chamar('ana', 'GET', `/arquivos/links/${token}`)).statusCode).toBe(200);
    expect((await chamar('bia', 'GET', `/arquivos/links/${token}`)).statusCode).toBe(404);

    expect((await chamar('ana', 'DELETE', `/arquivos/pastas/${pasta.id}`)).statusCode).toBeLessThan(300);
    const [item] = (await chamar('ana', 'GET', '/arquivos/lixeira')).json<{ itens: { id: Id }[] }>().itens;
    expect((await chamar('ana', 'POST', `/arquivos/lixeira/${item!.id}/restaurar`)).statusCode).toBeLessThan(300);
    expect((await chamar('ana', 'GET', `/arquivos/${arquivo.id}`)).statusCode).toBe(200);
    await chamar('ana', 'DELETE', `/arquivos/pastas/${pasta.id}`);
    await b.uow.executar(empresa.id, (ctx) => b.servicos.fase2Operacional.arquivos.expurgar(ctx, new Date(Date.now() + 31 * 86_400_000)));
    expect((await chamar('ana', 'GET', '/arquivos/lixeira')).json()).toMatchObject({ paginacao: { total: 0 } });
  });
});
