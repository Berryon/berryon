import { useDesktopAccount } from "@/lib/desktop-account";

export function useBalance(user: { balanceMicroUsd?: number } | undefined): number | undefined {
  const account = useDesktopAccount();
  if (account?.aiSource === "cloud") return account.balanceMicroUsd ?? undefined;
  return user?.balanceMicroUsd;
}
