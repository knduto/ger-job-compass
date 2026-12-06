-- NEVER RUN AUTOMATICALLY. Review and back up role assignments and ownership first.
-- Requires reverted application code. Loses role, owner, and pending challenge information.
DROP FUNCTION IF EXISTS public.consume_login_challenge(text, text);
DROP INDEX IF EXISTS public.login_codes_challenge_idx;
ALTER TABLE public.login_codes DROP COLUMN IF EXISTS challenge_hash;
DROP INDEX IF EXISTS public.sync_runs_owner_idx;
ALTER TABLE public.sync_runs DROP COLUMN IF EXISTS owner_id;
DROP FUNCTION IF EXISTS public.has_role(uuid, public.app_role);
DROP TABLE IF EXISTS public.user_roles;
DROP TYPE IF EXISTS public.app_role;
