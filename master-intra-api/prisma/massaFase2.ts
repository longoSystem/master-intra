import { createHash, randomBytes, randomInt, randomUUID } from 'node:crypto';
import type { Prisma, PrismaClient, TipoConteudo } from '@prisma/client';
import {
  condicaoSchema,
  cursoSnapshotSchema,
  inscritosCongeladosSchema,
  opcoesCampoSchema,
  recorrenciaSchema,
  registroSorteioSchema,
  regrasDesvioSchema,
  respostasAvaliacaoSchema,
} from '@master-intra/contratos';
import { ArmazenamentoLocalPrivado } from '../src/compartilhado/arquivos/armazenamentoLocal.js';
import { definirContextoRls, type ClienteTransacao } from '../src/compartilhado/bancoDados/unidadeTrabalhoPrisma.js';
import type { CifraCamposAesGcm } from '../src/compartilhado/utilitarios/cifraCampos.js';
import { validarAmbiente } from '../src/config/ambiente.js';
import type { EmpresaCenario } from './cenariosTeste.js';

/**
 * Massa fictícia da Fase 2 (somente local, via seed-test). Idempotente por empresa:
 * o fluxo de teste, criado na mesma transação, indica que a massa já existe.
 */
const FLUXO_MARCADOR = 'Compra de material (teste)';
const HORA_MS = 60 * 60 * 1000;
const DIA_MS = 24 * HORA_MS;
/** PNG de 1×1 px: exercita os anexos sem usar imagem de terceiros. */
const PNG_TESTE = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==',
  'base64',
);

const id = { id: true } as const;
const sha256 = (valor: string | Buffer): string => createHash('sha256').update(valor).digest('hex');
const emDias = (dias: number): Date => new Date(Date.now() + dias * DIA_MS);
const somarHoras = (data: Date, horas: number): Date => new Date(data.getTime() + horas * HORA_MS);
const soData = (data: Date): Date => new Date(Date.UTC(data.getUTCFullYear(), data.getUTCMonth(), data.getUTCDate()));

/** Dia útil a partir de `dias`, às 9h de Brasília (12h UTC). */
function diaUtilAs9(dias: number): Date {
  const data = somarHoras(soData(emDias(dias)), 12);
  while (data.getUTCDay() === 0 || data.getUTCDay() === 6) data.setUTCDate(data.getUTCDate() + 1);
  return data;
}

interface Contexto {
  tx: ClienteTransacao;
  empresa_id: number;
  /** ID do usuário de teste pela chave do e-mail. */
  u: (chave: string) => number;
  conteudo: (tipo: TipoConteudo, titulo: string, autor: string, extra?: Partial<Prisma.ConteudoUncheckedCreateInput>) => Promise<number>;
  anexo: (nome: string, autor: string) => Promise<number>;
  departamento: (nome: string) => Promise<number>;
  cargo: (nome: string) => Promise<number>;
  cifra: CifraCamposAesGcm;
}

async function criarContexto(tx: ClienteTransacao, empresa: EmpresaCenario, cifra: CifraCamposAesGcm): Promise<Contexto> {
  const empresa_id = empresa.empresaId;
  const usuarios = new Map((await tx.usuario.findMany({ select: { id: true, email: true } })).map((x) => [x.email, x.id]));
  const u = (chave: string): number => {
    const usuarioId = usuarios.get(`${chave}@${empresa.dominio}`);
    if (usuarioId === undefined) throw new Error(`Usuário de teste não encontrado em ${empresa.slug}: ${chave}`);
    return usuarioId;
  };
  const armazenamento = new ArmazenamentoLocalPrivado(validarAmbiente(process.env).STORAGE_LOCAL_DIR);
  return {
    tx,
    empresa_id,
    u,
    cifra,
    conteudo: async (tipo, titulo, autor, extra = {}) =>
      (
        await tx.conteudo.create({
          data: {
            empresa_id,
            tipo,
            titulo,
            corpo_html: `<p>${titulo}: conteúdo fictício de teste.</p>`,
            autor_id: u(autor),
            status: 'PUBLICADO',
            publicado_em: new Date(),
            ...extra,
          },
          select: id,
        })
      ).id,
    anexo: async (nome, autor) => {
      const chave = `seed-teste/${empresa_id}/${randomUUID()}.png`;
      await armazenamento.salvar(chave, PNG_TESTE, 'image/png');
      const criado = await tx.anexo.create({
        data: {
          empresa_id,
          enviado_por_id: u(autor),
          nome_original: nome,
          mime_real: 'image/png',
          tamanho_bytes: PNG_TESTE.length,
          sha256: sha256(PNG_TESTE),
          chave_armazenamento: chave,
          status_antivirus: 'NAO_VERIFICADO',
        },
        select: id,
      });
      return criado.id;
    },
    departamento: async (nome) => (await tx.departamento.findFirstOrThrow({ where: { nome }, select: id })).id,
    cargo: async (nome) => (await tx.cargo.findFirstOrThrow({ where: { nome }, select: id })).id,
  };
}

