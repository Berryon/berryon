import { type ReactNode, createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";
import { useModalBridge } from "@/components/modal-bridge/modal-bridge-context";
import { type SettingsTab, SettingsModal } from "./settings-modal";

interface SettingsContextValue {
  openSettingsModal: (tab?: SettingsTab) => void;
}

const SettingsContext = createContext<SettingsContextValue | null>(null);

export function SettingsProvider({ children }: { children: ReactNode }) {
  const [isOpen, setIsOpen] = useState(false);
  const [activeTab, setActiveTab] = useState<SettingsTab>("account");
  const { registerOpenSettingsUsage, openPricingModal, getZIndex } = useModalBridge();

  const openSettingsModal = useCallback((tab: SettingsTab = "account") => {
    setActiveTab(tab);
    setIsOpen(true);
  }, []);

  useEffect(() => {
    registerOpenSettingsUsage(() => openSettingsModal("usage"));
  }, [registerOpenSettingsUsage, openSettingsModal]);

  const handleOpenPricingModal = useCallback(() => {
    openPricingModal();
  }, [openPricingModal]);

  const value = useMemo(() => ({ openSettingsModal }), [openSettingsModal]);

  return (
    <SettingsContext.Provider value={value}>
      {children}
      <SettingsModal
        open={isOpen}
        onOpenChange={setIsOpen}
        activeTab={activeTab}
        onTabChange={setActiveTab}
        onOpenPricingModal={handleOpenPricingModal}
        zIndex={getZIndex("settings")}
      />
    </SettingsContext.Provider>
  );
}

export function useSettingsModal() {
  const context = useContext(SettingsContext);
  if (!context) {
    throw new Error("useSettingsModal must be used within a SettingsProvider");
  }
  return context;
}

export type { SettingsTab };
