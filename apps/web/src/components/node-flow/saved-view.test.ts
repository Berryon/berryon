import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { recallViewWidth, rememberViewWidth, shouldRefitSavedView } from "./saved-view";

const dom = installDomTestGlobals();
afterEach(() => localStorage.clear());
after(() => dom.restore());

const window = { width: 1470, height: 920 };
const column = (x: number, y = 100) => ({ x, y, width: 200, height: 300 });
const nodes = [column(0), column(400), column(800), column(1200)];
const overview = { x: 40, y: 0, zoom: 1 };
const refit = (input: Partial<Parameters<typeof shouldRefitSavedView>[0]>) =>
  shouldRefitSavedView({
    nodes,
    view: overview,
    window,
    savedWidth: null,
    stageWidth: 1070,
    ...input,
  });

test("a node the saved view showed in full may not end up behind a dock", () => {
  assert.equal(refit({}), true);
  assert.equal(refit({ stageWidth: 1470 }), false);
  assert.equal(refit({ nodes: nodes.slice(0, 3) }), false);
});

test("a place chosen beside the docked Agent is kept on every reopening", () => {
  assert.equal(refit({ savedWidth: 1070 }), false);
  assert.equal(refit({ savedWidth: 1070, stageWidth: 710 }), true);
});

test("a close-up stays, an empty view and a phone show the whole canvas", () => {
  assert.equal(refit({ view: { x: -300, y: -500, zoom: 3 } }), false);
  assert.equal(refit({ view: { x: 9000, y: 0, zoom: 1 } }), true);
  assert.equal(refit({ window: { width: 390, height: 844 }, stageWidth: 390 }), true);
  assert.equal(refit({ nodes: [] }), false);
});

test("the remembered width belongs to exactly one saved view", () => {
  rememberViewWidth("a", overview, 1070);
  assert.equal(recallViewWidth("a", { ...overview }), 1070);
  assert.equal(recallViewWidth("a", { ...overview, x: 90 }), null);
  assert.equal(recallViewWidth("b", overview), null);
  for (let index = 0; index < 40; index++) rememberViewWidth(`p${index}`, overview, 900);
  assert.equal(recallViewWidth("a", overview), null);
  localStorage.setItem("berryon:flow-view-widths", "{broken");
  assert.equal(recallViewWidth("p39", overview), null);
});
