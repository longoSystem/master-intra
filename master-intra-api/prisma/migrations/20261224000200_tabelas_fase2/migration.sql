-- =============================================================================
-- Fase 2 / Wave 01 — tabelas, enums, índices e FKs (somente adições).
-- Gerado com `prisma migrate diff` e revisado: sequence de requisições criada antes
-- da tabela e `reserva_slots.periodo` como coluna gerada. CHECKs, exclusão, triggers,
-- RLS e privilégios ficam na migration seguinte.
-- =============================================================================

-- Número único das requisições (RF-REQ), compartilhado entre as empresas.
CREATE SEQUENCE "seq_requisicoes_numero" AS integer START WITH 1 INCREMENT BY 1;

-- CreateEnum
CREATE TYPE "situacao_participacao_evento" AS ENUM ('CONFIRMADO', 'RECUSADO', 'LISTA_ESPERA');

-- CreateEnum
CREATE TYPE "status_sorteio" AS ENUM ('ABERTO', 'ENCERRADO', 'REALIZADO', 'CANCELADO');

-- CreateEnum
CREATE TYPE "tipo_midia_galeria" AS ENUM ('FOTO', 'VIDEO');

-- CreateEnum
CREATE TYPE "origem_video" AS ENUM ('ARQUIVO', 'LINK');

-- CreateEnum
CREATE TYPE "status_processamento_midia" AS ENUM ('PENDENTE', 'PROCESSADA', 'FALHOU');

-- CreateEnum
CREATE TYPE "status_pedido_remocao" AS ENUM ('PENDENTE', 'EM_ANALISE', 'ACEITO', 'RECUSADO');

-- CreateEnum
CREATE TYPE "origem_agenda_evento" AS ENUM ('MANUAL', 'RESERVA', 'EVENTO');

-- CreateEnum
CREATE TYPE "situacao_convite" AS ENUM ('PENDENTE', 'ACEITO', 'RECUSADO');

-- CreateEnum
CREATE TYPE "situacao_ideia" AS ENUM ('ENVIADA', 'EM_AVALIACAO', 'APROVADA', 'RECUSADA', 'PREMIADA', 'IMPLANTADA');

-- CreateEnum
CREATE TYPE "tipo_item_conhecimento" AS ENUM ('PERGUNTA', 'ARTIGO', 'MANUAL', 'VIDEO', 'FLUXO');

-- CreateEnum
CREATE TYPE "status_aprovacao_conhecimento" AS ENUM ('NAO_REQUERIDA', 'RASCUNHO', 'EM_APROVACAO', 'DEVOLVIDO', 'APROVADO');

-- CreateEnum
CREATE TYPE "motivo_pontuacao_conhecimento" AS ENUM ('PERGUNTA', 'RESPOSTA', 'MELHOR_RESPOSTA', 'ARTIGO', 'MANUAL');

-- CreateEnum
CREATE TYPE "formato_curso" AS ENUM ('RAPIDO', 'COMPLETO');

-- CreateEnum
CREATE TYPE "visibilidade_curso" AS ENUM ('PUBLICA', 'PRIVADA', 'CONVIDADOS');

-- CreateEnum
CREATE TYPE "local_curso" AS ENUM ('ONLINE', 'PRESENCIAL');

-- CreateEnum
CREATE TYPE "tipo_aula_curso" AS ENUM ('VIDEO', 'DOCUMENTO', 'LINK', 'TEXTO');

-- CreateEnum
CREATE TYPE "tipo_questao" AS ENUM ('UNICA_ESCOLHA', 'MULTIPLA_ESCOLHA', 'VERDADEIRO_FALSO');

-- CreateEnum
CREATE TYPE "situacao_matricula" AS ENUM ('INSCRITO', 'EM_ANDAMENTO', 'CONCLUIDO', 'REPROVADO', 'CANCELADO');

-- CreateEnum
CREATE TYPE "sensibilidade_fluxo" AS ENUM ('NENHUMA', 'SAUDE', 'DESLIGAMENTO');

-- CreateEnum
CREATE TYPE "status_versao_fluxo" AS ENUM ('RASCUNHO', 'PUBLICADA', 'SUBSTITUIDA');

-- CreateEnum
CREATE TYPE "tipo_responsavel_etapa" AS ENUM ('PESSOA', 'GRUPO', 'CARGO', 'SUPERIOR');

-- CreateEnum
CREATE TYPE "tipo_campo_formulario" AS ENUM ('TEXTO', 'TEXTO_LONGO', 'NUMERO', 'MOEDA', 'DATA', 'LISTA', 'MULTIPLA_ESCOLHA', 'USUARIO', 'ARQUIVO');

-- CreateEnum
CREATE TYPE "status_requisicao" AS ENUM ('RASCUNHO', 'EM_ANDAMENTO', 'DEVOLVIDA', 'CONCLUIDA', 'REPROVADA', 'CANCELADA', 'ARQUIVADA');

-- CreateEnum
CREATE TYPE "acao_tramite" AS ENUM ('ENVIAR', 'APROVAR', 'REPROVAR', 'DEVOLVER', 'REENVIAR', 'ENCAMINHAR', 'COMENTAR', 'ESCALONAR', 'CANCELAR', 'ARQUIVAR');

-- CreateEnum
CREATE TYPE "status_reserva" AS ENUM ('PENDENTE', 'AGUARDANDO', 'APROVADA', 'REJEITADA', 'EXPIRADA', 'CANCELADA', 'UTILIZADA');

-- CreateEnum
CREATE TYPE "tipo_area_tarefa" AS ENUM ('AREA', 'PROJETO');

-- CreateEnum
CREATE TYPE "status_area_tarefa" AS ENUM ('ATIVA', 'PAUSADA', 'CONCLUIDA', 'ARQUIVADA');

-- CreateEnum
CREATE TYPE "prioridade_tarefa" AS ENUM ('BAIXA', 'MEDIA', 'ALTA', 'URGENTE');

-- CreateEnum
CREATE TYPE "situacao_tarefa" AS ENUM ('A_FAZER', 'EM_ANDAMENTO', 'CONCLUIDA', 'ARQUIVADA');

-- CreateEnum
CREATE TYPE "tipo_atividade_area" AS ENUM ('TAREFA_CRIADA', 'TAREFA_ATRIBUIDA', 'SITUACAO_ALTERADA', 'COMENTARIO', 'HORAS_REGISTRADAS', 'ANEXO', 'PARTICIPANTE_ALTERADO');

-- CreateEnum
CREATE TYPE "nivel_permissao_arquivo" AS ENUM ('VER', 'BAIXAR', 'EDITAR', 'GERENCIAR');

-- CreateEnum
CREATE TYPE "formato_documento" AS ENUM ('TEXTO', 'PDF');

-- CreateEnum
CREATE TYPE "criterio_signatario" AS ENUM ('TODOS', 'DEPARTAMENTO', 'CARGO');

-- CreateEnum
CREATE TYPE "tipo_automacao_publicacao" AS ENUM ('BOAS_VINDAS', 'MUDANCA_FUNCAO', 'TEMPO_CASA', 'CALENDARIO');

-- CreateEnum
CREATE TYPE "status_publicacao_prevista" AS ENUM ('PREVISTA', 'ADIADA', 'PUBLICADA', 'CANCELADA');

-- CreateEnum
CREATE TYPE "status_execucao_automacao" AS ENUM ('PUBLICADA', 'IGNORADA', 'FALHOU');

-- CreateEnum
CREATE TYPE "tipo_indicador" AS ENUM ('ACESSOS', 'USUARIOS_ATIVOS_DIA', 'USUARIOS_ATIVOS_MES', 'ADESAO', 'ENGAJAMENTO', 'ALCANCE_COMUNICADOS', 'PRAZOS_REQUISICOES', 'PRAZOS_TAREFAS', 'PREENCHIMENTO_PERFIL');

-- CreateEnum
CREATE TYPE "formato_relatorio" AS ENUM ('XLSX', 'PDF');

-- CreateEnum
CREATE TYPE "frequencia_recorrencia" AS ENUM ('DIARIA', 'SEMANAL', 'MENSAL', 'ANUAL');

-- CreateEnum
CREATE TYPE "escopo_api" AS ENUM ('USUARIOS_LER', 'USUARIOS_ESCREVER', 'ESTRUTURA_LER', 'ESTRUTURA_ESCREVER', 'IMPORTACOES_ESCREVER');

-- CreateEnum
CREATE TYPE "evento_webhook" AS ENUM ('IMPORTACAO_CONCLUIDA', 'REQUISICAO_CONCLUIDA', 'USUARIO_CRIADO', 'USUARIO_ATUALIZADO', 'USUARIO_DESLIGADO', 'DOCUMENTO_ASSINADO');

-- CreateEnum
CREATE TYPE "status_entrega_webhook" AS ENUM ('PENDENTE', 'ENTREGUE', 'FALHOU');

