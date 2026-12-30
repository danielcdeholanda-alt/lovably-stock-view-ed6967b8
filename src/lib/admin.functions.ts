import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";
import { traduzir } from "@/lib/admin-mensagens";
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@/integrations/supabase/types";

const novoUsuario = z.object({
  email: z.string().email(),
  senha: z.string().min(8),
  nome: z.string().min(1).max(120),
  role: z.enum(["admin", "operador"]).default("operador"),
});

async function garantirAdmin(
  supabase: { rpc: (fn: string, args: unknown) => Promise<{ data: unknown; error: unknown }> },
  userId: string,
) {
  const { data, error } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
  if (error || data !== true) throw new Error("Somente administradores podem fazer isso");
}

async function bootstrapDisponivel(supabaseAdmin: SupabaseClient<Database>) {
  const [usuarios, perfis, papeis] = await Promise.all([
    supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1 }),
    supabaseAdmin.from("profiles").select("id", { count: "exact", head: true }),
    supabaseAdmin.from("user_roles").select("id", { count: "exact", head: true }),
  ]);
  if (
    usuarios.error ||
    perfis.error ||
    papeis.error ||
    perfis.count === null ||
    papeis.count === null
  ) {
    throw new Error("Não foi possível verificar a criação do primeiro administrador");
  }
  return usuarios.data.users.length === 0 && perfis.count === 0 && papeis.count === 0;
}

/** Público: informa se o sistema ainda não tem nenhum usuário (bootstrap do 1º admin). */
export const precisaBootstrap = createServerFn({ method: "GET" }).handler(async () => {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return { precisa: await bootstrapDisponivel(supabaseAdmin) };
});

/** Público apenas enquanto não existir nenhum usuário: cria o primeiro administrador. */
export const criarPrimeiroAdmin = createServerFn({ method: "POST" })
  .inputValidator((input: unknown) => novoUsuario.omit({ role: true }).parse(input))
  .handler(async ({ data }) => {
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    if (!(await bootstrapDisponivel(supabaseAdmin))) {
      throw new Error("O sistema já possui usuários cadastrados");
    }

    const { error } = await supabaseAdmin.auth.admin.createUser({
      email: data.email,
      password: data.senha,
      email_confirm: true,
      user_metadata: { nome: data.nome },
      app_metadata: { bootstrap_admin: true },
    });
    if (error) throw new Error(traduzir(error.message));
    return { ok: true };
  });

export const listarUsuarios = createServerFn({ method: "GET" })
  .middleware([requireSupabaseAuth])
  .handler(async ({ context }) => {
    await garantirAdmin(context.supabase as never, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: perfis, error } = await supabaseAdmin
      .from("profiles")
      .select("id, email, nome, created_at")
      .order("created_at");
    if (error) throw new Error(error.message);
    const { data: papeis } = await supabaseAdmin.from("user_roles").select("user_id, role");
    const { data: resets } = await supabaseAdmin
      .from("password_resets")
      .select("user_id, created_at")
      .order("created_at", { ascending: false });
    const { data: lista } = await supabaseAdmin.auth.admin.listUsers({ page: 1, perPage: 1000 });
    const authUsers = lista?.users ?? [];
    return (
      (perfis ?? [])
        // Ignora perfis cujo login já foi excluído (evita ações sobre usuários inexistentes).
        .filter((p) => authUsers.some((u) => u.id === p.id))
        .map((p) => ({
          ...p,
          roles: (papeis ?? []).filter((r) => r.user_id === p.id).map((r) => r.role as string),
          ultimoReset: (resets ?? []).find((r) => r.user_id === p.id)?.created_at ?? null,
          senhaProvisoria:
            authUsers.find((u) => u.id === p.id)?.user_metadata?.senha_provisoria === true,
        }))
    );
  });

/** Admin redefine a senha de um usuário. A senha nunca é armazenada nem recuperável depois. */
export const redefinirSenha = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ userId: z.string().uuid(), senha: z.string().min(8).max(72) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    await garantirAdmin(context.supabase as never, context.userId);
    if (data.userId === context.userId) {
      throw new Error("Use a opção “Trocar minha senha” para alterar a sua própria senha.");
    }
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");

    const { data: alvo } = await supabaseAdmin.auth.admin.getUserById(data.userId);
    if (!alvo.user) {
      // O login desse usuário já foi excluído: limpa o perfil órfão e avisa o admin.
      await supabaseAdmin.from("profiles").delete().eq("id", data.userId);
      throw new Error(
        "Esse usuário não existe mais no sistema de acesso. A lista foi atualizada — cadastre-o novamente se precisar.",
      );
    }

    const { error } = await supabaseAdmin.auth.admin.updateUserById(data.userId, {
      password: data.senha,
      user_metadata: { ...(alvo.user.user_metadata ?? {}), senha_provisoria: true },
    });
    if (error) throw new Error(traduzir(error.message));

    // Encerra todas as sessões ativas do usuário: a senha antiga deixa de valer na hora.
    await supabaseAdmin.auth.admin.signOut(data.userId, "global").catch(() => undefined);

    await supabaseAdmin
      .from("password_resets")
      .insert({ admin_id: context.userId, user_id: data.userId });

    return { ok: true };
  });

export const criarUsuario = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => novoUsuario.parse(input))
  .handler(async ({ data, context }) => {
    await garantirAdmin(context.supabase as never, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { data: criado, error } = await supabaseAdmin.auth.admin.createUser({
      email: data.email,
      password: data.senha,
      email_confirm: true,
      user_metadata: { nome: data.nome, senha_provisoria: true },
    });
    if (error) throw new Error(traduzir(error.message));
    // O gatilho cria operador; somente este caminho autenticado por um admin pode elevá-lo.
    if (criado.user && data.role === "admin") {
      const { error: papelError } = await supabaseAdmin
        .from("user_roles")
        .update({ role: "admin" })
        .eq("user_id", criado.user.id)
        .eq("role", "operador");
      if (papelError) throw new Error(traduzir(papelError.message));
    }
    return { id: criado.user?.id };
  });

export const definirPapel = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) =>
    z.object({ userId: z.string().uuid(), role: z.enum(["admin", "operador"]) }).parse(input),
  )
  .handler(async ({ data, context }) => {
    await garantirAdmin(context.supabase as never, context.userId);
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    await supabaseAdmin.from("user_roles").delete().eq("user_id", data.userId);
    const { error } = await supabaseAdmin
      .from("user_roles")
      .insert({ user_id: data.userId, role: data.role });
    if (error) throw new Error(error.message);
    return { ok: true };
  });

export const excluirUsuario = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((input: unknown) => z.object({ userId: z.string().uuid() }).parse(input))
  .handler(async ({ data, context }) => {
    await garantirAdmin(context.supabase as never, context.userId);
    if (data.userId === context.userId) throw new Error("Você não pode excluir a si mesmo");
    const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
    const { error } = await supabaseAdmin.auth.admin.deleteUser(data.userId);
    if (error) throw new Error(traduzir(error.message));
    return { ok: true };
  });
