-- Gravity Flip online backend, first version. Everything lives in its own schema.
CREATE SCHEMA IF NOT EXISTS gf;
SET search_path = gf;

CREATE TABLE users (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  username text NOT NULL CHECK (username ~ '^[A-Za-z0-9_]{3,16}$'),
  pass_hash text,
  is_guest boolean NOT NULL DEFAULT true,
  role text NOT NULL DEFAULT 'player' CHECK (role IN ('player','moderator','admin')),
  status text NOT NULL DEFAULT 'active' CHECK (status IN ('active','suspended')),
  suspended_until timestamptz,
  status_reason text,
  rank_hold boolean NOT NULL DEFAULT false,
  avatar smallint NOT NULL DEFAULT 0 CHECK (avatar BETWEEN 0 AND 7),
  region text CHECK (region ~ '^[A-Z]{2}(-[A-Z]{2})?$'),
  show_on_boards boolean NOT NULL DEFAULT true,
  friend_code text NOT NULL UNIQUE,
  created_at timestamptz NOT NULL DEFAULT now(),
  last_seen timestamptz NOT NULL DEFAULT now()
);
CREATE UNIQUE INDEX users_name ON users (lower(username));

CREATE TABLE recovery_codes (
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  code_hash text NOT NULL, used_at timestamptz, PRIMARY KEY (user_id, code_hash));

CREATE TABLE sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  access_hash text NOT NULL UNIQUE, access_exp timestamptz NOT NULL,
  device text NOT NULL DEFAULT '', created_at timestamptz NOT NULL DEFAULT now(),
  last_used timestamptz NOT NULL DEFAULT now(), expires_at timestamptz NOT NULL,
  mfa_at timestamptz, revoked_at timestamptz);
CREATE INDEX sessions_user ON sessions (user_id);
CREATE TABLE refresh_tokens (
  hash text PRIMARY KEY, session_id uuid NOT NULL REFERENCES sessions ON DELETE CASCADE,
  used_at timestamptz, next_hash text, created_at timestamptz NOT NULL DEFAULT now());
CREATE INDEX refresh_session ON refresh_tokens (session_id);

CREATE TABLE login_events (
  id bigserial PRIMARY KEY, user_id uuid REFERENCES users ON DELETE CASCADE,
  kind text NOT NULL, ok boolean NOT NULL, device text, ip_hash text, at timestamptz NOT NULL DEFAULT now());
CREATE INDEX login_user ON login_events (user_id, at DESC);
CREATE TABLE login_throttle (key text PRIMARY KEY, fails int NOT NULL, until timestamptz NOT NULL, at timestamptz NOT NULL);
CREATE TABLE notices (
  id bigserial PRIMARY KEY, user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  text text NOT NULL, at timestamptz NOT NULL DEFAULT now(), read_at timestamptz);
CREATE INDEX notices_user ON notices (user_id, at DESC);

-- cloud save: the player's own copy. Never used for rankings
CREATE TABLE saves (user_id uuid PRIMARY KEY REFERENCES users ON DELETE CASCADE, rev int NOT NULL, data jsonb NOT NULL, at timestamptz NOT NULL DEFAULT now());
CREATE TABLE save_versions (user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE, rev int NOT NULL, data jsonb NOT NULL, at timestamptz NOT NULL, PRIMARY KEY (user_id, rev));

-- runs: tickets are given when a run starts, and can be used once
CREATE TABLE run_tickets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(), user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  board text NOT NULL, created_at timestamptz NOT NULL DEFAULT now(), used_at timestamptz);
CREATE INDEX tickets_user ON run_tickets (user_id, created_at);
CREATE TABLE runs (
  id uuid PRIMARY KEY, user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  board text NOT NULL, cfg jsonb NOT NULL, inputs jsonb NOT NULL, inputs_hash text NOT NULL,
  score int NOT NULL, cores smallint NOT NULL, gems smallint NOT NULL, stage int NOT NULL, ticks int NOT NULL, won boolean NOT NULL,
  ranked boolean NOT NULL, hidden boolean NOT NULL DEFAULT false, held boolean NOT NULL DEFAULT false, at timestamptz NOT NULL DEFAULT now());
