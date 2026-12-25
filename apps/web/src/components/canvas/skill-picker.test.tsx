import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const { cleanup, fireEvent, render } = await import("@testing-library/react");
const { QueryClient, QueryClientProvider } = await import("@tanstack/react-query");
const { SkillPicker } = await import("./skill-picker");
afterEach(cleanup);
after(() => dom.restore());

test("IME candidates own arrow and Enter keys until composition ends", async () => {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
  client.setQueryData(
    ["agent", "official-skills"],
    ["first", "second"].map((id) => ({
      id,
      title: id,
      description: id,
      version: 1,
      inputs: [],
      slots: [],
      samples: [],
    })),
  );
  const selected: string[] = [];
  const { findByRole } = render(
    <QueryClientProvider client={client}>
      <SkillPicker open onSelect={(skill) => selected.push(skill.skillId)} />
    </QueryClientProvider>,
  );
  const search = await findByRole("textbox");
  for (const options of [{ isComposing: true }, { keyCode: 229 }]) {
    for (const key of ["ArrowDown", "Enter"]) {
      const event = new KeyboardEvent("keydown", { key, bubbles: true, cancelable: true });
      Object.defineProperties(event, Object.getOwnPropertyDescriptors(options));
      fireEvent(search, event);
      assert.equal(event.defaultPrevented, false);
      assert.deepEqual(selected, []);
    }
  }
  fireEvent.keyDown(search, { key: "Enter" });
  assert.deepEqual(selected, ["first"]);
  fireEvent.keyDown(search, { key: "ArrowDown" });
  fireEvent.keyDown(search, { key: "Enter" });
  assert.deepEqual(selected, ["first", "second"]);
});

test("a poster preview stays separate from the applied skill until confirmation", async () => {
  const client = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity } } });
  const ids = ["retro-duotone-print", "swiss-experimental-grid"];
  client.setQueryData(
    ["agent", "official-skills"],
    ids.map((id) => ({
      id,
      title: id,
      version: "v1",
      description: id,
      category: "style",
      inputs: [],
      samples: [],
      slots: [],
    })),
  );
  const selected: string[] = [];
  const view = render(
    <QueryClientProvider client={client}>
      <SkillPicker
        open
        committedSkillId={ids[1]}
        onSelect={(skill) => selected.push(skill.skillId)}
      />
    </QueryClientProvider>,
  );
  const original = await view.findByRole("button", { pressed: true });
  assert.equal(original.getAttribute("aria-pressed"), "true");
  fireEvent.click(view.getByRole("button", { pressed: false }));
  assert.deepEqual(selected, []);
  assert.equal(original.getAttribute("aria-pressed"), "true");
  const images = document.querySelectorAll("[data-skill-picker-preview] img");
  assert.equal(images.length, 2);
  for (const img of images) {
    assert.match(img.getAttribute("src") ?? "", /retro-duotone-print/);
    assert.ok(img.classList.contains("object-contain"));
  }
  const confirm = document.querySelector("[data-skill-picker-confirm] button");
  assert.ok(confirm);
  fireEvent.click(confirm);
  assert.deepEqual(selected, ["retro-duotone-print"]);
});
