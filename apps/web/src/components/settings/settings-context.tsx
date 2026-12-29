import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { useLocation, useNavigate } from "react-router";
import { env } from "@/env";
import { registerApiKeySettings } from "@/lib/api-keys";
import { useSession } from "@/lib/auth-client";
import { useDesktopAccountStore } from "@/lib/desktop-account";
import { SettingsModal, type SettingsTab } from "./settings-modal";

interface SettingsContextValue {
  openSettingsModal: (tab?: SettingsTab) => void;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);
// Bridge for tldraw injected components and portals that can render outside this React context.
let externalOpenSettingsModal: ((tab?: SettingsTab) => void) | null = null;

export function SettingsProvider({ children }: { children: ReactNode }) {
  const location = useLocation();
  const { data: session } = useSession();
  const navigate = useNavigate();
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<SettingsTab>("account");

  const signedOut = useDesktopAccountStore(
    ({ account }) => account?.required === true && account.status === "signed_out",
  );
  if (signedOut && isOpen) setIsOpen(false);

  const openSettingsModal = useCallback((tab: SettingsTab = "account") => {
    setActiveTab(tab === "byok" && !env.VITE_SELF_HOST_MODE ? "account" : tab);
    setIsOpen(true);
  }, []);

  const value = useMemo(() => ({ openSettingsModal }), [openSettingsModal]);

  useEffect(() => registerApiKeySettings(() => openSettingsModal("byok")), [openSettingsModal]);

  useEffect(() => {
    externalOpenSettingsModal = openSettingsModal;
    return () => {
      if (externalOpenSettingsModal === openSettingsModal) {
        externalOpenSettingsModal = null;
      }
    };
  }, [openSettingsModal]);

  useEffect(() => {
    const params = new URLSearchParams(location.search);
    const tab = params.get("tab");
    if (tab !== "billing" && tab !== "account" && (tab !== "usage" || env.VITE_SELF_HOST_MODE)) {
      return;
    }

    openSettingsModal(tab);
    params.delete("tab");
    const search = params.toString();
    navigate(
      {
        pathname: location.pathname,
        search: search ? `?${search}` : "",
        hash: location.hash,
      },
      { replace: true },
    );
  }, [location.hash, location.pathname, location.search, navigate, openSettingsModal]);

  return (
    <SettingsContext.Provider value={value}>
      {children}
      <SettingsModal
        key={session?.user.id}
        open={isOpen}
        onOpenChange={setIsOpen}
        activeTab={activeTab}
        onTabChange={setActiveTab}
      />
    </SettingsContext.Provider>
  );
}

export function useSettingsModal() {
  const context = useContext(SettingsContext);
  if (!context) {
    throw new Error(
      "useSettingsModal must be used within a SettingsProvider. For tldraw injected components or portals, use the openSettingsModal() bridge instead.",
    );
  }
  return context;
}

export function openSettingsModal(tab?: SettingsTab) {
  externalOpenSettingsModal?.(tab);
}

export type { SettingsTab };