async function popularEventosESorteios({ tx, empresa_id, u, conteudo }: Contexto): Promise<number> {
  const inicio_em = diaUtilAs9(10);
  const evento = await tx.evento.create({
    data: {
      empresa_id,
      conteudo_id: await conteudo('EVENTO', 'Encontro de integração', 'comunicacao'),
      inicio_em,
      termino_em: somarHoras(inicio_em, 3),
      local: 'Auditório',
      vagas: 2,
    },
    select: id,
  });
  await tx.eventoParticipante.createMany({
    data: [
      { empresa_id, evento_id: evento.id, usuario_id: u('colaborador'), situacao: 'CONFIRMADO' },
      { empresa_id, evento_id: evento.id, usuario_id: u('gestor'), situacao: 'CONFIRMADO' },
      { empresa_id, evento_id: evento.id, usuario_id: u('rh'), situacao: 'LISTA_ESPERA', ordem_espera: 1 },
      { empresa_id, evento_id: evento.id, usuario_id: u('dpo'), situacao: 'RECUSADO' },
    ],
  });

  const aberto = await tx.sorteio.create({
    data: {
      empresa_id,
      conteudo_id: await conteudo('SORTEIO', 'Sorteio de livros', 'comunicacao'),
      evento_id: evento.id,
      inscricoes_ate: emDias(8),
      sorteio_em: emDias(9),
    },
    select: id,
  });
  await tx.sorteioPremio.create({ data: { empresa_id, sorteio_id: aberto.id, nome: 'Livro técnico', quantidade: 2 }, select: id });
  await tx.sorteioInscricao.create({ data: { empresa_id, sorteio_id: aberto.id, usuario_id: u('colaborador') }, select: id });

  // Sorteio realizado com 2 inscritos e 3 prêmios: uma unidade fica não entregue (RN-EVE-03).
  const realizado = await tx.sorteio.create({
    data: {
      empresa_id,
      conteudo_id: await conteudo('SORTEIO', 'Sorteio de vale-cultura', 'comunicacao'),
      inscricoes_ate: emDias(-3),
      sorteio_em: emDias(-2),
      status: 'REALIZADO',
    },
    select: id,
  });
  const quantidade = 3;
  const premio = await tx.sorteioPremio.create({
    data: { empresa_id, sorteio_id: realizado.id, nome: 'Vale-cultura', quantidade },
    select: id,
  });
  const inscritos = inscritosCongeladosSchema.parse([u('colaborador'), u('titular.ficha')].sort((a, b) => a - b));
  await tx.sorteioInscricao.createMany({
    data: inscritos.map((usuario_id) => ({ empresa_id, sorteio_id: realizado.id, usuario_id })),
  });
  const restantes = [...inscritos];
  const passos = registroSorteioSchema.parse(
    Array.from({ length: quantidade }, (_, i) => {
      const candidatos = restantes.length;
      const indice = candidatos > 0 ? randomInt(candidatos) : null;
      const usuario_id = indice === null ? null : (restantes.splice(indice, 1)[0] ?? null);
      return { passo: i + 1, premio_id: premio.id, unidade_premio: i + 1, candidatos, indice, usuario_id };
    }),
  );
  const resultado = await tx.sorteioResultado.create({
    data: {
      empresa_id,
      sorteio_id: realizado.id,
      executado_por_id: u('comunicacao'),
      executado_em: emDias(-2),
      inscritos_congelados: inscritos,
      inscritos_hash: sha256(JSON.stringify(inscritos)),
      algoritmo: 'crypto.randomInt',
      registro_auditoria: passos,
    },
    select: id,
  });
  await tx.sorteioGanhador.createMany({
    data: passos.map((p) => ({
      empresa_id,
      sorteio_id: realizado.id,
      resultado_id: resultado.id,
      premio_id: premio.id,
      unidade_premio: p.unidade_premio,
      usuario_id: p.usuario_id,
    })),
  });
  return evento.id;
}

async function popularGaleria({ tx, empresa_id, u, conteudo, anexo }: Contexto): Promise<void> {
  const categoria = async (tipo: 'FOTO' | 'VIDEO'): Promise<number> =>
    (await tx.categoriaGaleria.findFirstOrThrow({ where: { tipo, excluido_em: null }, orderBy: { ordem: 'asc' }, select: id })).id;
  const album = await tx.album.create({
    data: {
      empresa_id,
      conteudo_id: await conteudo('ALBUM', 'Semana de integração', 'comunicacao'),
      categoria_id: await categoria('FOTO'),
      base_legal: 'CONSENTIMENTO',
      finalidade_imagem: 'Divulgação interna',
    },
    select: id,
  });
  const foto = await tx.albumFoto.create({
    data: {
      empresa_id,
      album_id: album.id,
      anexo_id: await anexo('foto-teste.png', 'comunicacao'),
      largura: 1,
      altura: 1,
      legenda: 'Imagem fictícia de 1 pixel',
      status_processamento: 'PROCESSADA',
      metadados_removidos_em: new Date(),
    },
    select: id,
  });
  await tx.video.create({
    data: {
      empresa_id,
      conteudo_id: await conteudo('VIDEO', 'Boas-vindas em vídeo', 'comunicacao'),
      categoria_id: await categoria('VIDEO'),
      origem: 'LINK',
      url: 'https://videos.teste.invalid/boas-vindas',
      base_legal: 'LEGITIMO_INTERESSE',
    },
    select: id,
  });
  await tx.pedidoRemocaoImagem.create({
    data: { empresa_id, album_foto_id: foto.id, solicitante_id: u('colaborador'), motivo: 'Não autorizo o uso da minha imagem (teste).' },
    select: id,
  });
}

