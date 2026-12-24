-- Verifica as extensões exigidas pelo schema. NÃO as cria: o papel de migration não é
-- superusuário. O DBA cria as extensões em prisma/sql/00_papeis_e_permissoes.sql.
DO $$
DECLARE
  v_faltantes text;
BEGIN
  SELECT string_agg(e, ', ')
    INTO v_faltantes
    FROM unnest(ARRAY['pgcrypto', 'pg_trgm', 'unaccent', 'btree_gist']) AS e
   WHERE NOT EXISTS (SELECT 1 FROM pg_extension WHERE extname = e);

  IF v_faltantes IS NOT NULL THEN
    RAISE EXCEPTION 'Extensões ausentes: %. Peça ao DBA para executar prisma/sql/00_papeis_e_permissoes.sql antes das migrations.', v_faltantes;
  END IF;
END
$$;
