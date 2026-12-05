import assert from "node:assert/strict";
import test, { after, afterEach } from "node:test";
import type { AgentQuestion } from "@repo/shared";
import { installDomTestGlobals } from "@/lib/dom-test-setup";

const dom = installDomTestGlobals();
const React = await import("react");
const { act, cleanup, fireEvent, render, waitFor } = await import("@testing-library/react");
const { EditorContext, createShapeId } = await import("tldraw");
const { createInstance } = await import("i18next");
const { I18nextProvider } = await import("react-i18next");
const { chat: en } = await import("@/locales/en/canvas-chat");
const { chat: zh } = await import("@/locales/zh-CN/canvas-chat");
const { useAgentStore } = await import("@/stores/use-agent-store");
const { useAIStore } = await import("@/stores/use-ai-store");
const { AgentQuestionCard } = await import("./agent-question-card");
const { AgentQuestionCanvasPicker } = await import("./agent-question-canvas-picker");

const i18n = createInstance();
await i18n.init({
  lng: "en",
  resources: { en: { canvas: { chat: en } } },
  interpolation: { escapeValue: false },
});

afterEach(() => {
  cleanup();
  useAgentStore.setState({ activeProjectId: null, editorRef: null, isWorking: false });
  useAIStore.setState({ projectId: null });
});
after(() => dom.restore());

const projectId = "9ba3b14d-434c-49a4-a2c9-d097b564c5b9";
const image = {
  id: "coast",
  shapeId: createShapeId("coast"),
  url: "https://cdn.example.com/coast.webp",
  label: "Coast",
};

function pending(question: AgentQuestion["question"]): AgentQuestion {
  return {
    id: "63cf8f2e-92f1-4bf0-81da-0d9e20cbd65d",
    runId: "92370a62-d3a4-4c64-ad59-60545b94be7e",
    toolCallId: "ask-user-1",
    status: "pending",
    question,
  };
}

function questionCard(
  props: React.ComponentProps<typeof AgentQuestionCard>,
  editor?: React.ComponentProps<typeof EditorContext.Provider>["value"],
) {
  return (
    <I18nextProvider i18n={i18n}>
      <AgentQuestionCard {...props} />
      {editor && (
        <EditorContext.Provider value={editor}>
          <AgentQuestionCanvasPicker />
        </EditorContext.Provider>
      )}
    </I18nextProvider>
  );
}

test("text validation stays in the card, and a busy or answered question cannot send twice", () => {
  const question = pending({ kind: "text", prompt: "What size should the result be?" });
  const answers: unknown[] = [];
  function TextFlow() {
    const [answer, setAnswer] = React.useState<string | string[]>();
    return questionCard({
      question,
      busy: answer !== undefined,
      onAnswer: (_, reply) => {
        answers.push(reply);
        setAnswer(reply);
      },
    });
  }
  const view = render(<TextFlow />);
  const submit = view.getByRole("button", { name: "Continue" });
  fireEvent.click(submit);
  const input = view.getByRole("textbox", { name: "What size should the result be?" });
  assert.equal(input.getAttribute("aria-invalid"), "true");
  assert.ok(document.activeElement === input);
  assert.ok(view.getByText(en.question.requireText));

  fireEvent.change(input, { target: { value: "  1024 × 1024  " } });
  fireEvent.click(submit);
  fireEvent.click(submit);
  assert.deepEqual(answers, ["1024 × 1024"]);
  assert.ok(view.getByText(en.question.sending));

  view.rerender(
    questionCard({ question: { ...question, status: "answered", answer: "1024 × 1024" } }),
  );
  assert.ok(view.getByText("Answered: 1024 × 1024"));
  assert.equal(view.queryByRole("textbox"), null);
  assert.equal(view.queryByRole("button"), null);
});

test("single answers submit directly and multiple choices validate and keep presentation order", () => {
  const answers: unknown[] = [];
  const onAnswer = (_: AgentQuestion, answer: string | string[]) => answers.push(answer);
  const multiple = pending({
    kind: "multiple",
    prompt: "Choose colors",
    options: ["White", "Black"],
  });
  const view = render(questionCard({ question: multiple, onAnswer }));
  fireEvent.click(view.getByRole("button", { name: "Continue" }));
  assert.ok(view.getByText(en.question.requireChoice));
  fireEvent.click(view.getByRole("checkbox", { name: "Black" }));
  fireEvent.click(view.getByRole("checkbox", { name: "White" }));
  assert.deepEqual(answers, []);
  fireEvent.click(view.getByRole("button", { name: "Continue" }));
  assert.deepEqual(answers, [["White", "Black"]]);

  const single = pending({
    kind: "single",
    prompt: "Choose one",
    options: ["Portrait", "Landscape"],
  });
  view.rerender(questionCard({ question: single, onAnswer, error: en.question.requestFailed }));
  assert.ok(view.getByText(en.question.requestFailed));
  fireEvent.click(view.getByRole("button", { name: "Landscape" }));
  assert.deepEqual(answers, [["White", "Black"], "Landscape"]);
});

