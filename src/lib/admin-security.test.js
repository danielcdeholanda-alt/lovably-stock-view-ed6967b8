import { beforeEach, expect, mock, test } from "bun:test";

let users;
let counts;
let queryError;
let createCalls;
let roleUpdates;
const client = {
  auth: {
    admin: {
      listUsers: async () => ({ data: { users }, error: null }),
      createUser: async (data) => {
        createCalls.push(data);
        return { data: { user: { id: "new-user" } }, error: null };
      },
    },
  },
  from: (table) => ({
    select: async () => ({ count: counts[table], error: queryError }),
    update: (data) => {
      roleUpdates.push({ table, data });
      const chain = { eq: () => chain, then: (resolve) => resolve({ error: null }) };
      return chain;
    },
  }),
};
mock.module("@tanstack/react-start", () => ({
  createServerFn: () => {
    const chain = { middleware: () => chain, inputValidator: () => chain, handler: (fn) => fn };
    return chain;
  },
}));
mock.module("@/integrations/supabase/auth-middleware", () => ({ requireSupabaseAuth: {} }));
mock.module("@/integrations/supabase/client.server", () => ({ supabaseAdmin: client }));
const { precisaBootstrap, criarPrimeiroAdmin, criarUsuario } = await import("./admin.functions");
const data = { email: "test@example.com", senha: "test-password", nome: "Teste" };

beforeEach(() => {
  users = [];
  counts = { profiles: 0, user_roles: 0 };
  queryError = null;
  createCalls = [];
  roleUpdates = [];
});

test("bootstrap somente quando não existe usuário, perfil ou papel", async () => {
  expect(await precisaBootstrap()).toEqual({ precisa: true });
  await criarPrimeiroAdmin({ data });
  expect(createCalls[0].app_metadata).toEqual({ bootstrap_admin: true });
  expect(createCalls[0].user_metadata).toEqual({ nome: "Teste" });
});

for (const existing of ["users", "profiles", "user_roles"]) {
  test(`bootstrap recusa ${existing} existentes sem criar ou alterar contas`, async () => {
    if (existing === "users") users = [{ id: "existing" }];
    else counts[existing] = 1;
    expect(await precisaBootstrap()).toEqual({ precisa: false });
    await expect(criarPrimeiroAdmin({ data })).rejects.toThrow("já possui usuários");
    expect(createCalls).toHaveLength(0);
    expect(roleUpdates).toHaveLength(0);
  });
}

test("falha na consulta não libera bootstrap", async () => {
  queryError = { message: "falha simulada" };
  await expect(criarPrimeiroAdmin({ data })).rejects.toThrow("Não foi possível verificar");
  expect(createCalls).toHaveLength(0);
});

test("somente admin verificado pode elevar o novo usuário após criação", async () => {
  const context = {
    userId: "existing-admin",
    supabase: { rpc: async () => ({ data: true, error: null }) },
  };
  await criarUsuario({ data: { ...data, role: "admin" }, context });
  expect(createCalls[0].user_metadata.role).toBeUndefined();
  expect(createCalls[0].app_metadata).toBeUndefined();
  expect(roleUpdates).toEqual([{ table: "user_roles", data: { role: "admin" } }]);
});

test("não admin não pode criar nem promover usuário", async () => {
  const context = {
    userId: "operator",
    supabase: { rpc: async () => ({ data: false, error: null }) },
  };
  await expect(criarUsuario({ data: { ...data, role: "admin" }, context })).rejects.toThrow(
    "Somente administradores",
  );
  expect(createCalls).toHaveLength(0);
  expect(roleUpdates).toHaveLength(0);
});
