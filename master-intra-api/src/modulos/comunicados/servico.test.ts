import {
  MotivoConclusaoComunicado,
  PapelDestinatario,
  PerfilAcessoCodigo,
  salvarComunicadoEntradaSchema,
  SituacaoDestinatario,
  SituacaoUsuario,
  StatusComunicado,
  TipoEventoComunicado,
  TipoPosicionamento,
  type Id,
  type SalvarComunicadoEntrada,
} from '@master-intra/contratos';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CLIENTE_TESTE, criarAmbienteTeste, type AmbienteTeste } from '../../__testes__/memoria.js';
import type { UsuarioAutenticado } from '../../compartilhado/autorizacao/tipos.js';
import { ErroConflito, ErroNaoEncontrado } from '../../compartilhado/erros/index.js';
import type { ContextoTransacao } from '../../compartilhado/ports/index.js';
import { LOTE_INSERCAO_DESTINATARIOS, LOTE_NOTIFICACAO } from './regras.js';
import { TAREFA_NOTIFICAR_LOTE_COMUNICADO, TAREFA_PUBLICAR_COMUNICADO, type ServicoComunicados } from './servico.js';
import { manipuladoresComunicados } from './tarefas.js';

describe('ServicoComunicados — envio em massa, imutabilidade, CA-01 e decisão 13.6', () => {
  let amb: AmbienteTeste;
  let servico: ServicoComunicados;
  let empresa: Id;
  let emissor: Id;
  let gestor: Id;
  let ana: Id;
  let bruno: Id;
  let copia: Id;
  let oculto: Id;
  let finalidade: Id;

  const ator = (usuarioId: Id): UsuarioAutenticado => ({
    usuarioId,
    empresaId: empresa,
    sessaoId: 1,
    exigeTrocaSenha: false,
    ...amb.banco.autorizacao(empresa, usuarioId),
  });
  const ctxJob = (): ContextoTransacao => ({ empresaId: empresa, usuarioId: null });

  const entrada = (extra: Partial<Record<keyof SalvarComunicadoEntrada, unknown>> = {}): SalvarComunicadoEntrada =>
    salvarComunicadoEntradaSchema.parse({
      assunto: 'Atualização da política de home office',
      corpo_html: '<p>Leia e confirme a nova política.</p><script>alert(1)</script>',
      finalidade_id: finalidade,
      respostas_rapidas: ['Ciente', 'Tenho dúvidas'],
      destinatarios: { responsaveis: [ana, bruno], copias: [copia], copias_ocultas: [oculto] },
      ...extra,
    });

  /** Executa as tarefas da fila do módulo (o worker real faz o mesmo em transações próprias). */
  async function processarFila(): Promise<void> {
    const manipuladores = new Map(manipuladoresComunicados(servico));
    while (amb.w04.fila.tarefas.length > 0) {
      const tarefa = amb.w04.fila.tarefas.shift();
      const manipulador = tarefa ? manipuladores.get(tarefa.tipo) : undefined;
      if (tarefa && manipulador) await manipulador({ empresaId: tarefa.empresaId, usuarioId: null }, tarefa.carga);
    }
  }

  async function enviar(extra: Partial<Record<keyof SalvarComunicadoEntrada, unknown>> = {}): Promise<Id> {
    const criado = await servico.criar(ator(emissor), entrada(extra), CLIENTE_TESTE);
    await processarFila();
    return criado.id;
  }

  const eventos = (id: Id, tipo: TipoEventoComunicado) => amb.w05.eventos.filter((e) => e.comunicadoId === id && e.tipo === tipo);
  const responder = (usuarioId: Id, id: Id, texto?: string) =>
    servico.posicionar(ator(usuarioId), id, { tipo: TipoPosicionamento.RESPOSTA_RAPIDA, resposta_rapida: 'Ciente', ...(texto ? { texto } : {}) }, CLIENTE_TESTE);

  beforeEach(() => {
    amb = criarAmbienteTeste();
    servico = amb.servicos.comunicacao.comunicados;
    empresa = amb.banco.criarEmpresa('alfa');
    emissor = amb.banco.criarUsuario(empresa, 'rh@alfa.test', [PerfilAcessoCodigo.COLABORADOR, PerfilAcessoCodigo.RH]);
    gestor = amb.banco.criarUsuario(empresa, 'comunicacao@alfa.test', [PerfilAcessoCodigo.COLABORADOR, PerfilAcessoCodigo.COMUNICACAO]);
    ana = amb.banco.criarUsuario(empresa, 'ana@alfa.test');
    bruno = amb.banco.criarUsuario(empresa, 'bruno@alfa.test');
    copia = amb.banco.criarUsuario(empresa, 'copia@alfa.test');
    oculto = amb.banco.criarUsuario(empresa, 'oculto@alfa.test');
    finalidade = amb.w05.criarFinalidade(empresa, 'Política interna');
  });

  it('cria com número sequencial, sanitiza o HTML e envia pela fila (snapshot dos destinatários)', async () => {
    const criado = await servico.criar(ator(emissor), entrada(), CLIENTE_TESTE);
    expect(criado.numero).toBe(1);
    expect(criado.status).toBe(StatusComunicado.AGENDADO);
    expect(criado.corpo_html).not.toContain('<script');
    expect(amb.w04.fila.tarefas.map((t) => t.tipo)).toEqual([TAREFA_PUBLICAR_COMUNICADO]);
    expect(amb.auditoria.acoes()).toContain('comunicado.criar');

    await processarFila();
    const enviado = await servico.detalhar(ator(emissor), criado.id);
    expect(enviado.status).toBe(StatusComunicado.EM_ANDAMENTO);
    expect(enviado.destinatarios.map((d) => d.papel).sort()).toEqual(['COPIA', 'COPIA_OCULTA', 'RESPONSAVEL', 'RESPONSAVEL']);
    // Notificação in-app para cada destinatário, nunca para o autor.
    const notificados = new Set(amb.w04.dados.notificacoes.map((n) => n.usuarioId));
    expect([...notificados].sort()).toEqual([ana, bruno, copia, oculto].sort());
    expect((await servico.criar(ator(emissor), entrada(), CLIENTE_TESTE)).numero).toBe(2);

    // Snapshot: quem entra no departamento depois do envio não vira destinatário.
    const depois = amb.banco.criarUsuario(empresa, 'novo@alfa.test');
    await expect(servico.detalhar(ator(depois), criado.id)).rejects.toBeInstanceOf(ErroNaoEncontrado);
  });

  it('fila + lotes: expande 1.200 destinatários por departamento, insere e notifica em lotes', async () => {
    const DEP = 900;
    for (let i = 0; i < 1200; i += 1) amb.banco.criarUsuario(empresa, `p${i}@alfa.test`, [PerfilAcessoCodigo.COLABORADOR], { departamento_id: DEP });
    const repo = amb.w05;
    const inserir = vi.spyOn(Object.getPrototypeOf(repoComunicados()) as { inserirDestinatarios: () => unknown }, 'inserirDestinatarios');
    await servico.criar(
      ator(emissor),
      entrada({ destinatarios: { responsaveis: [ana], copias: [], copias_ocultas: [], departamentos: [DEP] }, avisar_email: true }),
      CLIENTE_TESTE,
    );
    const publicar = amb.w04.fila.tarefas.shift();
    expect(publicar?.tipo).toBe(TAREFA_PUBLICAR_COMUNICADO);
    if (!publicar) throw new Error('sem tarefa');
    const [, manipularPublicacao] = manipuladoresComunicados(servico)[0] ?? [];
    await manipularPublicacao?.(ctxJob(), publicar.carga);

    const total = 1201;
    expect(repo.destinatarios).toHaveLength(total);
    expect(inserir).toHaveBeenCalledTimes(Math.ceil(total / LOTE_INSERCAO_DESTINATARIOS));
    const lotes = amb.w04.fila.tarefas.filter((t) => t.tipo === TAREFA_NOTIFICAR_LOTE_COMUNICADO);
    expect(lotes).toHaveLength(Math.ceil(total / LOTE_NOTIFICACAO));
    await processarFila();
    expect(new Set(amb.w04.dados.notificacoes.map((n) => n.usuarioId)).size).toBe(total);
    inserir.mockRestore();
  });

  function repoComunicados(): object {
    return Reflect.get(servico, 'd').repo as object;
  }

  it('CA-01: nomes das cópias ocultas só para emissor e gestor do módulo', async () => {
    const id = await enviar();
    const papeis = async (u: Id) => (await servico.detalhar(ator(u), id)).destinatarios.map((d) => d.usuario.id);
    expect(await papeis(emissor)).toContain(oculto);
    expect(await papeis(gestor)).toContain(oculto);
    expect(await papeis(ana)).not.toContain(oculto);
    expect(await papeis(copia)).not.toContain(oculto);
    const proprio = await servico.detalhar(ator(oculto), id);
    expect(proprio.meu_papel).toBe(PapelDestinatario.COPIA_OCULTA);
    expect(proprio.destinatarios.map((d) => d.usuario.id)).not.toContain(oculto);
    expect(proprio.alcance).toBeNull();
  });

  it('imutabilidade: após o envio o texto não muda; correção é um novo comunicado vinculado', async () => {
    const id = await enviar();
    await expect(servico.atualizar(ator(emissor), id, entrada({ assunto: 'Texto alterado' }), CLIENTE_TESTE)).rejects.toBeInstanceOf(ErroConflito);
    expect((await servico.detalhar(ator(ana), id)).assunto).toBe('Atualização da política de home office');

    const correcao = await servico.criar(ator(emissor), entrada({ assunto: 'Correção: política de home office', comunicado_origem_id: id }), CLIENTE_TESTE);
    expect(correcao.id).not.toBe(id);
    expect(correcao.comunicado_origem_id).toBe(id);
    expect(correcao.numero).toBe(2);
  });

  it('13.6 TODOS_RESPONDERAM + idempotência (segunda resposta não altera estado)', async () => {
    const id = await enviar();
    const primeira = await responder(ana, id);
    expect(primeira).toMatchObject({ situacao: SituacaoDestinatario.RESPONDIDO, status_comunicado: StatusComunicado.EM_ANDAMENTO });
    const repetida = await responder(ana, id);
    expect(repetida.situacao).toBe(SituacaoDestinatario.RESPONDIDO);
    expect(eventos(id, TipoEventoComunicado.RESPONDIDO)).toHaveLength(1);

    const ultima = await responder(bruno, id);
    expect(ultima.status_comunicado).toBe(StatusComunicado.CONCLUIDO);
    const c = await servico.detalhar(ator(emissor), id);
    expect(c.motivo_conclusao).toBe(MotivoConclusaoComunicado.TODOS_RESPONDERAM);
    expect(c.concluido_em).not.toBeNull();
    expect(eventos(id, TipoEventoComunicado.CONCLUIDO)).toHaveLength(1);
  });

  it('13.6 respostas finais concorrentes geram uma única transição de conclusão', async () => {
    const id = await enviar();
    const resultados = await Promise.all([responder(ana, id), responder(bruno, id)]);
    expect(resultados.every((r) => r.situacao === SituacaoDestinatario.RESPONDIDO)).toBe(true);
    expect(eventos(id, TipoEventoComunicado.CONCLUIDO)).toHaveLength(1);
    expect(amb.w04.dados.notificacoes.filter((n) => n.usuarioId === emissor)).toHaveLength(1);
    expect((await servico.detalhar(ator(emissor), id)).motivo_conclusao).toBe(MotivoConclusaoComunicado.TODOS_RESPONDERAM);
  });

  it('13.6 PRAZO_EXPIRADO pelo job; vencido aparece concluído e resposta tardia fica fora do prazo', async () => {
    const limite = new Date(amb.relogio.agora().getTime() + 60 * 60_000).toISOString();
    const id = await enviar({ limite_retorno: limite });
    amb.relogio.avancarMinutos(61);
    // Antes do job: o status gravado segue em andamento, mas a tela mostra concluído.
    const antes = await servico.detalhar(ator(ana), id);
    expect(antes.status).toBe(StatusComunicado.EM_ANDAMENTO);
    expect(antes.status_exibicao).toBe('CONCLUIDO');

    expect(await servico.concluirExpirados(ctxJob())).toBe(1);
    expect(await servico.concluirExpirados(ctxJob())).toBe(0);
    const depois = await servico.detalhar(ator(emissor), id);
    expect(depois).toMatchObject({ status: StatusComunicado.CONCLUIDO, motivo_conclusao: MotivoConclusaoComunicado.PRAZO_EXPIRADO });

    const tardia = await responder(ana, id);
    expect(tardia.situacao).toBe(SituacaoDestinatario.RESPONDIDO_FORA_PRAZO);
    expect(amb.w05.posicionamentos.find((p) => p.autorId === ana)?.foraDoPrazo).toBe(true);
    expect((await servico.detalhar(ator(emissor), id)).motivo_conclusao).toBe(MotivoConclusaoComunicado.PRAZO_EXPIRADO);
  });

  it('13.6 MANUAL só sem limite de retorno', async () => {
    const semLimite = await enviar();
    await expect(servico.encerrar(ator(ana), semLimite, CLIENTE_TESTE)).rejects.toMatchObject({ codigo: 'PROIBIDO' });
    const encerrado = await servico.encerrar(ator(emissor), semLimite, CLIENTE_TESTE);
    expect(encerrado).toMatchObject({ status: StatusComunicado.CONCLUIDO, motivo_conclusao: MotivoConclusaoComunicado.MANUAL });
    await expect(servico.encerrar(ator(emissor), semLimite, CLIENTE_TESTE)).rejects.toBeInstanceOf(ErroConflito);

    const comLimite = await enviar({ limite_retorno: new Date(amb.relogio.agora().getTime() + 86_400_000).toISOString() });
    await expect(servico.encerrar(ator(emissor), comLimite, CLIENTE_TESTE)).rejects.toBeInstanceOf(ErroConflito);
  });

  it('13.6 responsável inativado vira DISPENSADO e a conclusão é reavaliada', async () => {
    const id = await enviar();
    await responder(ana, id);
    amb.banco.usuario(bruno).situacao = SituacaoUsuario.INATIVO;
    expect(await servico.dispensarInativos(ctxJob())).toBe(1);
    const c = await servico.detalhar(ator(emissor), id);
    expect(c.destinatarios.find((d) => d.usuario.id === bruno)?.situacao).toBe(SituacaoDestinatario.DISPENSADO);
    expect(c).toMatchObject({ status: StatusComunicado.CONCLUIDO, motivo_conclusao: MotivoConclusaoComunicado.TODOS_RESPONDERAM });
    expect(c.alcance).toMatchObject({ dispensados: 1, pendentes: 0 });
  });

  it('caixa de entrada por situação e janela de pendências no login (RF-INI-10)', async () => {
    const id = await enviar();
    expect((await servico.pendentesLogin(ator(ana))).exibir_janela).toBe(true);
    expect((await servico.pendentesLogin(ator(copia))).exibir_janela).toBe(false);
    await responder(ana, id);
    expect((await servico.pendentesLogin(ator(ana))).exibir_janela).toBe(false);
    const base = { pagina: 1, por_pagina: 20, direcao: 'desc' as const };
    expect((await servico.caixaEntrada(ator(ana), { ...base, filtro: 'RESPONDIDOS' })).itens.map((c) => c.id)).toEqual([id]);
    expect((await servico.caixaEntrada(ator(ana), { ...base, filtro: 'NAO_RESPONDIDOS' })).itens).toHaveLength(0);
    expect((await servico.caixaEntrada(ator(bruno), { ...base, filtro: 'NAO_RESPONDIDOS' })).itens).toHaveLength(1);
  });
});
