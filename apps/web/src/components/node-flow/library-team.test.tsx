import assert from "node:assert/strict";
import test, { after, afterEach, beforeEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const requests: Array<{ url: string; body?: Record<string, unknown> }> = [];
let teams: Array<Record<string, unknown>> = [];
let assetsList: Array<Record<string, unknown>> = [];

globalThis.fetch = (async (input: RequestInfo | URL, init?: RequestInit) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url;
  const body = init?.body ? (JSON.parse(String(init.body)) as Record<string, unknown>) : undefined;
  requests.push({ url, body });
  const send = (data: unknown) =>
    new Response(JSON.stringify({ success: true, data }), {
      status: 200,
      headers: { "content-type": "application/json" },
    });
  if (url.includes("teams/list")) return send({ items: teams });
  if (url.includes("teams/create")) {
    const created = {
      id: "t2",
      name: body?.name ?? "Team",
      ownerUserId: "u1",
      role: "owner",
      memberCount: 1,
    };
    teams = [...teams, created];
    return send(created);
  }
  if (url.includes("teams/members/list"))
    return send({
      items: [
        { userId: "u1", name: "Owner User", email: "owner@example.com", role: "owner" },
        { userId: "u2", name: "Editor User", email: "editor@example.com", role: "editor" },
      ],
      role: teams[0]?.role ?? "owner",
    });
  if (url.includes("teams/members/add")) return send({ userId: "u3", role: body?.role });
  if (url.includes("teams/members/remove")) return send({ removed: true });
  if (url.includes("teams/delete")) return send({ deleted: true, assetCount: 0 });
  if (url.includes("folders/list")) return send([{ id: "f1", name: "Shots", parentId: null }]);
  if (url.includes("folders/create")) return send({ id: "f2", name: body?.name });
  if (url.includes("folders/update")) return send({ id: body?.folderId, name: body?.name });
  if (url.includes("folders/delete")) return send({ deleted: true });
  if (url.includes("assets/list")) return send({ items: assetsList, nextCursor: null });
  if (url.includes("assets/update"))
    return send({ id: body?.assetId, isFavorite: body?.isFavorite });
  if (url.includes("copy-to-canvas"))
    return send({
      id: "copy1",
      mediaType: "image",
      r2Url: "https://media.berryon.art/copy.png",
      width: 64,
      height: 64,
    });
  // Unknown endpoints fail loudly so a new un-stubbed call cannot pass silently.
  return new Response(JSON.stringify({ success: false, error: { message: "unstubbed" } }), {
    status: 501,
    headers: { "content-type": "application/json" },
  });
}) as typeof fetch;

const React = await import("react");
const { cleanup, fireEvent, render, screen, waitFor } = await import("@testing-library/react");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { I18nextProvider } = await import("react-i18next");
const i18next = await import("i18next");
const { nodeFlow: nodeFlowEn } = await import("@/locales/en/node-flow");
const { NodeFlowLibraryTeam } = await import("./library-team");

const i18n = i18next.createInstance();
await i18n.init({
  lng: "en",
  fallbackLng: "en",
  defaultNS: "nodeFlow",
  resources: { en: { nodeFlow: nodeFlowEn } },
});

const inserted: unknown[] = [];
function renderTeam(role = "editor") {
  teams = [
    {
      id: "t1",
      name: "Studio",
      ownerUserId: "u1",
      role,
      memberCount: 2,
    },
  ];
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    React.createElement(
      QueryClientProvider,
      { client },
      React.createElement(
        I18nextProvider,
        { i18n },
        React.createElement(NodeFlowLibraryTeam, {
          ownerId: "u1",
          projectId: "p1",
          disabled: false,
          onInsert: (type: string, media: unknown, title: string) => {
            inserted.push({ type, media, title });
            return true;
          },
        } as never),
      ),
    ),
  );
}

