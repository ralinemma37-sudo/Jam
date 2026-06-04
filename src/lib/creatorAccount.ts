import { supabase } from "@/src/lib/supabase";

/** Types de compte extensibles (ajouter de nouvelles valeurs via migration SQL). */
export type AccountType = "user" | "creator";

export const ACCOUNT_TYPE_USER: AccountType = "user";
export const ACCOUNT_TYPE_CREATOR: AccountType = "creator";

const MIGRATION_HINT =
  "Exécute la migration supabase/migrations/20260421_creator_accounts.sql dans le SQL Editor Supabase (ou `supabase db push`).";

export function isCreatorAccountType(accountType: string | null | undefined): boolean {
  return accountType === ACCOUNT_TYPE_CREATOR;
}

function isMissingAccountTypeColumn(message: string | undefined): boolean {
  if (!message) return false;
  const m = message.toLowerCase();
  return (
    m.includes("account_type") &&
    (m.includes("does not exist") ||
      m.includes("schema cache") ||
      m.includes("could not find") ||
      m.includes("42703"))
  );
}

export async function fetchMyAccountType(): Promise<AccountType> {
  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) throw new Error("Non connecté");

  const { data, error } = await supabase
    .from("profiles")
    .select("account_type")
    .eq("id", user.id)
    .single();

  if (error?.message && isMissingAccountTypeColumn(error.message)) {
    return ACCOUNT_TYPE_USER;
  }
  if (error) throw new Error(error.message);
  const t = data?.account_type as string | undefined;
  return isCreatorAccountType(t) ? ACCOUNT_TYPE_CREATOR : ACCOUNT_TYPE_USER;
}

export async function setCreatorModeEnabled(enabled: boolean): Promise<AccountType> {
  const { data: auth } = await supabase.auth.getUser();
  const user = auth.user;
  if (!user) throw new Error("Non connecté");

  const next: AccountType = enabled ? ACCOUNT_TYPE_CREATOR : ACCOUNT_TYPE_USER;

  const { error } = await supabase.from("profiles").update({ account_type: next }).eq("id", user.id);

  if (error?.message && isMissingAccountTypeColumn(error.message)) {
    throw new Error(`Compte créateur indisponible : la base n’est pas à jour.\n\n${MIGRATION_HINT}`);
  }
  if (error) throw new Error(error.message);
  return next;
}

export async function fetchAccountTypeForUser(userId: string): Promise<AccountType> {
  const { data, error } = await supabase
    .from("profiles")
    .select("account_type")
    .eq("id", userId)
    .maybeSingle();

  if (error?.message && isMissingAccountTypeColumn(error.message)) {
    return ACCOUNT_TYPE_USER;
  }
  if (error) throw new Error(error.message);
  return isCreatorAccountType(data?.account_type) ? ACCOUNT_TYPE_CREATOR : ACCOUNT_TYPE_USER;
}
