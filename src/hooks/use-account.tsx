import { createContext, useContext, type ReactNode } from "react";
import { authClient, type SessionUser } from "@/lib/auth-client";

export type AccountUser = SessionUser;
const AccountContext = createContext<{ user: AccountUser | null; loading: boolean }>({ user: null, loading: true });

export function AccountProvider({ children }: { children: ReactNode }) {
  const { data, isPending } = authClient.useSession();
  return <AccountContext.Provider value={{ user: data?.user ?? null, loading: isPending }}>{children}</AccountContext.Provider>;
}

export const useAccount = () => useContext(AccountContext);
