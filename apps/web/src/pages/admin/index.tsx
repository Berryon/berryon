import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { api } from "@/lib/api";
import { ROUTES } from "@/lib/routes";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BadgeCheck,
  ChevronLeft,
  ChevronRight,
  Gift,
  MessageSquare,
  Search,
  ShieldCheck,
  Users,
} from "lucide-react";
import { useState } from "react";
import { Navigate } from "react-router-dom";
import { toast } from "sonner";

// ── Admin check hook ────────────────────────────────────────────────────

function useAdminCheck() {
  return useQuery({
    queryKey: ["admin", "check"],
    queryFn: async () => {
      const res = await api.api.admin.check.$get();
      const json = await res.json();
      if (!json.success) return { isAdmin: false };
      return json.data;
    },
    retry: false,
  });
}

// ── Users tab ───────────────────────────────────────────────────────────

function UsersPanel() {
  const queryClient = useQueryClient();
  const [search, setSearch] = useState("");
  const [page, setPage] = useState(1);
  const [grantUserId, setGrantUserId] = useState("");
  const [grantAmount, setGrantAmount] = useState("");
  const [grantReason, setGrantReason] = useState("");

  const { data, isLoading } = useQuery({
    queryKey: ["admin", "users", page, search],
    queryFn: async () => {
      const params: Record<string, string> = {
        page: String(page),
        limit: "20",
      };
      if (search) params.search = search;
      const res = await api.api.admin.users.$get({ query: params });
      const json = await res.json();
      if (!json.success) throw new Error("Failed to fetch users");
      return json.data;
    },
  });

  const grantMutation = useMutation({
    mutationFn: async () => {
      const res = await api.api.admin.credits.grant.$post({
        json: {
          userId: grantUserId,
          amount: Number(grantAmount),
          reason: grantReason || "Admin grant",
        },
      });
      const json = await res.json();
      if (!json.success) throw new Error("Failed to grant credits");
      return json.data;
    },
    onSuccess: () => {
      toast.success("Credits granted successfully");
      setGrantUserId("");
      setGrantAmount("");
      setGrantReason("");
      queryClient.invalidateQueries({ queryKey: ["admin", "users"] });
    },
  });

  const totalPages = data ? Math.ceil(data.pagination.total / data.pagination.limit) : 1;

  return (
    <div className="space-y-6">
      {/* Search */}
      <div className="flex items-center gap-2">
        <div className="relative flex-1">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
          <Input
            placeholder="Search by name or email..."
            value={search}
            onChange={(e) => {
              setSearch(e.target.value);
              setPage(1);
            }}
            className="pl-10"
          />
        </div>
      </div>

      {/* Users table */}
      <Card>
        <CardContent className="p-0">
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead className="border-b bg-muted/50">
                <tr>
                  <th className="px-4 py-3 text-left font-medium">Name</th>
                  <th className="px-4 py-3 text-left font-medium">Email</th>
                  <th className="px-4 py-3 text-right font-medium">Credits</th>
                  <th className="px-4 py-3 text-left font-medium">Tier</th>
                  <th className="px-4 py-3 text-left font-medium">Joined</th>
                </tr>
              </thead>
              <tbody>
                {isLoading ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                      Loading...
                    </td>
                  </tr>
                ) : data?.users.length === 0 ? (
                  <tr>
                    <td colSpan={5} className="px-4 py-8 text-center text-muted-foreground">
                      No users found
                    </td>
                  </tr>
                ) : (
                  data?.users.map((u) => (
                    <tr key={u.id} className="border-b last:border-0 hover:bg-muted/30">
                      <td className="px-4 py-3 font-medium">{u.name}</td>
                      <td className="px-4 py-3 text-muted-foreground">{u.email}</td>
                      <td className="px-4 py-3 text-right font-mono">{u.credits}</td>
                      <td className="px-4 py-3">
                        <span className="rounded-full bg-muted px-2 py-0.5 text-xs capitalize">
                          {u.subscriptionTier}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {new Date(u.createdAt).toLocaleDateString()}
                      </td>
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        </CardContent>
      </Card>

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">
            Total: {data?.pagination.total ?? 0} users
          </p>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="icon"
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="text-sm">
              {page} / {totalPages}
            </span>
            <Button
              variant="outline"
              size="icon"
              disabled={page >= totalPages}
              onClick={() => setPage(page + 1)}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}

      {/* Grant Credits */}
      <Card>
        <CardHeader>
          <div className="flex items-center gap-2">
            <Gift className="h-5 w-5" />
            <CardTitle className="text-lg">Grant Credits</CardTitle>
          </div>
          <CardDescription>Manually award credits to a user</CardDescription>
        </CardHeader>
        <CardContent>
          <div className="grid gap-4 sm:grid-cols-4">
            <div className="space-y-2">
              <Label>User ID</Label>
              <Input
                value={grantUserId}
                onChange={(e) => setGrantUserId(e.target.value)}
                placeholder="user-id"
              />
            </div>
            <div className="space-y-2">
              <Label>Amount</Label>
              <Input
                type="number"
                value={grantAmount}
                onChange={(e) => setGrantAmount(e.target.value)}
                placeholder="100"
                min={1}
              />
            </div>
            <div className="space-y-2">
              <Label>Reason</Label>
              <Input
                value={grantReason}
                onChange={(e) => setGrantReason(e.target.value)}
                placeholder="Compensation"
              />
            </div>
            <div className="flex items-end">
              <Button
                onClick={() => grantMutation.mutate()}
                disabled={!grantUserId || !grantAmount || grantMutation.isPending}
              >
                {grantMutation.isPending ? "Granting..." : "Grant"}
              </Button>
            </div>
          </div>
        </CardContent>
      </Card>
    </div>
  );
}

// ── Feedback tab ────────────────────────────────────────────────────────

const STATUS_OPTIONS = ["open", "in_progress", "resolved", "closed"] as const;
const STATUS_COLORS: Record<string, string> = {
  open: "bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200",
  in_progress: "bg-blue-100 text-blue-800 dark:bg-blue-900 dark:text-blue-200",
  resolved: "bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200",
  closed: "bg-gray-100 text-gray-800 dark:bg-gray-900 dark:text-gray-200",
};

function FeedbackPanel() {
  const queryClient = useQueryClient();
  const [page, setPage] = useState(1);
  const [statusFilter, setStatusFilter] = useState<string | undefined>(undefined);

  const { data, isLoading } = useQuery({
    queryKey: ["admin", "feedback", page, statusFilter],
    queryFn: async () => {
      const params: Record<string, string> = {
        page: String(page),
        limit: "20",
      };
      if (statusFilter) params.status = statusFilter;
      const res = await api.api.admin.feedback.$get({ query: params });
      const json = await res.json();
      if (!json.success) throw new Error("Failed to fetch feedback");
      return json.data;
    },
  });

  const updateMutation = useMutation({
    mutationFn: async ({ id, status }: { id: string; status: string }) => {
      const res = await api.api.admin.feedback[":id"].$patch({
        param: { id },
        json: { status },
      });
      const json = await res.json();
      if (!json.success) throw new Error("Failed to update feedback");
      return json.data;
    },
    onSuccess: () => {
      toast.success("Feedback updated");
      queryClient.invalidateQueries({ queryKey: ["admin", "feedback"] });
    },
  });

  const totalPages = data ? Math.ceil(data.pagination.total / data.pagination.limit) : 1;

  return (
    <div className="space-y-4">
      {/* Status filter */}
      <div className="flex items-center gap-2">
        <Button
          variant={statusFilter === undefined ? "default" : "outline"}
          size="sm"
          onClick={() => {
            setStatusFilter(undefined);
            setPage(1);
          }}
        >
          All
        </Button>
        {STATUS_OPTIONS.map((s) => (
          <Button
            key={s}
            variant={statusFilter === s ? "default" : "outline"}
            size="sm"
            onClick={() => {
              setStatusFilter(s);
              setPage(1);
            }}
          >
            {s.replace("_", " ")}
          </Button>
        ))}
      </div>

      {/* Feedback list */}
      {isLoading ? (
        <div className="py-8 text-center text-muted-foreground">Loading...</div>
      ) : data?.records.length === 0 ? (
        <div className="py-8 text-center text-muted-foreground">No feedback found</div>
      ) : (
        <div className="space-y-3">
          {data?.records.map((fb) => (
            <Card key={fb.id}>
              <CardContent className="flex items-start gap-4 pt-4">
                <div className="flex-1 space-y-1">
                  <div className="flex items-center gap-2">
                    <span className="rounded bg-muted px-1.5 py-0.5 text-xs font-medium capitalize">
                      {fb.type}
                    </span>
                    <span
                      className={`rounded px-1.5 py-0.5 text-xs font-medium capitalize ${STATUS_COLORS[fb.status] || ""}`}
                    >
                      {fb.status.replace("_", " ")}
                    </span>
                    <span className="text-xs text-muted-foreground">
                      {new Date(fb.createdAt).toLocaleString()}
                    </span>
                  </div>
                  <p className="text-sm">{fb.message}</p>
                  {fb.adminNotes && (
                    <p className="text-xs text-muted-foreground">Admin: {fb.adminNotes}</p>
                  )}
                </div>
                <div className="flex items-center gap-1">
                  {STATUS_OPTIONS.filter((s) => s !== fb.status).map((s) => (
                    <Button
                      key={s}
                      variant="ghost"
                      size="sm"
                      className="text-xs"
                      onClick={() => updateMutation.mutate({ id: fb.id, status: s })}
                      disabled={updateMutation.isPending}
                    >
                      {s === "resolved" ? <BadgeCheck className="mr-1 h-3 w-3" /> : null}
                      {s.replace("_", " ")}
                    </Button>
                  ))}
                </div>
              </CardContent>
            </Card>
          ))}
        </div>
      )}

      {/* Pagination */}
      {totalPages > 1 && (
        <div className="flex items-center justify-between">
          <p className="text-sm text-muted-foreground">Total: {data?.pagination.total ?? 0}</p>
          <div className="flex items-center gap-2">
            <Button
              variant="outline"
              size="icon"
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
            >
              <ChevronLeft className="h-4 w-4" />
            </Button>
            <span className="text-sm">
              {page} / {totalPages}
            </span>
            <Button
              variant="outline"
              size="icon"
              disabled={page >= totalPages}
              onClick={() => setPage(page + 1)}
            >
              <ChevronRight className="h-4 w-4" />
            </Button>
          </div>
        </div>
      )}
    </div>
  );
}

// ── Main Admin Page ─────────────────────────────────────────────────────

export function AdminPage() {
  const { data, isLoading } = useAdminCheck();

  if (isLoading) {
    return (
      <div className="flex min-h-[50vh] items-center justify-center">
        <div className="text-muted-foreground">Checking access...</div>
      </div>
    );
  }

  if (!data?.isAdmin) {
    return <Navigate to={ROUTES.HOME} replace />;
  }

  return (
    <div className="mx-auto max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex items-center gap-3">
        <ShieldCheck className="h-7 w-7" />
        <div>
          <h1 className="text-3xl font-bold">Admin Dashboard</h1>
          <p className="text-muted-foreground">Manage users, credits, and feedback</p>
        </div>
      </div>

      <Tabs defaultValue="users">
        <TabsList>
          <TabsTrigger value="users" className="gap-2">
            <Users className="h-4 w-4" />
            Users
          </TabsTrigger>
          <TabsTrigger value="feedback" className="gap-2">
            <MessageSquare className="h-4 w-4" />
            Feedback
          </TabsTrigger>
        </TabsList>

        <TabsContent value="users" className="mt-6">
          <UsersPanel />
        </TabsContent>

        <TabsContent value="feedback" className="mt-6">
          <FeedbackPanel />
        </TabsContent>
      </Tabs>
    </div>
  );
}