test("no eligible images leaves explicit cancellation available in both locales", () => {
  const question = pending({ kind: "image", prompt: "Which image should I edit?", candidates: [] });
  const canceled: string[] = [];
  const view = render(questionCard({ question, onCancel: ({ id }) => canceled.push(id) }));
  assert.deepEqual(Object.keys(en.question).sort(), Object.keys(zh.question).sort());
  assert.ok(view.getByText(en.question.noImages));
  assert.equal(view.queryByRole("button", { name: "Choose on canvas" }), null);
  fireEvent.click(view.getByRole("button", { name: "Cancel task" }));
  assert.deepEqual(canceled, [question.id]);
});

test("canvas targets match question shape and version; Escape preserves the unanswered question", async () => {
  const shape = { id: image.shapeId, type: "image", props: { assetId: "asset:coast" }, meta: {} };
  let hit: { id: string } = { id: "shape:other" };
  let currentUrl = image.url;
  const editor = {
    getShape: (id: string) => (id === shape.id ? shape : undefined),
    getAsset: () => ({ props: { src: currentUrl } }),
    getShapeAtPoint: () => hit,
    isShapeInPage: () => true,
    isShapeHidden: () => false,
    screenToPage: (point: unknown) => point,
  } as unknown as NonNullable<React.ComponentProps<typeof EditorContext.Provider>["value"]>;
  useAgentStore.setState({ activeProjectId: projectId, editorRef: editor });
  useAIStore.setState({ projectId });
  const question = pending({ kind: "image", prompt: "Which image?", candidates: [image] });
  const answers: unknown[] = [];
  const refreshed: string[] = [];
  const view = render(
    questionCard(
      {
        question,
        onAnswer: (_, answer) => answers.push(answer),
        onRefresh: ({ id }) => refreshed.push(id),
      },
      editor,
    ),
  );

  const open = view.getByRole("button", { name: "Choose on canvas" });
  fireEvent.click(open);
  assert.ok(document.activeElement === view.getByRole("button", { name: "Back to question" }));
  const clickCanvas = () => {
    const hitSurface = view.container.querySelector("div.cursor-crosshair");
    assert.ok(hitSurface);
    fireEvent.pointerDown(hitSurface, { isPrimary: true, button: 0, pointerType: "mouse" });
  };
  clickCanvas();
  assert.deepEqual(answers, []);
  assert.ok(view.getByText(en.question.canvasMiss));
  assert.deepEqual(refreshed, []);

  fireEvent.keyDown(window, { key: "Escape" });
  await waitFor(() => assert.ok(document.activeElement === open));
  assert.equal(view.queryByRole("button", { name: "Back to question" }), null);

  fireEvent.click(open);
  hit = shape;
  currentUrl = "https://cdn.example.com/revision.webp";
  clickCanvas();
  assert.deepEqual(answers, []);
  assert.ok(view.getByText(en.question.candidateUnavailable));
  assert.equal(view.queryByRole("button", { name: "Back to question" }), null);
  assert.deepEqual(refreshed, [question.id]);

  fireEvent.click(view.getByRole("button", { name: "Coast" }));
  assert.ok(view.getByText(en.question.candidateUnavailable));
  assert.deepEqual(answers, []);
  assert.deepEqual(refreshed, [question.id, question.id]);
  currentUrl = image.url;
  fireEvent.click(open);
  hit = shape;
  clickCanvas();
  assert.deepEqual(answers, [image.id]);
  assert.equal(view.queryByRole("button", { name: "Back to question" }), null);

  fireEvent.click(open);
  act(() => useAIStore.setState({ projectId: "new-project" }));
  assert.equal(view.queryByRole("button", { name: "Back to question" }), null);
  fireEvent.click(view.getByRole("button", { name: "Coast" }));
  assert.deepEqual(answers, [image.id]);
  assert.deepEqual(refreshed, [question.id, question.id]);
});
