import {
  type ReactNode,
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from "react";
import { SettingsModal, type SettingsTab } from "./settings-modal";

interface SettingsContextValue {
  openSettingsModal: (tab?: SettingsTab) => void;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);
// Bridge for tldraw injected components and portals that can render outside this React context.
let externalOpenSettingsModal: ((tab?: SettingsTab) => void) | null = null;

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<SettingsTab>("account");

  const openSettingsModal = useCallback((tab: SettingsTab = "account") => {
    setActiveTab(tab);
    setIsOpen(true);
  }, []);

  const value = useMemo(() => ({ openSettingsModal }), [openSettingsModal]);

  useEffect(() => {
    externalOpenSettingsModal = openSettingsModal;
    return () => {
      if (externalOpenSettingsModal === openSettingsModal) {
        externalOpenSettingsModal = null;
      }
    };
  }, [openSettingsModal]);

  return (
    <SettingsContext.Provider value={value}>
      {children}
      <SettingsModal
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