CREATE INDEX runs_user ON runs (user_id, at DESC);
CREATE INDEX runs_board ON runs (user_id, board, score DESC) WHERE ranked AND NOT hidden AND NOT held;
CREATE INDEX runs_inputs ON runs (inputs_hash);
CREATE TABLE progress (
  user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE, level smallint NOT NULL CHECK (level BETWEEN 0 AND 49),
  cores smallint NOT NULL CHECK (cores BETWEEN 0 AND 3), first_at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (user_id, level));
CREATE TABLE board_best (
  board text NOT NULL, period text NOT NULL, user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  score int NOT NULL, ticks int NOT NULL, run_id uuid REFERENCES runs ON DELETE CASCADE, at timestamptz NOT NULL,
  PRIMARY KEY (board, period, user_id));
CREATE INDEX board_rank ON board_best (board, period, score DESC, ticks, at, user_id);
CREATE TABLE activity (user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE, day date NOT NULL, runs int NOT NULL DEFAULT 0, play_ticks bigint NOT NULL DEFAULT 0, PRIMARY KEY (user_id, day));
CREATE INDEX activity_day ON activity (day);

CREATE TABLE friendships (
  a uuid NOT NULL REFERENCES users ON DELETE CASCADE, b uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  asked_by uuid NOT NULL, accepted_at timestamptz, at timestamptz NOT NULL DEFAULT now(), PRIMARY KEY (a, b), CHECK (a < b));
CREATE INDEX friendships_b ON friendships (b);
CREATE TABLE blocks (user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE, blocked uuid NOT NULL REFERENCES users ON DELETE CASCADE, PRIMARY KEY (user_id, blocked));
CREATE TABLE reports (
  id bigserial PRIMARY KEY, by_user uuid REFERENCES users ON DELETE SET NULL, target uuid NOT NULL REFERENCES users ON DELETE CASCADE,
  reason text NOT NULL, status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','closed')), at timestamptz NOT NULL DEFAULT now());

-- anti-cheat signals: evidence for a person to review, never an automatic permanent ban
CREATE TABLE flags (
  id bigserial PRIMARY KEY, user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE, run_id uuid, rule text NOT NULL,
  weight int NOT NULL, detail jsonb NOT NULL DEFAULT '{}', cleared_at timestamptz, at timestamptz NOT NULL DEFAULT now());
CREATE INDEX flags_user ON flags (user_id, at DESC);
CREATE TABLE appeals (
  id bigserial PRIMARY KEY, user_id uuid NOT NULL REFERENCES users ON DELETE CASCADE, text text NOT NULL,
  status text NOT NULL DEFAULT 'open' CHECK (status IN ('open','accepted','rejected')), answer text, at timestamptz NOT NULL DEFAULT now(), closed_at timestamptz);
CREATE UNIQUE INDEX one_open_appeal ON appeals (user_id) WHERE status = 'open';
CREATE TABLE security_events (id bigserial PRIMARY KEY, kind text NOT NULL, user_id uuid, ip_hash text, detail jsonb NOT NULL DEFAULT '{}', at timestamptz NOT NULL DEFAULT now());
CREATE INDEX sec_at ON security_events (at DESC);

CREATE TABLE admin_mfa (user_id uuid PRIMARY KEY REFERENCES users ON DELETE CASCADE, secret_enc text NOT NULL, last_step bigint NOT NULL DEFAULT 0);
-- admin actions: each row seals the one before it; rows cannot be changed or removed
CREATE TABLE audit_log (
  id bigserial PRIMARY KEY, actor text NOT NULL, action text NOT NULL, target text, detail jsonb NOT NULL DEFAULT '{}',
  at timestamptz NOT NULL, prev_hash text NOT NULL, hash text NOT NULL);
CREATE FUNCTION audit_locked() RETURNS trigger LANGUAGE plpgsql AS $$ BEGIN RAISE EXCEPTION 'audit log cannot be changed'; END $$;
CREATE TRIGGER audit_no_change BEFORE UPDATE OR DELETE ON audit_log FOR EACH ROW EXECUTE FUNCTION audit_locked();
CREATE TRIGGER audit_no_truncate BEFORE TRUNCATE ON audit_log FOR EACH STATEMENT EXECUTE FUNCTION audit_locked();
