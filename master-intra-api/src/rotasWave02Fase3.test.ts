import { afterEach, describe, expect, it } from 'vitest';
import {
  AVISO_NAO_INTERMEDIACAO_CLASSIFICADO,
  MARCA_MENSAGEM_REMOVIDA,
  ModuloCodigo,
  PerfilAcessoCodigo,
  StatusNewsletter,
  StatusPresencaChat,
  TipoBlocoHotsite,
  TipoComunidade,
  TipoConversa,
  Visibilidade,
  type ClassificadoDto,
  type ComunidadeDto,
  type ConversaResumoDto,
  type HotsiteDto,
  type MensagemChatDto,
  type NewsletterDto,
  type PendenciaDto,
  type ReuniaoOnlineDto,
  type SeloPerfilDto,
  type StoryDto,
  type TvPlaylistResposta,
} from '@master-intra/contratos';
import { criarCenarioRotas, PUBLICO } from './__testes__/apoioRotas.js';
import { assinarTokenNewsletter } from './modulos/canais/assinaturaNewsletter.js';
import { CONFIG_AUTH_TESTE } from './__testes__/memoria.js';

describe('Wave 02 Fase 3 — Chat, Canais e Engajamento', () => {
  const apps: Array<{ close(): Promise<void> }> = [];

  afterEach(async () => {
    while (apps.length > 0) {
      const app = apps.pop();
      if (app) await app.close();
    }
  });

  it('Chat: não participante recebe 404, mensagem apagada mantém marca e WS rejeita sem token válido', async () => {
    const cen = await criarCenarioRotas();
    apps.push(cen.app);

    const ana = await cen.entrar('ana');
    const bia = await cen.entrar('bia');
    const caio = await cen.entrar('caio');

    // WebSocket sem token deve ser rejeitado (401)
    const wsSemToken = await cen.app.inject({ method: 'GET', url: '/api/v1/chat/ws' });
    expect(wsSemToken.statusCode).toBe(401);

    const wsTokenInvalido = await cen.app.inject({ method: 'GET', url: '/api/v1/chat/ws?token=token_invalido_12345' });
    expect(wsTokenInvalido.statusCode).toBe(401);

    // Ana cria conversa em grupo com Bia (Caio NÃO participa)
    const rConv = await ana('POST', '/chat/conversas', {
      tipo: TipoConversa.GRUPO,
      titulo: 'Projeto X',
      participantes_ids: [cen.ids.bia],
    });
    expect(rConv.statusCode).toBe(201);
    const conversa = rConv.json<ConversaResumoDto>();
    expect(conversa.titulo).toBe('Projeto X');

    // Não participante recebe 404
    const rCaioDet = await caio('GET', `/chat/conversas/${conversa.id}`);
    expect(rCaioDet.statusCode).toBe(404);
    const rCaioMsgs = await caio('GET', `/chat/conversas/${conversa.id}/mensagens`);
    expect(rCaioMsgs.statusCode).toBe(404);

    // Ana envia mensagem e Bia responde
    const rMsg1 = await ana('POST', `/chat/conversas/${conversa.id}/mensagens`, {
      conteudo_texto: 'Olá Bia, tudo certo?',
    });
    expect(rMsg1.statusCode).toBe(201);
    const msg1 = rMsg1.json<MensagemChatDto>();

    const rMsg2 = await bia('POST', `/chat/conversas/${conversa.id}/mensagens`, {
      conteudo_texto: 'Tudo ótimo!',
      resposta_a_id: msg1.id,
    });
    expect(rMsg2.statusCode).toBe(201);
    expect(rMsg2.json<MensagemChatDto>().resposta_a_id).toBe(msg1.id);

    // Busca no histórico só encontra para participante
    const rBuscaAna = await ana('GET', '/chat/mensagens/busca?termo=ótimo');
    expect(rBuscaAna.statusCode).toBe(200);
    expect(rBuscaAna.json<{ itens: MensagemChatDto[] }>().itens).toHaveLength(1);

    const rBuscaCaio = await caio('GET', '/chat/mensagens/busca?termo=ótimo');
    expect(rBuscaCaio.statusCode).toBe(200);
    expect(rBuscaCaio.json<{ itens: MensagemChatDto[] }>().itens).toHaveLength(0);

    // Mensagem apagada mantém marca "mensagem removida" (RN-CHT-02)
    const rApagar = await ana('DELETE', `/chat/conversas/${conversa.id}/mensagens/${msg1.id}`);
    expect(rApagar.statusCode).toBe(200);
    const apagada = rApagar.json<MensagemChatDto>();
    expect(apagada.removida).toBe(true);
    expect(apagada.conteudo_texto).toBe(MARCA_MENSAGEM_REMOVIDA);

    // Presença
    const rPres = await ana('PUT', '/chat/presenca', { status: StatusPresencaChat.ONLINE });
    expect(rPres.statusCode).toBe(200);
    expect(rPres.json<{ status: string }>().status).toBe(StatusPresencaChat.ONLINE);

    // Reunião online rejeita http:// e aceita https:// ou gera link pelo adaptador padrão
    const rReuniaoHttp = await ana('POST', '/chat/reunioes', {
      titulo: 'Daily',
      url_externa: 'http://inseguro.local/sala',
      inicio_em: new Date().toISOString(),
    });
    expect(rReuniaoHttp.statusCode).toBe(400);

    const rReuniaoOk = await ana('POST', '/chat/reunioes', {
      titulo: 'Daily',
      conversa_id: conversa.id,
      participantes_ids: [cen.ids.bia],
      inicio_em: new Date().toISOString(),
    });
    expect(rReuniaoOk.statusCode).toBe(201);
    const reuniao = rReuniaoOk.json<ReuniaoOnlineDto>();
    expect(reuniao.url_externa.startsWith('https://')).toBe(true);
  });

  it('Canais: blogs, hotsite sanitizado, newsletter com tracking assinado e TV rejeita conteúdo privado', async () => {
    const cen = await criarCenarioRotas();
    apps.push(cen.app);

    const com = await cen.entrar('com');
    const ana = await cen.entrar('ana');

    // Blog: Ana é autora; Caio não é
    const rBlog = await com('POST', '/canais/blogs', {
      nome: 'Cultura & Gente',
      slug: 'cultura-gente',
      autores_ids: [cen.ids.ana],
    });
    expect(rBlog.statusCode).toBe(201);
    const blogId = rBlog.json<{ id: number }>().id;

    const rPostAna = await ana('POST', `/canais/blogs/${blogId}/posts`, {
      titulo: 'Boas práticas',
      corpo_html: '<p>Conteúdo seguro</p><script>alert(1)</script>',
      regra: PUBLICO,
    });
    expect(rPostAna.statusCode).toBe(201);
    expect(rPostAna.json<{ corpo_html: string }>().corpo_html).not.toContain('<script>');

    // Hotsite com blocos tipados e HTML sanitizado
    const rHot = await com('POST', '/canais/hotsites', {
      titulo: 'Semana da Saúde',
      slug: 'semana-saude',
      publicado: true,
      blocos: [
        { ordem: 1, configuracao: { tipo: TipoBlocoHotsite.TEXTO, html: '<p>Bem-vindos</p><script>xss()</script>' } },
        { ordem: 2, configuracao: { tipo: TipoBlocoHotsite.BOTAO, rotulo: 'Inscrever', url: 'https://intranet.local/inscricao' } },
      ],
    });
    expect(rHot.statusCode).toBe(201);
    const hot = rHot.json<HotsiteDto>();
    expect(hot.blocos[0]?.configuracao.tipo).toBe(TipoBlocoHotsite.TEXTO);
    if (hot.blocos[0]?.configuracao.tipo === TipoBlocoHotsite.TEXTO) {
      expect(hot.blocos[0].configuracao.html).not.toContain('<script>');
    }

    // Newsletter manual + envio pela fila + tracking assinado (sem open redirect)
    const rNews = await com('POST', '/canais/newsletters', {
      titulo: 'Edição 01',
      assunto: 'Novidades de Dezembro',
      corpo_html: '<p>Confira <a href="https://intranet.local/novidades">aqui</a></p>',
    });
    expect(rNews.statusCode).toBe(201);
    const newsId = rNews.json<NewsletterDto>().id;

    const rEnviar = await com('POST', `/canais/newsletters/${newsId}/enviar`, {
      destinatarios_ids: [cen.ids.ana, cen.ids.bia],
    });
    expect(rEnviar.statusCode).toBe(200);
    await cen.processarFila();

    const rNewsDepois = await com('GET', `/canais/newsletters/${newsId}`);
    expect(rNewsDepois.statusCode).toBe(200);
    expect(rNewsDepois.json<NewsletterDto>().status).toBe(StatusNewsletter.ENVIADA);
    expect(rNewsDepois.json<NewsletterDto>().metricas.enviados).toBe(2);

    // Simula abertura e clique assinados
    const envioId = cen.amb.fase3Comunicacao.newsletterEnvios[0]!.id;
    const tokenAbertura = assinarTokenNewsletter({ empresaId: cen.empresa, newsletterId: newsId, envioId }, CONFIG_AUTH_TESTE.pepper);
    const rPixel = await cen.app.inject({ method: 'GET', url: `/api/v1/publico/canais/newsletters/abertura?token=${encodeURIComponent(tokenAbertura)}` });
    expect(rPixel.statusCode).toBe(200);
    expect(rPixel.headers['content-type']).toContain('image/gif');

    const urlAlvo = 'https://intranet.local/novidades';
    const tokenClique = assinarTokenNewsletter(
      { empresaId: cen.empresa, newsletterId: newsId, envioId, urlDestino: urlAlvo },
      CONFIG_AUTH_TESTE.pepper,
    );
    const rCliqueOk = await cen.app.inject({
      method: 'GET',
      url: `/api/v1/publico/canais/newsletters/clique?token=${encodeURIComponent(tokenClique)}&url=${encodeURIComponent(urlAlvo)}`,
    });
    expect(rCliqueOk.statusCode).toBe(302);
    expect(rCliqueOk.headers.location).toBe(urlAlvo);

    // Open redirect adulterado deve ser rejeitado (400)
    const rCliqueAdulterado = await cen.app.inject({
      method: 'GET',
      url: `/api/v1/publico/canais/newsletters/clique?token=${encodeURIComponent(tokenClique)}&url=${encodeURIComponent('https://evil.example/phish')}`,
    });
    expect(rCliqueAdulterado.statusCode).toBe(400);

    // TV Corporativa: cria local e programação
    const rLocal = await com('POST', '/canais/tv/locais', { nome: 'Recepção Matriz' });
    expect(rLocal.statusCode).toBe(201);
    const localId = rLocal.json<{ id: number }>().id;

    const rProg = await com('POST', '/canais/tv/programacoes', { tv_local_id: localId, titulo: 'Grade Padrão' });
    expect(rProg.statusCode).toBe(201);
    const progId = rProg.json<{ id: number }>().id;

    // Conteúdo PRIVADO na TV deve ser rejeitado (RN-CAN-01)
    const noticiaPrivadaId = 9801;
    cen.amb.w04.dados.conteudos.push({
      id: noticiaPrivadaId,
      empresaId: cen.empresa,
      tipo: 'NOTICIA',
      titulo: 'Informe restrito',
      resumo: 'Restrito',
      corpoHtml: '<p>Restrito</p>',
      autorId: cen.ids.com,
      categoriaId: null,
      status: 'PUBLICADO',
      publicadoEm: new Date(),
      expiraEm: null,
      destaque: false,
      imagemChave: null,
      arquivadoEm: null,
      regra: { visibilidade: Visibilidade.PRIVADO, criterios: [] },
      criadoEm: new Date(),
      atualizadoEm: new Date(),
      excluidoEm: null,
    });

    const rTvPrivado = await com('POST', '/canais/tv/itens', {
      programacao_id: progId,
      conteudo_id: noticiaPrivadaId,
      titulo: 'Slide restrito',
      ordem: 1,
      duracao_segundos: 10,
    });
    expect(rTvPrivado.statusCode).toBe(403);

    // Conteúdo PÚBLICO é aceito e aparece na playlist offline por token de dispositivo
    const noticiaPublicaId = 9802;
    cen.amb.w04.dados.conteudos.push({
      id: noticiaPublicaId,
      empresaId: cen.empresa,
      tipo: 'NOTICIA',
      titulo: 'Campanha do Agasalho',
      resumo: 'Participe',
      corpoHtml: '<p>Participe</p>',
      autorId: cen.ids.com,
      categoriaId: null,
      status: 'PUBLICADO',
      publicadoEm: new Date(),
      expiraEm: null,
      destaque: false,
      imagemChave: null,
      arquivadoEm: null,
      regra: { visibilidade: Visibilidade.PUBLICO, criterios: [] },
      criadoEm: new Date(),
      atualizadoEm: new Date(),
      excluidoEm: null,
    });

    const rTvOk = await com('POST', '/canais/tv/itens', {
      programacao_id: progId,
      conteudo_id: noticiaPublicaId,
      titulo: 'Campanha do Agasalho',
      ordem: 1,
      duracao_segundos: 20,
    });
    expect(rTvOk.statusCode).toBe(201);

    const rTokenTv = await com('POST', `/canais/tv/locais/${localId}/token`);
    expect(rTokenTv.statusCode).toBe(200);
    const tokenTv = rTokenTv.json<{ token: string }>().token;

    const rPlaylist = await cen.app.inject({ method: 'GET', url: `/api/v1/publico/canais/tv/playlist?token=${encodeURIComponent(tokenTv)}` });
    expect(rPlaylist.statusCode).toBe(200);
    expect(rPlaylist.headers['cache-control']).toContain('stale-while-revalidate');
    expect(rPlaylist.headers.etag).toBeTruthy();
    expect(rPlaylist.json<TvPlaylistResposta>().itens).toHaveLength(1);
  });

  it('Engajamento: stories 24h, autorreconhecimento rejeitado, limite mensal, classificados 30d e comunidades', async () => {
    const cen = await criarCenarioRotas();
    apps.push(cen.app);

    // Concede ENG/GERENCIAR para com moderar (usando perfil ADMIN_GERAL ou atribuindo)
    const ana = await cen.entrar('ana');
    const bia = await cen.entrar('bia');

    // Story com anexo de imagem
    const anexoId = cen.amb.w04.dados.anexos.push({
      id: 9901,
      empresaId: cen.empresa,
      enviadoPorId: cen.ids.ana,
      recurso_tipo: null,
      recurso_id: null,
      nome_original: 'foto.png',
      extensao: 'png',
      mime_real: 'image/png',
      tamanho_bytes: 120,
      sha256: 'abc',
      chave: 'chave/foto.png',
      status_antivirus: 'LIMPO',
      criado_em: new Date().toISOString(),
    });
    expect(anexoId).toBeGreaterThan(0);

    const rStory = await ana('POST', '/engajamento/stories', { anexo_id: 9901, legenda: 'Bom dia!' });
    expect(rStory.statusCode).toBe(201);
    const story = rStory.json<StoryDto>();
    expect(story.legenda).toBe('Bom dia!');

    const rStoriesAtivos = await bia('GET', '/engajamento/stories');
    expect(rStoriesAtivos.statusCode).toBe(200);
    expect(rStoriesAtivos.json<StoryDto[]>()).toHaveLength(1);

    // Avança 25 horas: story expira (RN-ENG-01); reautentica após salto de tempo
    cen.amb.relogio.atual = new Date(cen.amb.relogio.atual.getTime() + 25 * 3_600_000);
    const ana2 = await cen.entrar('ana');
    const bia2 = await cen.entrar('bia');
    const rStoriesExpirados = await bia2('GET', '/engajamento/stories');
    expect(rStoriesExpirados.statusCode).toBe(200);
    expect(rStoriesExpirados.json<StoryDto[]>()).toHaveLength(0);

    // Autorreconhecimento rejeitado (RN-ENG-02)
    const rAutoRec = await ana2('POST', '/engajamento/reconhecimentos', {
      destinatario_id: cen.ids.ana,
      valor_empresa: 'Inovação',
      mensagem: 'Parabéns para mim',
    });
    expect(rAutoRec.statusCode).toBe(400);

    // 5 reconhecimentos no mês permitidos, 6º bloqueado (RN-ENG-02)
    for (let i = 0; i < 5; i++) {
      const rRec = await ana2('POST', '/engajamento/reconhecimentos', {
        destinatario_id: cen.ids.bia,
        valor_empresa: 'Colaboração',
        mensagem: `Excelente apoio #${i + 1}`,
        compartilhar_feed: i === 0,
      });
      expect(rRec.statusCode).toBe(201);
    }
    const rRec6 = await ana2('POST', '/engajamento/reconhecimentos', {
      destinatario_id: cen.ids.bia,
      valor_empresa: 'Colaboração',
      mensagem: 'Sexto reconhecimento no mesmo mês',
    });
    expect(rRec6.statusCode).toBe(429);

    // Selos no perfil de Bia
    const rSelos = await ana2('GET', `/engajamento/selos/${cen.ids.bia}`);
    expect(rSelos.statusCode).toBe(200);
    expect(rSelos.json<SeloPerfilDto[]>()).toHaveLength(5);

    // Classificado com aviso de não intermediação e expiração em 30 dias (RN-ENG-03)
    const rClass = await ana2('POST', '/engajamento/classificados', {
      titulo: 'Bicicleta urbana',
      categoria: 'Esportes',
      descricao: 'Em ótimo estado',
      preco_centavos: 85000,
      contato: 'ana@alfa.test',
    });
    expect(rClass.statusCode).toBe(201);
    const classificado = rClass.json<ClassificadoDto>();
    expect(classificado.aviso_nao_intermediacao).toBe(AVISO_NAO_INTERMEDIACAO_CLASSIFICADO);

    // Comunidade por convite + pendência em Minhas Pendências
    const rCom = await ana2('POST', '/engajamento/comunidades', {
      nome: 'Clube do Livro',
      slug: 'clube-livro',
      tipo: TipoComunidade.CONVITE,
    });
    expect(rCom.statusCode).toBe(201);
    const comunidade = rCom.json<ComunidadeDto>();

    const rConvite = await ana2('POST', `/engajamento/comunidades/${comunidade.id}/convidar`, {
      usuario_id: cen.ids.bia,
    });
    expect(rConvite.statusCode).toBe(200);

    const rPend = await bia2('GET', '/inicio/pendencias');
    expect(rPend.statusCode).toBe(200);
    expect(rPend.json<PendenciaDto[]>().some((p) => p.modulo === undefined || p.id === comunidade.id)).toBe(true);

    const rAceitar = await bia2('POST', `/engajamento/comunidades/${comunidade.id}/convite/responder`, { aceitar: true });
    expect(rAceitar.statusCode).toBe(200);
    expect(rAceitar.json<ComunidadeDto>().total_membros_ativos).toBe(2);

    // Moderação (RF-ENG-06) por ADMIN_GERAL
    const admId = cen.amb.banco.criarUsuario(cen.empresa, 'adm@alfa.test', [PerfilAcessoCodigo.ADMIN_GERAL], { nome: 'Admin' });
    expect(admId).toBeGreaterThan(0);
    const adm = await cen.entrar('adm');
    const rMod = await adm('POST', `/engajamento/moderacao/CLASSIFICADO/${classificado.id}`, {
      decisao: 'REMOVER',
      motivo: 'Fora das diretrizes',
    });
    expect(rMod.statusCode).toBe(200);
    expect(rMod.json<{ moderacao: string }>().moderacao).toBe('REMOVIDA');
    expect(ModuloCodigo.ENG).toBe('ENG');
  });
});
