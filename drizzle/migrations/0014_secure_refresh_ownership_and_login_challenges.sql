CREATE TYPE public.app_role AS ENUM ('admin');
CREATE TABLE public.user_roles (
 id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
 user_id uuid NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
 role public.app_role NOT NULL,
 UNIQUE (user_id, role)
);
GRANT SELECT ON public.user_roles TO authenticated;
GRANT ALL ON public.user_roles TO service_role;
ALTER TABLE public.user_roles ENABLE ROW LEVEL SECURITY;
CREATE POLICY "read own roles" ON public.user_roles FOR SELECT TO authenticated USING (user_id = auth.uid());
CREATE FUNCTION public.has_role(_user_id uuid, _role public.app_role) RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
 SELECT EXISTS (SELECT 1 FROM public.user_roles WHERE user_id = _user_id AND role = _role);
$$;
REVOKE EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.has_role(uuid, public.app_role) TO authenticated, service_role;
ALTER TABLE public.sync_runs ADD COLUMN owner_id uuid REFERENCES auth.users(id) ON DELETE SET NULL;
CREATE INDEX sync_runs_owner_idx ON public.sync_runs(owner_id);
COMMENT ON COLUMN public.sync_runs.owner_id IS 'Manual/city owner; null historical runs fail closed. Daily cron remains separately authorized.';
ALTER TABLE public.login_codes ADD COLUMN challenge_hash text;
CREATE UNIQUE INDEX login_codes_challenge_idx ON public.login_codes(challenge_hash) WHERE challenge_hash IS NOT NULL;
CREATE FUNCTION public.consume_login_challenge(p_challenge_hash text, p_code_hash text) RETURNS uuid
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r public.login_codes%ROWTYPE;
BEGIN
 SELECT * INTO r FROM public.login_codes WHERE challenge_hash = p_challenge_hash FOR UPDATE;
 IF NOT FOUND OR r.consumed_at IS NOT NULL OR r.expires_at <= clock_timestamp() OR r.attempts >= 5 THEN RETURN NULL; END IF;
 IF r.code_hash <> p_code_hash THEN
  UPDATE public.login_codes SET attempts = attempts + 1,
   consumed_at = CASE WHEN attempts + 1 >= 5 THEN clock_timestamp() ELSE NULL END
   WHERE id = r.id AND consumed_at IS NULL AND challenge_hash = p_challenge_hash;
  RETURN NULL;
 END IF;
 UPDATE public.login_codes SET consumed_at = clock_timestamp()
 WHERE id = r.id AND consumed_at IS NULL AND expires_at > clock_timestamp() AND attempts < 5 AND challenge_hash = p_challenge_hash
 RETURNING user_id INTO r.user_id;
 IF NOT FOUND THEN RETURN NULL; END IF;
 RETURN r.user_id;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.consume_login_challenge(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.consume_login_challenge(text, text) TO service_role;