async function popularRequisicoes({ tx, empresa_id, u, cargo }: Contexto): Promise<void> {
  const area = await tx.areaFluxo.findFirstOrThrow({ where: { excluido_em: null }, orderBy: { ordem: 'desc' }, select: id });
  const fluxo = await tx.fluxo.create({
    data: {
      empresa_id,
      area_id: area.id,
      gestor_id: u('admin.geral'),
      nome: FLUXO_MARCADOR,
      descricao: 'Compras de até R$ 1.000,00 dispensam a aprovação da Diretoria.',
    },
    select: id,
  });
  const versao = await tx.versaoFluxo.create({
    data: {
      empresa_id,
      fluxo_id: fluxo.id,
      numero: 1,
      status: 'PUBLICADA',
      criado_por_id: u('admin.geral'),
      publicada_por_id: u('admin.geral'),
      publicada_em: new Date(),
    },
    select: id,
  });
  const base = { empresa_id, versao_id: versao.id };
  const superior = await tx.etapaFluxo.create({
    data: {
      ...base,
      chave: 'superior',
      nome: 'Aprovação do superior imediato',
      ordem: 1,
      tipo_responsavel: 'SUPERIOR',
      prazo_horas_uteis: 16,
      regras_desvio: regrasDesvioSchema.parse([
        { condicoes: [{ campo: 'valor', operador: 'MENOR_IGUAL', valor: 1000 }], etapa_destino: 'compra' },
      ]),
    },
    select: id,
  });
  await tx.etapaFluxo.create({
    data: {
      ...base,
      chave: 'diretoria',
      nome: 'Aprovação da Diretoria',
      ordem: 2,
      tipo_responsavel: 'CARGO',
      responsavel_cargo_id: await cargo('Diretor(a)'),
      prazo_horas_uteis: 24,
    },
    select: id,
  });
  const compra = await tx.etapaFluxo.create({
    data: { ...base, chave: 'compra', nome: 'Execução da compra', ordem: 3, tipo_responsavel: 'PESSOA', responsavel_usuario_id: u('admin.geral') },
    select: id,
  });
  const campo = async (dados: Omit<Prisma.CampoFormularioUncheckedCreateInput, 'empresa_id' | 'versao_id'>): Promise<number> =>
    (await tx.campoFormulario.create({ data: { ...base, ...dados }, select: id })).id;
  const campoItem = await campo({ chave: 'item', rotulo: 'O que precisa ser comprado?', tipo: 'TEXTO', obrigatorio: true, ordem: 1 });
  const campoValor = await campo({ chave: 'valor', rotulo: 'Valor estimado', tipo: 'MOEDA', obrigatorio: true, ordem: 2 });
  const campoUrgencia = await campo({
    chave: 'urgencia',
    rotulo: 'Urgência',
    tipo: 'LISTA',
    obrigatorio: true,
    ordem: 3,
    opcoes: opcoesCampoSchema.parse([
      { valor: 'normal', rotulo: 'Normal' },
      { valor: 'urgente', rotulo: 'Urgente' },
    ]),
  });
  await campo({
    chave: 'motivo_urgencia',
    rotulo: 'Motivo da urgência',
    tipo: 'TEXTO_LONGO',
    ordem: 4,
    condicao_exibicao: condicaoSchema.parse({ campo: 'urgencia', operador: 'IGUAL', valor: 'urgente' }),
  });

  const requisitar = async (
    titulo: string,
    valor: number,
    situacao: Pick<Prisma.RequisicaoUncheckedCreateInput, 'status' | 'etapa_atual_id' | 'responsavel_atual_id' | 'pausado_em' | 'prazo_em'>,
    tramites: readonly Omit<Prisma.TramiteCreateManyInput, 'empresa_id' | 'requisicao_id'>[],
  ): Promise<void> => {
    const requisicao = await tx.requisicao.create({
      data: {
        empresa_id,
        fluxo_id: fluxo.id,
        versao_fluxo_id: versao.id,
        solicitante_id: u('colaborador'),
        titulo,
        enviada_em: new Date(),
        ...situacao,
      },
      select: id,
    });
    await tx.requisicaoResposta.createMany({
      data: [
        { empresa_id, requisicao_id: requisicao.id, campo_id: campoItem, valor: titulo },
        { empresa_id, requisicao_id: requisicao.id, campo_id: campoValor, valor },
        { empresa_id, requisicao_id: requisicao.id, campo_id: campoUrgencia, valor: 'normal' },
      ],
    });
    await tx.tramite.createMany({ data: tramites.map((t) => ({ empresa_id, requisicao_id: requisicao.id, ...t })) });
  };
  const enviar = { acao: 'ENVIAR', ator_id: u('colaborador') } as const;
  await requisitar(
    'Cadeira ergonômica',
    2500,
    { status: 'EM_ANDAMENTO', etapa_atual_id: superior.id, responsavel_atual_id: u('gestor'), prazo_em: diaUtilAs9(3) },
    [enviar],
  );
  // Valor baixo: o desvio levou da primeira etapa direto à compra, sem a Diretoria.
  await requisitar(
    'Suporte para monitor',
    300,
    { status: 'EM_ANDAMENTO', etapa_atual_id: compra.id, responsavel_atual_id: u('admin.geral') },
    [enviar, { acao: 'APROVAR', ator_id: u('gestor'), etapa_id: superior.id }],
  );
  await requisitar('Quadro branco', 900, { status: 'DEVOLVIDA', pausado_em: new Date() }, [
    enviar,
    { acao: 'DEVOLVER', ator_id: u('gestor'), etapa_id: superior.id, justificativa: 'Informe as medidas do quadro.' },
  ]);
  await tx.delegacaoAprovacao.create({
    data: { empresa_id, delegante_id: u('gestor'), delegado_id: u('admin.geral'), inicio_em: emDias(20), fim_em: emDias(30), motivo: 'Férias (teste)' },
    select: id,
  });
}

async function popularReservas({ tx, empresa_id, u }: Contexto): Promise<void> {
  const tipo = async (controla_retirada: boolean): Promise<number> =>
    (await tx.tipoRecurso.findFirstOrThrow({ where: { controla_retirada, excluido_em: null }, orderBy: { ordem: 'asc' }, select: id })).id;
  const horario = { abertura_minutos: 480, fechamento_minutos: 1080, dias_semana: [1, 2, 3, 4, 5] };
  const sala = await tx.recurso.create({
    data: { empresa_id, tipo_id: await tipo(false), nome: 'Sala de reunião 1 (teste)', regras_uso: 'Deixe a sala organizada.', ...horario },
    select: id,
  });
  const veiculo = await tx.recurso.create({
    data: { empresa_id, tipo_id: await tipo(true), nome: 'Veículo compartilhado (teste)', intervalo_minutos: 60, ...horario },
    select: id,
  });
  // Só o veículo tem responsável: a sala é aprovada automaticamente (RN-RES-02).
  await tx.recursoResponsavel.create({ data: { empresa_id, recurso_id: veiculo.id, usuario_id: u('gestor') }, select: id });

  const reservar = async (recurso_id: number, dados: Omit<Prisma.ReservaUncheckedCreateInput, 'empresa_id' | 'recurso_id' | 'solicitante_id'>, inicio: Date, horas: number) => {
    const reserva = await tx.reserva.create({
      data: { empresa_id, recurso_id, solicitante_id: u('colaborador'), ...dados },
      select: id,
    });
    await tx.reservaSlot.create({
      data: { empresa_id, reserva_id: reserva.id, recurso_id, inicio_em: inicio, fim_em: somarHoras(inicio, horas) },
      select: id,
    });
    return reserva.id;
  };
  const inicio = diaUtilAs9(5);
  const aprovada = await reservar(sala.id, { finalidade: 'Reunião de equipe', status: 'APROVADA', decidido_em: new Date() }, inicio, 1);
  // Bloco contínuo ao anterior, sem conflito (RN-RES-03).
  await reservar(sala.id, { finalidade: 'Alinhamento de projeto', status: 'APROVADA', decidido_em: new Date() }, somarHoras(inicio, 1), 1);
  await reservar(veiculo.id, { finalidade: 'Visita a fornecedor', status: 'AGUARDANDO', expira_em: emDias(2) }, inicio, 3);
  await tx.agendaEvento.create({
    data: {
      empresa_id,
      organizador_id: u('colaborador'),
      titulo: 'Reunião de equipe',
      local: 'Sala de reunião 1 (teste)',
      inicio_em: inicio,
      termino_em: somarHoras(inicio, 1),
      origem: 'RESERVA',
      reserva_id: aprovada,
    },
    select: id,
  });
}

