import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { ROUTES } from "@/lib/routes";

const dom = installDomTestGlobals();
const { cleanup, render } = await import("@testing-library/react");
const { MemoryRouter, Route, Routes } = await import("react-router");
const { VideoWorkspaceGate } = await import("./video-workspace-gate");

afterEach(cleanup);
after(() => dom.restore());

function renderGate(user: { id?: string; isAdmin?: boolean } | undefined, pending: boolean) {
  return render(
    <MemoryRouter initialEntries={[ROUTES.FLOW_SHOWCASES]}>
      <Routes>
        <Route
          path={ROUTES.FLOW_SHOWCASES}
          element={
            <VideoWorkspaceGate
              user={user}
              pending={pending}
              fallback={<p data-testid="skeleton">loading</p>}
            >
              <p data-testid="gallery">gallery</p>
            </VideoWorkspaceGate>
          }
        />
        <Route path={ROUTES.HOME} element={<p data-testid="home">home</p>} />
      </Routes>
    </MemoryRouter>,
  );
}

test("ordinary users and admins with confirmed profiles see the page", () => {
  for (const isAdmin of [false, true]) {
    const view = renderGate({ id: "user", isAdmin }, false);
    assert.ok(view.queryByTestId("gallery"));
    assert.equal(view.queryByTestId("home"), null);
    view.unmount();
  }
});

test("nothing but the fallback renders while the profile loads", () => {
  const view = renderGate(undefined, true);
  assert.ok(view.queryByTestId("skeleton"));
  assert.equal(view.queryByTestId("gallery"), null);
  assert.equal(view.queryByTestId("home"), null);
});

test("missing profile IDs and failed profile loads redirect to the app home", () => {
  for (const user of [{ isAdmin: true }, { id: "" }, {}, undefined]) {
    const view = renderGate(user, false);
    assert.ok(view.queryByTestId("home"));
    assert.equal(view.queryByTestId("gallery"), null);
    view.unmount();
  }
});

test("a pending identity check overrides a previous admin profile", () => {
  const view = renderGate({ id: "user", isAdmin: true }, true);
  assert.ok(view.queryByTestId("skeleton"));
  assert.equal(view.queryByTestId("gallery"), null);
});
