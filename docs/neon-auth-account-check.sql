-- The Launch Feed | Follow-up to neon-auth-audit.sql
-- Run in full on the same production database. Use only with "ok" coverage
-- on all six tables from the first audit. A failed query is inconclusive.
-- Only anonymous row numbers, categories and counts are returned.
-- A provider link elsewhere is a reason to investigate, never to auto-merge.
BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout = '20s';
SET LOCAL lock_timeout = '2s';
SET LOCAL TIME ZONE 'UTC';
SET LOCAL search_path = pg_catalog;

WITH
legacy AS (
  SELECT n.id, row_number() OVER (ORDER BY n.id) AS ordinal,
         count(p.id) AS matches, min(p.id) AS candidate,
         bool_or(p.id=n.id::text) AS same_id,
         bool_or(lower(p.email)=lower(n.email)) AS same_email
  FROM neon_auth."user" n
  LEFT JOIN public."User" p ON p.id=n.id::text OR lower(p.email)=lower(n.email)
  GROUP BY n.id
),
provider_check AS (
  SELECT l.ordinal, CASE
      WHEN l.matches=0 THEN 'no app user by ID or email'
      WHEN l.matches>1 THEN 'ambiguous'
      WHEN l.same_id AND l.same_email THEN 'ID and email'
      WHEN l.same_id THEN 'ID only'
      ELSE 'email only'
    END AS app_match,
    CASE WHEN a."providerId" IN ('google','github','credential') THEN a."providerId"::text
         WHEN a."userId" IS NULL THEN 'no provider'
         ELSE 'other' END AS provider,
    CASE
      WHEN a."providerId" IN ('google','github') THEN
        CASE WHEN b."userId" IS NULL THEN 'no matching provider ID in app'
             WHEN l.matches=1 AND b."userId"=l.candidate THEN 'same app user'
             WHEN l.matches=0 THEN 'provider match despite ID and email mismatch'
             ELSE 'different or ambiguous app user' END
      WHEN a."providerId"='credential' AND l.matches=1 THEN
        CASE WHEN EXISTS (SELECT FROM public."Account" c
            WHERE c."userId"=l.candidate AND c."providerId"='credential'
            AND nullif(c.password,'') IS NOT NULL)
          THEN 'local password present, untested' ELSE 'no local password' END
      ELSE 'review'
    END AS link_result
  FROM legacy l
  LEFT JOIN neon_auth.account a ON a."userId"=l.id
  LEFT JOIN public."Account" b ON a."providerId" IN ('google','github')
    AND b."providerId"=a."providerId" AND b."accountId"=a."accountId"::text
),
other_accounts AS (
  SELECT u.id, EXISTS (SELECT FROM public."Session" s
      WHERE s."userId"=u.id AND s."expiresAt">now()) AS has_session,
    EXISTS (SELECT FROM legacy l WHERE l.matches=1 AND l.candidate=u.id) AS legacy_match
  FROM public."User" u
  WHERE NOT u."isSeed" AND NOT EXISTS (
    SELECT FROM public."Account" a WHERE a."userId"=u.id
      AND (a."providerId" IN ('google','github') OR
           (a."providerId"='credential' AND nullif(a.password,'') IS NOT NULL))
  )
)
SELECT 'Legacy '||ordinal AS cohort, app_match, provider, link_result AS finding
FROM provider_check
UNION ALL
SELECT 'App only check', 'no password or social link', 'all', count(*)::text FROM other_accounts
UNION ALL
SELECT 'App only check', 'no password or social link', 'with unexpired app session',
  count(*) FILTER (WHERE has_session)::text FROM other_accounts
UNION ALL
SELECT 'App only check', 'no password or social link', 'with unique legacy match',
  count(*) FILTER (WHERE legacy_match)::text FROM other_accounts
UNION ALL
SELECT 'Session recheck','unexpired Neon sessions','all',count(*)::text
FROM neon_auth.session WHERE "expiresAt">now()
ORDER BY 1,3;
ROLLBACK;
