import type { NodeFlowDocument, NodeFlowNode } from "@repo/shared";

export type FlowAgentSuggestionKey =
  | "consistency"
  | "night"
  | "closing"
  | "animate"
  | "fromText"
  | "voiceover"
  | "nextStep"
  | "brief"
  | "titles"
  | "finishFilm"
  | "tightenFilm"
  | "filmMusic";

export interface FlowAgentSuggestion {
  key: FlowAgentSuggestionKey;
  node?: Pick<NodeFlowNode, "id" | "title" | "type">;
}

export function flowAgentSuggestions(
  document: NodeFlowDocument,
  inFilm = false,
): FlowAgentSuggestion[] {
  if (inFilm) return [{ key: "finishFilm" }, { key: "tightenFilm" }, { key: "filmMusic" }];
  const nodes = new Map(document.nodes.map((node) => [node.id, node]));
  const feeds = (id: string, type: NodeFlowNode["type"]) =>
    document.edges.filter((edge) => edge.source === id && nodes.get(edge.target)?.type === type);
  const images = document.nodes.filter((node) => node.type === "image");
  const videos = document.nodes.filter((node) => node.type === "video");
  const texts = document.nodes.filter((node) => node.type === "text" && node.text?.trim());
  const plain = texts.find((node) => !node.shots);
  const hasCharacter = images.some((node) => feeds(node.id, "image").length > 1);
  const shots = images.filter((node) => feeds(node.id, "video").length > 0);
  const scene = shots[1] ?? shots[0] ?? videos[0] ?? images.at(-1);
  const still = images.find((node) => node.media && feeds(node.id, "video").length === 0);
  const choices: (FlowAgentSuggestion | false | undefined)[] = [
    hasCharacter && { key: "consistency" },
    scene && { key: "night", node: scene },
    (videos.length > 0 || shots.length > 0) && { key: "closing" },
    still && !hasCharacter && { key: "animate", node: still },
    plain && images.length === 0 && { key: "fromText", node: plain },
    videos.length > 0 && { key: "voiceover" },
    { key: "nextStep" },
    texts.length === 0 && { key: "brief" },
    { key: "titles" },
    { key: "brief" },
  ];
  const found = choices.filter((choice): choice is FlowAgentSuggestion => !!choice);
  return found
    .filter(({ key }, index) => found.findIndex((other) => other.key === key) === index)
    .slice(0, 3);
}