-- CreateTable
CREATE TABLE "eventos" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "conteudo_id" INTEGER NOT NULL,
    "inicio_em" TIMESTAMPTZ(6) NOT NULL,
    "termino_em" TIMESTAMPTZ(6) NOT NULL,
    "local" VARCHAR(300) NOT NULL,
    "online" BOOLEAN NOT NULL DEFAULT false,
    "vagas" INTEGER,
    "permite_fotos" BOOLEAN NOT NULL DEFAULT true,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_eventos" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "evento_participantes" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "evento_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "situacao" "situacao_participacao_evento" NOT NULL,
    "ordem_espera" INTEGER,
    "respondido_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_evento_participantes" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "evento_fotos" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "evento_id" INTEGER NOT NULL,
    "anexo_id" INTEGER NOT NULL,
    "enviado_por_id" INTEGER NOT NULL,
    "miniatura_chave" VARCHAR(255),
    "legenda" VARCHAR(300),
    "status_processamento" "status_processamento_midia" NOT NULL DEFAULT 'PENDENTE',
    "ocultada_em" TIMESTAMPTZ(6),
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "excluido_em" TIMESTAMPTZ(6),

    CONSTRAINT "pk_evento_fotos" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sorteios" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "conteudo_id" INTEGER NOT NULL,
    "evento_id" INTEGER,
    "inscricoes_ate" TIMESTAMPTZ(6) NOT NULL,
    "sorteio_em" TIMESTAMPTZ(6) NOT NULL,
    "status" "status_sorteio" NOT NULL DEFAULT 'ABERTO',
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_sorteios" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sorteio_premios" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "sorteio_id" INTEGER NOT NULL,
    "nome" VARCHAR(200) NOT NULL,
    "descricao" VARCHAR(500),
    "quantidade" INTEGER NOT NULL DEFAULT 1,
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_sorteio_premios" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sorteio_inscricoes" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "sorteio_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_sorteio_inscricoes" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sorteio_resultados" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "sorteio_id" INTEGER NOT NULL,
    "executado_por_id" INTEGER NOT NULL,
    "executado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "inscritos_congelados" JSONB NOT NULL,
    "inscritos_hash" CHAR(64) NOT NULL,
    "algoritmo" VARCHAR(60) NOT NULL,
    "semente" VARCHAR(128),
    "registro_auditoria" JSONB NOT NULL,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_sorteio_resultados" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "sorteio_ganhadores" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "sorteio_id" INTEGER NOT NULL,
    "resultado_id" INTEGER NOT NULL,
    "premio_id" INTEGER NOT NULL,
    "unidade_premio" INTEGER NOT NULL,
    "usuario_id" INTEGER,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_sorteio_ganhadores" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "categorias_galeria" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "tipo" "tipo_midia_galeria" NOT NULL,
    "nome" VARCHAR(100) NOT NULL,
    "icone" VARCHAR(60) NOT NULL,
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "excluido_em" TIMESTAMPTZ(6),

    CONSTRAINT "pk_categorias_galeria" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "albuns" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "conteudo_id" INTEGER NOT NULL,
    "categoria_id" INTEGER NOT NULL,
    "base_legal" "base_legal_lgpd" NOT NULL,
    "finalidade_imagem" VARCHAR(300),
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_albuns" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "album_fotos" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "album_id" INTEGER NOT NULL,
    "anexo_id" INTEGER NOT NULL,
    "miniatura_chave" VARCHAR(255),
    "largura" INTEGER,
    "altura" INTEGER,
    "legenda" VARCHAR(300),
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "status_processamento" "status_processamento_midia" NOT NULL DEFAULT 'PENDENTE',
    "erro_processamento" VARCHAR(300),
    "metadados_removidos_em" TIMESTAMPTZ(6),
    "ocultada_em" TIMESTAMPTZ(6),
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "excluido_em" TIMESTAMPTZ(6),

    CONSTRAINT "pk_album_fotos" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "videos" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "conteudo_id" INTEGER NOT NULL,
    "categoria_id" INTEGER NOT NULL,
    "origem" "origem_video" NOT NULL,
    "anexo_id" INTEGER,
    "url" VARCHAR(500),
    "duracao_segundos" INTEGER,
    "base_legal" "base_legal_lgpd" NOT NULL,
    "finalidade_imagem" VARCHAR(300),
    "ocultado_em" TIMESTAMPTZ(6),
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_videos" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pedidos_remocao_imagem" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "album_foto_id" INTEGER,
    "evento_foto_id" INTEGER,
    "video_id" INTEGER,
    "solicitante_id" INTEGER NOT NULL,
    "solicitacao_lgpd_id" INTEGER,
    "motivo" VARCHAR(1000) NOT NULL,
    "base_legal" "base_legal_lgpd",
    "status" "status_pedido_remocao" NOT NULL DEFAULT 'PENDENTE',
    "analisado_por_id" INTEGER,
    "analisado_em" TIMESTAMPTZ(6),
    "resposta" VARCHAR(1000),
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_pedidos_remocao_imagem" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "agenda_eventos" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "organizador_id" INTEGER NOT NULL,
    "titulo" VARCHAR(200) NOT NULL,
    "descricao_html" TEXT,
    "local" VARCHAR(300),
    "inicio_em" TIMESTAMPTZ(6) NOT NULL,
    "termino_em" TIMESTAMPTZ(6) NOT NULL,
    "dia_inteiro" BOOLEAN NOT NULL DEFAULT false,
    "recorrencia" JSONB,
    "lembrete_minutos" INTEGER,
    "origem" "origem_agenda_evento" NOT NULL DEFAULT 'MANUAL',
    "reserva_id" INTEGER,
    "evento_id" INTEGER,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "excluido_em" TIMESTAMPTZ(6),

    CONSTRAINT "pk_agenda_eventos" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "agenda_convidados" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "agenda_evento_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "situacao" "situacao_convite" NOT NULL DEFAULT 'PENDENTE',
    "respondido_em" TIMESTAMPTZ(6),
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_agenda_convidados" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "agenda_anotacoes" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "autor_id" INTEGER NOT NULL,
    "titulo" VARCHAR(200) NOT NULL,
    "corpo_html" TEXT,
    "etiquetas" VARCHAR(60)[] DEFAULT ARRAY[]::VARCHAR(60)[],
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "excluido_em" TIMESTAMPTZ(6),

    CONSTRAINT "pk_agenda_anotacoes" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "feriados" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "unidade_id" INTEGER,
    "nome" VARCHAR(150) NOT NULL,
    "data" DATE NOT NULL,
    "recorrente_anual" BOOLEAN NOT NULL DEFAULT false,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_feriados" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "campanhas_ideias" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "conteudo_id" INTEGER NOT NULL,
    "responsavel_id" INTEGER NOT NULL,
    "inicio_em" TIMESTAMPTZ(6) NOT NULL,
    "termino_em" TIMESTAMPTZ(6) NOT NULL,
    "aceita_anonimo" BOOLEAN NOT NULL DEFAULT false,
    "premiacao" VARCHAR(1000),
    "encerrada_em" TIMESTAMPTZ(6),
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_campanhas_ideias" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "criterios_campanha" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "campanha_id" INTEGER NOT NULL,
    "nome" VARCHAR(150) NOT NULL,
    "descricao" VARCHAR(500),
    "peso" INTEGER NOT NULL DEFAULT 1,
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_criterios_campanha" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ideias" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "campanha_id" INTEGER NOT NULL,
    "autor_id" INTEGER,
    "anonima" BOOLEAN NOT NULL DEFAULT false,
    "codigo_acompanhamento_hash" CHAR(64),
    "titulo" VARCHAR(200) NOT NULL,
    "descricao_html" TEXT NOT NULL,
    "anexo_id" INTEGER,
    "situacao" "situacao_ideia" NOT NULL DEFAULT 'ENVIADA',
    "premio" VARCHAR(200),
    "premiada_em" TIMESTAMPTZ(6),
    "tarefa_id" INTEGER,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "excluido_em" TIMESTAMPTZ(6),

    CONSTRAINT "pk_ideias" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ideia_votos" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "ideia_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_ideia_votos" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ideia_comentarios" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "ideia_id" INTEGER NOT NULL,
    "autor_id" INTEGER NOT NULL,
    "texto" VARCHAR(2000) NOT NULL,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "excluido_em" TIMESTAMPTZ(6),

    CONSTRAINT "pk_ideia_comentarios" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ideia_avaliacoes" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "ideia_id" INTEGER NOT NULL,
    "criterio_id" INTEGER NOT NULL,
    "avaliador_id" INTEGER NOT NULL,
    "nota" INTEGER NOT NULL,
    "comentario" VARCHAR(1000),
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_ideia_avaliacoes" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ideia_retornos" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "ideia_id" INTEGER NOT NULL,
    "responsavel_id" INTEGER NOT NULL,
    "situacao" "situacao_ideia" NOT NULL,
    "mensagem" VARCHAR(2000) NOT NULL,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_ideia_retornos" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "assuntos_conhecimento" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "nome" VARCHAR(100) NOT NULL,
    "icone" VARCHAR(60) NOT NULL,
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "excluido_em" TIMESTAMPTZ(6),

    CONSTRAINT "pk_assuntos_conhecimento" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "assunto_especialistas" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "assunto_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_assunto_especialistas" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "areas_conhecimento" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "nome" VARCHAR(100) NOT NULL,
    "icone" VARCHAR(60) NOT NULL,
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "excluido_em" TIMESTAMPTZ(6),

    CONSTRAINT "pk_areas_conhecimento" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "itens_conhecimento" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "conteudo_id" INTEGER NOT NULL,
    "tipo" "tipo_item_conhecimento" NOT NULL,
    "assunto_id" INTEGER,
    "area_id" INTEGER,
    "palavras_relacionadas" VARCHAR(60)[] DEFAULT ARRAY[]::VARCHAR(60)[],
    "anexo_id" INTEGER,
    "url_externa" VARCHAR(500),
    "vence_em" DATE,
    "revisado_em" TIMESTAMPTZ(6),
    "versao_atual" INTEGER NOT NULL DEFAULT 1,
    "status_aprovacao" "status_aprovacao_conhecimento" NOT NULL DEFAULT 'NAO_REQUERIDA',
    "aprovado_por_id" INTEGER,
    "aprovado_em" TIMESTAMPTZ(6),
    "motivo_devolucao" VARCHAR(1000),
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_itens_conhecimento" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "versoes_item_conhecimento" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "item_id" INTEGER NOT NULL,
    "numero" INTEGER NOT NULL,
    "titulo" VARCHAR(200) NOT NULL,
    "corpo_html" TEXT,
    "anexo_id" INTEGER,
    "url_externa" VARCHAR(500),
    "autor_id" INTEGER NOT NULL,
    "resumo_alteracao" VARCHAR(500),
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_versoes_item_conhecimento" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "itens_conhecimento_compartilhados" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "item_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_itens_conhecimento_compartilhados" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "manual_topicos" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "item_id" INTEGER NOT NULL,
    "titulo" VARCHAR(200) NOT NULL,
    "corpo_html" TEXT,
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_manual_topicos" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "manual_topico_arquivos" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "topico_id" INTEGER NOT NULL,
    "anexo_id" INTEGER NOT NULL,
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_manual_topico_arquivos" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "respostas_conhecimento" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "item_id" INTEGER NOT NULL,
    "autor_id" INTEGER NOT NULL,
    "corpo_html" TEXT NOT NULL,
    "melhor" BOOLEAN NOT NULL DEFAULT false,
    "marcada_melhor_em" TIMESTAMPTZ(6),
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "excluido_em" TIMESTAMPTZ(6),

    CONSTRAINT "pk_respostas_conhecimento" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pontuacoes_conhecimento" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "item_id" INTEGER NOT NULL,
    "resposta_id" INTEGER,
    "motivo" "motivo_pontuacao_conhecimento" NOT NULL,
    "pontos" INTEGER NOT NULL,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_pontuacoes_conhecimento" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "buscas_sem_solucao" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "termo" VARCHAR(500) NOT NULL,
    "total_sugestoes" INTEGER NOT NULL DEFAULT 0,
    "item_id" INTEGER,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_buscas_sem_solucao" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cursos" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "conteudo_id" INTEGER NOT NULL,
    "formato" "formato_curso" NOT NULL,
    "visibilidade_curso" "visibilidade_curso" NOT NULL DEFAULT 'PUBLICA',
    "area_id" INTEGER NOT NULL,
    "instrutor_id" INTEGER,
    "inicio_em" TIMESTAMPTZ(6) NOT NULL,
    "carga_horaria_segundos" INTEGER,
    "local" "local_curso" NOT NULL,
    "endereco" VARCHAR(300),
    "link" VARCHAR(500),
    "certificado_habilitado" BOOLEAN NOT NULL DEFAULT true,
    "certificado_segunda_pagina" BOOLEAN NOT NULL DEFAULT false,
    "certificado_descricao" VARCHAR(4000),
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_cursos" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "curso_convidados" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "curso_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_curso_convidados" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "curso_modulos" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "curso_id" INTEGER NOT NULL,
    "titulo" VARCHAR(200) NOT NULL,
    "descricao" VARCHAR(1000),
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_curso_modulos" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "curso_aulas" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "modulo_id" INTEGER NOT NULL,
    "titulo" VARCHAR(200) NOT NULL,
    "tipo" "tipo_aula_curso" NOT NULL,
    "corpo_html" TEXT,
    "url" VARCHAR(500),
    "anexo_id" INTEGER,
    "duracao_segundos" INTEGER,
    "obrigatoria" BOOLEAN NOT NULL DEFAULT true,
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_curso_aulas" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "avaliacoes" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "curso_id" INTEGER NOT NULL,
    "titulo" VARCHAR(200) NOT NULL,
    "nota_minima" DECIMAL(5,2) NOT NULL,
    "max_tentativas" INTEGER,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_avaliacoes" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "questoes" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "avaliacao_id" INTEGER NOT NULL,
    "enunciado" VARCHAR(2000) NOT NULL,
    "tipo" "tipo_questao" NOT NULL,
    "peso" INTEGER NOT NULL DEFAULT 1,
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_questoes" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "questao_opcoes" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "questao_id" INTEGER NOT NULL,
    "texto" VARCHAR(500) NOT NULL,
    "correta" BOOLEAN NOT NULL DEFAULT false,
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_questao_opcoes" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trilhas" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "titulo" VARCHAR(200) NOT NULL,
    "descricao" VARCHAR(2000),
    "area_id" INTEGER,
    "criado_por_id" INTEGER NOT NULL,
    "capa_chave" VARCHAR(255),
    "sequencial" BOOLEAN NOT NULL DEFAULT true,
    "ativa" BOOLEAN NOT NULL DEFAULT true,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "excluido_em" TIMESTAMPTZ(6),

    CONSTRAINT "pk_trilhas" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "trilha_cursos" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "trilha_id" INTEGER NOT NULL,
    "curso_id" INTEGER NOT NULL,
    "ordem" INTEGER NOT NULL,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_trilha_cursos" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "matriculas" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "curso_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "situacao" "situacao_matricula" NOT NULL DEFAULT 'INSCRITO',
    "progresso" INTEGER NOT NULL DEFAULT 0,
    "obrigatoria" BOOLEAN NOT NULL DEFAULT false,
    "prazo_em" TIMESTAMPTZ(6),
    "iniciado_em" TIMESTAMPTZ(6),
    "concluido_em" TIMESTAMPTZ(6),
    "ultimo_acesso_em" TIMESTAMPTZ(6),
    "tempo_total_segundos" INTEGER NOT NULL DEFAULT 0,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_matriculas" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "progresso_aulas" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "matricula_id" INTEGER NOT NULL,
    "aula_id" INTEGER NOT NULL,
    "tempo_segundos" INTEGER NOT NULL DEFAULT 0,
    "concluida_em" TIMESTAMPTZ(6),
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_progresso_aulas" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tentativas_avaliacao" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "matricula_id" INTEGER NOT NULL,
    "avaliacao_id" INTEGER NOT NULL,
    "numero" INTEGER NOT NULL,
    "respostas" JSONB NOT NULL,
    "nota" DECIMAL(5,2),
    "aprovado" BOOLEAN,
    "iniciada_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "finalizada_em" TIMESTAMPTZ(6),
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_tentativas_avaliacao" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "certificados" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "matricula_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "codigo_verificacao" VARCHAR(64) NOT NULL,
    "curso_snapshot" JSONB NOT NULL,
    "emitido_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_certificados" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "cursos_obrigatorios" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "curso_id" INTEGER NOT NULL,
    "cargo_id" INTEGER,
    "departamento_id" INTEGER,
    "prazo_dias" INTEGER NOT NULL,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_cursos_obrigatorios" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "areas_fluxo" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "nome" VARCHAR(100) NOT NULL,
    "descricao" VARCHAR(500),
    "icone" VARCHAR(60) NOT NULL,
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "excluido_em" TIMESTAMPTZ(6),

    CONSTRAINT "pk_areas_fluxo" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "fluxos" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "area_id" INTEGER NOT NULL,
    "gestor_id" INTEGER NOT NULL,
    "nome" VARCHAR(150) NOT NULL,
    "descricao" VARCHAR(2000),
    "sensibilidade" "sensibilidade_fluxo" NOT NULL DEFAULT 'NENHUMA',
    "visibilidade" "visibilidade" NOT NULL DEFAULT 'PUBLICO',
    "permite_anexos" BOOLEAN NOT NULL DEFAULT true,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "excluido_em" TIMESTAMPTZ(6),

    CONSTRAINT "pk_fluxos" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "versoes_fluxo" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "fluxo_id" INTEGER NOT NULL,
    "numero" INTEGER NOT NULL,
    "status" "status_versao_fluxo" NOT NULL DEFAULT 'RASCUNHO',
    "criado_por_id" INTEGER NOT NULL,
    "publicada_por_id" INTEGER,
    "publicada_em" TIMESTAMPTZ(6),
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_versoes_fluxo" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "etapas_fluxo" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "versao_id" INTEGER NOT NULL,
    "chave" VARCHAR(60) NOT NULL,
    "nome" VARCHAR(150) NOT NULL,
    "descricao" VARCHAR(1000),
    "ordem" INTEGER NOT NULL,
    "tipo_responsavel" "tipo_responsavel_etapa" NOT NULL,
    "responsavel_usuario_id" INTEGER,
    "responsavel_segmento_id" INTEGER,
    "responsavel_cargo_id" INTEGER,
    "prazo_horas_uteis" INTEGER,
    "regras_desvio" JSONB NOT NULL DEFAULT '[]',
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_etapas_fluxo" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "campos_formulario" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "versao_id" INTEGER NOT NULL,
    "chave" VARCHAR(60) NOT NULL,
    "rotulo" VARCHAR(200) NOT NULL,
    "tipo" "tipo_campo_formulario" NOT NULL,
    "obrigatorio" BOOLEAN NOT NULL DEFAULT false,
    "ordem" INTEGER NOT NULL,
    "ajuda" VARCHAR(500),
    "opcoes" JSONB,
    "condicao_exibicao" JSONB,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_campos_formulario" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "requisicoes" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "numero" INTEGER NOT NULL DEFAULT nextval('seq_requisicoes_numero'::regclass),
    "fluxo_id" INTEGER NOT NULL,
    "versao_fluxo_id" INTEGER NOT NULL,
    "solicitante_id" INTEGER NOT NULL,
    "titulo" VARCHAR(200) NOT NULL,
    "observacoes_html" TEXT,
    "observacoes_cifradas" BYTEA,
    "status" "status_requisicao" NOT NULL DEFAULT 'RASCUNHO',
    "etapa_atual_id" INTEGER,
    "responsavel_atual_id" INTEGER,
    "prazo_em" TIMESTAMPTZ(6),
    "pausado_em" TIMESTAMPTZ(6),
    "enviada_em" TIMESTAMPTZ(6),
    "ultima_movimentacao_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "concluida_em" TIMESTAMPTZ(6),
    "arquivada_em" TIMESTAMPTZ(6),
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_requisicoes" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "requisicao_respostas" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "requisicao_id" INTEGER NOT NULL,
    "campo_id" INTEGER NOT NULL,
    "valor" JSONB,
    "valor_cifrado" BYTEA,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_requisicao_respostas" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tramites" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "requisicao_id" INTEGER NOT NULL,
    "etapa_id" INTEGER,
    "acao" "acao_tramite" NOT NULL,
    "ator_id" INTEGER,
    "delegado_de_id" INTEGER,
    "encaminhado_para_id" INTEGER,
    "justificativa" VARCHAR(2000),
    "justificativa_cifrada" BYTEA,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_tramites" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "delegacoes_aprovacao" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "delegante_id" INTEGER NOT NULL,
    "delegado_id" INTEGER NOT NULL,
    "fluxo_id" INTEGER,
    "inicio_em" TIMESTAMPTZ(6) NOT NULL,
    "fim_em" TIMESTAMPTZ(6) NOT NULL,
    "motivo" VARCHAR(300),
    "revogada_em" TIMESTAMPTZ(6),
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_delegacoes_aprovacao" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "etiquetas_requisicao" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "nome" VARCHAR(60) NOT NULL,
    "cor" CHAR(7) NOT NULL,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_etiquetas_requisicao" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "requisicao_etiquetas" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "requisicao_id" INTEGER NOT NULL,
    "etiqueta_id" INTEGER NOT NULL,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_requisicao_etiquetas" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tipos_recurso" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "nome" VARCHAR(100) NOT NULL,
    "icone" VARCHAR(60) NOT NULL,
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "controla_retirada" BOOLEAN NOT NULL DEFAULT false,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "excluido_em" TIMESTAMPTZ(6),

    CONSTRAINT "pk_tipos_recurso" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "recursos" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "tipo_id" INTEGER NOT NULL,
    "unidade_id" INTEGER,
    "nome" VARCHAR(150) NOT NULL,
    "descricao" VARCHAR(2000),
    "regras_uso" VARCHAR(4000),
    "foto_chave" VARCHAR(255),
    "abertura_minutos" INTEGER NOT NULL,
    "fechamento_minutos" INTEGER NOT NULL,
    "intervalo_minutos" INTEGER NOT NULL DEFAULT 30,
    "dias_semana" INTEGER[],
    "antecedencia_minima_minutos" INTEGER NOT NULL DEFAULT 0,
    "antecedencia_maxima_dias" INTEGER,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "excluido_em" TIMESTAMPTZ(6),

    CONSTRAINT "pk_recursos" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "recurso_responsaveis" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "recurso_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_recurso_responsaveis" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reservas" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "recurso_id" INTEGER NOT NULL,
    "solicitante_id" INTEGER NOT NULL,
    "finalidade" VARCHAR(300) NOT NULL,
    "observacoes" VARCHAR(2000),
    "anexo_id" INTEGER,
    "status" "status_reserva" NOT NULL DEFAULT 'PENDENTE',
    "expira_em" TIMESTAMPTZ(6),
    "serie_id" UUID,
    "recorrencia" JSONB,
    "decidido_por_id" INTEGER,
    "decidido_em" TIMESTAMPTZ(6),
    "motivo_decisao" VARCHAR(1000),
    "cancelada_em" TIMESTAMPTZ(6),
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_reservas" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "reserva_slots" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "reserva_id" INTEGER NOT NULL,
    "recurso_id" INTEGER NOT NULL,
    "inicio_em" TIMESTAMPTZ(6) NOT NULL,
    "fim_em" TIMESTAMPTZ(6) NOT NULL,
    "periodo" tstzrange GENERATED ALWAYS AS (tstzrange("inicio_em", "fim_em", '[)')) STORED,
    "status" "status_reserva" NOT NULL DEFAULT 'PENDENTE',
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_reserva_slots" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "retiradas_devolucoes" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "reserva_id" INTEGER NOT NULL,
    "retirado_por_id" INTEGER NOT NULL,
    "retirado_em" TIMESTAMPTZ(6) NOT NULL,
    "estado_retirada" VARCHAR(1000),
    "quilometragem_retirada" INTEGER,
    "recebido_por_id" INTEGER,
    "devolvido_em" TIMESTAMPTZ(6),
    "estado_devolucao" VARCHAR(1000),
    "quilometragem_devolucao" INTEGER,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_retiradas_devolucoes" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "areas_tarefa" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "tipo" "tipo_area_tarefa" NOT NULL DEFAULT 'AREA',
    "nome" VARCHAR(150) NOT NULL,
    "descricao" VARCHAR(2000),
    "responsavel_id" INTEGER NOT NULL,
    "status" "status_area_tarefa" NOT NULL DEFAULT 'ATIVA',
    "inicio_em" DATE,
    "termino_em" DATE,
    "horas_estimadas" DECIMAL(8,2),
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "excluido_em" TIMESTAMPTZ(6),

    CONSTRAINT "pk_areas_tarefa" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "area_tarefa_participantes" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "area_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_area_tarefa_participantes" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tarefas" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "area_id" INTEGER,
    "criador_id" INTEGER NOT NULL,
    "responsavel_id" INTEGER,
    "tarefa_origem_id" INTEGER,
    "titulo" VARCHAR(200) NOT NULL,
    "descricao_html" TEXT,
    "prioridade" "prioridade_tarefa" NOT NULL DEFAULT 'MEDIA',
    "situacao" "situacao_tarefa" NOT NULL DEFAULT 'A_FAZER',
    "estimativa_minutos" INTEGER,
    "entrega_em" DATE,
    "etiquetas" VARCHAR(60)[] DEFAULT ARRAY[]::VARCHAR(60)[],
    "bloquear_anexos" BOOLEAN NOT NULL DEFAULT false,
    "recorrencia" JSONB,
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "concluida_em" TIMESTAMPTZ(6),
    "arquivada_em" TIMESTAMPTZ(6),
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "excluido_em" TIMESTAMPTZ(6),

    CONSTRAINT "pk_tarefas" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "subtarefas" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "tarefa_id" INTEGER NOT NULL,
    "responsavel_id" INTEGER,
    "titulo" VARCHAR(200) NOT NULL,
    "concluida_em" TIMESTAMPTZ(6),
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_subtarefas" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "checklists" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "tarefa_id" INTEGER NOT NULL,
    "titulo" VARCHAR(200) NOT NULL,
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_checklists" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "checklist_itens" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "checklist_id" INTEGER NOT NULL,
    "texto" VARCHAR(300) NOT NULL,
    "concluido_em" TIMESTAMPTZ(6),
    "ordem" INTEGER NOT NULL DEFAULT 0,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_checklist_itens" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tarefa_comentarios" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "tarefa_id" INTEGER NOT NULL,
    "autor_id" INTEGER NOT NULL,
    "texto" VARCHAR(2000) NOT NULL,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "excluido_em" TIMESTAMPTZ(6),

    CONSTRAINT "pk_tarefa_comentarios" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "registros_horas" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "tarefa_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "data" DATE NOT NULL,
    "minutos" INTEGER NOT NULL,
    "descricao" VARCHAR(500),
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_registros_horas" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "atividades_area" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "area_id" INTEGER NOT NULL,
    "tarefa_id" INTEGER,
    "ator_id" INTEGER,
    "tipo" "tipo_atividade_area" NOT NULL,
    "dados" JSONB,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_atividades_area" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "pastas" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "pasta_pai_id" INTEGER,
    "criado_por_id" INTEGER NOT NULL,
    "nome" VARCHAR(150) NOT NULL,
    "herda_permissoes" BOOLEAN NOT NULL DEFAULT true,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "excluido_em" TIMESTAMPTZ(6),

    CONSTRAINT "pk_pastas" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "permissoes_pasta" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "pasta_id" INTEGER NOT NULL,
    "usuario_id" INTEGER,
    "departamento_id" INTEGER,
    "cargo_id" INTEGER,
    "segmento_id" INTEGER,
    "nivel" "nivel_permissao_arquivo" NOT NULL,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_permissoes_pasta" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "arquivos" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "pasta_id" INTEGER NOT NULL,
    "criado_por_id" INTEGER NOT NULL,
    "nome" VARCHAR(255) NOT NULL,
    "herda_permissoes" BOOLEAN NOT NULL DEFAULT true,
    "versao_atual" INTEGER NOT NULL DEFAULT 1,
    "texto_extraido" TEXT,
    "busca" tsvector,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "excluido_em" TIMESTAMPTZ(6),

    CONSTRAINT "pk_arquivos" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "permissoes_arquivo" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "arquivo_id" INTEGER NOT NULL,
    "usuario_id" INTEGER,
    "departamento_id" INTEGER,
    "cargo_id" INTEGER,
    "segmento_id" INTEGER,
    "nivel" "nivel_permissao_arquivo" NOT NULL,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_permissoes_arquivo" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "versoes_arquivo" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "arquivo_id" INTEGER NOT NULL,
    "anexo_id" INTEGER NOT NULL,
    "numero" INTEGER NOT NULL,
    "enviado_por_id" INTEGER NOT NULL,
    "restaurada_de_numero" INTEGER,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_versoes_arquivo" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "downloads_arquivo" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "arquivo_id" INTEGER NOT NULL,
    "versao_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_downloads_arquivo" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "lixeira" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "pasta_id" INTEGER,
    "arquivo_id" INTEGER,
    "excluido_por_id" INTEGER NOT NULL,
    "expurgar_em" TIMESTAMPTZ(6) NOT NULL DEFAULT (CURRENT_TIMESTAMP + '30 days'::interval),
    "restaurado_em" TIMESTAMPTZ(6),
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_lixeira" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "links_download" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "arquivo_id" INTEGER NOT NULL,
    "versao_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "token_hash" CHAR(64) NOT NULL,
    "expira_em" TIMESTAMPTZ(6) NOT NULL,
    "usado_em" TIMESTAMPTZ(6),
    "revogado_em" TIMESTAMPTZ(6),
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_links_download" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "documentos" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "categoria_id" INTEGER,
    "responsavel_id" INTEGER NOT NULL,
    "titulo" VARCHAR(200) NOT NULL,
    "descricao" VARCHAR(1000),
    "status" "status_publicacao" NOT NULL DEFAULT 'RASCUNHO',
    "aviso_obrigatorio" BOOLEAN NOT NULL DEFAULT false,
    "prazo_dias" INTEGER,
    "versao_atual" INTEGER NOT NULL DEFAULT 1,
    "publicado_em" TIMESTAMPTZ(6),
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "excluido_em" TIMESTAMPTZ(6),

    CONSTRAINT "pk_documentos" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "versoes_documento" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "documento_id" INTEGER NOT NULL,
    "numero" INTEGER NOT NULL,
    "formato" "formato_documento" NOT NULL,
    "corpo_html" TEXT,
    "anexo_id" INTEGER,
    "hash_sha256" CHAR(64) NOT NULL,
    "criado_por_id" INTEGER NOT NULL,
    "publicada_em" TIMESTAMPTZ(6),
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_versoes_documento" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "documento_signatarios" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "documento_id" INTEGER NOT NULL,
    "criterio" "criterio_signatario" NOT NULL,
    "departamento_id" INTEGER,
    "cargo_id" INTEGER,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_documento_signatarios" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "documento_aberturas" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "versao_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_documento_aberturas" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "assinaturas" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "documento_id" INTEGER NOT NULL,
    "versao_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "assinada_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "ip_hash" CHAR(64) NOT NULL,
    "hash_documento" CHAR(64) NOT NULL,
    "codigo_verificacao" VARCHAR(64) NOT NULL,
    "desatualizada" BOOLEAN NOT NULL DEFAULT false,
    "desatualizada_em" TIMESTAMPTZ(6),
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_assinaturas" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "automacoes_publicacao" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "tipo" "tipo_automacao_publicacao" NOT NULL,
    "nome" VARCHAR(150) NOT NULL,
    "ativa" BOOLEAN NOT NULL DEFAULT false,
    "visibilidade" "visibilidade" NOT NULL DEFAULT 'PUBLICO',
    "horario_minutos" INTEGER NOT NULL DEFAULT 540,
    "marcos_anos" INTEGER[] DEFAULT ARRAY[]::INTEGER[],
    "modelo_titulo" VARCHAR(200) NOT NULL,
    "modelo_html" TEXT NOT NULL,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "excluido_em" TIMESTAMPTZ(6),

    CONSTRAINT "pk_automacoes_publicacao" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "calendario_campanhas" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "automacao_id" INTEGER,
    "nome" VARCHAR(150) NOT NULL,
    "descricao" VARCHAR(1000),
    "cor" CHAR(7) NOT NULL,
    "dia_inicio" INTEGER NOT NULL,
    "mes_inicio" INTEGER NOT NULL,
    "dia_fim" INTEGER NOT NULL,
    "mes_fim" INTEGER NOT NULL,
    "modelo_titulo" VARCHAR(200),
    "modelo_html" TEXT,
    "ativa" BOOLEAN NOT NULL DEFAULT false,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "excluido_em" TIMESTAMPTZ(6),

    CONSTRAINT "pk_calendario_campanhas" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "publicacoes_previstas" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "automacao_id" INTEGER NOT NULL,
    "usuario_id" INTEGER,
    "campanha_id" INTEGER,
    "chave_periodo" VARCHAR(40) NOT NULL,
    "prevista_para" TIMESTAMPTZ(6) NOT NULL,
    "status" "status_publicacao_prevista" NOT NULL DEFAULT 'PREVISTA',
    "adiada_por_id" INTEGER,
    "adiada_em" TIMESTAMPTZ(6),
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_publicacoes_previstas" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "execucoes_automacao" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "automacao_id" INTEGER NOT NULL,
    "usuario_id" INTEGER,
    "campanha_id" INTEGER,
    "chave_periodo" VARCHAR(40) NOT NULL,
    "status" "status_execucao_automacao" NOT NULL,
    "conteudo_id" INTEGER,
    "motivo" VARCHAR(300),
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_execucoes_automacao" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "acessos_registro" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "data" DATE NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "modulo" "codigo_modulo" NOT NULL,
    "unidade_id" INTEGER,
    "departamento_id" INTEGER,
    "quantidade" INTEGER NOT NULL DEFAULT 1,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_acessos_registro" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "indicadores_agregados" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "tipo" "tipo_indicador" NOT NULL,
    "data_referencia" DATE NOT NULL,
    "unidade_id" INTEGER,
    "departamento_id" INTEGER,
    "modulo" "codigo_modulo",
    "valor" DECIMAL(14,2) NOT NULL,
    "tamanho_grupo" INTEGER NOT NULL,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_indicadores_agregados" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "relatorios_agendados" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "nome" VARCHAR(150) NOT NULL,
    "criado_por_id" INTEGER NOT NULL,
    "tipo" "tipo_indicador" NOT NULL,
    "filtros" JSONB NOT NULL DEFAULT '{}',
    "formato" "formato_relatorio" NOT NULL,
    "frequencia" "frequencia_recorrencia" NOT NULL,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "proximo_envio_em" TIMESTAMPTZ(6) NOT NULL,
    "ultimo_envio_em" TIMESTAMPTZ(6),
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "excluido_em" TIMESTAMPTZ(6),

    CONSTRAINT "pk_relatorios_agendados" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "relatorio_destinatarios" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "relatorio_id" INTEGER NOT NULL,
    "usuario_id" INTEGER NOT NULL,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_relatorio_destinatarios" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "credenciais_api" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "nome" VARCHAR(150) NOT NULL,
    "client_id" VARCHAR(100) NOT NULL,
    "segredo_hash" VARCHAR(255) NOT NULL,
    "escopos" "escopo_api"[],
    "limite_por_minuto" INTEGER NOT NULL DEFAULT 100,
    "criada_por_id" INTEGER NOT NULL,
    "expira_em" TIMESTAMPTZ(6),
    "revogada_em" TIMESTAMPTZ(6),
    "revogada_por_id" INTEGER,
    "ultimo_uso_em" TIMESTAMPTZ(6),
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_credenciais_api" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "tokens_api" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "credencial_id" INTEGER NOT NULL,
    "token_hash" CHAR(64) NOT NULL,
    "escopos" "escopo_api"[],
    "expira_em" TIMESTAMPTZ(6) NOT NULL,
    "revogado_em" TIMESTAMPTZ(6),
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_tokens_api" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chamadas_api" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "credencial_id" INTEGER,
    "metodo" VARCHAR(10) NOT NULL,
    "rota" VARCHAR(300) NOT NULL,
    "status_http" INTEGER NOT NULL,
    "duracao_ms" INTEGER NOT NULL,
    "erro_codigo" VARCHAR(60),
    "ip_hash" CHAR(64),
    "id_requisicao" VARCHAR(64),
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_chamadas_api" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "webhooks" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "nome" VARCHAR(150) NOT NULL,
    "url" VARCHAR(500) NOT NULL,
    "eventos" "evento_webhook"[],
    "segredo_cifrado" BYTEA NOT NULL,
    "ativo" BOOLEAN NOT NULL DEFAULT true,
    "criado_por_id" INTEGER NOT NULL,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "excluido_em" TIMESTAMPTZ(6),

    CONSTRAINT "pk_webhooks" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "entregas_webhook" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "webhook_id" INTEGER NOT NULL,
    "evento" "evento_webhook" NOT NULL,
    "evento_uuid" UUID NOT NULL,
    "carga" JSONB NOT NULL,
    "status" "status_entrega_webhook" NOT NULL DEFAULT 'PENDENTE',
    "tentativas" INTEGER NOT NULL DEFAULT 0,
    "proxima_tentativa_em" TIMESTAMPTZ(6),
    "ultimo_status_http" INTEGER,
    "ultimo_erro" VARCHAR(500),
    "entregue_em" TIMESTAMPTZ(6),
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_entregas_webhook" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "chaves_idempotencia" (
    "id" SERIAL NOT NULL,
    "empresa_id" INTEGER NOT NULL,
    "credencial_id" INTEGER NOT NULL,
    "chave" VARCHAR(128) NOT NULL,
    "metodo" VARCHAR(10) NOT NULL,
    "rota" VARCHAR(300) NOT NULL,
    "corpo_hash" CHAR(64) NOT NULL,
    "status_http" INTEGER,
    "resposta" JSONB,
    "expira_em" TIMESTAMPTZ(6) NOT NULL,
    "criado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "atualizado_em" TIMESTAMPTZ(6) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "pk_chaves_idempotencia" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "idx_eventos_empresa_id_inicio_em" ON "eventos"("empresa_id", "inicio_em");