async function popularAgenda({ tx, empresa_id, u }: Contexto, eventoId: number): Promise<void> {
  const inicio_em = diaUtilAs9(1);
  const semanal = await tx.agendaEvento.create({
    data: {
      empresa_id,
      organizador_id: u('gestor'),
      titulo: 'Reunião semanal de Operações',
      inicio_em,
      termino_em: somarHoras(inicio_em, 1),
      lembrete_minutos: 15,
      recorrencia: recorrenciaSchema.parse({ frequencia: 'SEMANAL', dias_semana: [inicio_em.getUTCDay()], ocorrencias: 8 }),
    },
    select: id,
  });
  await tx.agendaConvidado.createMany({
    data: [
      { empresa_id, agenda_evento_id: semanal.id, usuario_id: u('colaborador'), situacao: 'ACEITO', respondido_em: new Date() },
      { empresa_id, agenda_evento_id: semanal.id, usuario_id: u('titular.ficha') },
    ],
  });
  const evento = await tx.evento.findUniqueOrThrow({ where: { id: eventoId }, select: { inicio_em: true, termino_em: true } });
  await tx.agendaEvento.create({
    data: { empresa_id, organizador_id: u('colaborador'), titulo: 'Encontro de integração', origem: 'EVENTO', evento_id: eventoId, ...evento },
    select: id,
  });
  // O provisionamento não cria feriados; upsert não cabe no índice parcial.
  const data = new Date(Date.UTC(new Date().getUTCFullYear() + 1, 0, 1));
  if ((await tx.feriado.count({ where: { data, unidade_id: null } })) === 0) {
    await tx.feriado.create({ data: { empresa_id, nome: 'Confraternização Universal', data, recorrente_anual: true }, select: id });
  }
}

async function popularIdeias({ tx, empresa_id, u, conteudo }: Contexto): Promise<void> {
  const campanha = await tx.campanhaIdeia.create({
    data: {
      empresa_id,
      conteudo_id: await conteudo('CAMPANHA_IDEIA', 'Ideias para reduzir desperdício', 'comunicacao'),
      responsavel_id: u('gestor'),
      inicio_em: emDias(-5),
      termino_em: emDias(25),
      aceita_anonimo: true,
    },
    select: id,
  });
  const criterio = await tx.criterioCampanha.create({
    data: { empresa_id, campanha_id: campanha.id, nome: 'Viabilidade', peso: 2 },
    select: id,
  });
  const ideia = await tx.ideia.create({
    data: {
      empresa_id,
      campanha_id: campanha.id,
      autor_id: u('colaborador'),
      titulo: 'Impressão frente e verso por padrão',
      descricao_html: '<p>Configurar as impressoras para frente e verso.</p>',
      situacao: 'EM_AVALIACAO',
    },
    select: id,
  });
  await tx.ideia.create({
    data: {
      empresa_id,
      campanha_id: campanha.id,
      anonima: true,
      codigo_acompanhamento_hash: sha256(randomBytes(16)),
      titulo: 'Canecas no lugar de copos descartáveis',
      descricao_html: '<p>Entregar uma caneca para cada pessoa.</p>',
    },
    select: id,
  });
  await tx.ideiaVoto.create({ data: { empresa_id, ideia_id: ideia.id, usuario_id: u('rh') }, select: id });
  await tx.ideiaComentario.create({ data: { empresa_id, ideia_id: ideia.id, autor_id: u('rh'), texto: 'Boa proposta.' }, select: id });
  await tx.ideiaAvaliacao.create({
    data: { empresa_id, ideia_id: ideia.id, criterio_id: criterio.id, avaliador_id: u('gestor'), nota: 8 },
    select: id,
  });
  await tx.ideiaRetorno.create({
    data: { empresa_id, ideia_id: ideia.id, responsavel_id: u('gestor'), situacao: 'EM_AVALIACAO', mensagem: 'Estamos avaliando o custo.' },
    select: id,
  });
}

async function popularConhecimento({ tx, empresa_id, u, conteudo }: Contexto): Promise<void> {
  const assunto = await tx.assuntoConhecimento.findFirstOrThrow({ where: { excluido_em: null }, orderBy: { ordem: 'asc' }, select: id });
  const area = await tx.areaConhecimento.findFirstOrThrow({ where: { excluido_em: null }, orderBy: { ordem: 'asc' }, select: id });
  await tx.assuntoEspecialista.create({ data: { empresa_id, assunto_id: assunto.id, usuario_id: u('rh') }, select: id });
  const pergunta = await tx.itemConhecimento.create({
    data: {
      empresa_id,
      conteudo_id: await conteudo('ITEM_CONHECIMENTO', 'Como solicito férias?', 'colaborador'),
      tipo: 'PERGUNTA',
      assunto_id: assunto.id,
      palavras_relacionadas: ['férias', 'descanso'],
    },
    select: id,
  });
  const resposta = await tx.respostaConhecimento.create({
    data: {
      empresa_id,
      item_id: pergunta.id,
      autor_id: u('rh'),
      corpo_html: '<p>Combine o período com a liderança e abra a requisição.</p>',
      melhor: true,
      marcada_melhor_em: new Date(),
    },
    select: id,
  });
  await tx.pontuacaoConhecimento.createMany({
    data: [
      { empresa_id, usuario_id: u('colaborador'), item_id: pergunta.id, motivo: 'PERGUNTA', pontos: 1 },
      { empresa_id, usuario_id: u('rh'), item_id: pergunta.id, resposta_id: resposta.id, motivo: 'RESPOSTA', pontos: 2 },
      { empresa_id, usuario_id: u('rh'), item_id: pergunta.id, resposta_id: resposta.id, motivo: 'MELHOR_RESPOSTA', pontos: 5 },
    ],
  });
  const titulo = 'Manual de acesso remoto';
  const manual = await tx.itemConhecimento.create({
    data: {
      empresa_id,
      conteudo_id: await conteudo('ITEM_CONHECIMENTO', titulo, 'admin.geral'),
      tipo: 'MANUAL',
      area_id: area.id,
      vence_em: soData(emDias(180)),
      status_aprovacao: 'APROVADO',
      aprovado_por_id: u('gestor'),
      aprovado_em: new Date(),
    },
    select: id,
  });
  await tx.versaoItemConhecimento.create({
    data: { empresa_id, item_id: manual.id, numero: 1, titulo, autor_id: u('admin.geral') },
    select: id,
  });
  await tx.manualTopico.createMany({
    data: ['Antes de começar', 'Primeira conexão'].map((t, ordem) => ({
      empresa_id,
      item_id: manual.id,
      titulo: t,
      corpo_html: `<p>${t}: texto fictício.</p>`,
      ordem,
    })),
  });
  await tx.buscaSemSolucao.create({ data: { empresa_id, usuario_id: u('colaborador'), termo: 'trocar crachá' }, select: id });
}