beforeEach(() => {
  requests.length = 0;
  inserted.length = 0;
  assetsList = [
    {
      id: "a1",
      title: "Hero",
      type: "image",
      r2Url: "https://media.berryon.art/a1.png",
      folderId: null,
      isFavorite: false,
    },
  ];
  cleanup();
});
afterEach(() => cleanup());
after(() => dom.restore());

test("lists teams, folders and assets from the API", async () => {
  renderTeam();
  await waitFor(() => assert.ok(screen.getByText("Studio")));
  await waitFor(() => assert.ok(screen.getAllByText("Shots").length > 0));
  await waitFor(() =>
    assert.ok(
      screen.getByRole("button", {
        name: nodeFlowEn.library.insertAsset.replace("{{title}}", "Hero"),
      }),
    ),
  );
});

test("an owner can create a team", async () => {
  renderTeam("owner");
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.library.teamNew }));
  const input = await screen.findByRole("textbox", { name: nodeFlowEn.library.teamName });
  fireEvent.change(input, { target: { value: "New Studio" } });
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.library.teamCreate }));
  await waitFor(() =>
    assert.ok(
      requests.some(
        (request) => request.url.includes("teams/create") && request.body?.name === "New Studio",
      ),
    ),
  );
});

test("viewers see a read-only library", async () => {
  renderTeam("viewer");
  await waitFor(() => assert.ok(screen.getByText(nodeFlowEn.library.teamReadOnly)));
  const upload = screen.getByRole("button", { name: nodeFlowEn.library.teamUpload });
  assert.equal((upload as HTMLButtonElement).disabled, true);
  const folder = screen.getByRole("button", { name: nodeFlowEn.library.teamNewFolder });
  assert.equal((folder as HTMLButtonElement).disabled, true);
});

test("inserting copies the team asset into the canvas", async () => {
  renderTeam();
  const insert = await waitFor(() =>
    screen.getByRole("button", {
      name: nodeFlowEn.library.insertAsset.replace("{{title}}", "Hero"),
    }),
  );
  fireEvent.click(insert);
  await waitFor(() => assert.equal(inserted.length, 1));
  const copy = requests.find((request) => request.url.includes("copy-to-canvas"));
  assert.deepEqual(copy?.body, { assetId: "a1", projectId: "p1", teamId: "t1" });
  assert.deepEqual(inserted[0], {
    type: "image",
    media: {
      id: "copy1",
      url: "https://media.berryon.art/copy.png",
      width: 64,
      height: 64,
    },
    title: "Hero",
  });
});

test("favoriting a team asset sends the team scope", async () => {
  renderTeam();
  fireEvent.click(
    await waitFor(() => screen.getByRole("button", { name: nodeFlowEn.library.favoriteAdd })),
  );
  await waitFor(() =>
    assert.ok(
      requests.some(
        (request) =>
          request.url.includes("assets/update") &&
          request.body?.teamId === "t1" &&
          request.body?.assetId === "a1" &&
          request.body?.isFavorite === true,
      ),
    ),
  );
});

test("the owner deletes the team", async () => {
  renderTeam("owner");
  const deleteTeam = await screen.findByRole("button", { name: nodeFlowEn.library.teamDelete });
  const originalConfirm = globalThis.window.confirm;
  globalThis.window.confirm = () => true;
  try {
    fireEvent.click(deleteTeam);
    await waitFor(() =>
      assert.ok(
        requests.some(
          (request) => request.url.includes("teams/delete") && request.body?.teamId === "t1",
        ),
      ),
    );
  } finally {
    globalThis.window.confirm = originalConfirm;
  }
});

test("moving a folder to the root sends parentId null", async () => {
  renderTeam();
  fireEvent.click(await screen.findByRole("button", { name: nodeFlowEn.library.teamMoveFolder }));
  const target = await screen.findByRole("combobox", { name: nodeFlowEn.library.teamMoveFolder });
  fireEvent.change(target, { target: { value: "" } });
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.library.confirm }));
  await waitFor(() =>
    assert.ok(
      requests.some(
        (request) =>
          request.url.includes("folders/update") &&
          request.body?.teamId === "t1" &&
          request.body?.folderId === "f1" &&
          request.body?.parentId === null,
      ),
    ),
  );
});

