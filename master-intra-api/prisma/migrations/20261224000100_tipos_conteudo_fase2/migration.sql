-- =============================================================================
-- Fase 2 / Wave 01 — novos tipos de conteúdo (EVE, GAL, IDE, BAS, CAP, REQ, RES,
-- TAR, ARQ, DOC, CPA). Migration separada: no PostgreSQL 12 um valor novo de enum
-- não pode ser usado na mesma transação que o cria.
-- =============================================================================
ALTER TYPE "tipo_conteudo" ADD VALUE 'EVENTO';
ALTER TYPE "tipo_conteudo" ADD VALUE 'SORTEIO';
ALTER TYPE "tipo_conteudo" ADD VALUE 'ALBUM';
ALTER TYPE "tipo_conteudo" ADD VALUE 'VIDEO';
ALTER TYPE "tipo_conteudo" ADD VALUE 'CAMPANHA_IDEIA';
ALTER TYPE "tipo_conteudo" ADD VALUE 'IDEIA';
ALTER TYPE "tipo_conteudo" ADD VALUE 'ITEM_CONHECIMENTO';
ALTER TYPE "tipo_conteudo" ADD VALUE 'RESPOSTA_CONHECIMENTO';
ALTER TYPE "tipo_conteudo" ADD VALUE 'CURSO';
ALTER TYPE "tipo_conteudo" ADD VALUE 'FLUXO';
ALTER TYPE "tipo_conteudo" ADD VALUE 'REQUISICAO';
ALTER TYPE "tipo_conteudo" ADD VALUE 'RECURSO';
ALTER TYPE "tipo_conteudo" ADD VALUE 'RESERVA';
ALTER TYPE "tipo_conteudo" ADD VALUE 'TAREFA';
ALTER TYPE "tipo_conteudo" ADD VALUE 'ARQUIVO';
ALTER TYPE "tipo_conteudo" ADD VALUE 'DOCUMENTO';
ALTER TYPE "tipo_conteudo" ADD VALUE 'AUTOMACAO_PUBLICACAO';