async function popularCapacitacao({ tx, empresa_id, u, conteudo, cargo }: Contexto): Promise<void> {
  const area = await tx.areaConhecimento.findFirstOrThrow({ where: { excluido_em: null }, orderBy: { ordem: 'asc' }, select: { id: true, nome: true } });
  const titulo = 'Segurança da informação no dia a dia';
  const carga_horaria_segundos = 1800;
  const curso = await tx.curso.create({
    data: {
      empresa_id,
      conteudo_id: await conteudo('CURSO', titulo, 'rh'),
      formato: 'COMPLETO',
      area_id: area.id,
      instrutor_id: u('dpo'),
      inicio_em: emDias(-10),
      carga_horaria_segundos,
      local: 'ONLINE',
    },
    select: id,
  });
  // Curso só para convidados: o conteúdo é PRIVADO para não aparecer na busca geral.
  const restrito = await tx.curso.create({
    data: {
      empresa_id,
      conteudo_id: await conteudo('CURSO', 'Liderança: primeiros passos', 'rh', { visibilidade: 'PRIVADO' }),
      formato: 'RAPIDO',
      visibilidade_curso: 'CONVIDADOS',
      area_id: area.id,
      inicio_em: emDias(7),
      local: 'PRESENCIAL',
      endereco: 'Auditório',
      certificado_habilitado: false,
    },
    select: id,
  });
  await tx.cursoConvidado.create({ data: { empresa_id, curso_id: restrito.id, usuario_id: u('gestor') }, select: id });

  const modulo = await tx.cursoModulo.create({ data: { empresa_id, curso_id: curso.id, titulo: 'Fundamentos' }, select: id });
  const aulas: number[] = [];
  for (const [ordem, nome] of ['Senhas e autenticação', 'Mensagens suspeitas'].entries()) {
    const aula = await tx.cursoAula.create({
      data: { empresa_id, modulo_id: modulo.id, titulo: nome, tipo: 'TEXTO', corpo_html: `<p>${nome}: aula fictícia.</p>`, duracao_segundos: 900, ordem },
      select: id,
    });
    aulas.push(aula.id);
  }

  const avaliacao = await tx.avaliacao.create({
    data: { empresa_id, curso_id: curso.id, titulo: 'Avaliação final', nota_minima: 70, max_tentativas: 3 },
    select: id,
  });
  const gabarito: { questao_id: number; opcoes: number[] }[] = [];
  const questoes = [
    { enunciado: 'Posso compartilhar minha senha com a equipe?', tipo: 'VERDADEIRO_FALSO', opcoes: [['Verdadeiro', false], ['Falso', true]] },
    {
      enunciado: 'Quais sinais indicam uma mensagem suspeita?',
      tipo: 'MULTIPLA_ESCOLHA',
      opcoes: [['Remetente desconhecido', true], ['Pedido urgente de senha', true], ['Assinatura da própria equipe', false]],
    },
  ] as const;
  for (const [ordem, q] of questoes.entries()) {
    const questao = await tx.questao.create({
      data: { empresa_id, avaliacao_id: avaliacao.id, enunciado: q.enunciado, tipo: q.tipo, ordem },
      select: id,
    });
    const corretas: number[] = [];
    for (const [posicao, [texto, correta]] of q.opcoes.entries()) {
      const opcao = await tx.questaoOpcao.create({
        data: { empresa_id, questao_id: questao.id, texto, correta, ordem: posicao },
        select: id,
      });
      if (correta) corretas.push(opcao.id);
    }
    gabarito.push({ questao_id: questao.id, opcoes: corretas });
  }

  const concluido_em = emDias(-1);
  const concluida = await tx.matricula.create({
    data: {
      empresa_id,
      curso_id: curso.id,
      usuario_id: u('colaborador'),
      situacao: 'CONCLUIDO',
      progresso: 100,
      iniciado_em: emDias(-4),
      concluido_em,
      ultimo_acesso_em: concluido_em,
      tempo_total_segundos: carga_horaria_segundos,
    },
    select: id,
  });
  await tx.progressoAula.createMany({
    data: aulas.map((aula_id) => ({ empresa_id, matricula_id: concluida.id, aula_id, tempo_segundos: 900, concluida_em: concluido_em })),
  });
  await tx.tentativaAvaliacao.create({
    data: {
      empresa_id,
      matricula_id: concluida.id,
      avaliacao_id: avaliacao.id,
      numero: 1,
      respostas: respostasAvaliacaoSchema.parse(gabarito),
      nota: 100,
      aprovado: true,
      iniciada_em: somarHoras(concluido_em, -1),
      finalizada_em: concluido_em,
    },
    select: id,
  });
  const instrutor = await tx.usuario.findUniqueOrThrow({ where: { id: u('dpo') }, select: { nome: true } });
  await tx.certificado.create({
    data: {
      empresa_id,
      matricula_id: concluida.id,
      usuario_id: u('colaborador'),
      codigo_verificacao: randomBytes(16).toString('hex'),
      emitido_em: concluido_em,
      curso_snapshot: cursoSnapshotSchema.parse({
        curso_id: curso.id,
        titulo,
        formato: 'COMPLETO',
        area: area.nome,
        instrutor: instrutor.nome,
        carga_horaria_segundos,
        concluido_em: concluido_em.toISOString(),
        nota: 100,
        segunda_pagina: null,
      }),
    },
    select: id,
  });
  await tx.cursoObrigatorio.create({
    data: { empresa_id, curso_id: curso.id, cargo_id: await cargo('Assistente'), prazo_dias: 30 },
    select: id,
  });
  const andamento = await tx.matricula.create({
    data: {
      empresa_id,
      curso_id: curso.id,
      usuario_id: u('concessao.valida'),
      situacao: 'EM_ANDAMENTO',
      progresso: 50,
      obrigatoria: true,
      prazo_em: emDias(30),
      iniciado_em: emDias(-1),
    },
    select: id,
  });
  await tx.progressoAula.createMany({
    data: aulas.slice(0, 1).map((aula_id) => ({ empresa_id, matricula_id: andamento.id, aula_id, tempo_segundos: 900, concluida_em: new Date() })),
  });
  const trilha = await tx.trilha.create({
    data: { empresa_id, titulo: 'Primeiros passos', area_id: area.id, criado_por_id: u('rh') },
    select: id,
  });
  await tx.trilhaCurso.create({ data: { empresa_id, trilha_id: trilha.id, curso_id: curso.id, ordem: 1 }, select: id });
}