test("creating a folder inside the selected folder sends parentId", async () => {
  renderTeam();
  fireEvent.click(await screen.findByRole("button", { name: /Shots/ }));
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.library.teamNewFolder }));
  fireEvent.change(screen.getByRole("textbox", { name: nodeFlowEn.library.folderName }), {
    target: { value: "Nested" },
  });
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.library.teamCreateFolder }));
  await waitFor(() =>
    assert.ok(
      requests.some(
        (request) =>
          request.url.includes("folders/create") &&
          request.body?.teamId === "t1" &&
          request.body?.name === "Nested" &&
          request.body?.parentId === "f1",
      ),
    ),
  );
});

test("renaming and deleting a team folder hits the team-scoped APIs", async () => {
  renderTeam();
  await waitFor(() =>
    assert.ok(screen.getByRole("button", { name: nodeFlowEn.library.renameFolder })),
  );
  const originalPrompt = globalThis.window.prompt;
  const originalConfirm = globalThis.window.confirm;
  globalThis.window.prompt = () => "Renamed";
  globalThis.window.confirm = () => true;
  try {
    fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.library.renameFolder }));
    await waitFor(() =>
      assert.ok(
        requests.some(
          (request) =>
            request.url.includes("folders/update") &&
            request.body?.teamId === "t1" &&
            request.body?.folderId === "f1" &&
            request.body?.name === "Renamed",
        ),
      ),
    );
    const deleteButtons = screen.getAllByRole("button", {
      name: nodeFlowEn.library.actions.delete,
    });
    fireEvent.click(deleteButtons[0]);
    await waitFor(() =>
      assert.ok(
        requests.some(
          (request) =>
            request.url.includes("folders/delete") &&
            request.body?.teamId === "t1" &&
            request.body?.folderId === "f1",
        ),
      ),
    );
  } finally {
    globalThis.window.prompt = originalPrompt;
    globalThis.window.confirm = originalConfirm;
  }
});

test("moving an asset selects a team folder", async () => {
  renderTeam();
  const picker = await waitFor(() =>
    screen.getByRole("combobox", { name: nodeFlowEn.library.chooseMoveFolder }),
  );
  fireEvent.change(picker, { target: { value: "f1" } });
  await waitFor(() =>
    assert.ok(
      requests.some(
        (request) =>
          request.url.includes("assets/update") &&
          request.body?.teamId === "t1" &&
          request.body?.assetId === "a1" &&
          request.body?.folderId === "f1",
      ),
    ),
  );
});

test("owners invite members from the members dialog", async () => {
  renderTeam("owner");
  const membersButton = await screen.findByRole("button", {
    name: nodeFlowEn.library.teamMembers,
  });
  await waitFor(() => assert.equal((membersButton as HTMLButtonElement).disabled, false));
  fireEvent.click(membersButton);
  await waitFor(() => assert.ok(screen.getByText("editor@example.com")));
  fireEvent.change(screen.getByRole("textbox", { name: nodeFlowEn.library.teamInviteEmail }), {
    target: { value: "new@example.com" },
  });
  fireEvent.change(screen.getByRole("combobox", { name: nodeFlowEn.library.teamInviteRole }), {
    target: { value: "editor" },
  });
  fireEvent.click(screen.getByRole("button", { name: nodeFlowEn.library.teamInviteSubmit }));
  await waitFor(() =>
    assert.ok(
      requests.some(
        (request) =>
          request.url.includes("teams/members/add") &&
          request.body?.email === "new@example.com" &&
          request.body?.role === "editor" &&
          request.body?.teamId === "t1",
      ),
    ),
  );
});
