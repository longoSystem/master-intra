-- =============================================================================
-- Fase 3 / Wave 01 — novos tipos de conteúdo (CHT, CAN, ENG, REC, HLP, BIB,
-- AUD, EXT). Migration separada: no PostgreSQL 12 um valor novo de enum não
-- pode ser usado na mesma transação que o cria (LAC-05).
-- =============================================================================
ALTER TYPE "tipo_conteudo" ADD VALUE 'BLOG_POST';
ALTER TYPE "tipo_conteudo" ADD VALUE 'HOTSITE';
ALTER TYPE "tipo_conteudo" ADD VALUE 'STORY';
ALTER TYPE "tipo_conteudo" ADD VALUE 'RECONHECIMENTO';
ALTER TYPE "tipo_conteudo" ADD VALUE 'CLASSIFICADO';
ALTER TYPE "tipo_conteudo" ADD VALUE 'COMUNIDADE';
ALTER TYPE "tipo_conteudo" ADD VALUE 'VAGA';
ALTER TYPE "tipo_conteudo" ADD VALUE 'CHAMADO';
ALTER TYPE "tipo_conteudo" ADD VALUE 'OBRA';
ALTER TYPE "tipo_conteudo" ADD VALUE 'AUDITORIA_INTERNA';
ALTER TYPE "tipo_conteudo" ADD VALUE 'CONVERSA';
ALTER TYPE "tipo_conteudo" ADD VALUE 'FORMULARIO_PUBLICO';
