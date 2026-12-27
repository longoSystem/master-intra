import { PerfilAcessoCodigo, type HorarioRecursoDto, type RecursoDto, type ReservaDto, type ReservasCriadasDto } from '@master-intra/contratos';
import { afterEach, beforeEach, describe, expect, it } from 'vitest';
import { criarCenarioRotas, type CenarioRotas, type Cliente } from '../../__testes__/apoioRotas.js';

const DIA = '2026-12-28'; // segunda-feira; o relógio de teste está em quarta, 23/12, 09:00 de Brasília
const TODOS_OS_DIAS = [0, 1, 2, 3, 4, 5, 6];

describe('rotas de reservas', () => {
  let c: CenarioRotas;
  let adm: Cliente;
  let ana: Cliente;
  let bia: Cliente;
  let caio: Cliente;
  let tipoId: number;

  beforeEach(async () => {
    c = await criarCenarioRotas();
    c.amb.banco.criarUsuario(c.empresa, 'adm@alfa.test', [PerfilAcessoCodigo.ADMIN_GERAL], { nome: 'Alda Admin' });
    [adm, ana, bia, caio] = [await c.entrar('adm'), await c.entrar('ana'), await c.entrar('bia'), await c.entrar('caio')];
    tipoId = (await adm('POST', '/reservas/tipos', { nome: 'Salas', icone: 'sala' })).json<{ id: number }>().id;
  });
  afterEach(() => c.app.close());

  const criarRecurso = async (extra: Record<string, unknown> = {}): Promise<RecursoDto> => {
    const r = await adm('POST', '/reservas/recursos', {
      tipo_id: tipoId,
      nome: 'Sala Ipê',
      abertura_minutos: 480,
      fechamento_minutos: 720,
      intervalo_minutos: 60,
      dias_semana: TODOS_OS_DIAS,
      ...extra,
    });
    expect(r.statusCode, r.body).toBe(201);
    return r.json<RecursoDto>();
  };
  const reservar = (cliente: Cliente, recurso_id: number, extra: Record<string, unknown> = {}) =>
    cliente('POST', '/reservas', { recurso_id, data: DIA, horarios: [480], finalidade: 'Reunião de equipe', ...extra });
  const unica = async (r: ReturnType<typeof reservar>): Promise<ReservaDto> => {
    const resposta = await r;
    expect(resposta.statusCode, resposta.body).toBe(201);
    return resposta.json<ReservasCriadasDto>().reservas[0]!;
  };

  it('RN-RES-03/06: horários e dias vêm da configuração do recurso', async () => {
    const sala = await criarRecurso({ intervalo_minutos: 120, dias_semana: [1] });
    const doDia = async (data: string) => (await ana('GET', `/reservas/recursos/${sala.id}/horarios?data=${data}`)).json<HorarioRecursoDto[]>();
    expect((await doDia(DIA)).map((h) => h.inicio_minutos)).toEqual([480, 600]);
    expect((await doDia(DIA))[0]).toMatchObject({ inicio_em: '2026-12-28T11:00:00.000Z', disponivel: true, reserva: null });
    expect((await doDia('2026-12-29')).some((h) => h.disponivel)).toBe(false);
    expect((await reservar(ana, sala.id, { data: '2026-12-29' })).statusCode).toBe(400);
    expect((await reservar(ana, sala.id, { horarios: [500] })).statusCode).toBe(400);
  });

  it('RF-RES-06..10: revisa, reserva vários horários e aprova sozinho quando não há responsável', async () => {
    const sala = await criarRecurso();
    expect((await ana('POST', '/reservas/verificar', { recurso_id: sala.id, data: DIA, horarios: [480, 540] })).json()).toMatchObject({
      exige_aprovacao: false,
      datas_livres: [DIA],
      conflitos: [],
    });
    const reserva = await unica(reservar(ana, sala.id, { horarios: [480, 540], observacoes: 'Projetor' }));
    expect(reserva).toMatchObject({ status: 'APROVADA', solicitante: { id: c.ids.ana }, observacoes: 'Projetor', pode_cancelar: true });
    expect((await ana('GET', '/reservas/totais')).json()).toMatchObject({ vigentes: 1 });
    expect((await ana('GET', '/reservas')).json()).toMatchObject({ paginacao: { total: 1 } });
    expect((await bia('GET', '/reservas')).json()).toMatchObject({ paginacao: { total: 0 } });
    expect(c.amb.auditoria.registros.some((r) => r.acao === 'reserva.criar' && r.entidadeId === reserva.id)).toBe(true);

    // RF-RES-02: ocupada no horário, a sala some do filtro.
    const livres = async (inicio: number, fim: number) =>
      (await bia('GET', `/reservas/recursos?data=${DIA}&inicio_minutos=${inicio}&fim_minutos=${fim}`)).json<{ itens: RecursoDto[] }>().itens.length;
    expect(await livres(480, 540)).toBe(0);
    expect(await livres(600, 660)).toBe(1);
  });

  it('RN-AGE-03: a reserva aprovada entra na agenda do solicitante e sai dela ao ser cancelada', async () => {
    const sala = await criarRecurso();
    const reserva = await unica(reservar(ana, sala.id));
    const naAgenda = async (cliente: Cliente) => {
      await c.processarFila();
      const r = await cliente('GET', '/agenda?de=2026-12-28T00:00:00.000Z&ate=2026-12-29T00:00:00.000Z');
      expect(r.statusCode, r.body).toBe(200);
      return r.body.includes('Sala Ipê');
    };
    expect(await naAgenda(ana)).toBe(true);
    await ana('POST', `/reservas/${reserva.id}/cancelar`, {});
    expect(await naAgenda(ana)).toBe(false);
  });

  it('RN-RES-01: horário já reservado responde 409 e não cria nada', async () => {
    const sala = await criarRecurso();
    await unica(reservar(ana, sala.id));
    expect((await reservar(bia, sala.id)).statusCode).toBe(409);
    expect(c.amb.operacional.reservas).toHaveLength(1);
  });

  it('RN-RES-05: a repetição lista os conflitos e o usuário decide seguir com as datas livres', async () => {
    const sala = await criarRecurso();
    await unica(reservar(bia, sala.id, { data: '2026-12-29' }));
    const repeticao = { frequencia: 'DIARIA', ate: '2026-12-30' };
    const negada = await reservar(ana, sala.id, { repeticao });
    expect(negada.statusCode).toBe(409);
    expect(negada.body).toContain('2026-12-29');
    const aceita = (await reservar(ana, sala.id, { repeticao, somente_livres: true })).json<ReservasCriadasDto>();
    expect(aceita.reservas).toHaveLength(2);
    expect(aceita.conflitos).toEqual([{ data: '2026-12-29', motivo: 'OCUPADO' }]);
    expect(new Set(aceita.reservas.map((r) => r.serie_id)).size).toBe(1);
    // Cancelar a série libera todas as datas.
    expect((await ana('POST', `/reservas/${aceita.reservas[0]!.id}/cancelar`, { toda_serie: true })).statusCode).toBe(200);
    expect(c.amb.operacional.reservas.filter((r) => r.status === 'CANCELADA')).toHaveLength(2);
  });

  it('RF-RES-10: só o responsável decide; o pedido bloqueia o horário e a rejeição o libera', async () => {
    const sala = await criarRecurso({ responsaveis_ids: [c.ids.bia] });
    const pedido = await unica(reservar(ana, sala.id));
    expect(pedido).toMatchObject({ status: 'AGUARDANDO', pode_decidir: false });
    expect(c.amb.w04.dados.notificacoes.some((n) => n.usuarioId === c.ids.bia && n.tipo.startsWith('reserva.'))).toBe(true);
    expect((await reservar(caio, sala.id)).statusCode).toBe(409);

    // CA-04: quem não participa não sabe que a reserva existe.
    expect((await caio('GET', `/reservas/${pedido.id}`)).statusCode).toBe(404);
    expect((await caio('POST', `/reservas/${pedido.id}/decisao`, { aprovar: true })).statusCode).toBe(404);
    expect((await ana('POST', `/reservas/${pedido.id}/decisao`, { aprovar: true })).statusCode).toBe(403);
    expect((await bia('POST', `/reservas/${pedido.id}/decisao`, { aprovar: false })).statusCode).toBe(400);

    // RF-INI-11: entra nas pendências de quem decide.
    const pendencias = await c.amb.servicos.fase2Operacional.reservas.aDecidir({ ...atorDe(c.ids.bia), permissoes: [] });
    expect(pendencias.map((r) => r.id)).toEqual([pedido.id]);

    expect((await bia('POST', `/reservas/${pedido.id}/decisao`, { aprovar: false, motivo: 'Manutenção' })).json()).toMatchObject({ status: 'REJEITADA', motivo_decisao: 'Manutenção' });
    expect((await bia('POST', `/reservas/${pedido.id}/decisao`, { aprovar: true })).statusCode).toBe(409);
    expect((await unica(reservar(caio, sala.id))).status).toBe('AGUARDANDO');
  });

  const atorDe = (usuarioId: number) => ({ usuarioId, empresaId: c.empresa, sessaoId: 1, unidadeId: null, departamentoId: null, perfis: [], exigeTrocaSenha: false });

  it('RN-RES-04: pedido sem decisão expira pelo job e libera o horário', async () => {
    const sala = await criarRecurso({ responsaveis_ids: [c.ids.bia] });
    const pedido = await unica(reservar(ana, sala.id));
    expect(pedido.expira_em).not.toBeNull();
    const virar = () => c.amb.uow.executar(c.empresa, (ctx) => c.amb.servicos.fase2Operacional.reservas.virar(ctx, c.amb.relogio.agora()));
    await virar();
    expect((await ana('GET', `/reservas/${pedido.id}`)).json()).toMatchObject({ status: 'AGUARDANDO' });
    c.amb.relogio.atual = new Date(pedido.expira_em!);
    await virar();
    expect(c.amb.operacional.reservas[0]?.status).toBe('EXPIRADA');
  });

  it('RF-RES-15: registra retirada e devolução com estado e quilometragem', async () => {
    tipoId = (await adm('POST', '/reservas/tipos', { nome: 'Veículos', icone: 'carro', controla_retirada: true })).json<{ id: number }>().id;
    const carro = await criarRecurso({ nome: 'Carro 1' });
    const { id } = await unica(reservar(ana, carro.id));
    expect((await bia('POST', `/reservas/${id}/retirada`, {})).statusCode).toBe(404);
    c.amb.relogio.atual = new Date('2026-12-28T11:05:00.000Z');
    const deNovo = await c.entrar('ana');
    expect((await deNovo('POST', `/reservas/${id}/devolucao`, {})).statusCode).toBe(409);
    expect((await deNovo('POST', `/reservas/${id}/retirada`, { estado: 'Sem avarias', quilometragem: 1000 })).statusCode).toBe(200);
    expect((await deNovo('POST', `/reservas/${id}/devolucao`, { quilometragem: 900 })).statusCode).toBe(400);
    expect((await deNovo('POST', `/reservas/${id}/devolucao`, { estado: 'Ok', quilometragem: 1040 })).json()).toMatchObject({
      status: 'UTILIZADA',
      retirada: { quilometragem_retirada: 1000, quilometragem_devolucao: 1040, estado_devolucao: 'Ok' },
    });
  });

  it('RF-RES-13/14: cadastro e painel exigem gestão; o relatório sai em CSV', async () => {
    const sala = await criarRecurso();
    await unica(reservar(ana, sala.id));
    expect((await ana('POST', '/reservas/tipos', { nome: 'X', icone: 'x' })).statusCode).toBe(403);
    const periodo = 'de=2026-12-01&ate=2026-12-31';
    expect((await ana('GET', `/reservas/painel?${periodo}`)).statusCode).toBe(403);
    expect((await adm('GET', `/reservas/painel?${periodo}`)).json()).toMatchObject({ aprovadas: 1, minutos_reservados: 60 });
    const csv = await adm('GET', `/reservas/painel/exportar?${periodo}&formato=csv`);
    expect(csv.statusCode).toBe(200);
    expect(csv.body).toContain('Sala Ipê');
    expect((await adm('GET', '/reservas/painel?de=2026-12-31&ate=2026-12-01')).statusCode).toBe(400);
    expect((await adm('DELETE', `/reservas/recursos/${sala.id}`)).statusCode).toBe(409);
  });

  it('valida a entrada (400) e responde 404 para recurso inexistente', async () => {
    const sala = await criarRecurso();
    expect((await reservar(ana, sala.id, { horarios: [] })).statusCode).toBe(400);
    expect((await reservar(ana, 999_999)).statusCode).toBe(404);
    expect((await ana('GET', '/reservas/recursos?inicio_minutos=60&fim_minutos=120')).statusCode).toBe(400);
  });
});