-- CreateIndex
CREATE UNIQUE INDEX "uq_eventos_empresa_id_id" ON "eventos"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_eventos_empresa_id_conteudo_id" ON "eventos"("empresa_id", "conteudo_id");

-- CreateIndex
CREATE INDEX "idx_evento_participantes_empresa_id_usuario_id" ON "evento_participantes"("empresa_id", "usuario_id");

-- CreateIndex
CREATE INDEX "idx_evento_participantes_evento_id_situacao_ordem_espera" ON "evento_participantes"("empresa_id", "evento_id", "situacao", "ordem_espera");

-- CreateIndex
CREATE UNIQUE INDEX "uq_evento_participantes_empresa_id_id" ON "evento_participantes"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_evento_participantes_empresa_id_evento_id_usuario_id" ON "evento_participantes"("empresa_id", "evento_id", "usuario_id");

-- CreateIndex
CREATE INDEX "idx_evento_fotos_empresa_id_evento_id" ON "evento_fotos"("empresa_id", "evento_id");

-- CreateIndex
CREATE INDEX "idx_evento_fotos_empresa_id_enviado_por_id" ON "evento_fotos"("empresa_id", "enviado_por_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_evento_fotos_empresa_id_id" ON "evento_fotos"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_evento_fotos_empresa_id_anexo_id" ON "evento_fotos"("empresa_id", "anexo_id");

-- CreateIndex
CREATE INDEX "idx_sorteios_empresa_id_status_sorteio_em" ON "sorteios"("empresa_id", "status", "sorteio_em");

-- CreateIndex
CREATE INDEX "idx_sorteios_empresa_id_evento_id" ON "sorteios"("empresa_id", "evento_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_sorteios_empresa_id_id" ON "sorteios"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_sorteios_empresa_id_conteudo_id" ON "sorteios"("empresa_id", "conteudo_id");

-- CreateIndex
CREATE INDEX "idx_sorteio_premios_empresa_id_sorteio_id" ON "sorteio_premios"("empresa_id", "sorteio_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_sorteio_premios_empresa_id_id" ON "sorteio_premios"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_sorteio_inscricoes_empresa_id_usuario_id" ON "sorteio_inscricoes"("empresa_id", "usuario_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_sorteio_inscricoes_empresa_id_id" ON "sorteio_inscricoes"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_sorteio_inscricoes_empresa_id_sorteio_id_usuario_id" ON "sorteio_inscricoes"("empresa_id", "sorteio_id", "usuario_id");

-- CreateIndex
CREATE INDEX "idx_sorteio_resultados_empresa_id_executado_por_id" ON "sorteio_resultados"("empresa_id", "executado_por_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_sorteio_resultados_empresa_id_id" ON "sorteio_resultados"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_sorteio_resultados_empresa_id_sorteio_id" ON "sorteio_resultados"("empresa_id", "sorteio_id");

-- CreateIndex
CREATE INDEX "idx_sorteio_ganhadores_empresa_id_usuario_id" ON "sorteio_ganhadores"("empresa_id", "usuario_id");

-- CreateIndex
CREATE INDEX "idx_sorteio_ganhadores_empresa_id_resultado_id" ON "sorteio_ganhadores"("empresa_id", "resultado_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_sorteio_ganhadores_empresa_id_id" ON "sorteio_ganhadores"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_sorteio_ganhadores_empresa_id_premio_id_unidade_premio" ON "sorteio_ganhadores"("empresa_id", "premio_id", "unidade_premio");

-- CreateIndex
CREATE UNIQUE INDEX "uq_sorteio_ganhadores_empresa_id_sorteio_id_usuario_id" ON "sorteio_ganhadores"("empresa_id", "sorteio_id", "usuario_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_categorias_galeria_empresa_id_id" ON "categorias_galeria"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_categorias_galeria_empresa_id_tipo_nome" ON "categorias_galeria"("empresa_id", "tipo", "nome");

-- CreateIndex
CREATE INDEX "idx_albuns_empresa_id_categoria_id" ON "albuns"("empresa_id", "categoria_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_albuns_empresa_id_id" ON "albuns"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_albuns_empresa_id_conteudo_id" ON "albuns"("empresa_id", "conteudo_id");

-- CreateIndex
CREATE INDEX "idx_album_fotos_empresa_id_album_id_ordem" ON "album_fotos"("empresa_id", "album_id", "ordem");

-- CreateIndex
CREATE UNIQUE INDEX "uq_album_fotos_empresa_id_id" ON "album_fotos"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_album_fotos_empresa_id_anexo_id" ON "album_fotos"("empresa_id", "anexo_id");

-- CreateIndex
CREATE INDEX "idx_videos_empresa_id_categoria_id" ON "videos"("empresa_id", "categoria_id");

-- CreateIndex
CREATE INDEX "idx_videos_empresa_id_anexo_id" ON "videos"("empresa_id", "anexo_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_videos_empresa_id_id" ON "videos"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_videos_empresa_id_conteudo_id" ON "videos"("empresa_id", "conteudo_id");

-- CreateIndex
CREATE INDEX "idx_pedidos_remocao_imagem_empresa_id_status_criado_em" ON "pedidos_remocao_imagem"("empresa_id", "status", "criado_em");

-- CreateIndex
CREATE INDEX "idx_pedidos_remocao_imagem_empresa_id_album_foto_id" ON "pedidos_remocao_imagem"("empresa_id", "album_foto_id");

-- CreateIndex
CREATE INDEX "idx_pedidos_remocao_imagem_empresa_id_evento_foto_id" ON "pedidos_remocao_imagem"("empresa_id", "evento_foto_id");

-- CreateIndex
CREATE INDEX "idx_pedidos_remocao_imagem_empresa_id_video_id" ON "pedidos_remocao_imagem"("empresa_id", "video_id");

-- CreateIndex
CREATE INDEX "idx_pedidos_remocao_imagem_empresa_id_solicitante_id" ON "pedidos_remocao_imagem"("empresa_id", "solicitante_id");

-- CreateIndex
CREATE INDEX "idx_pedidos_remocao_imagem_empresa_id_solicitacao_lgpd_id" ON "pedidos_remocao_imagem"("empresa_id", "solicitacao_lgpd_id");

-- CreateIndex
CREATE INDEX "idx_pedidos_remocao_imagem_empresa_id_analisado_por_id" ON "pedidos_remocao_imagem"("empresa_id", "analisado_por_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_pedidos_remocao_imagem_empresa_id_id" ON "pedidos_remocao_imagem"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_agenda_eventos_empresa_id_organizador_id_inicio_em" ON "agenda_eventos"("empresa_id", "organizador_id", "inicio_em");

-- CreateIndex
CREATE INDEX "idx_agenda_eventos_empresa_id_evento_id" ON "agenda_eventos"("empresa_id", "evento_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_agenda_eventos_empresa_id_id" ON "agenda_eventos"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_agenda_eventos_empresa_id_organizador_id_evento_id" ON "agenda_eventos"("empresa_id", "organizador_id", "evento_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_agenda_eventos_empresa_id_reserva_id_organizador_id" ON "agenda_eventos"("empresa_id", "reserva_id", "organizador_id");

-- CreateIndex
CREATE INDEX "idx_agenda_convidados_empresa_id_usuario_id_situacao" ON "agenda_convidados"("empresa_id", "usuario_id", "situacao");

-- CreateIndex
CREATE UNIQUE INDEX "uq_agenda_convidados_empresa_id_id" ON "agenda_convidados"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_agenda_convidados_empresa_id_agenda_evento_id_usuario_id" ON "agenda_convidados"("empresa_id", "agenda_evento_id", "usuario_id");

-- CreateIndex
CREATE INDEX "idx_agenda_anotacoes_empresa_id_autor_id" ON "agenda_anotacoes"("empresa_id", "autor_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_agenda_anotacoes_empresa_id_id" ON "agenda_anotacoes"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_feriados_empresa_id_data" ON "feriados"("empresa_id", "data");

-- CreateIndex
CREATE INDEX "idx_feriados_empresa_id_unidade_id" ON "feriados"("empresa_id", "unidade_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_feriados_empresa_id_id" ON "feriados"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_campanhas_ideias_empresa_id_termino_em" ON "campanhas_ideias"("empresa_id", "termino_em");

-- CreateIndex
CREATE INDEX "idx_campanhas_ideias_empresa_id_responsavel_id" ON "campanhas_ideias"("empresa_id", "responsavel_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_campanhas_ideias_empresa_id_id" ON "campanhas_ideias"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_campanhas_ideias_empresa_id_conteudo_id" ON "campanhas_ideias"("empresa_id", "conteudo_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_criterios_campanha_empresa_id_id" ON "criterios_campanha"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_criterios_campanha_empresa_id_campanha_id_nome" ON "criterios_campanha"("empresa_id", "campanha_id", "nome");

-- CreateIndex
CREATE INDEX "idx_ideias_empresa_id_campanha_id_situacao" ON "ideias"("empresa_id", "campanha_id", "situacao");

-- CreateIndex
CREATE INDEX "idx_ideias_empresa_id_autor_id" ON "ideias"("empresa_id", "autor_id");

-- CreateIndex
CREATE INDEX "idx_ideias_empresa_id_anexo_id" ON "ideias"("empresa_id", "anexo_id");

-- CreateIndex
CREATE INDEX "idx_ideias_empresa_id_tarefa_id" ON "ideias"("empresa_id", "tarefa_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_ideias_empresa_id_id" ON "ideias"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_ideias_empresa_id_codigo_acompanhamento_hash" ON "ideias"("empresa_id", "codigo_acompanhamento_hash");

-- CreateIndex
CREATE INDEX "idx_ideia_votos_empresa_id_usuario_id" ON "ideia_votos"("empresa_id", "usuario_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_ideia_votos_empresa_id_id" ON "ideia_votos"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_ideia_votos_empresa_id_ideia_id_usuario_id" ON "ideia_votos"("empresa_id", "ideia_id", "usuario_id");

-- CreateIndex
CREATE INDEX "idx_ideia_comentarios_empresa_id_ideia_id" ON "ideia_comentarios"("empresa_id", "ideia_id");

-- CreateIndex
CREATE INDEX "idx_ideia_comentarios_empresa_id_autor_id" ON "ideia_comentarios"("empresa_id", "autor_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_ideia_comentarios_empresa_id_id" ON "ideia_comentarios"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_ideia_avaliacoes_empresa_id_criterio_id" ON "ideia_avaliacoes"("empresa_id", "criterio_id");

-- CreateIndex
CREATE INDEX "idx_ideia_avaliacoes_empresa_id_avaliador_id" ON "ideia_avaliacoes"("empresa_id", "avaliador_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_ideia_avaliacoes_empresa_id_id" ON "ideia_avaliacoes"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_ideia_avaliacoes_ideia_id_criterio_id_avaliador_id" ON "ideia_avaliacoes"("empresa_id", "ideia_id", "criterio_id", "avaliador_id");

-- CreateIndex
CREATE INDEX "idx_ideia_retornos_empresa_id_ideia_id" ON "ideia_retornos"("empresa_id", "ideia_id");

-- CreateIndex
CREATE INDEX "idx_ideia_retornos_empresa_id_responsavel_id" ON "ideia_retornos"("empresa_id", "responsavel_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_ideia_retornos_empresa_id_id" ON "ideia_retornos"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_assuntos_conhecimento_empresa_id_id" ON "assuntos_conhecimento"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_assuntos_conhecimento_empresa_id_nome" ON "assuntos_conhecimento"("empresa_id", "nome");

-- CreateIndex
CREATE INDEX "idx_assunto_especialistas_empresa_id_usuario_id" ON "assunto_especialistas"("empresa_id", "usuario_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_assunto_especialistas_empresa_id_id" ON "assunto_especialistas"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_assunto_especialistas_empresa_id_assunto_id_usuario_id" ON "assunto_especialistas"("empresa_id", "assunto_id", "usuario_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_areas_conhecimento_empresa_id_id" ON "areas_conhecimento"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_areas_conhecimento_empresa_id_nome" ON "areas_conhecimento"("empresa_id", "nome");

-- CreateIndex
CREATE INDEX "idx_itens_conhecimento_empresa_id_tipo_status_aprovacao" ON "itens_conhecimento"("empresa_id", "tipo", "status_aprovacao");

-- CreateIndex
CREATE INDEX "idx_itens_conhecimento_empresa_id_vence_em" ON "itens_conhecimento"("empresa_id", "vence_em");

-- CreateIndex
CREATE INDEX "idx_itens_conhecimento_empresa_id_assunto_id" ON "itens_conhecimento"("empresa_id", "assunto_id");

-- CreateIndex
CREATE INDEX "idx_itens_conhecimento_empresa_id_area_id" ON "itens_conhecimento"("empresa_id", "area_id");

-- CreateIndex
CREATE INDEX "idx_itens_conhecimento_empresa_id_anexo_id" ON "itens_conhecimento"("empresa_id", "anexo_id");

-- CreateIndex
CREATE INDEX "idx_itens_conhecimento_empresa_id_aprovado_por_id" ON "itens_conhecimento"("empresa_id", "aprovado_por_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_itens_conhecimento_empresa_id_id" ON "itens_conhecimento"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_itens_conhecimento_empresa_id_conteudo_id" ON "itens_conhecimento"("empresa_id", "conteudo_id");

-- CreateIndex
CREATE INDEX "idx_versoes_item_conhecimento_empresa_id_anexo_id" ON "versoes_item_conhecimento"("empresa_id", "anexo_id");

-- CreateIndex
CREATE INDEX "idx_versoes_item_conhecimento_empresa_id_autor_id" ON "versoes_item_conhecimento"("empresa_id", "autor_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_versoes_item_conhecimento_empresa_id_id" ON "versoes_item_conhecimento"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_versoes_item_conhecimento_empresa_id_item_id_numero" ON "versoes_item_conhecimento"("empresa_id", "item_id", "numero");

-- CreateIndex
CREATE INDEX "idx_itens_conhecimento_compartilhados_empresa_id_usuario_id" ON "itens_conhecimento_compartilhados"("empresa_id", "usuario_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_itens_conhecimento_compartilhados_empresa_id_id" ON "itens_conhecimento_compartilhados"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_itens_conhecimento_compartilhados_item_id_usuario_id" ON "itens_conhecimento_compartilhados"("empresa_id", "item_id", "usuario_id");

-- CreateIndex
CREATE INDEX "idx_manual_topicos_empresa_id_item_id_ordem" ON "manual_topicos"("empresa_id", "item_id", "ordem");

-- CreateIndex
CREATE UNIQUE INDEX "uq_manual_topicos_empresa_id_id" ON "manual_topicos"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_manual_topico_arquivos_empresa_id_anexo_id" ON "manual_topico_arquivos"("empresa_id", "anexo_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_manual_topico_arquivos_empresa_id_id" ON "manual_topico_arquivos"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_manual_topico_arquivos_empresa_id_topico_id_anexo_id" ON "manual_topico_arquivos"("empresa_id", "topico_id", "anexo_id");

-- CreateIndex
CREATE INDEX "idx_respostas_conhecimento_empresa_id_item_id" ON "respostas_conhecimento"("empresa_id", "item_id");

-- CreateIndex
CREATE INDEX "idx_respostas_conhecimento_empresa_id_autor_id" ON "respostas_conhecimento"("empresa_id", "autor_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_respostas_conhecimento_empresa_id_id" ON "respostas_conhecimento"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_pontuacoes_conhecimento_empresa_id_usuario_id" ON "pontuacoes_conhecimento"("empresa_id", "usuario_id");

-- CreateIndex
CREATE INDEX "idx_pontuacoes_conhecimento_empresa_id_item_id" ON "pontuacoes_conhecimento"("empresa_id", "item_id");

-- CreateIndex
CREATE INDEX "idx_pontuacoes_conhecimento_empresa_id_resposta_id" ON "pontuacoes_conhecimento"("empresa_id", "resposta_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_pontuacoes_conhecimento_empresa_id_id" ON "pontuacoes_conhecimento"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_buscas_sem_solucao_empresa_id_criado_em" ON "buscas_sem_solucao"("empresa_id", "criado_em");

-- CreateIndex
CREATE INDEX "idx_buscas_sem_solucao_empresa_id_usuario_id" ON "buscas_sem_solucao"("empresa_id", "usuario_id");

-- CreateIndex
CREATE INDEX "idx_buscas_sem_solucao_empresa_id_item_id" ON "buscas_sem_solucao"("empresa_id", "item_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_buscas_sem_solucao_empresa_id_id" ON "buscas_sem_solucao"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_cursos_empresa_id_formato_inicio_em" ON "cursos"("empresa_id", "formato", "inicio_em");

-- CreateIndex
CREATE INDEX "idx_cursos_empresa_id_area_id" ON "cursos"("empresa_id", "area_id");

-- CreateIndex
CREATE INDEX "idx_cursos_empresa_id_instrutor_id" ON "cursos"("empresa_id", "instrutor_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_cursos_empresa_id_id" ON "cursos"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_cursos_empresa_id_conteudo_id" ON "cursos"("empresa_id", "conteudo_id");

-- CreateIndex
CREATE INDEX "idx_curso_convidados_empresa_id_usuario_id" ON "curso_convidados"("empresa_id", "usuario_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_curso_convidados_empresa_id_id" ON "curso_convidados"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_curso_convidados_empresa_id_curso_id_usuario_id" ON "curso_convidados"("empresa_id", "curso_id", "usuario_id");

-- CreateIndex
CREATE INDEX "idx_curso_modulos_empresa_id_curso_id_ordem" ON "curso_modulos"("empresa_id", "curso_id", "ordem");

-- CreateIndex
CREATE UNIQUE INDEX "uq_curso_modulos_empresa_id_id" ON "curso_modulos"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_curso_aulas_empresa_id_modulo_id_ordem" ON "curso_aulas"("empresa_id", "modulo_id", "ordem");

-- CreateIndex
CREATE INDEX "idx_curso_aulas_empresa_id_anexo_id" ON "curso_aulas"("empresa_id", "anexo_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_curso_aulas_empresa_id_id" ON "curso_aulas"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_avaliacoes_empresa_id_id" ON "avaliacoes"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_avaliacoes_empresa_id_curso_id" ON "avaliacoes"("empresa_id", "curso_id");

-- CreateIndex
CREATE INDEX "idx_questoes_empresa_id_avaliacao_id_ordem" ON "questoes"("empresa_id", "avaliacao_id", "ordem");

-- CreateIndex
CREATE UNIQUE INDEX "uq_questoes_empresa_id_id" ON "questoes"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_questao_opcoes_empresa_id_questao_id" ON "questao_opcoes"("empresa_id", "questao_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_questao_opcoes_empresa_id_id" ON "questao_opcoes"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_trilhas_empresa_id_area_id" ON "trilhas"("empresa_id", "area_id");

-- CreateIndex
CREATE INDEX "idx_trilhas_empresa_id_criado_por_id" ON "trilhas"("empresa_id", "criado_por_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_trilhas_empresa_id_id" ON "trilhas"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_trilha_cursos_empresa_id_curso_id" ON "trilha_cursos"("empresa_id", "curso_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_trilha_cursos_empresa_id_id" ON "trilha_cursos"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_trilha_cursos_empresa_id_trilha_id_curso_id" ON "trilha_cursos"("empresa_id", "trilha_id", "curso_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_trilha_cursos_empresa_id_trilha_id_ordem" ON "trilha_cursos"("empresa_id", "trilha_id", "ordem");

-- CreateIndex
CREATE INDEX "idx_matriculas_empresa_id_usuario_id_situacao" ON "matriculas"("empresa_id", "usuario_id", "situacao");

-- CreateIndex
CREATE INDEX "idx_matriculas_empresa_id_prazo_em" ON "matriculas"("empresa_id", "prazo_em");

-- CreateIndex
CREATE UNIQUE INDEX "uq_matriculas_empresa_id_id" ON "matriculas"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_matriculas_empresa_id_curso_id_usuario_id" ON "matriculas"("empresa_id", "curso_id", "usuario_id");

-- CreateIndex
CREATE INDEX "idx_progresso_aulas_empresa_id_aula_id" ON "progresso_aulas"("empresa_id", "aula_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_progresso_aulas_empresa_id_id" ON "progresso_aulas"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_progresso_aulas_empresa_id_matricula_id_aula_id" ON "progresso_aulas"("empresa_id", "matricula_id", "aula_id");

-- CreateIndex
CREATE INDEX "idx_tentativas_avaliacao_empresa_id_avaliacao_id" ON "tentativas_avaliacao"("empresa_id", "avaliacao_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_tentativas_avaliacao_empresa_id_id" ON "tentativas_avaliacao"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_tentativas_avaliacao_matricula_id_avaliacao_id_numero" ON "tentativas_avaliacao"("empresa_id", "matricula_id", "avaliacao_id", "numero");

-- CreateIndex
CREATE INDEX "idx_certificados_empresa_id_usuario_id" ON "certificados"("empresa_id", "usuario_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_certificados_empresa_id_id" ON "certificados"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_certificados_codigo_verificacao" ON "certificados"("codigo_verificacao");

-- CreateIndex
CREATE UNIQUE INDEX "uq_certificados_empresa_id_matricula_id" ON "certificados"("empresa_id", "matricula_id");

-- CreateIndex
CREATE INDEX "idx_cursos_obrigatorios_empresa_id_cargo_id" ON "cursos_obrigatorios"("empresa_id", "cargo_id");

-- CreateIndex
CREATE INDEX "idx_cursos_obrigatorios_empresa_id_departamento_id" ON "cursos_obrigatorios"("empresa_id", "departamento_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_cursos_obrigatorios_empresa_id_id" ON "cursos_obrigatorios"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_cursos_obrigatorios_empresa_id_curso_id_cargo_id" ON "cursos_obrigatorios"("empresa_id", "curso_id", "cargo_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_cursos_obrigatorios_empresa_id_curso_id_departamento_id" ON "cursos_obrigatorios"("empresa_id", "curso_id", "departamento_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_areas_fluxo_empresa_id_id" ON "areas_fluxo"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_areas_fluxo_empresa_id_nome" ON "areas_fluxo"("empresa_id", "nome");

-- CreateIndex
CREATE INDEX "idx_fluxos_empresa_id_gestor_id" ON "fluxos"("empresa_id", "gestor_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_fluxos_empresa_id_id" ON "fluxos"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_fluxos_empresa_id_area_id_nome" ON "fluxos"("empresa_id", "area_id", "nome");

-- CreateIndex
CREATE INDEX "idx_versoes_fluxo_empresa_id_criado_por_id" ON "versoes_fluxo"("empresa_id", "criado_por_id");

-- CreateIndex
CREATE INDEX "idx_versoes_fluxo_empresa_id_publicada_por_id" ON "versoes_fluxo"("empresa_id", "publicada_por_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_versoes_fluxo_empresa_id_id" ON "versoes_fluxo"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_versoes_fluxo_empresa_id_fluxo_id_numero" ON "versoes_fluxo"("empresa_id", "fluxo_id", "numero");

-- CreateIndex
CREATE INDEX "idx_etapas_fluxo_empresa_id_responsavel_usuario_id" ON "etapas_fluxo"("empresa_id", "responsavel_usuario_id");

-- CreateIndex
CREATE INDEX "idx_etapas_fluxo_empresa_id_responsavel_segmento_id" ON "etapas_fluxo"("empresa_id", "responsavel_segmento_id");

-- CreateIndex
CREATE INDEX "idx_etapas_fluxo_empresa_id_responsavel_cargo_id" ON "etapas_fluxo"("empresa_id", "responsavel_cargo_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_etapas_fluxo_empresa_id_id" ON "etapas_fluxo"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_etapas_fluxo_empresa_id_versao_id_chave" ON "etapas_fluxo"("empresa_id", "versao_id", "chave");

-- CreateIndex
CREATE UNIQUE INDEX "uq_etapas_fluxo_empresa_id_versao_id_ordem" ON "etapas_fluxo"("empresa_id", "versao_id", "ordem");

-- CreateIndex
CREATE INDEX "idx_campos_formulario_empresa_id_versao_id_ordem" ON "campos_formulario"("empresa_id", "versao_id", "ordem");

-- CreateIndex
CREATE UNIQUE INDEX "uq_campos_formulario_empresa_id_id" ON "campos_formulario"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_campos_formulario_empresa_id_versao_id_chave" ON "campos_formulario"("empresa_id", "versao_id", "chave");

-- CreateIndex
CREATE INDEX "idx_requisicoes_empresa_id_solicitante_id_status" ON "requisicoes"("empresa_id", "solicitante_id", "status");

-- CreateIndex
CREATE INDEX "idx_requisicoes_empresa_id_responsavel_atual_id_status" ON "requisicoes"("empresa_id", "responsavel_atual_id", "status");

-- CreateIndex
CREATE INDEX "idx_requisicoes_empresa_id_fluxo_id_status" ON "requisicoes"("empresa_id", "fluxo_id", "status");

-- CreateIndex
CREATE INDEX "idx_requisicoes_empresa_id_status_prazo_em" ON "requisicoes"("empresa_id", "status", "prazo_em");

-- CreateIndex
CREATE INDEX "idx_requisicoes_empresa_id_versao_fluxo_id" ON "requisicoes"("empresa_id", "versao_fluxo_id");

-- CreateIndex
CREATE INDEX "idx_requisicoes_empresa_id_etapa_atual_id" ON "requisicoes"("empresa_id", "etapa_atual_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_requisicoes_empresa_id_id" ON "requisicoes"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_requisicoes_empresa_id_numero" ON "requisicoes"("empresa_id", "numero");

-- CreateIndex
CREATE INDEX "idx_requisicao_respostas_empresa_id_campo_id" ON "requisicao_respostas"("empresa_id", "campo_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_requisicao_respostas_empresa_id_id" ON "requisicao_respostas"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_requisicao_respostas_empresa_id_requisicao_id_campo_id" ON "requisicao_respostas"("empresa_id", "requisicao_id", "campo_id");

-- CreateIndex
CREATE INDEX "idx_tramites_empresa_id_requisicao_id_criado_em" ON "tramites"("empresa_id", "requisicao_id", "criado_em");

-- CreateIndex
CREATE INDEX "idx_tramites_empresa_id_etapa_id" ON "tramites"("empresa_id", "etapa_id");

-- CreateIndex
CREATE INDEX "idx_tramites_empresa_id_ator_id" ON "tramites"("empresa_id", "ator_id");

-- CreateIndex
CREATE INDEX "idx_tramites_empresa_id_delegado_de_id" ON "tramites"("empresa_id", "delegado_de_id");

-- CreateIndex
CREATE INDEX "idx_tramites_empresa_id_encaminhado_para_id" ON "tramites"("empresa_id", "encaminhado_para_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_tramites_empresa_id_id" ON "tramites"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_delegacoes_aprovacao_delegado_id_inicio_em_fim_em" ON "delegacoes_aprovacao"("empresa_id", "delegado_id", "inicio_em", "fim_em");

-- CreateIndex
CREATE INDEX "idx_delegacoes_aprovacao_empresa_id_delegante_id" ON "delegacoes_aprovacao"("empresa_id", "delegante_id");

-- CreateIndex
CREATE INDEX "idx_delegacoes_aprovacao_empresa_id_fluxo_id" ON "delegacoes_aprovacao"("empresa_id", "fluxo_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_delegacoes_aprovacao_empresa_id_id" ON "delegacoes_aprovacao"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_etiquetas_requisicao_empresa_id_id" ON "etiquetas_requisicao"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_etiquetas_requisicao_empresa_id_usuario_id_nome" ON "etiquetas_requisicao"("empresa_id", "usuario_id", "nome");

-- CreateIndex
CREATE INDEX "idx_requisicao_etiquetas_empresa_id_etiqueta_id" ON "requisicao_etiquetas"("empresa_id", "etiqueta_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_requisicao_etiquetas_empresa_id_id" ON "requisicao_etiquetas"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_requisicao_etiquetas_empresa_id_requisicao_id_etiqueta_id" ON "requisicao_etiquetas"("empresa_id", "requisicao_id", "etiqueta_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_tipos_recurso_empresa_id_id" ON "tipos_recurso"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_tipos_recurso_empresa_id_nome" ON "tipos_recurso"("empresa_id", "nome");

-- CreateIndex
CREATE INDEX "idx_recursos_empresa_id_tipo_id" ON "recursos"("empresa_id", "tipo_id");

-- CreateIndex
CREATE INDEX "idx_recursos_empresa_id_unidade_id" ON "recursos"("empresa_id", "unidade_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_recursos_empresa_id_id" ON "recursos"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_recursos_empresa_id_nome" ON "recursos"("empresa_id", "nome");

-- CreateIndex
CREATE INDEX "idx_recurso_responsaveis_empresa_id_usuario_id" ON "recurso_responsaveis"("empresa_id", "usuario_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_recurso_responsaveis_empresa_id_id" ON "recurso_responsaveis"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_recurso_responsaveis_empresa_id_recurso_id_usuario_id" ON "recurso_responsaveis"("empresa_id", "recurso_id", "usuario_id");

-- CreateIndex
CREATE INDEX "idx_reservas_empresa_id_recurso_id_status" ON "reservas"("empresa_id", "recurso_id", "status");

-- CreateIndex
CREATE INDEX "idx_reservas_empresa_id_solicitante_id_status" ON "reservas"("empresa_id", "solicitante_id", "status");

-- CreateIndex
CREATE INDEX "idx_reservas_empresa_id_status_expira_em" ON "reservas"("empresa_id", "status", "expira_em");

-- CreateIndex
CREATE INDEX "idx_reservas_empresa_id_serie_id" ON "reservas"("empresa_id", "serie_id");

-- CreateIndex
CREATE INDEX "idx_reservas_empresa_id_anexo_id" ON "reservas"("empresa_id", "anexo_id");

-- CreateIndex
CREATE INDEX "idx_reservas_empresa_id_decidido_por_id" ON "reservas"("empresa_id", "decidido_por_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_reservas_empresa_id_id" ON "reservas"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_reserva_slots_empresa_id_recurso_id_inicio_em" ON "reserva_slots"("empresa_id", "recurso_id", "inicio_em");

-- CreateIndex
CREATE INDEX "idx_reserva_slots_empresa_id_reserva_id" ON "reserva_slots"("empresa_id", "reserva_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_reserva_slots_empresa_id_id" ON "reserva_slots"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_retiradas_devolucoes_empresa_id_retirado_por_id" ON "retiradas_devolucoes"("empresa_id", "retirado_por_id");

-- CreateIndex
CREATE INDEX "idx_retiradas_devolucoes_empresa_id_recebido_por_id" ON "retiradas_devolucoes"("empresa_id", "recebido_por_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_retiradas_devolucoes_empresa_id_id" ON "retiradas_devolucoes"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_retiradas_devolucoes_empresa_id_reserva_id" ON "retiradas_devolucoes"("empresa_id", "reserva_id");

-- CreateIndex
CREATE INDEX "idx_areas_tarefa_empresa_id_responsavel_id" ON "areas_tarefa"("empresa_id", "responsavel_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_areas_tarefa_empresa_id_id" ON "areas_tarefa"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_areas_tarefa_empresa_id_nome" ON "areas_tarefa"("empresa_id", "nome");

-- CreateIndex
CREATE INDEX "idx_area_tarefa_participantes_empresa_id_usuario_id" ON "area_tarefa_participantes"("empresa_id", "usuario_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_area_tarefa_participantes_empresa_id_id" ON "area_tarefa_participantes"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_area_tarefa_participantes_empresa_id_area_id_usuario_id" ON "area_tarefa_participantes"("empresa_id", "area_id", "usuario_id");

-- CreateIndex
CREATE INDEX "idx_tarefas_empresa_id_responsavel_id_situacao_entrega_em" ON "tarefas"("empresa_id", "responsavel_id", "situacao", "entrega_em");

-- CreateIndex
CREATE INDEX "idx_tarefas_empresa_id_area_id_situacao_ordem" ON "tarefas"("empresa_id", "area_id", "situacao", "ordem");

-- CreateIndex
CREATE INDEX "idx_tarefas_empresa_id_criador_id" ON "tarefas"("empresa_id", "criador_id");

-- CreateIndex
CREATE INDEX "idx_tarefas_empresa_id_tarefa_origem_id" ON "tarefas"("empresa_id", "tarefa_origem_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_tarefas_empresa_id_id" ON "tarefas"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_subtarefas_empresa_id_tarefa_id" ON "subtarefas"("empresa_id", "tarefa_id");

-- CreateIndex
CREATE INDEX "idx_subtarefas_empresa_id_responsavel_id" ON "subtarefas"("empresa_id", "responsavel_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_subtarefas_empresa_id_id" ON "subtarefas"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_checklists_empresa_id_tarefa_id" ON "checklists"("empresa_id", "tarefa_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_checklists_empresa_id_id" ON "checklists"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_checklist_itens_empresa_id_checklist_id" ON "checklist_itens"("empresa_id", "checklist_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_checklist_itens_empresa_id_id" ON "checklist_itens"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_tarefa_comentarios_empresa_id_tarefa_id" ON "tarefa_comentarios"("empresa_id", "tarefa_id");

-- CreateIndex
CREATE INDEX "idx_tarefa_comentarios_empresa_id_autor_id" ON "tarefa_comentarios"("empresa_id", "autor_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_tarefa_comentarios_empresa_id_id" ON "tarefa_comentarios"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_registros_horas_empresa_id_tarefa_id" ON "registros_horas"("empresa_id", "tarefa_id");

-- CreateIndex
CREATE INDEX "idx_registros_horas_empresa_id_usuario_id" ON "registros_horas"("empresa_id", "usuario_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_registros_horas_empresa_id_id" ON "registros_horas"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_atividades_area_empresa_id_area_id_criado_em" ON "atividades_area"("empresa_id", "area_id", "criado_em");

-- CreateIndex
CREATE INDEX "idx_atividades_area_empresa_id_tarefa_id" ON "atividades_area"("empresa_id", "tarefa_id");

-- CreateIndex
CREATE INDEX "idx_atividades_area_empresa_id_ator_id" ON "atividades_area"("empresa_id", "ator_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_atividades_area_empresa_id_id" ON "atividades_area"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_pastas_empresa_id_pasta_pai_id" ON "pastas"("empresa_id", "pasta_pai_id");

-- CreateIndex
CREATE INDEX "idx_pastas_empresa_id_criado_por_id" ON "pastas"("empresa_id", "criado_por_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_pastas_empresa_id_id" ON "pastas"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_permissoes_pasta_empresa_id_pasta_id" ON "permissoes_pasta"("empresa_id", "pasta_id");

-- CreateIndex
CREATE INDEX "idx_permissoes_pasta_empresa_id_usuario_id" ON "permissoes_pasta"("empresa_id", "usuario_id");

-- CreateIndex
CREATE INDEX "idx_permissoes_pasta_empresa_id_departamento_id" ON "permissoes_pasta"("empresa_id", "departamento_id");

-- CreateIndex
CREATE INDEX "idx_permissoes_pasta_empresa_id_cargo_id" ON "permissoes_pasta"("empresa_id", "cargo_id");

-- CreateIndex
CREATE INDEX "idx_permissoes_pasta_empresa_id_segmento_id" ON "permissoes_pasta"("empresa_id", "segmento_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_permissoes_pasta_empresa_id_id" ON "permissoes_pasta"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_arquivos_empresa_id_pasta_id" ON "arquivos"("empresa_id", "pasta_id");

-- CreateIndex
CREATE INDEX "idx_arquivos_empresa_id_criado_por_id" ON "arquivos"("empresa_id", "criado_por_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_arquivos_empresa_id_id" ON "arquivos"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_permissoes_arquivo_empresa_id_arquivo_id" ON "permissoes_arquivo"("empresa_id", "arquivo_id");

-- CreateIndex
CREATE INDEX "idx_permissoes_arquivo_empresa_id_usuario_id" ON "permissoes_arquivo"("empresa_id", "usuario_id");

-- CreateIndex
CREATE INDEX "idx_permissoes_arquivo_empresa_id_departamento_id" ON "permissoes_arquivo"("empresa_id", "departamento_id");

-- CreateIndex
CREATE INDEX "idx_permissoes_arquivo_empresa_id_cargo_id" ON "permissoes_arquivo"("empresa_id", "cargo_id");

-- CreateIndex
CREATE INDEX "idx_permissoes_arquivo_empresa_id_segmento_id" ON "permissoes_arquivo"("empresa_id", "segmento_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_permissoes_arquivo_empresa_id_id" ON "permissoes_arquivo"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_versoes_arquivo_empresa_id_anexo_id" ON "versoes_arquivo"("empresa_id", "anexo_id");

-- CreateIndex
CREATE INDEX "idx_versoes_arquivo_empresa_id_enviado_por_id" ON "versoes_arquivo"("empresa_id", "enviado_por_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_versoes_arquivo_empresa_id_id" ON "versoes_arquivo"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_versoes_arquivo_empresa_id_arquivo_id_numero" ON "versoes_arquivo"("empresa_id", "arquivo_id", "numero");

-- CreateIndex
CREATE INDEX "idx_downloads_arquivo_empresa_id_arquivo_id_criado_em" ON "downloads_arquivo"("empresa_id", "arquivo_id", "criado_em");

-- CreateIndex
CREATE INDEX "idx_downloads_arquivo_empresa_id_versao_id" ON "downloads_arquivo"("empresa_id", "versao_id");

-- CreateIndex
CREATE INDEX "idx_downloads_arquivo_empresa_id_usuario_id" ON "downloads_arquivo"("empresa_id", "usuario_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_downloads_arquivo_empresa_id_id" ON "downloads_arquivo"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_lixeira_empresa_id_expurgar_em" ON "lixeira"("empresa_id", "expurgar_em");

-- CreateIndex
CREATE INDEX "idx_lixeira_empresa_id_pasta_id" ON "lixeira"("empresa_id", "pasta_id");

-- CreateIndex
CREATE INDEX "idx_lixeira_empresa_id_arquivo_id" ON "lixeira"("empresa_id", "arquivo_id");

-- CreateIndex
CREATE INDEX "idx_lixeira_empresa_id_excluido_por_id" ON "lixeira"("empresa_id", "excluido_por_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_lixeira_empresa_id_id" ON "lixeira"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_links_download_empresa_id_arquivo_id" ON "links_download"("empresa_id", "arquivo_id");

-- CreateIndex
CREATE INDEX "idx_links_download_empresa_id_versao_id" ON "links_download"("empresa_id", "versao_id");

-- CreateIndex
CREATE INDEX "idx_links_download_empresa_id_usuario_id" ON "links_download"("empresa_id", "usuario_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_links_download_empresa_id_id" ON "links_download"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_links_download_empresa_id_token_hash" ON "links_download"("empresa_id", "token_hash");

-- CreateIndex
CREATE INDEX "idx_documentos_empresa_id_status_publicado_em" ON "documentos"("empresa_id", "status", "publicado_em");

-- CreateIndex
CREATE INDEX "idx_documentos_empresa_id_categoria_id" ON "documentos"("empresa_id", "categoria_id");

-- CreateIndex
CREATE INDEX "idx_documentos_empresa_id_responsavel_id" ON "documentos"("empresa_id", "responsavel_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_documentos_empresa_id_id" ON "documentos"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_versoes_documento_empresa_id_anexo_id" ON "versoes_documento"("empresa_id", "anexo_id");

-- CreateIndex
CREATE INDEX "idx_versoes_documento_empresa_id_criado_por_id" ON "versoes_documento"("empresa_id", "criado_por_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_versoes_documento_empresa_id_id" ON "versoes_documento"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_versoes_documento_empresa_id_documento_id_numero" ON "versoes_documento"("empresa_id", "documento_id", "numero");

-- CreateIndex
CREATE INDEX "idx_documento_signatarios_empresa_id_departamento_id" ON "documento_signatarios"("empresa_id", "departamento_id");

-- CreateIndex
CREATE INDEX "idx_documento_signatarios_empresa_id_cargo_id" ON "documento_signatarios"("empresa_id", "cargo_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_documento_signatarios_empresa_id_id" ON "documento_signatarios"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_documento_signatarios_documento_id_departamento_id" ON "documento_signatarios"("empresa_id", "documento_id", "departamento_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_documento_signatarios_empresa_id_documento_id_cargo_id" ON "documento_signatarios"("empresa_id", "documento_id", "cargo_id");

-- CreateIndex
CREATE INDEX "idx_documento_aberturas_empresa_id_usuario_id" ON "documento_aberturas"("empresa_id", "usuario_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_documento_aberturas_empresa_id_id" ON "documento_aberturas"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_documento_aberturas_empresa_id_versao_id_usuario_id" ON "documento_aberturas"("empresa_id", "versao_id", "usuario_id");

-- CreateIndex
CREATE INDEX "idx_assinaturas_empresa_id_documento_id_desatualizada" ON "assinaturas"("empresa_id", "documento_id", "desatualizada");

-- CreateIndex
CREATE INDEX "idx_assinaturas_empresa_id_usuario_id_desatualizada" ON "assinaturas"("empresa_id", "usuario_id", "desatualizada");

-- CreateIndex
CREATE UNIQUE INDEX "uq_assinaturas_empresa_id_id" ON "assinaturas"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_assinaturas_empresa_id_versao_id_usuario_id" ON "assinaturas"("empresa_id", "versao_id", "usuario_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_assinaturas_codigo_verificacao" ON "assinaturas"("codigo_verificacao");

-- CreateIndex
CREATE UNIQUE INDEX "uq_automacoes_publicacao_empresa_id_id" ON "automacoes_publicacao"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_automacoes_publicacao_empresa_id_nome" ON "automacoes_publicacao"("empresa_id", "nome");

-- CreateIndex
CREATE INDEX "idx_calendario_campanhas_empresa_id_automacao_id" ON "calendario_campanhas"("empresa_id", "automacao_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_calendario_campanhas_empresa_id_id" ON "calendario_campanhas"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_calendario_campanhas_empresa_id_nome" ON "calendario_campanhas"("empresa_id", "nome");

-- CreateIndex
CREATE INDEX "idx_publicacoes_previstas_empresa_id_status_prevista_para" ON "publicacoes_previstas"("empresa_id", "status", "prevista_para");

-- CreateIndex
CREATE INDEX "idx_publicacoes_previstas_empresa_id_automacao_id" ON "publicacoes_previstas"("empresa_id", "automacao_id");

-- CreateIndex
CREATE INDEX "idx_publicacoes_previstas_empresa_id_usuario_id" ON "publicacoes_previstas"("empresa_id", "usuario_id");

-- CreateIndex
CREATE INDEX "idx_publicacoes_previstas_empresa_id_campanha_id" ON "publicacoes_previstas"("empresa_id", "campanha_id");

-- CreateIndex
CREATE INDEX "idx_publicacoes_previstas_empresa_id_adiada_por_id" ON "publicacoes_previstas"("empresa_id", "adiada_por_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_publicacoes_previstas_empresa_id_id" ON "publicacoes_previstas"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_execucoes_automacao_empresa_id_usuario_id" ON "execucoes_automacao"("empresa_id", "usuario_id");

-- CreateIndex
CREATE INDEX "idx_execucoes_automacao_empresa_id_campanha_id" ON "execucoes_automacao"("empresa_id", "campanha_id");

-- CreateIndex
CREATE INDEX "idx_execucoes_automacao_empresa_id_conteudo_id" ON "execucoes_automacao"("empresa_id", "conteudo_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_execucoes_automacao_empresa_id_id" ON "execucoes_automacao"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_execucoes_automacao_automacao_id_usuario_id_chave_periodo" ON "execucoes_automacao"("empresa_id", "automacao_id", "usuario_id", "chave_periodo");

-- CreateIndex
CREATE INDEX "idx_acessos_registro_empresa_id_usuario_id" ON "acessos_registro"("empresa_id", "usuario_id");

-- CreateIndex
CREATE INDEX "idx_acessos_registro_empresa_id_unidade_id" ON "acessos_registro"("empresa_id", "unidade_id");

-- CreateIndex
CREATE INDEX "idx_acessos_registro_empresa_id_departamento_id" ON "acessos_registro"("empresa_id", "departamento_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_acessos_registro_empresa_id_id" ON "acessos_registro"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_acessos_registro_empresa_id_data_usuario_id_modulo" ON "acessos_registro"("empresa_id", "data", "usuario_id", "modulo");

-- CreateIndex
CREATE INDEX "idx_indicadores_agregados_empresa_id_tipo_data_referencia" ON "indicadores_agregados"("empresa_id", "tipo", "data_referencia");

-- CreateIndex
CREATE INDEX "idx_indicadores_agregados_empresa_id_unidade_id" ON "indicadores_agregados"("empresa_id", "unidade_id");

-- CreateIndex
CREATE INDEX "idx_indicadores_agregados_empresa_id_departamento_id" ON "indicadores_agregados"("empresa_id", "departamento_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_indicadores_agregados_empresa_id_id" ON "indicadores_agregados"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_relatorios_agendados_empresa_id_criado_por_id" ON "relatorios_agendados"("empresa_id", "criado_por_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_relatorios_agendados_empresa_id_id" ON "relatorios_agendados"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_relatorio_destinatarios_empresa_id_usuario_id" ON "relatorio_destinatarios"("empresa_id", "usuario_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_relatorio_destinatarios_empresa_id_id" ON "relatorio_destinatarios"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_relatorio_destinatarios_empresa_id_relatorio_id_usuario_id" ON "relatorio_destinatarios"("empresa_id", "relatorio_id", "usuario_id");

-- CreateIndex
CREATE INDEX "idx_credenciais_api_empresa_id_criada_por_id" ON "credenciais_api"("empresa_id", "criada_por_id");

-- CreateIndex
CREATE INDEX "idx_credenciais_api_empresa_id_revogada_por_id" ON "credenciais_api"("empresa_id", "revogada_por_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_credenciais_api_empresa_id_id" ON "credenciais_api"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_credenciais_api_client_id" ON "credenciais_api"("client_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_credenciais_api_empresa_id_nome" ON "credenciais_api"("empresa_id", "nome");

-- CreateIndex
CREATE INDEX "idx_tokens_api_empresa_id_expira_em" ON "tokens_api"("empresa_id", "expira_em");

-- CreateIndex
CREATE INDEX "idx_tokens_api_empresa_id_credencial_id" ON "tokens_api"("empresa_id", "credencial_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_tokens_api_empresa_id_id" ON "tokens_api"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_tokens_api_empresa_id_token_hash" ON "tokens_api"("empresa_id", "token_hash");

-- CreateIndex
CREATE INDEX "idx_chamadas_api_empresa_id_criado_em" ON "chamadas_api"("empresa_id", "criado_em");

-- CreateIndex
CREATE INDEX "idx_chamadas_api_empresa_id_credencial_id_criado_em" ON "chamadas_api"("empresa_id", "credencial_id", "criado_em");

-- CreateIndex
CREATE UNIQUE INDEX "uq_chamadas_api_empresa_id_id" ON "chamadas_api"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_webhooks_empresa_id_criado_por_id" ON "webhooks"("empresa_id", "criado_por_id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_webhooks_empresa_id_id" ON "webhooks"("empresa_id", "id");

-- CreateIndex
CREATE INDEX "idx_entregas_webhook_empresa_id_status_proxima_tentativa_em" ON "entregas_webhook"("empresa_id", "status", "proxima_tentativa_em");

-- CreateIndex
CREATE UNIQUE INDEX "uq_entregas_webhook_empresa_id_id" ON "entregas_webhook"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_entregas_webhook_empresa_id_webhook_id_evento_uuid" ON "entregas_webhook"("empresa_id", "webhook_id", "evento_uuid");

-- CreateIndex
CREATE INDEX "idx_chaves_idempotencia_empresa_id_expira_em" ON "chaves_idempotencia"("empresa_id", "expira_em");

-- CreateIndex
CREATE UNIQUE INDEX "uq_chaves_idempotencia_empresa_id_id" ON "chaves_idempotencia"("empresa_id", "id");

-- CreateIndex
CREATE UNIQUE INDEX "uq_chaves_idempotencia_empresa_id_credencial_id_chave" ON "chaves_idempotencia"("empresa_id", "credencial_id", "chave");

-- AddForeignKey
ALTER TABLE "eventos" ADD CONSTRAINT "fk_eventos_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "eventos" ADD CONSTRAINT "fk_eventos_conteudos" FOREIGN KEY ("empresa_id", "conteudo_id") REFERENCES "conteudos"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "evento_participantes" ADD CONSTRAINT "fk_evento_participantes_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "evento_participantes" ADD CONSTRAINT "fk_evento_participantes_eventos" FOREIGN KEY ("empresa_id", "evento_id") REFERENCES "eventos"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "evento_participantes" ADD CONSTRAINT "fk_evento_participantes_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "evento_fotos" ADD CONSTRAINT "fk_evento_fotos_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "evento_fotos" ADD CONSTRAINT "fk_evento_fotos_eventos" FOREIGN KEY ("empresa_id", "evento_id") REFERENCES "eventos"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "evento_fotos" ADD CONSTRAINT "fk_evento_fotos_anexos" FOREIGN KEY ("empresa_id", "anexo_id") REFERENCES "anexos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "evento_fotos" ADD CONSTRAINT "fk_evento_fotos_usuarios" FOREIGN KEY ("empresa_id", "enviado_por_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "sorteios" ADD CONSTRAINT "fk_sorteios_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "sorteios" ADD CONSTRAINT "fk_sorteios_conteudos" FOREIGN KEY ("empresa_id", "conteudo_id") REFERENCES "conteudos"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "sorteios" ADD CONSTRAINT "fk_sorteios_eventos" FOREIGN KEY ("empresa_id", "evento_id") REFERENCES "eventos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "sorteio_premios" ADD CONSTRAINT "fk_sorteio_premios_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "sorteio_premios" ADD CONSTRAINT "fk_sorteio_premios_sorteios" FOREIGN KEY ("empresa_id", "sorteio_id") REFERENCES "sorteios"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "sorteio_inscricoes" ADD CONSTRAINT "fk_sorteio_inscricoes_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "sorteio_inscricoes" ADD CONSTRAINT "fk_sorteio_inscricoes_sorteios" FOREIGN KEY ("empresa_id", "sorteio_id") REFERENCES "sorteios"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "sorteio_inscricoes" ADD CONSTRAINT "fk_sorteio_inscricoes_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "sorteio_resultados" ADD CONSTRAINT "fk_sorteio_resultados_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "sorteio_resultados" ADD CONSTRAINT "fk_sorteio_resultados_sorteios" FOREIGN KEY ("empresa_id", "sorteio_id") REFERENCES "sorteios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "sorteio_resultados" ADD CONSTRAINT "fk_sorteio_resultados_usuarios" FOREIGN KEY ("empresa_id", "executado_por_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "sorteio_ganhadores" ADD CONSTRAINT "fk_sorteio_ganhadores_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "sorteio_ganhadores" ADD CONSTRAINT "fk_sorteio_ganhadores_sorteios" FOREIGN KEY ("empresa_id", "sorteio_id") REFERENCES "sorteios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "sorteio_ganhadores" ADD CONSTRAINT "fk_sorteio_ganhadores_sorteio_resultados" FOREIGN KEY ("empresa_id", "resultado_id") REFERENCES "sorteio_resultados"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "sorteio_ganhadores" ADD CONSTRAINT "fk_sorteio_ganhadores_sorteio_premios" FOREIGN KEY ("empresa_id", "premio_id") REFERENCES "sorteio_premios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "sorteio_ganhadores" ADD CONSTRAINT "fk_sorteio_ganhadores_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "categorias_galeria" ADD CONSTRAINT "fk_categorias_galeria_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "albuns" ADD CONSTRAINT "fk_albuns_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "albuns" ADD CONSTRAINT "fk_albuns_conteudos" FOREIGN KEY ("empresa_id", "conteudo_id") REFERENCES "conteudos"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "albuns" ADD CONSTRAINT "fk_albuns_categorias_galeria" FOREIGN KEY ("empresa_id", "categoria_id") REFERENCES "categorias_galeria"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "album_fotos" ADD CONSTRAINT "fk_album_fotos_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "album_fotos" ADD CONSTRAINT "fk_album_fotos_albuns" FOREIGN KEY ("empresa_id", "album_id") REFERENCES "albuns"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "album_fotos" ADD CONSTRAINT "fk_album_fotos_anexos" FOREIGN KEY ("empresa_id", "anexo_id") REFERENCES "anexos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "videos" ADD CONSTRAINT "fk_videos_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "videos" ADD CONSTRAINT "fk_videos_conteudos" FOREIGN KEY ("empresa_id", "conteudo_id") REFERENCES "conteudos"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "videos" ADD CONSTRAINT "fk_videos_categorias_galeria" FOREIGN KEY ("empresa_id", "categoria_id") REFERENCES "categorias_galeria"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "videos" ADD CONSTRAINT "fk_videos_anexos" FOREIGN KEY ("empresa_id", "anexo_id") REFERENCES "anexos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "pedidos_remocao_imagem" ADD CONSTRAINT "fk_pedidos_remocao_imagem_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "pedidos_remocao_imagem" ADD CONSTRAINT "fk_pedidos_remocao_imagem_album_fotos" FOREIGN KEY ("empresa_id", "album_foto_id") REFERENCES "album_fotos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "pedidos_remocao_imagem" ADD CONSTRAINT "fk_pedidos_remocao_imagem_evento_fotos" FOREIGN KEY ("empresa_id", "evento_foto_id") REFERENCES "evento_fotos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "pedidos_remocao_imagem" ADD CONSTRAINT "fk_pedidos_remocao_imagem_videos" FOREIGN KEY ("empresa_id", "video_id") REFERENCES "videos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "pedidos_remocao_imagem" ADD CONSTRAINT "fk_pedidos_remocao_imagem_usuarios_solicitante_id" FOREIGN KEY ("empresa_id", "solicitante_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "pedidos_remocao_imagem" ADD CONSTRAINT "fk_pedidos_remocao_imagem_solicitacoes_lgpd" FOREIGN KEY ("empresa_id", "solicitacao_lgpd_id") REFERENCES "solicitacoes_lgpd"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "pedidos_remocao_imagem" ADD CONSTRAINT "fk_pedidos_remocao_imagem_usuarios_analisado_por_id" FOREIGN KEY ("empresa_id", "analisado_por_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "agenda_eventos" ADD CONSTRAINT "fk_agenda_eventos_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "agenda_eventos" ADD CONSTRAINT "fk_agenda_eventos_usuarios" FOREIGN KEY ("empresa_id", "organizador_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "agenda_eventos" ADD CONSTRAINT "fk_agenda_eventos_reservas" FOREIGN KEY ("empresa_id", "reserva_id") REFERENCES "reservas"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "agenda_eventos" ADD CONSTRAINT "fk_agenda_eventos_eventos" FOREIGN KEY ("empresa_id", "evento_id") REFERENCES "eventos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "agenda_convidados" ADD CONSTRAINT "fk_agenda_convidados_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "agenda_convidados" ADD CONSTRAINT "fk_agenda_convidados_agenda_eventos" FOREIGN KEY ("empresa_id", "agenda_evento_id") REFERENCES "agenda_eventos"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "agenda_convidados" ADD CONSTRAINT "fk_agenda_convidados_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "agenda_anotacoes" ADD CONSTRAINT "fk_agenda_anotacoes_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "agenda_anotacoes" ADD CONSTRAINT "fk_agenda_anotacoes_usuarios" FOREIGN KEY ("empresa_id", "autor_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "feriados" ADD CONSTRAINT "fk_feriados_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "feriados" ADD CONSTRAINT "fk_feriados_unidades" FOREIGN KEY ("empresa_id", "unidade_id") REFERENCES "unidades"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "campanhas_ideias" ADD CONSTRAINT "fk_campanhas_ideias_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "campanhas_ideias" ADD CONSTRAINT "fk_campanhas_ideias_conteudos" FOREIGN KEY ("empresa_id", "conteudo_id") REFERENCES "conteudos"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "campanhas_ideias" ADD CONSTRAINT "fk_campanhas_ideias_usuarios" FOREIGN KEY ("empresa_id", "responsavel_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "criterios_campanha" ADD CONSTRAINT "fk_criterios_campanha_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "criterios_campanha" ADD CONSTRAINT "fk_criterios_campanha_campanhas_ideias" FOREIGN KEY ("empresa_id", "campanha_id") REFERENCES "campanhas_ideias"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ideias" ADD CONSTRAINT "fk_ideias_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ideias" ADD CONSTRAINT "fk_ideias_campanhas_ideias" FOREIGN KEY ("empresa_id", "campanha_id") REFERENCES "campanhas_ideias"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ideias" ADD CONSTRAINT "fk_ideias_usuarios" FOREIGN KEY ("empresa_id", "autor_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ideias" ADD CONSTRAINT "fk_ideias_anexos" FOREIGN KEY ("empresa_id", "anexo_id") REFERENCES "anexos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ideias" ADD CONSTRAINT "fk_ideias_tarefas" FOREIGN KEY ("empresa_id", "tarefa_id") REFERENCES "tarefas"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ideia_votos" ADD CONSTRAINT "fk_ideia_votos_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ideia_votos" ADD CONSTRAINT "fk_ideia_votos_ideias" FOREIGN KEY ("empresa_id", "ideia_id") REFERENCES "ideias"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ideia_votos" ADD CONSTRAINT "fk_ideia_votos_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ideia_comentarios" ADD CONSTRAINT "fk_ideia_comentarios_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ideia_comentarios" ADD CONSTRAINT "fk_ideia_comentarios_ideias" FOREIGN KEY ("empresa_id", "ideia_id") REFERENCES "ideias"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ideia_comentarios" ADD CONSTRAINT "fk_ideia_comentarios_usuarios" FOREIGN KEY ("empresa_id", "autor_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ideia_avaliacoes" ADD CONSTRAINT "fk_ideia_avaliacoes_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ideia_avaliacoes" ADD CONSTRAINT "fk_ideia_avaliacoes_ideias" FOREIGN KEY ("empresa_id", "ideia_id") REFERENCES "ideias"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ideia_avaliacoes" ADD CONSTRAINT "fk_ideia_avaliacoes_criterios_campanha" FOREIGN KEY ("empresa_id", "criterio_id") REFERENCES "criterios_campanha"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ideia_avaliacoes" ADD CONSTRAINT "fk_ideia_avaliacoes_usuarios" FOREIGN KEY ("empresa_id", "avaliador_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ideia_retornos" ADD CONSTRAINT "fk_ideia_retornos_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ideia_retornos" ADD CONSTRAINT "fk_ideia_retornos_ideias" FOREIGN KEY ("empresa_id", "ideia_id") REFERENCES "ideias"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "ideia_retornos" ADD CONSTRAINT "fk_ideia_retornos_usuarios" FOREIGN KEY ("empresa_id", "responsavel_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "assuntos_conhecimento" ADD CONSTRAINT "fk_assuntos_conhecimento_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "assunto_especialistas" ADD CONSTRAINT "fk_assunto_especialistas_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "assunto_especialistas" ADD CONSTRAINT "fk_assunto_especialistas_assuntos_conhecimento" FOREIGN KEY ("empresa_id", "assunto_id") REFERENCES "assuntos_conhecimento"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "assunto_especialistas" ADD CONSTRAINT "fk_assunto_especialistas_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "areas_conhecimento" ADD CONSTRAINT "fk_areas_conhecimento_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "itens_conhecimento" ADD CONSTRAINT "fk_itens_conhecimento_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "itens_conhecimento" ADD CONSTRAINT "fk_itens_conhecimento_conteudos" FOREIGN KEY ("empresa_id", "conteudo_id") REFERENCES "conteudos"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "itens_conhecimento" ADD CONSTRAINT "fk_itens_conhecimento_assuntos_conhecimento" FOREIGN KEY ("empresa_id", "assunto_id") REFERENCES "assuntos_conhecimento"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "itens_conhecimento" ADD CONSTRAINT "fk_itens_conhecimento_areas_conhecimento" FOREIGN KEY ("empresa_id", "area_id") REFERENCES "areas_conhecimento"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "itens_conhecimento" ADD CONSTRAINT "fk_itens_conhecimento_anexos" FOREIGN KEY ("empresa_id", "anexo_id") REFERENCES "anexos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "itens_conhecimento" ADD CONSTRAINT "fk_itens_conhecimento_usuarios" FOREIGN KEY ("empresa_id", "aprovado_por_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "versoes_item_conhecimento" ADD CONSTRAINT "fk_versoes_item_conhecimento_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "versoes_item_conhecimento" ADD CONSTRAINT "fk_versoes_item_conhecimento_itens_conhecimento" FOREIGN KEY ("empresa_id", "item_id") REFERENCES "itens_conhecimento"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "versoes_item_conhecimento" ADD CONSTRAINT "fk_versoes_item_conhecimento_anexos" FOREIGN KEY ("empresa_id", "anexo_id") REFERENCES "anexos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "versoes_item_conhecimento" ADD CONSTRAINT "fk_versoes_item_conhecimento_usuarios" FOREIGN KEY ("empresa_id", "autor_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "itens_conhecimento_compartilhados" ADD CONSTRAINT "fk_itens_conhecimento_compartilhados_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "itens_conhecimento_compartilhados" ADD CONSTRAINT "fk_itens_conhecimento_compartilhados_itens_conhecimento" FOREIGN KEY ("empresa_id", "item_id") REFERENCES "itens_conhecimento"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "itens_conhecimento_compartilhados" ADD CONSTRAINT "fk_itens_conhecimento_compartilhados_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "manual_topicos" ADD CONSTRAINT "fk_manual_topicos_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "manual_topicos" ADD CONSTRAINT "fk_manual_topicos_itens_conhecimento" FOREIGN KEY ("empresa_id", "item_id") REFERENCES "itens_conhecimento"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "manual_topico_arquivos" ADD CONSTRAINT "fk_manual_topico_arquivos_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "manual_topico_arquivos" ADD CONSTRAINT "fk_manual_topico_arquivos_manual_topicos" FOREIGN KEY ("empresa_id", "topico_id") REFERENCES "manual_topicos"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "manual_topico_arquivos" ADD CONSTRAINT "fk_manual_topico_arquivos_anexos" FOREIGN KEY ("empresa_id", "anexo_id") REFERENCES "anexos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "respostas_conhecimento" ADD CONSTRAINT "fk_respostas_conhecimento_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "respostas_conhecimento" ADD CONSTRAINT "fk_respostas_conhecimento_itens_conhecimento" FOREIGN KEY ("empresa_id", "item_id") REFERENCES "itens_conhecimento"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "respostas_conhecimento" ADD CONSTRAINT "fk_respostas_conhecimento_usuarios" FOREIGN KEY ("empresa_id", "autor_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "pontuacoes_conhecimento" ADD CONSTRAINT "fk_pontuacoes_conhecimento_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "pontuacoes_conhecimento" ADD CONSTRAINT "fk_pontuacoes_conhecimento_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "pontuacoes_conhecimento" ADD CONSTRAINT "fk_pontuacoes_conhecimento_itens_conhecimento" FOREIGN KEY ("empresa_id", "item_id") REFERENCES "itens_conhecimento"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "pontuacoes_conhecimento" ADD CONSTRAINT "fk_pontuacoes_conhecimento_respostas_conhecimento" FOREIGN KEY ("empresa_id", "resposta_id") REFERENCES "respostas_conhecimento"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "buscas_sem_solucao" ADD CONSTRAINT "fk_buscas_sem_solucao_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "buscas_sem_solucao" ADD CONSTRAINT "fk_buscas_sem_solucao_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "buscas_sem_solucao" ADD CONSTRAINT "fk_buscas_sem_solucao_itens_conhecimento" FOREIGN KEY ("empresa_id", "item_id") REFERENCES "itens_conhecimento"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "cursos" ADD CONSTRAINT "fk_cursos_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "cursos" ADD CONSTRAINT "fk_cursos_conteudos" FOREIGN KEY ("empresa_id", "conteudo_id") REFERENCES "conteudos"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "cursos" ADD CONSTRAINT "fk_cursos_areas_conhecimento" FOREIGN KEY ("empresa_id", "area_id") REFERENCES "areas_conhecimento"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "cursos" ADD CONSTRAINT "fk_cursos_usuarios" FOREIGN KEY ("empresa_id", "instrutor_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "curso_convidados" ADD CONSTRAINT "fk_curso_convidados_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "curso_convidados" ADD CONSTRAINT "fk_curso_convidados_cursos" FOREIGN KEY ("empresa_id", "curso_id") REFERENCES "cursos"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "curso_convidados" ADD CONSTRAINT "fk_curso_convidados_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "curso_modulos" ADD CONSTRAINT "fk_curso_modulos_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "curso_modulos" ADD CONSTRAINT "fk_curso_modulos_cursos" FOREIGN KEY ("empresa_id", "curso_id") REFERENCES "cursos"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "curso_aulas" ADD CONSTRAINT "fk_curso_aulas_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "curso_aulas" ADD CONSTRAINT "fk_curso_aulas_curso_modulos" FOREIGN KEY ("empresa_id", "modulo_id") REFERENCES "curso_modulos"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "curso_aulas" ADD CONSTRAINT "fk_curso_aulas_anexos" FOREIGN KEY ("empresa_id", "anexo_id") REFERENCES "anexos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "avaliacoes" ADD CONSTRAINT "fk_avaliacoes_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "avaliacoes" ADD CONSTRAINT "fk_avaliacoes_cursos" FOREIGN KEY ("empresa_id", "curso_id") REFERENCES "cursos"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "questoes" ADD CONSTRAINT "fk_questoes_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "questoes" ADD CONSTRAINT "fk_questoes_avaliacoes" FOREIGN KEY ("empresa_id", "avaliacao_id") REFERENCES "avaliacoes"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "questao_opcoes" ADD CONSTRAINT "fk_questao_opcoes_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "questao_opcoes" ADD CONSTRAINT "fk_questao_opcoes_questoes" FOREIGN KEY ("empresa_id", "questao_id") REFERENCES "questoes"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "trilhas" ADD CONSTRAINT "fk_trilhas_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "trilhas" ADD CONSTRAINT "fk_trilhas_areas_conhecimento" FOREIGN KEY ("empresa_id", "area_id") REFERENCES "areas_conhecimento"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "trilhas" ADD CONSTRAINT "fk_trilhas_usuarios" FOREIGN KEY ("empresa_id", "criado_por_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "trilha_cursos" ADD CONSTRAINT "fk_trilha_cursos_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "trilha_cursos" ADD CONSTRAINT "fk_trilha_cursos_trilhas" FOREIGN KEY ("empresa_id", "trilha_id") REFERENCES "trilhas"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "trilha_cursos" ADD CONSTRAINT "fk_trilha_cursos_cursos" FOREIGN KEY ("empresa_id", "curso_id") REFERENCES "cursos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "matriculas" ADD CONSTRAINT "fk_matriculas_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "matriculas" ADD CONSTRAINT "fk_matriculas_cursos" FOREIGN KEY ("empresa_id", "curso_id") REFERENCES "cursos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "matriculas" ADD CONSTRAINT "fk_matriculas_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "progresso_aulas" ADD CONSTRAINT "fk_progresso_aulas_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "progresso_aulas" ADD CONSTRAINT "fk_progresso_aulas_matriculas" FOREIGN KEY ("empresa_id", "matricula_id") REFERENCES "matriculas"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "progresso_aulas" ADD CONSTRAINT "fk_progresso_aulas_curso_aulas" FOREIGN KEY ("empresa_id", "aula_id") REFERENCES "curso_aulas"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "tentativas_avaliacao" ADD CONSTRAINT "fk_tentativas_avaliacao_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "tentativas_avaliacao" ADD CONSTRAINT "fk_tentativas_avaliacao_matriculas" FOREIGN KEY ("empresa_id", "matricula_id") REFERENCES "matriculas"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "tentativas_avaliacao" ADD CONSTRAINT "fk_tentativas_avaliacao_avaliacoes" FOREIGN KEY ("empresa_id", "avaliacao_id") REFERENCES "avaliacoes"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "certificados" ADD CONSTRAINT "fk_certificados_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "certificados" ADD CONSTRAINT "fk_certificados_matriculas" FOREIGN KEY ("empresa_id", "matricula_id") REFERENCES "matriculas"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "certificados" ADD CONSTRAINT "fk_certificados_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "cursos_obrigatorios" ADD CONSTRAINT "fk_cursos_obrigatorios_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "cursos_obrigatorios" ADD CONSTRAINT "fk_cursos_obrigatorios_cursos" FOREIGN KEY ("empresa_id", "curso_id") REFERENCES "cursos"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "cursos_obrigatorios" ADD CONSTRAINT "fk_cursos_obrigatorios_cargos" FOREIGN KEY ("empresa_id", "cargo_id") REFERENCES "cargos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "cursos_obrigatorios" ADD CONSTRAINT "fk_cursos_obrigatorios_departamentos" FOREIGN KEY ("empresa_id", "departamento_id") REFERENCES "departamentos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "areas_fluxo" ADD CONSTRAINT "fk_areas_fluxo_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "fluxos" ADD CONSTRAINT "fk_fluxos_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "fluxos" ADD CONSTRAINT "fk_fluxos_areas_fluxo" FOREIGN KEY ("empresa_id", "area_id") REFERENCES "areas_fluxo"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "fluxos" ADD CONSTRAINT "fk_fluxos_usuarios" FOREIGN KEY ("empresa_id", "gestor_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "versoes_fluxo" ADD CONSTRAINT "fk_versoes_fluxo_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "versoes_fluxo" ADD CONSTRAINT "fk_versoes_fluxo_fluxos" FOREIGN KEY ("empresa_id", "fluxo_id") REFERENCES "fluxos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "versoes_fluxo" ADD CONSTRAINT "fk_versoes_fluxo_usuarios_criado_por_id" FOREIGN KEY ("empresa_id", "criado_por_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "versoes_fluxo" ADD CONSTRAINT "fk_versoes_fluxo_usuarios_publicada_por_id" FOREIGN KEY ("empresa_id", "publicada_por_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "etapas_fluxo" ADD CONSTRAINT "fk_etapas_fluxo_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "etapas_fluxo" ADD CONSTRAINT "fk_etapas_fluxo_versoes_fluxo" FOREIGN KEY ("empresa_id", "versao_id") REFERENCES "versoes_fluxo"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "etapas_fluxo" ADD CONSTRAINT "fk_etapas_fluxo_usuarios" FOREIGN KEY ("empresa_id", "responsavel_usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "etapas_fluxo" ADD CONSTRAINT "fk_etapas_fluxo_segmentos" FOREIGN KEY ("empresa_id", "responsavel_segmento_id") REFERENCES "segmentos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "etapas_fluxo" ADD CONSTRAINT "fk_etapas_fluxo_cargos" FOREIGN KEY ("empresa_id", "responsavel_cargo_id") REFERENCES "cargos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "campos_formulario" ADD CONSTRAINT "fk_campos_formulario_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "campos_formulario" ADD CONSTRAINT "fk_campos_formulario_versoes_fluxo" FOREIGN KEY ("empresa_id", "versao_id") REFERENCES "versoes_fluxo"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "requisicoes" ADD CONSTRAINT "fk_requisicoes_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "requisicoes" ADD CONSTRAINT "fk_requisicoes_fluxos" FOREIGN KEY ("empresa_id", "fluxo_id") REFERENCES "fluxos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "requisicoes" ADD CONSTRAINT "fk_requisicoes_versoes_fluxo" FOREIGN KEY ("empresa_id", "versao_fluxo_id") REFERENCES "versoes_fluxo"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "requisicoes" ADD CONSTRAINT "fk_requisicoes_usuarios_solicitante_id" FOREIGN KEY ("empresa_id", "solicitante_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "requisicoes" ADD CONSTRAINT "fk_requisicoes_etapas_fluxo" FOREIGN KEY ("empresa_id", "etapa_atual_id") REFERENCES "etapas_fluxo"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "requisicoes" ADD CONSTRAINT "fk_requisicoes_usuarios_responsavel_atual_id" FOREIGN KEY ("empresa_id", "responsavel_atual_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "requisicao_respostas" ADD CONSTRAINT "fk_requisicao_respostas_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "requisicao_respostas" ADD CONSTRAINT "fk_requisicao_respostas_requisicoes" FOREIGN KEY ("empresa_id", "requisicao_id") REFERENCES "requisicoes"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "requisicao_respostas" ADD CONSTRAINT "fk_requisicao_respostas_campos_formulario" FOREIGN KEY ("empresa_id", "campo_id") REFERENCES "campos_formulario"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "tramites" ADD CONSTRAINT "fk_tramites_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "tramites" ADD CONSTRAINT "fk_tramites_requisicoes" FOREIGN KEY ("empresa_id", "requisicao_id") REFERENCES "requisicoes"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "tramites" ADD CONSTRAINT "fk_tramites_etapas_fluxo" FOREIGN KEY ("empresa_id", "etapa_id") REFERENCES "etapas_fluxo"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "tramites" ADD CONSTRAINT "fk_tramites_usuarios_ator_id" FOREIGN KEY ("empresa_id", "ator_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "tramites" ADD CONSTRAINT "fk_tramites_usuarios_delegado_de_id" FOREIGN KEY ("empresa_id", "delegado_de_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "tramites" ADD CONSTRAINT "fk_tramites_usuarios_encaminhado_para_id" FOREIGN KEY ("empresa_id", "encaminhado_para_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "delegacoes_aprovacao" ADD CONSTRAINT "fk_delegacoes_aprovacao_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "delegacoes_aprovacao" ADD CONSTRAINT "fk_delegacoes_aprovacao_usuarios_delegante_id" FOREIGN KEY ("empresa_id", "delegante_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "delegacoes_aprovacao" ADD CONSTRAINT "fk_delegacoes_aprovacao_usuarios_delegado_id" FOREIGN KEY ("empresa_id", "delegado_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "delegacoes_aprovacao" ADD CONSTRAINT "fk_delegacoes_aprovacao_fluxos" FOREIGN KEY ("empresa_id", "fluxo_id") REFERENCES "fluxos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "etiquetas_requisicao" ADD CONSTRAINT "fk_etiquetas_requisicao_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "etiquetas_requisicao" ADD CONSTRAINT "fk_etiquetas_requisicao_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "requisicao_etiquetas" ADD CONSTRAINT "fk_requisicao_etiquetas_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "requisicao_etiquetas" ADD CONSTRAINT "fk_requisicao_etiquetas_requisicoes" FOREIGN KEY ("empresa_id", "requisicao_id") REFERENCES "requisicoes"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "requisicao_etiquetas" ADD CONSTRAINT "fk_requisicao_etiquetas_etiquetas_requisicao" FOREIGN KEY ("empresa_id", "etiqueta_id") REFERENCES "etiquetas_requisicao"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "tipos_recurso" ADD CONSTRAINT "fk_tipos_recurso_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "recursos" ADD CONSTRAINT "fk_recursos_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "recursos" ADD CONSTRAINT "fk_recursos_tipos_recurso" FOREIGN KEY ("empresa_id", "tipo_id") REFERENCES "tipos_recurso"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "recursos" ADD CONSTRAINT "fk_recursos_unidades" FOREIGN KEY ("empresa_id", "unidade_id") REFERENCES "unidades"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "recurso_responsaveis" ADD CONSTRAINT "fk_recurso_responsaveis_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "recurso_responsaveis" ADD CONSTRAINT "fk_recurso_responsaveis_recursos" FOREIGN KEY ("empresa_id", "recurso_id") REFERENCES "recursos"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "recurso_responsaveis" ADD CONSTRAINT "fk_recurso_responsaveis_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "reservas" ADD CONSTRAINT "fk_reservas_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "reservas" ADD CONSTRAINT "fk_reservas_recursos" FOREIGN KEY ("empresa_id", "recurso_id") REFERENCES "recursos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "reservas" ADD CONSTRAINT "fk_reservas_usuarios_solicitante_id" FOREIGN KEY ("empresa_id", "solicitante_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "reservas" ADD CONSTRAINT "fk_reservas_anexos" FOREIGN KEY ("empresa_id", "anexo_id") REFERENCES "anexos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "reservas" ADD CONSTRAINT "fk_reservas_usuarios_decidido_por_id" FOREIGN KEY ("empresa_id", "decidido_por_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "reserva_slots" ADD CONSTRAINT "fk_reserva_slots_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "reserva_slots" ADD CONSTRAINT "fk_reserva_slots_reservas" FOREIGN KEY ("empresa_id", "reserva_id") REFERENCES "reservas"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "reserva_slots" ADD CONSTRAINT "fk_reserva_slots_recursos" FOREIGN KEY ("empresa_id", "recurso_id") REFERENCES "recursos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "retiradas_devolucoes" ADD CONSTRAINT "fk_retiradas_devolucoes_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "retiradas_devolucoes" ADD CONSTRAINT "fk_retiradas_devolucoes_reservas" FOREIGN KEY ("empresa_id", "reserva_id") REFERENCES "reservas"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "retiradas_devolucoes" ADD CONSTRAINT "fk_retiradas_devolucoes_usuarios_retirado_por_id" FOREIGN KEY ("empresa_id", "retirado_por_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "retiradas_devolucoes" ADD CONSTRAINT "fk_retiradas_devolucoes_usuarios_recebido_por_id" FOREIGN KEY ("empresa_id", "recebido_por_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "areas_tarefa" ADD CONSTRAINT "fk_areas_tarefa_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "areas_tarefa" ADD CONSTRAINT "fk_areas_tarefa_usuarios" FOREIGN KEY ("empresa_id", "responsavel_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "area_tarefa_participantes" ADD CONSTRAINT "fk_area_tarefa_participantes_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "area_tarefa_participantes" ADD CONSTRAINT "fk_area_tarefa_participantes_areas_tarefa" FOREIGN KEY ("empresa_id", "area_id") REFERENCES "areas_tarefa"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "area_tarefa_participantes" ADD CONSTRAINT "fk_area_tarefa_participantes_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "tarefas" ADD CONSTRAINT "fk_tarefas_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "tarefas" ADD CONSTRAINT "fk_tarefas_areas_tarefa" FOREIGN KEY ("empresa_id", "area_id") REFERENCES "areas_tarefa"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "tarefas" ADD CONSTRAINT "fk_tarefas_usuarios_criador_id" FOREIGN KEY ("empresa_id", "criador_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "tarefas" ADD CONSTRAINT "fk_tarefas_usuarios_responsavel_id" FOREIGN KEY ("empresa_id", "responsavel_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "tarefas" ADD CONSTRAINT "fk_tarefas_tarefas" FOREIGN KEY ("empresa_id", "tarefa_origem_id") REFERENCES "tarefas"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "subtarefas" ADD CONSTRAINT "fk_subtarefas_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "subtarefas" ADD CONSTRAINT "fk_subtarefas_tarefas" FOREIGN KEY ("empresa_id", "tarefa_id") REFERENCES "tarefas"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "subtarefas" ADD CONSTRAINT "fk_subtarefas_usuarios" FOREIGN KEY ("empresa_id", "responsavel_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "checklists" ADD CONSTRAINT "fk_checklists_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "checklists" ADD CONSTRAINT "fk_checklists_tarefas" FOREIGN KEY ("empresa_id", "tarefa_id") REFERENCES "tarefas"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "checklist_itens" ADD CONSTRAINT "fk_checklist_itens_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "checklist_itens" ADD CONSTRAINT "fk_checklist_itens_checklists" FOREIGN KEY ("empresa_id", "checklist_id") REFERENCES "checklists"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "tarefa_comentarios" ADD CONSTRAINT "fk_tarefa_comentarios_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "tarefa_comentarios" ADD CONSTRAINT "fk_tarefa_comentarios_tarefas" FOREIGN KEY ("empresa_id", "tarefa_id") REFERENCES "tarefas"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "tarefa_comentarios" ADD CONSTRAINT "fk_tarefa_comentarios_usuarios" FOREIGN KEY ("empresa_id", "autor_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "registros_horas" ADD CONSTRAINT "fk_registros_horas_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "registros_horas" ADD CONSTRAINT "fk_registros_horas_tarefas" FOREIGN KEY ("empresa_id", "tarefa_id") REFERENCES "tarefas"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "registros_horas" ADD CONSTRAINT "fk_registros_horas_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "atividades_area" ADD CONSTRAINT "fk_atividades_area_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "atividades_area" ADD CONSTRAINT "fk_atividades_area_areas_tarefa" FOREIGN KEY ("empresa_id", "area_id") REFERENCES "areas_tarefa"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "atividades_area" ADD CONSTRAINT "fk_atividades_area_tarefas" FOREIGN KEY ("empresa_id", "tarefa_id") REFERENCES "tarefas"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "atividades_area" ADD CONSTRAINT "fk_atividades_area_usuarios" FOREIGN KEY ("empresa_id", "ator_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "pastas" ADD CONSTRAINT "fk_pastas_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "pastas" ADD CONSTRAINT "fk_pastas_pastas" FOREIGN KEY ("empresa_id", "pasta_pai_id") REFERENCES "pastas"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "pastas" ADD CONSTRAINT "fk_pastas_usuarios" FOREIGN KEY ("empresa_id", "criado_por_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "permissoes_pasta" ADD CONSTRAINT "fk_permissoes_pasta_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "permissoes_pasta" ADD CONSTRAINT "fk_permissoes_pasta_pastas" FOREIGN KEY ("empresa_id", "pasta_id") REFERENCES "pastas"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "permissoes_pasta" ADD CONSTRAINT "fk_permissoes_pasta_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "permissoes_pasta" ADD CONSTRAINT "fk_permissoes_pasta_departamentos" FOREIGN KEY ("empresa_id", "departamento_id") REFERENCES "departamentos"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "permissoes_pasta" ADD CONSTRAINT "fk_permissoes_pasta_cargos" FOREIGN KEY ("empresa_id", "cargo_id") REFERENCES "cargos"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "permissoes_pasta" ADD CONSTRAINT "fk_permissoes_pasta_segmentos" FOREIGN KEY ("empresa_id", "segmento_id") REFERENCES "segmentos"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "arquivos" ADD CONSTRAINT "fk_arquivos_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "arquivos" ADD CONSTRAINT "fk_arquivos_pastas" FOREIGN KEY ("empresa_id", "pasta_id") REFERENCES "pastas"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "arquivos" ADD CONSTRAINT "fk_arquivos_usuarios" FOREIGN KEY ("empresa_id", "criado_por_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "permissoes_arquivo" ADD CONSTRAINT "fk_permissoes_arquivo_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "permissoes_arquivo" ADD CONSTRAINT "fk_permissoes_arquivo_arquivos" FOREIGN KEY ("empresa_id", "arquivo_id") REFERENCES "arquivos"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "permissoes_arquivo" ADD CONSTRAINT "fk_permissoes_arquivo_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "permissoes_arquivo" ADD CONSTRAINT "fk_permissoes_arquivo_departamentos" FOREIGN KEY ("empresa_id", "departamento_id") REFERENCES "departamentos"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "permissoes_arquivo" ADD CONSTRAINT "fk_permissoes_arquivo_cargos" FOREIGN KEY ("empresa_id", "cargo_id") REFERENCES "cargos"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "permissoes_arquivo" ADD CONSTRAINT "fk_permissoes_arquivo_segmentos" FOREIGN KEY ("empresa_id", "segmento_id") REFERENCES "segmentos"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "versoes_arquivo" ADD CONSTRAINT "fk_versoes_arquivo_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "versoes_arquivo" ADD CONSTRAINT "fk_versoes_arquivo_arquivos" FOREIGN KEY ("empresa_id", "arquivo_id") REFERENCES "arquivos"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "versoes_arquivo" ADD CONSTRAINT "fk_versoes_arquivo_anexos" FOREIGN KEY ("empresa_id", "anexo_id") REFERENCES "anexos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "versoes_arquivo" ADD CONSTRAINT "fk_versoes_arquivo_usuarios" FOREIGN KEY ("empresa_id", "enviado_por_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "downloads_arquivo" ADD CONSTRAINT "fk_downloads_arquivo_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "downloads_arquivo" ADD CONSTRAINT "fk_downloads_arquivo_arquivos" FOREIGN KEY ("empresa_id", "arquivo_id") REFERENCES "arquivos"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "downloads_arquivo" ADD CONSTRAINT "fk_downloads_arquivo_versoes_arquivo" FOREIGN KEY ("empresa_id", "versao_id") REFERENCES "versoes_arquivo"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "downloads_arquivo" ADD CONSTRAINT "fk_downloads_arquivo_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "lixeira" ADD CONSTRAINT "fk_lixeira_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "lixeira" ADD CONSTRAINT "fk_lixeira_pastas" FOREIGN KEY ("empresa_id", "pasta_id") REFERENCES "pastas"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "lixeira" ADD CONSTRAINT "fk_lixeira_arquivos" FOREIGN KEY ("empresa_id", "arquivo_id") REFERENCES "arquivos"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "lixeira" ADD CONSTRAINT "fk_lixeira_usuarios" FOREIGN KEY ("empresa_id", "excluido_por_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "links_download" ADD CONSTRAINT "fk_links_download_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "links_download" ADD CONSTRAINT "fk_links_download_arquivos" FOREIGN KEY ("empresa_id", "arquivo_id") REFERENCES "arquivos"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "links_download" ADD CONSTRAINT "fk_links_download_versoes_arquivo" FOREIGN KEY ("empresa_id", "versao_id") REFERENCES "versoes_arquivo"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "links_download" ADD CONSTRAINT "fk_links_download_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "documentos" ADD CONSTRAINT "fk_documentos_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "documentos" ADD CONSTRAINT "fk_documentos_categorias" FOREIGN KEY ("empresa_id", "categoria_id") REFERENCES "categorias"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "documentos" ADD CONSTRAINT "fk_documentos_usuarios" FOREIGN KEY ("empresa_id", "responsavel_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "versoes_documento" ADD CONSTRAINT "fk_versoes_documento_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "versoes_documento" ADD CONSTRAINT "fk_versoes_documento_documentos" FOREIGN KEY ("empresa_id", "documento_id") REFERENCES "documentos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "versoes_documento" ADD CONSTRAINT "fk_versoes_documento_anexos" FOREIGN KEY ("empresa_id", "anexo_id") REFERENCES "anexos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "versoes_documento" ADD CONSTRAINT "fk_versoes_documento_usuarios" FOREIGN KEY ("empresa_id", "criado_por_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "documento_signatarios" ADD CONSTRAINT "fk_documento_signatarios_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "documento_signatarios" ADD CONSTRAINT "fk_documento_signatarios_documentos" FOREIGN KEY ("empresa_id", "documento_id") REFERENCES "documentos"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "documento_signatarios" ADD CONSTRAINT "fk_documento_signatarios_departamentos" FOREIGN KEY ("empresa_id", "departamento_id") REFERENCES "departamentos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "documento_signatarios" ADD CONSTRAINT "fk_documento_signatarios_cargos" FOREIGN KEY ("empresa_id", "cargo_id") REFERENCES "cargos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "documento_aberturas" ADD CONSTRAINT "fk_documento_aberturas_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "documento_aberturas" ADD CONSTRAINT "fk_documento_aberturas_versoes_documento" FOREIGN KEY ("empresa_id", "versao_id") REFERENCES "versoes_documento"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "documento_aberturas" ADD CONSTRAINT "fk_documento_aberturas_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "assinaturas" ADD CONSTRAINT "fk_assinaturas_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "assinaturas" ADD CONSTRAINT "fk_assinaturas_documentos" FOREIGN KEY ("empresa_id", "documento_id") REFERENCES "documentos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "assinaturas" ADD CONSTRAINT "fk_assinaturas_versoes_documento" FOREIGN KEY ("empresa_id", "versao_id") REFERENCES "versoes_documento"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "assinaturas" ADD CONSTRAINT "fk_assinaturas_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "automacoes_publicacao" ADD CONSTRAINT "fk_automacoes_publicacao_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "calendario_campanhas" ADD CONSTRAINT "fk_calendario_campanhas_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "calendario_campanhas" ADD CONSTRAINT "fk_calendario_campanhas_automacoes_publicacao" FOREIGN KEY ("empresa_id", "automacao_id") REFERENCES "automacoes_publicacao"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "publicacoes_previstas" ADD CONSTRAINT "fk_publicacoes_previstas_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "publicacoes_previstas" ADD CONSTRAINT "fk_publicacoes_previstas_automacoes_publicacao" FOREIGN KEY ("empresa_id", "automacao_id") REFERENCES "automacoes_publicacao"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "publicacoes_previstas" ADD CONSTRAINT "fk_publicacoes_previstas_usuarios_usuario_id" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "publicacoes_previstas" ADD CONSTRAINT "fk_publicacoes_previstas_calendario_campanhas" FOREIGN KEY ("empresa_id", "campanha_id") REFERENCES "calendario_campanhas"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "publicacoes_previstas" ADD CONSTRAINT "fk_publicacoes_previstas_usuarios_adiada_por_id" FOREIGN KEY ("empresa_id", "adiada_por_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "execucoes_automacao" ADD CONSTRAINT "fk_execucoes_automacao_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "execucoes_automacao" ADD CONSTRAINT "fk_execucoes_automacao_automacoes_publicacao" FOREIGN KEY ("empresa_id", "automacao_id") REFERENCES "automacoes_publicacao"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "execucoes_automacao" ADD CONSTRAINT "fk_execucoes_automacao_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "execucoes_automacao" ADD CONSTRAINT "fk_execucoes_automacao_calendario_campanhas" FOREIGN KEY ("empresa_id", "campanha_id") REFERENCES "calendario_campanhas"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "execucoes_automacao" ADD CONSTRAINT "fk_execucoes_automacao_conteudos" FOREIGN KEY ("empresa_id", "conteudo_id") REFERENCES "conteudos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "acessos_registro" ADD CONSTRAINT "fk_acessos_registro_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "acessos_registro" ADD CONSTRAINT "fk_acessos_registro_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "acessos_registro" ADD CONSTRAINT "fk_acessos_registro_unidades" FOREIGN KEY ("empresa_id", "unidade_id") REFERENCES "unidades"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "acessos_registro" ADD CONSTRAINT "fk_acessos_registro_departamentos" FOREIGN KEY ("empresa_id", "departamento_id") REFERENCES "departamentos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "indicadores_agregados" ADD CONSTRAINT "fk_indicadores_agregados_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "indicadores_agregados" ADD CONSTRAINT "fk_indicadores_agregados_unidades" FOREIGN KEY ("empresa_id", "unidade_id") REFERENCES "unidades"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "indicadores_agregados" ADD CONSTRAINT "fk_indicadores_agregados_departamentos" FOREIGN KEY ("empresa_id", "departamento_id") REFERENCES "departamentos"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "relatorios_agendados" ADD CONSTRAINT "fk_relatorios_agendados_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "relatorios_agendados" ADD CONSTRAINT "fk_relatorios_agendados_usuarios" FOREIGN KEY ("empresa_id", "criado_por_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "relatorio_destinatarios" ADD CONSTRAINT "fk_relatorio_destinatarios_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "relatorio_destinatarios" ADD CONSTRAINT "fk_relatorio_destinatarios_relatorios_agendados" FOREIGN KEY ("empresa_id", "relatorio_id") REFERENCES "relatorios_agendados"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "relatorio_destinatarios" ADD CONSTRAINT "fk_relatorio_destinatarios_usuarios" FOREIGN KEY ("empresa_id", "usuario_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "credenciais_api" ADD CONSTRAINT "fk_credenciais_api_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "credenciais_api" ADD CONSTRAINT "fk_credenciais_api_usuarios_criada_por_id" FOREIGN KEY ("empresa_id", "criada_por_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "credenciais_api" ADD CONSTRAINT "fk_credenciais_api_usuarios_revogada_por_id" FOREIGN KEY ("empresa_id", "revogada_por_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "tokens_api" ADD CONSTRAINT "fk_tokens_api_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "tokens_api" ADD CONSTRAINT "fk_tokens_api_credenciais_api" FOREIGN KEY ("empresa_id", "credencial_id") REFERENCES "credenciais_api"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "chamadas_api" ADD CONSTRAINT "fk_chamadas_api_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "chamadas_api" ADD CONSTRAINT "fk_chamadas_api_credenciais_api" FOREIGN KEY ("empresa_id", "credencial_id") REFERENCES "credenciais_api"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "webhooks" ADD CONSTRAINT "fk_webhooks_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "webhooks" ADD CONSTRAINT "fk_webhooks_usuarios" FOREIGN KEY ("empresa_id", "criado_por_id") REFERENCES "usuarios"("empresa_id", "id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "entregas_webhook" ADD CONSTRAINT "fk_entregas_webhook_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "entregas_webhook" ADD CONSTRAINT "fk_entregas_webhook_webhooks" FOREIGN KEY ("empresa_id", "webhook_id") REFERENCES "webhooks"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "chaves_idempotencia" ADD CONSTRAINT "fk_chaves_idempotencia_empresas" FOREIGN KEY ("empresa_id") REFERENCES "empresas"("id") ON DELETE RESTRICT ON UPDATE RESTRICT;

-- AddForeignKey
ALTER TABLE "chaves_idempotencia" ADD CONSTRAINT "fk_chaves_idempotencia_credenciais_api" FOREIGN KEY ("empresa_id", "credencial_id") REFERENCES "credenciais_api"("empresa_id", "id") ON DELETE CASCADE ON UPDATE RESTRICT;
