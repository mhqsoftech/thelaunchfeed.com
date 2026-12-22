# Can The Launch Feed retire Neon Auth?

## Run the audit

1. In the Neon SQL Editor, select the **production branch and database** that serve thelaunchfeed.com. An empty preview or development branch cannot answer the question.
2. In a fresh editor tab, paste [the complete SQL file](neon-auth-audit.sql) and run it from `BEGIN` through `ROLLBACK`. The audit uses one read-only snapshot with a 30-second statement timeout. It only reads the app and legacy identity tables and PostgreSQL metadata.
3. Find the result grid with the columns `section`, `check_name` and `result`. If the last command shows only `ROLLBACK`, select the preceding SELECT result. Verify `transaction_read_only` is `on`.
4. Share the result grid for review. No connection string, user list, cookies or screenshots of the project settings are needed. If a statement fails, share the error code and message with any identifiers removed. A failed transaction may need a separate `ROLLBACK;` before retrying.

## Read the result

| Assessment | Meaning and next step |
|---|---|
| HOLD | At least one unexpired session could rely on legacy handling. Retain compatibility and review the counts and latest expiry dates. |
| INCOMPLETE | The audit could not establish coverage. Check the selected database, table names, and permissions. An absent legacy schema alone cannot tell you which cookies clients still send. |
| REVIEW — account access | Resolve account matches and confirm a working sign-in method that returns each user to their original app account. |
| REVIEW — recent Neon activity | Some Neon sessions were created in the last 30 days. Find the client or route that still issues them. This window is an activity indicator. Actual expiry dates determine which sessions remain valid. |
| CANDIDATE | The database snapshot shows no identified blockers. Verify sign-in and session behavior before retiring any path. |

Read every section even if the assessment shows only one issue. A missing section, restrictive row-level security, permission error, unexpected schema or timeout leaves the relevant counts unknown. Keep the fallback in place while those checks are unresolved. Do not disable row-level security to run this audit.

## What matters for existing users

- **Neon lookup.** A positive `unexpired_neon_without_unexpired_app_copy` count means removing the database fallback could interrupt those sessions. An unexpired record establishes potential exposure even if its browser cookie has already been cleared.
- **Cookies and mirrored sessions.** `unexpired_neon_with_unexpired_app_copy` counts legacy sessions with a valid app copy. Those copies can still rely on the site's cookie handling. The bridge has also historically written the same value into the app session ID and token. This marker is a clue, independent of whether the source row still exists. The two counts can overlap. Do not add them together.
- **Account continuity.** A matching profile alone does not establish that Google, GitHub or password login will work. The audit checks provider identifiers and the presence of a local password record. It never compares password hashes. A missing link may be intentional for an email-code user. Verify access to the same app user ID and associated products before changing the flow.
- **Limits.** Database records cannot show which cookie a browser holds, whether a third-party provider is still configured correctly, or how often the fallback succeeds. Verify those separately. Use aggregate counts only for fallback usage, with no tokens, email addresses or request URLs in logs.

## Before removal

Confirm each supported sign-in path with designated test accounts. Verify that returning users reach the correct profile and that existing sessions survive a refresh. Check the native Better Auth path, first-party token lookup, and Neon import separately. Confirm no new legacy sessions are being issued, wait for remaining legacy sessions to expire or migrate them, then rerun the audit. Retire the database lookup separately from legacy cookie support, with a rollback option. Keep the current Better Auth signing secret, cookie configuration and session records intact.
