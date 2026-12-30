import { expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";

// Execute somente contra um PostgreSQL local descartável, nunca contra Lovable Cloud.
const connection = process.env.SECURITY_TEST_DATABASE_URL;
const sqlTest = connection ? test : test.skip;
const migration = readFileSync(
  new URL(
    "../../drizzle/migrations/0000_secure_new_user_role_and_initial_bootstrap.sql",
    import.meta.url,
  ),
  "utf8",
);

sqlTest("gatilho ignora role de signup, preserva existentes e restringe bootstrap", () => {
  const result = execFileSync("psql", [connection, "-X", "-v", "ON_ERROR_STOP=1", "-At"], {
    encoding: "utf8",
    input: `
DO $$ BEGIN
  IF current_database() <> 'security_regression' OR inet_server_addr() <> '127.0.0.1'::inet THEN
    RAISE EXCEPTION 'Este teste exige banco local descartável security_regression';
  END IF;
END $$;
BEGIN;
CREATE SCHEMA auth;
CREATE TYPE public.app_role AS ENUM ('admin', 'operador');
CREATE TABLE auth.users (id uuid PRIMARY KEY, email text, raw_user_meta_data jsonb, raw_app_meta_data jsonb);
CREATE TABLE public.profiles (id uuid PRIMARY KEY, email text, nome text);
CREATE TABLE public.user_roles (user_id uuid, role public.app_role, UNIQUE(user_id, role));
${migration}
CREATE TRIGGER test_new_user AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
DO $$
DECLARE existing_id uuid := '00000000-0000-0000-0000-000000000001';
BEGIN
  INSERT INTO auth.users VALUES (existing_id, 'first@example.com', '{"role":"admin", "bootstrap_admin":true}', '{}');
  IF (SELECT role FROM public.user_roles WHERE user_id = existing_id) <> 'operador' THEN
    RAISE EXCEPTION 'Metadados públicos elevaram o primeiro usuário';
  END IF;
  INSERT INTO auth.users VALUES ('00000000-0000-0000-0000-000000000002', 'second@example.com', '{"role":"invalid"}', '{}');
  IF (SELECT count(*) FROM public.user_roles WHERE role = 'operador') <> 2 THEN
    RAISE EXCEPTION 'role inválido alterou o papel ou bloqueou cadastro';
  END IF;
  BEGIN
    INSERT INTO auth.users VALUES ('00000000-0000-0000-0000-000000000003', 'bootstrap@example.com', '{}', '{"bootstrap_admin":true}');
    RAISE EXCEPTION 'bootstrap aceitou usuários existentes';
  EXCEPTION WHEN raise_exception THEN
    IF SQLERRM <> 'O sistema já possui usuários cadastrados' THEN RAISE; END IF;
  END;
  IF (SELECT count(*) FROM public.profiles) <> 2 OR (SELECT count(*) FROM public.user_roles) <> 2 THEN
    RAISE EXCEPTION 'Contas existentes foram alteradas';
  END IF;
END $$;
ROLLBACK;
BEGIN;
CREATE SCHEMA auth;
CREATE TYPE public.app_role AS ENUM ('admin', 'operador');
CREATE TABLE auth.users (id uuid PRIMARY KEY, email text, raw_user_meta_data jsonb, raw_app_meta_data jsonb);
CREATE TABLE public.profiles (id uuid PRIMARY KEY, email text, nome text);
CREATE TABLE public.user_roles (user_id uuid, role public.app_role, UNIQUE(user_id, role));
${migration}
CREATE TRIGGER test_new_user AFTER INSERT ON auth.users FOR EACH ROW EXECUTE FUNCTION public.handle_new_user();
INSERT INTO auth.users VALUES ('00000000-0000-0000-0000-000000000001', 'initial@example.com', '{}', '{"bootstrap_admin":true}');
DO $$ BEGIN
  IF (SELECT role FROM public.user_roles) <> 'admin' THEN RAISE EXCEPTION 'Bootstrap inicial não criou admin'; END IF;
END $$;
ROLLBACK;
SELECT 'security tests passed';
`,
  });
  expect(result).toContain("security tests passed");
});