async function popularTarefas({ tx, empresa_id, u }: Contexto): Promise<void> {
  const area = await tx.areaTarefa.create({
    data: {
      empresa_id,
      tipo: 'PROJETO',
      nome: 'Organização do almoxarifado (teste)',
      responsavel_id: u('gestor'),
      inicio_em: soData(emDias(-10)),
      termino_em: soData(emDias(50)),
      horas_estimadas: 40,
    },
    select: id,
  });
  await tx.areaTarefaParticipante.createMany({
    data: ['gestor', 'colaborador'].map((chave) => ({ empresa_id, area_id: area.id, usuario_id: u(chave) })),
  });
  const tarefa = await tx.tarefa.create({
    data: {
      empresa_id,
      area_id: area.id,
      criador_id: u('gestor'),
      responsavel_id: u('colaborador'),
      titulo: 'Inventariar as prateleiras',
      prioridade: 'ALTA',
      situacao: 'EM_ANDAMENTO',
      estimativa_minutos: 240,
      entrega_em: soData(emDias(4)),
      etiquetas: ['inventário'],
    },
    select: id,
  });
  await tx.tarefa.createMany({
    data: [
      // Vencida (deriva da data) e não atribuída.
      { empresa_id, area_id: area.id, criador_id: u('gestor'), titulo: 'Comprar etiquetas', entrega_em: soData(emDias(-2)), ordem: 1 },
      { empresa_id, area_id: area.id, criador_id: u('gestor'), responsavel_id: u('gestor'), titulo: 'Definir responsáveis', situacao: 'CONCLUIDA', concluida_em: emDias(-3), ordem: 2 },
      {
        empresa_id,
        criador_id: u('colaborador'),
        responsavel_id: u('colaborador'),
        titulo: 'Enviar relatório mensal',
        entrega_em: soData(emDias(6)),
        recorrencia: recorrenciaSchema.parse({ frequencia: 'MENSAL' }),
      },
    ],
  });
  await tx.subtarefa.create({ data: { empresa_id, tarefa_id: tarefa.id, titulo: 'Prateleira A', concluida_em: new Date() }, select: id });
  const checklist = await tx.checklist.create({ data: { empresa_id, tarefa_id: tarefa.id, titulo: 'Conferência' }, select: id });
  await tx.checklistItem.createMany({
    data: ['Quantidade', 'Validade'].map((texto, ordem) => ({ empresa_id, checklist_id: checklist.id, texto, ordem })),
  });
  await tx.tarefaComentario.create({
    data: { empresa_id, tarefa_id: tarefa.id, autor_id: u('gestor'), texto: 'Comece pelos itens de maior giro.' },
    select: id,
  });
  await tx.registroHoras.create({
    data: { empresa_id, tarefa_id: tarefa.id, usuario_id: u('colaborador'), data: soData(emDias(-1)), minutos: 90 },
    select: id,
  });
  await tx.atividadeArea.createMany({
    data: [
      { empresa_id, area_id: area.id, tarefa_id: tarefa.id, ator_id: u('gestor'), tipo: 'TAREFA_CRIADA' },
      { empresa_id, area_id: area.id, tarefa_id: tarefa.id, ator_id: u('colaborador'), tipo: 'HORAS_REGISTRADAS', dados: { minutos: 90 } },
    ],
  });
}

async function popularArquivos({ tx, empresa_id, u, anexo, departamento }: Contexto): Promise<void> {
  const pasta = async (nome: string, pasta_pai_id: number | null, herda_permissoes: boolean): Promise<number> =>
    (await tx.pasta.create({ data: { empresa_id, nome, pasta_pai_id, herda_permissoes, criado_por_id: u('admin.geral') }, select: id })).id;
  const raiz = await pasta('Modelos (teste)', null, false);
  const restrita = await pasta('Operações', raiz, false);
  await tx.permissaoPasta.createMany({
    data: [
      { empresa_id, pasta_id: raiz, nivel: 'BAIXAR' },
      { empresa_id, pasta_id: restrita, departamento_id: await departamento('Operações'), nivel: 'EDITAR' },
    ],
  });
  const arquivo = await tx.arquivo.create({
    data: { empresa_id, pasta_id: raiz, criado_por_id: u('admin.geral'), nome: 'logotipo-ficticio.png', versao_atual: 2 },
    select: id,
  });
  let versaoAtual = 0;
  for (const numero of [1, 2]) {
    const versao = await tx.versaoArquivo.create({
      data: { empresa_id, arquivo_id: arquivo.id, numero, anexo_id: await anexo(`logotipo-ficticio-v${numero}.png`, 'admin.geral'), enviado_por_id: u('admin.geral') },
      select: id,
    });
    versaoAtual = versao.id;
  }
  await tx.downloadArquivo.create({
    data: { empresa_id, arquivo_id: arquivo.id, versao_id: versaoAtual, usuario_id: u('colaborador') },
    select: id,
  });
  const excluida = await tx.pasta.create({
    data: { empresa_id, nome: 'Rascunhos antigos', pasta_pai_id: raiz, criado_por_id: u('admin.geral'), excluido_em: new Date() },
    select: id,
  });
  await tx.lixeira.create({ data: { empresa_id, pasta_id: excluida.id, excluido_por_id: u('admin.geral') }, select: id });
}

