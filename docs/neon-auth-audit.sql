-- The Launch Feed | Neon Auth retirement audit | PostgreSQL
-- In the Neon SQL Editor, select the production branch AND database used by
-- thelaunchfeed.com. Run this file in full, in a fresh editor session.
-- Result: one table of aggregate findings. No identities, tokens or credentials.
-- No DDL, data changes, temporary objects, or changes to login sessions.
-- A permission error, timeout or unexpected schema is an INCOMPLETE audit.
-- Do not interpret missing results as zero. See neon-auth-audit.md.

BEGIN TRANSACTION ISOLATION LEVEL REPEATABLE READ READ ONLY;
SET LOCAL statement_timeout = '30s';
SET LOCAL lock_timeout = '2s';
SET LOCAL TIME ZONE 'UTC';
SET LOCAL search_path = pg_catalog;

WITH
-- A role seeing only some rows cannot establish that there are zero users.
expected(ns, rel, required_columns) AS (
  VALUES
    ('public', 'User',     ARRAY['id','email','isSeed']),
    ('public', 'Account',  ARRAY['userId','providerId','accountId','password']),
    ('public', 'Session',  ARRAY['userId','id','token','expiresAt']),
    ('neon_auth', 'user',    ARRAY['id','email']),
    ('neon_auth', 'account', ARRAY['userId','providerId','accountId']),
    ('neon_auth', 'session', ARRAY['userId','token','createdAt','expiresAt'])
),
visibility AS (
  SELECT e.ns, e.rel, CASE
    WHEN n.oid IS NULL THEN 'schema absent'
    WHEN c.oid IS NULL THEN 'table absent'
    WHEN NOT has_schema_privilege(n.oid,'USAGE')
      OR NOT has_table_privilege(c.oid,'SELECT') THEN 'insufficient privileges'
    WHEN c.relkind NOT IN ('r','p') THEN 'expected a base table'
    WHEN row_security_active(c.oid) THEN 'row-level security may limit counts'
    WHEN NOT e.required_columns <@ ARRAY(
      SELECT a.attname::text FROM pg_attribute a
      WHERE a.attrelid=c.oid AND a.attnum>0 AND NOT a.attisdropped
    ) THEN 'unexpected columns'
    ELSE 'ok' END AS state
  FROM expected e
  LEFT JOIN pg_namespace n ON n.nspname=e.ns
  LEFT JOIN pg_class c ON c.relnamespace=n.oid AND c.relname=e.rel
),
scope AS (
  SELECT bool_and(state='ok') AS complete,
    bool_and(state='ok') FILTER (WHERE ns='public') AS local_ok,
    bool_and(state='ok') FILTER (WHERE ns='neon_auth' AND rel='session') AS sessions_ok,
    bool_and(state='ok') FILTER (WHERE ns='neon_auth' AND rel='user') AS users_ok
  FROM visibility
),
app AS (
  SELECT jsonb_build_object(
    'non_demo_users', count(*) FILTER (WHERE NOT u."isSeed"),
    'demo_users', count(*) FILTER (WHERE u."isSeed"),
    'non_demo_users_without_password_or_social_link', count(*) FILTER (
      WHERE NOT u."isSeed" AND NOT EXISTS (
        SELECT FROM public."Account" a WHERE a."userId"=u.id
          AND (a."providerId" IN ('google','github')
               OR (a."providerId"='credential' AND nullif(a.password,'') IS NOT NULL))
      )
    ),
    'duplicate_email_groups_ignoring_case', (
      SELECT count(*) FROM (
        SELECT lower(email) FROM public."User" GROUP BY lower(email) HAVING count(*)>1
      ) duplicates
    )
  ) AS metrics
  FROM public."User" u
),
local_sessions AS (
  -- The existing Neon bridge writes the same value to id and token. This
  -- is an indicator, not the only way an imported session can be recognized.
  SELECT jsonb_build_object(
    'unexpired_app_sessions', count(*),
    'users_with_unexpired_app_sessions', count(DISTINCT s."userId"),
    'unexpired_app_sessions_with_import_marker', count(*) FILTER (WHERE s.id=s.token),
    'users_with_import_marker', count(DISTINCT s."userId") FILTER (WHERE s.id=s.token),
    'last_import_marker_expiry_utc', max(s."expiresAt") FILTER (WHERE s.id=s.token)
  ) AS metrics
  FROM public."Session" s WHERE s."expiresAt">now()
),
-- PostgreSQL normally resolves all referenced tables before checking a CASE.
-- query_to_xml runs these fixed aggregate SELECTs only when the corresponding
-- legacy tables are present and readable. Only aggregate JSON enters the XML.
legacy AS MATERIALIZED (
  SELECT
    CASE WHEN local_ok AND sessions_ok THEN
      (xpath('/table/row/metrics/text()',query_to_xml($sessions$
        SELECT jsonb_build_object(
          'unexpired_neon_sessions', count(*) FILTER (WHERE n."expiresAt">now()),
          'users_with_unexpired_neon_sessions', count(DISTINCT n."userId") FILTER (WHERE n."expiresAt">now()),
          'unexpired_neon_without_unexpired_app_copy', count(*) FILTER (
            WHERE n."expiresAt">now() AND p.token IS NULL),
          'unexpired_neon_with_unexpired_app_copy', count(*) FILTER (
            WHERE n."expiresAt">now() AND p.token IS NOT NULL),
          'unexpired_app_sessions_matching_any_neon_token', count(DISTINCT p.token),
          'neon_sessions_created_last_30_days', count(*) FILTER (
            WHERE n."createdAt">now()-interval '30 days'),
          'latest_neon_session_created_utc', max(n."createdAt"),
          'last_unexpired_neon_expiry_utc', max(n."expiresAt") FILTER (WHERE n."expiresAt">now())
        ) AS metrics
        FROM neon_auth.session n
        LEFT JOIN public."Session" p ON p.token=n.token AND p."expiresAt">now()
      $sessions$,false,false,'')))[1]::text::jsonb
    END AS sessions,
    CASE WHEN local_ok AND users_ok THEN
      (xpath('/table/row/metrics/text()',query_to_xml($users$
        WITH matches AS (
          SELECT n.id, count(p.id) AS num,
                 bool_or(p.id=n.id::text) AS same_id,
                 bool_or(lower(p.email)=lower(n.email)) AS same_email,
                 bool_or(p."isSeed") AS demo,
                 bool_or(EXISTS (
                   SELECT FROM public."Account" a WHERE a."userId"=p.id
                     AND (a."providerId" IN ('google','github')
                          OR (a."providerId"='credential' AND nullif(a.password,'') IS NOT NULL))
                 )) AS login_link
          FROM neon_auth."user" n
          LEFT JOIN public."User" p ON p.id=n.id::text OR lower(p.email)=lower(n.email)
          GROUP BY n.id
        )
        SELECT jsonb_build_object(
          'legacy_users', count(*),
          'legacy_users_without_app_user', count(*) FILTER (WHERE num=0),
          'legacy_users_with_ambiguous_matches', count(*) FILTER (WHERE num>1),
          'legacy_users_matched_by_email_only', count(*) FILTER (WHERE num=1 AND NOT same_id),
          'legacy_users_with_changed_or_missing_email', count(*) FILTER (WHERE num=1 AND same_email IS NOT TRUE),
          'legacy_users_matched_to_demo_users', count(*) FILTER (WHERE demo),
          'legacy_users_without_app_password_or_social_link', count(*) FILTER (WHERE num=1 AND NOT login_link)
        ) AS metrics FROM matches
      $users$,false,false,'')))[1]::text::jsonb
    END AS identities,
    CASE WHEN complete THEN
      (xpath('/table/row/metrics/text()',query_to_xml($providers$
        WITH links AS (
          SELECT a."providerId" AS provider, EXISTS (
            SELECT FROM public."User" p
            JOIN public."Account" b ON b."userId"=p.id
            WHERE (p.id=n.id::text OR lower(p.email)=lower(n.email))
              AND b."providerId"=a."providerId"
              AND (
                (a."providerId" IN ('google','github') AND b."accountId"=a."accountId"::text)
                OR (a."providerId"='credential' AND nullif(b.password,'') IS NOT NULL)
              )
          ) AS matched
          FROM neon_auth.account a LEFT JOIN neon_auth."user" n ON n.id=a."userId"
        )
        SELECT jsonb_build_object(
          'legacy_provider_links', count(*),
          'legacy_provider_links_without_supported_match', count(*) FILTER (WHERE NOT matched),
          'missing_google_links', count(*) FILTER (WHERE provider='google' AND NOT matched),
          'missing_github_links', count(*) FILTER (WHERE provider='github' AND NOT matched),
          'missing_password_links', count(*) FILTER (WHERE provider='credential' AND NOT matched),
          'other_provider_links', count(*) FILTER (WHERE provider IS NULL OR provider NOT IN ('credential','google','github'))
        ) AS metrics FROM links
      $providers$,false,false,'')))[1]::text::jsonb
    END AS providers
  FROM scope
),
report AS (
  SELECT scope.*, app.metrics AS accounts, local_sessions.metrics AS local_logins, legacy.*
  FROM scope CROSS JOIN app CROSS JOIN local_sessions CROSS JOIN legacy
),
decision AS (
  SELECT CASE
    WHEN NOT local_ok THEN 'INCOMPLETE'
    WHEN (local_logins->>'unexpired_app_sessions_with_import_marker')::bigint>0
      OR (sessions->>'unexpired_neon_sessions')::bigint>0
      OR (sessions->>'unexpired_app_sessions_matching_any_neon_token')::bigint>0
      THEN 'HOLD - potential session impact'
    WHEN NOT complete OR sessions IS NULL OR identities IS NULL OR providers IS NULL THEN 'INCOMPLETE'
    WHEN (accounts->>'non_demo_users')::bigint=0 THEN 'INCOMPLETE - check production database'
    WHEN (identities->>'legacy_users_without_app_user')::bigint>0
      OR (identities->>'legacy_users_with_ambiguous_matches')::bigint>0
      OR (identities->>'legacy_users_matched_by_email_only')::bigint>0
      OR (identities->>'legacy_users_with_changed_or_missing_email')::bigint>0
      OR (identities->>'legacy_users_matched_to_demo_users')::bigint>0
      OR (identities->>'legacy_users_without_app_password_or_social_link')::bigint>0
      OR (providers->>'legacy_provider_links_without_supported_match')::bigint>0
      OR (accounts->>'duplicate_email_groups_ignoring_case')::bigint>0
      OR (accounts->>'non_demo_users_without_password_or_social_link')::bigint>0
      THEN 'REVIEW - account access'
    WHEN (sessions->>'neon_sessions_created_last_30_days')::bigint>0 THEN 'REVIEW - recent Neon activity'
    ELSE 'CANDIDATE - verify live sign-in paths before removal'
  END AS verdict FROM report
)
SELECT section, check_name, result FROM (
  SELECT '0. Summary' AS section, 'assessment' AS check_name, verdict AS result FROM decision
  UNION ALL SELECT '0. Summary','snapshot_utc',now()::text
  UNION ALL SELECT '0. Summary','transaction_read_only',current_setting('transaction_read_only')
  UNION ALL SELECT '1. Coverage',ns||'.'||rel,state FROM visibility
  UNION ALL
  SELECT sets.section, metric.key, coalesce(metric.value,'none')
  FROM report r
  CROSS JOIN LATERAL (VALUES
    ('2. App accounts',r.accounts),('3. App sessions',r.local_logins),
    ('4. Neon sessions',r.sessions),('5. Neon users',r.identities),
    ('6. Provider links',r.providers)
  ) AS sets(section,metrics)
  CROSS JOIN LATERAL jsonb_each_text(sets.metrics) metric
) results
ORDER BY section, check_name;
ROLLBACK;
