import { Bug, Chat, ListBullets, Pulse, Robot, ShieldCheck, Users } from "@phosphor-icons/react";
import { useQuery } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Navigate } from "react-router";
import { AppContentShell } from "@/components/layout/app-content-shell";
import { Button } from "@/components/ui/button";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { adminQueryKeys } from "@/lib/admin-query-cache";
import { api } from "@/lib/api";
import { useSession } from "@/lib/auth-client";
import { ROUTES } from "@/lib/routes";
import { captureException } from "@/lib/sentry";
import { AgentConversationsPanel } from "./agent-conversations-panel";
import { AgentHealthPanel } from "./agent-health-panel";
import { FeedbackPanel } from "./feedback-panel";
import { SecurityEventsPanel } from "./security-events-panel";
import { TaskLogsPanel } from "./task-logs-panel";
import { UsersPanel } from "./users-panel";

function useAdminCheck(userId: string | undefined) {
  return useQuery({
    queryKey: adminQueryKeys.check(userId),
    queryFn: async () => {
      const res = await api.api.admin.check.$get();
      const json = await res.json();
      if (!json.success) return { isAdmin: false };
      return json.data;
    },
    enabled: Boolean(userId),
    retry: false,
  });
}

function ErrorButton() {
  const { t } = useTranslation("admin");

  return (
    <Button
      type="button"
      variant="destructive"
      size="sm"
      onClick={() => {
        const error = new Error("This is your first error!");
        captureException(error);
        throw error;
      }}
    >
      <Bug className="h-4 w-4" />
      {t("page.sentryTest")}
    </Button>
  );
}

export function AdminPage() {
  const { data: session, isPending, isRefetching, error } = useSession();
  const isSessionPending = isPending || isRefetching;
  const userId = isSessionPending || error ? undefined : session?.user.id;
  const { data, isLoading } = useAdminCheck(userId);
  const { t } = useTranslation("admin");

  if (isSessionPending || (userId && isLoading)) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <div className="text-muted-foreground">{t("page.checkingAccess")}</div>
      </div>
    );
  }

  if (!userId || !data?.isAdmin) {
    return <Navigate to={ROUTES.HOME} replace />;
  }

  return (
    <AppContentShell as="div" className="space-y-6" maxWidth="6xl">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex items-center gap-3">
          <ShieldCheck className="h-7 w-7" />
          <div>
            <h1 className="text-3xl font-bold">{t("page.title")}</h1>
            <p className="text-muted-foreground">{t("page.description")}</p>
          </div>
        </div>
        <ErrorButton />
      </div>

      <Tabs defaultValue="users">
        <TabsList className="h-auto max-w-full justify-start overflow-x-auto">
          <TabsTrigger value="users" className="gap-2">
            <Users className="h-4 w-4" />
            {t("page.tabs.users")}
          </TabsTrigger>
          <TabsTrigger value="feedback" className="gap-2">
            <Chat className="h-4 w-4" />
            {t("page.tabs.feedback")}
          </TabsTrigger>
          <TabsTrigger value="agent-conversations" className="gap-2">
            <Robot className="h-4 w-4" />
            {t("page.tabs.agentConversations")}
          </TabsTrigger>
          <TabsTrigger value="agent-health" className="gap-2">
            <Pulse className="size-4" />
            {t("page.tabs.agentHealth")}
          </TabsTrigger>
          <TabsTrigger value="task-logs" className="gap-2">
            <ListBullets className="h-4 w-4" />
            {t("page.tabs.taskLogs")}
          </TabsTrigger>
        </TabsList>

        <TabsContent value="users" className="mt-6">
          <UsersPanel />
        </TabsContent>

        <TabsContent value="feedback" className="mt-6">
          <FeedbackPanel />
        </TabsContent>

        <TabsContent value="agent-conversations" className="mt-6">
          <AgentConversationsPanel />
        </TabsContent>

        <TabsContent value="agent-health" className="mt-6">
          <AgentHealthPanel key={userId} userId={userId} />
        </TabsContent>
        <TabsContent value="task-logs" className="mt-6">
          <Tabs defaultValue="tasks">
            <TabsList>
              <TabsTrigger value="tasks">{t("page.tabs.taskLogs")}</TabsTrigger>
              <TabsTrigger value="security">{t("security.title")}</TabsTrigger>
            </TabsList>
            <TabsContent value="tasks">
              <TaskLogsPanel />
            </TabsContent>
            <TabsContent value="security">
              <SecurityEventsPanel />
            </TabsContent>
          </Tabs>
        </TabsContent>
      </Tabs>
    </AppContentShell>
  );
}