async function popularDocumentos({ tx, empresa_id, u }: Contexto): Promise<void> {
  const documento = await tx.documento.create({
    data: {
      empresa_id,
      responsavel_id: u('rh'),
      titulo: 'Política de uso de equipamentos (teste)',
      status: 'PUBLICADO',
      publicado_em: emDias(-1),
      aviso_obrigatorio: true,
      prazo_dias: 15,
      versao_atual: 2,
    },
    select: id,
  });
  await tx.documentoSignatario.create({ data: { empresa_id, documento_id: documento.id, criterio: 'TODOS' }, select: id });
  const textos = ['<p>Use os equipamentos somente para o trabalho.</p>', '<p>Use os equipamentos para o trabalho e comunique defeitos.</p>'];
  for (const [indice, corpo_html] of textos.entries()) {
    const hash_sha256 = sha256(corpo_html);
    const versao = await tx.versaoDocumento.create({
      data: {
        empresa_id,
        documento_id: documento.id,
        numero: indice + 1,
        formato: 'TEXTO',
        corpo_html,
        hash_sha256,
        criado_por_id: u('rh'),
        publicada_em: emDias(indice === 0 ? -20 : -1),
      },
      select: id,
    });
    // O colaborador assinou só a versão 1 (desatualizada pela 2); o gestor assinou as duas (CA-06).
    const signatarios = indice === 0 ? ['colaborador', 'gestor'] : ['gestor'];
    const usuarios = signatarios.map((chave) => ({ empresa_id, versao_id: versao.id, usuario_id: u(chave) }));
    await tx.documentoAbertura.createMany({ data: usuarios });
    await tx.assinatura.createMany({
      data: usuarios.map((x) => ({
        ...x,
        documento_id: documento.id,
        ip_hash: sha256(randomBytes(16)),
        hash_documento: hash_sha256,
        codigo_verificacao: randomBytes(16).toString('hex'),
        assinada_em: indice === 0 ? emDias(-18) : new Date(),
        desatualizada: indice === 0,
        desatualizada_em: indice === 0 ? emDias(-1) : null,
      })),
    });
  }
}

async function popularAutomacoes({ tx, empresa_id, u }: Contexto): Promise<void> {
  // Inativas: a massa não deve gerar publicações reais.
  const tempoCasa = await tx.automacaoPublicacao.create({
    data: {
      empresa_id,
      tipo: 'TEMPO_CASA',
      nome: 'Tempo de casa (teste)',
      marcos_anos: [1, 5, 10],
      modelo_titulo: '{{nome}} completa {{anos}} ano(s) conosco',
      modelo_html: '<p>Parabéns, {{nome}}!</p>',
    },
    select: id,
  });
  const calendario = await tx.automacaoPublicacao.create({
    data: { empresa_id, tipo: 'CALENDARIO', nome: 'Campanhas anuais (teste)', modelo_titulo: '{{campanha}}', modelo_html: '<p>Participe: {{campanha}}.</p>' },
    select: id,
  });
  const campanha = await tx.calendarioCampanha.create({
    data: { empresa_id, automacao_id: calendario.id, nome: 'Mês da saúde (teste)', cor: '#2F7D6B', dia_inicio: 1, mes_inicio: 4, dia_fim: 30, mes_fim: 4 },
    select: id,
  });
  const ano = String(new Date().getUTCFullYear() + 1);
  await tx.publicacaoPrevista.createMany({
    data: [
      { empresa_id, automacao_id: tempoCasa.id, usuario_id: u('colaborador'), chave_periodo: ano, prevista_para: emDias(15) },
      { empresa_id, automacao_id: calendario.id, campanha_id: campanha.id, chave_periodo: ano, prevista_para: new Date(Date.UTC(Number(ano), 3, 1, 12)) },
    ],
  });
  await tx.execucaoAutomacao.create({
    data: {
      empresa_id,
      automacao_id: tempoCasa.id,
      usuario_id: u('inativo'),
      chave_periodo: String(new Date().getUTCFullYear()),
      status: 'IGNORADA',
      motivo: 'Usuário inativo',
    },
    select: id,
  });
}

async function popularIndicadores({ tx, empresa_id, u, departamento }: Contexto): Promise<void> {
  const data = soData(emDias(-1));
  await tx.acessoRegistro.createMany({
    data: ['colaborador', 'gestor', 'rh'].map((chave, i) => ({ empresa_id, data, usuario_id: u(chave), modulo: 'INI', quantidade: i + 1 })),
  });
  // Um grupo com 5 ou mais pessoas e outro abaixo do mínimo exibível (RN-IND-01).
  await tx.indicadorAgregado.createMany({
    data: [
      { empresa_id, tipo: 'USUARIOS_ATIVOS_DIA', data_referencia: data, valor: 3, tamanho_grupo: 13 },
      { empresa_id, tipo: 'ADESAO', data_referencia: data, departamento_id: await departamento('Privacidade e Conformidade'), valor: 100, tamanho_grupo: 1 },
    ],
  });
  const relatorio = await tx.relatorioAgendado.create({
    data: {
      empresa_id,
      nome: 'Adesão mensal (teste)',
      criado_por_id: u('diretoria'),
      tipo: 'ADESAO',
      filtros: { periodo_dias: 30 },
      formato: 'XLSX',
      frequencia: 'MENSAL',
      ativo: false,
      proximo_envio_em: emDias(30),
    },
    select: id,
  });
  await tx.relatorioDestinatario.create({ data: { empresa_id, relatorio_id: relatorio.id, usuario_id: u('diretoria') }, select: id });
}

async function popularIntegracoes({ tx, empresa_id, u, cifra }: Contexto): Promise<void> {
  // Segredo aleatório descartado: a credencial aparece nas telas, mas não autentica.
  const credencial = await tx.credencialApi.create({
    data: {
      empresa_id,
      nome: 'Folha de pagamento (teste)',
      client_id: `teste.${randomBytes(12).toString('hex')}`,
      segredo_hash: sha256(randomBytes(32)),
      escopos: ['USUARIOS_LER', 'ESTRUTURA_LER'],
      criada_por_id: u('admin.geral'),
      expira_em: emDias(90),
    },
    select: id,
  });
  await tx.chamadaApi.create({
    data: { empresa_id, credencial_id: credencial.id, metodo: 'GET', rota: '/api/v1/usuarios', status_http: 200, duracao_ms: 42 },
    select: id,
  });
  // Inativo e em domínio reservado: nenhuma entrega sai da máquina.
  const webhook = await tx.webhook.create({
    data: {
      empresa_id,
      nome: 'Aviso de requisição (teste)',
      url: 'https://webhook.teste.invalid/eventos',
      eventos: ['REQUISICAO_CONCLUIDA'],
      segredo_cifrado: Buffer.from(cifra.cifrar(randomBytes(32).toString('hex')), 'utf8'),
      ativo: false,
      criado_por_id: u('admin.geral'),
    },
    select: id,
  });
  await tx.entregaWebhook.create({
    data: {
      empresa_id,
      webhook_id: webhook.id,
      evento: 'REQUISICAO_CONCLUIDA',
      evento_uuid: randomUUID(),
      carga: { evento: 'REQUISICAO_CONCLUIDA' },
      status: 'FALHOU',
      tentativas: 1,
      ultimo_erro: 'Destino fictício',
    },
    select: id,
  });
}

/** Cria a massa da Fase 2 da empresa; devolve `false` se ela já existir. */
export async function popularFase2(tx: ClienteTransacao, empresa: EmpresaCenario, cifra: CifraCamposAesGcm): Promise<boolean> {
  await definirContextoRls(tx, empresa.empresaId);
  if ((await tx.fluxo.count({ where: { nome: FLUXO_MARCADOR } })) > 0) return false;

  const contexto = await criarContexto(tx, empresa, cifra);
  const eventoId = await popularEventosESorteios(contexto);
  await popularGaleria(contexto);
  await popularRequisicoes(contexto);
  await popularReservas(contexto);
  await popularAgenda(contexto, eventoId);
  await popularIdeias(contexto);
  await popularConhecimento(contexto);
  await popularCapacitacao(contexto);
  await popularTarefas(contexto);
  await popularArquivos(contexto);
  await popularDocumentos(contexto);
  await popularAutomacoes(contexto);
  await popularIndicadores(contexto);
  await popularIntegracoes(contexto);

  // A RLS só aceita a anotação no contexto do próprio autor (RN-AGE-02).
  const autor_id = contexto.u('colaborador');
  await definirContextoRls(tx, empresa.empresaId, { usuarioId: autor_id });
  await tx.agendaAnotacao.create({
    data: { empresa_id: empresa.empresaId, autor_id, titulo: 'Anotação privada (teste)', corpo_html: '<p>Só o autor vê.</p>', etiquetas: ['pessoal'] },
    select: id,
  });
  return true;
}

/** Caso negativo: no contexto de uma empresa, os registros da outra não existem nem podem ser referenciados. */
export async function verificarIsolamentoFase2(prisma: PrismaClient, empresas: readonly EmpresaCenario[]): Promise<void> {
  const amostrar = (tx: ClienteTransacao, ids?: Readonly<Record<string, number[]>>) => {
    const where = (tabela: string) => (ids === undefined ? {} : { id: { in: ids[tabela] ?? [] } });
    return Promise.all([
      tx.evento.findMany({ where: where('eventos'), select: id }).then((l) => ['eventos', l] as const),
      tx.requisicao.findMany({ where: where('requisicoes'), select: id }).then((l) => ['requisicoes', l] as const),
      tx.recurso.findMany({ where: where('recursos'), select: id }).then((l) => ['recursos', l] as const),
      tx.reserva.findMany({ where: where('reservas'), select: id }).then((l) => ['reservas', l] as const),
      tx.tarefa.findMany({ where: where('tarefas'), select: id }).then((l) => ['tarefas', l] as const),
      tx.arquivo.findMany({ where: where('arquivos'), select: id }).then((l) => ['arquivos', l] as const),
      tx.documento.findMany({ where: where('documentos'), select: id }).then((l) => ['documentos', l] as const),
      tx.curso.findMany({ where: where('cursos'), select: id }).then((l) => ['cursos', l] as const),
      tx.credencialApi.findMany({ where: where('credenciais_api'), select: id }).then((l) => ['credenciais_api', l] as const),
    ]);
  };

  for (const dona of empresas) {
    const ids = await prisma.$transaction(async (tx) => {
      await definirContextoRls(tx, dona.empresaId);
      return Object.fromEntries((await amostrar(tx)).map(([tabela, linhas]) => [tabela, linhas.map((l) => l.id)]));
    });
    const vazias = Object.keys(ids).filter((tabela) => (ids[tabela] ?? []).length === 0);
    if (vazias.length > 0) throw new Error(`${dona.slug}: sem massa da Fase 2 em ${vazias.join(', ')}`);

    for (const outra of empresas.filter((e) => e.empresaId !== dona.empresaId)) {
      await prisma.$transaction(async (tx) => {
        await definirContextoRls(tx, outra.empresaId);
        const vazadas = (await amostrar(tx, ids)).filter(([, linhas]) => linhas.length > 0).map(([tabela]) => tabela);
        if (vazadas.length > 0) throw new Error(`Isolamento violado: ${outra.slug} enxerga ${vazadas.join(', ')} de ${dona.slug}`);
      });
      if (await aceitaReservaCruzada(prisma, outra, (ids.recursos ?? [])[0] ?? 0)) {
        throw new Error(`Isolamento violado: ${outra.slug} reservou recurso de ${dona.slug}`);
      }
    }
  }
  console.log('Isolamento da Fase 2 entre as empresas de teste: OK.');
}

/** Tenta reservar um recurso de outra empresa; a transação é sempre desfeita. */
async function aceitaReservaCruzada(prisma: PrismaClient, empresa: EmpresaCenario, recursoAlheioId: number): Promise<boolean> {
  let aceitou = false;
  try {
    await prisma.$transaction(async (tx) => {
      await definirContextoRls(tx, empresa.empresaId);
      const solicitante = await tx.usuario.findFirstOrThrow({ select: id });
      await tx.reserva.create({
        data: { empresa_id: empresa.empresaId, recurso_id: recursoAlheioId, solicitante_id: solicitante.id, finalidade: 'Caso negativo' },
        select: id,
      });
      aceitou = true;
      throw new Error('desfazer');
    });
  } catch (erro) {
    // P2003 = chave estrangeira composta (empresa_id, recurso_id) recusou a referência.
    const recusado = erro instanceof Error && 'code' in erro && erro.code === 'P2003';
    if (!aceitou && !recusado) throw erro;
  }
  return aceitou;
}
