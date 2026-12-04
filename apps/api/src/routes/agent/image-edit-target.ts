import { createHash } from "node:crypto";
import {
  type AgentQuestionCandidate,
  type AgentQuestionPrompt,
  MAX_AGENT_CONTEXT_SHAPES,
} from "@repo/shared";
import { GenerationTaskSubmissionError } from "../../lib/generation-task-service-helpers";
import { accessibleMediaResourceKeys, mediaResourceKey } from "../../lib/media-resource-access";
import {
  loadConversationImageRevisions,
  withConversationRevisions,
} from "./conversation-image-revisions";
import {
  previousDecompositionForRedo,
  requestsDecompositionRedo,
  resolveDecompositionMode,
} from "./decompose-intent";
import { loadDecompositionSource } from "./generation-task-context";
import { projectImageUploads } from "./image-edit-uploads";
import { revisionMentions } from "./image-revisions";
import { logoPlacementIntent } from "./logo-placement-intent";
import { pinMatchesBase, pinsForEdit, refersToEarlierPin } from "./pin-prompt";
import {
  type AgentReferenceCandidate,
  availableImageReferences,
  isReferenceUrlAllowedForProject,
  referenceShapeId,
} from "./prompt-messages";
import { loadQuestionCanvasContext } from "./question-canvas-context";
import type { EmitActionContext } from "./tool-execution";
import type { ToolUseAction } from "./tool-result";

export type ImageQuestionCandidate = AgentQuestionCandidate;
export type ImageQuestionContext = Pick<
  EmitActionContext,
  | "projectId"
  | "userId"
  | "canvasContext"
  | "referenceCatalog"
  | "imagePins"
  | "userMessage"
  | "currentEditRequest"
  | "referenceRecovery"
  | "taskSummaries"
  | "confirmedBriaChoice"
> & {
  questionState?: {
    currentEditRequest?: string;
    confirmedBriaChoice?: EmitActionContext["confirmedBriaChoice"];
    referenceRecovery?: { supportingResources?: string[] };
  };
};
type Choice = {
  ref: AgentReferenceCandidate;
  key: string;
  candidate: ImageQuestionCandidate;
  selected: boolean;
  originalUpload?: boolean;
};
type ImageTargetResult =
  | {
      tool: ToolUseAction;
      confirmed?: boolean;
      candidates?: ImageQuestionCandidate[];
      supportingOnly?: boolean;
    }
  | { question: Extract<AgentQuestionPrompt, { kind: "image" }> }
  | { error: string };

const EDIT =
  /\b(?:edit|revise|retouch|recolou?r|lighten|darken|remove|replace|crop|clean up|modify|change|alter|restore|reframe|resize|adapt)\b|\b(?:make|turn|convert)\s+(?:this|that|it|the\s+(?:original|image|photo))\b|另排|重新排版|(?:其他|其余).{0,6}(?:不动|不变)|改图|改色|改成|改为|修改|编辑|修图|移除|去掉|去除|换成|换为|调亮|调暗|把.{0,30}(?:换|改|调|变|转|修)/iu;
const NEW =
  /\b(?:create|generate|design|draw|make (?:a|an|me)|fresh|independent)\b|生成|新建|全新|画一|做一张|做一个|设计一/iu;
const ORIGINAL =
  /\b(?:original|first|earliest)\b.{0,35}\bupload(?:ed)?\b|\bupload(?:ed)?\b.{0,25}\boriginal\b|(?:最初|最早|最先|最开始|第[一1]|原[始图]).{0,15}上传|上传.{0,14}(?:原图|原始|最早|第一)/iu;
const HISTORICAL_TARGET =
  /(?:\b(?:edit|use|revise|restore)\b.{0,24}\b(?:original|earlier|previous|initial)\s+(?:image|photo|upload|version)\b|(?:编辑|用|改|处理).{0,12}(?:原图|旧版|初稿|之前的图))/iu;
const HISTORICAL_IMAGE =
  /\b(?:original|earlier|previous|initial)\s+(?:image|photo|upload|version)\b|原图|旧版|初稿|之前的图/iu;
const FIRST = /\b(?:first|earliest)\b|最初|最早|最先|最开始|第[一1]/iu;
const USE_SELECTED_SOURCE =
  /\b(?:use|using|on|edit|change|modify|split|separate|decompose)\s+(?:(?:the|this|currently)\s+)*selected (?:image|photo|picture)\b|(?:改用|使用|用|编辑|修改|拆分|分解)(?:当前|目前|现在|當前|現在)?(?:选中|選中)(?:的|这张|這張)?(?:图片|圖片|照片|图|圖)/iu;
const STYLE =
  /\b(?:style|palette|colou?r reference|colou?r scheme|style reference)\b|配色|色调|风格|色彩参考/iu;
const STYLE_SOURCE =
  /@|\b(?:attached|selected|uploaded|reference image)\b|\b(?:from|of) (?:the |this |that |my )?(?:poster|photo|image|artwork|sample)\b|作为参考|附件|附图|这张图|选中|参考图/iu;
const STYLE_ONLY =
  /\b(?:only|just|solely)\b.{0,24}\b(?:style|palette|colou?r)|\b(?:style|palette|colou?r).{0,20}\bonly\b|只(?:作|做|用|参考)|仅(?:作|做|用|参考)/iu;

function editRequest(ctx: ImageQuestionContext) {
  return ctx.currentEditRequest ?? ctx.questionState?.currentEditRequest ?? ctx.userMessage ?? "";
}

function redoContext(ctx: ImageQuestionContext) {
  return {
    ...ctx,
    currentEditRequest: editRequest(ctx),
    confirmedBriaChoice: ctx.confirmedBriaChoice ?? ctx.questionState?.confirmedBriaChoice,
  };
}

function redoPicker(ctx: ImageQuestionContext) {
  const inputs = redoContext(ctx);
  return (
    requestsDecompositionRedo(inputs) &&
    (inputs.confirmedBriaChoice === "apply" || resolveDecompositionMode(inputs) === "layers")
  );
}

function currentSource(choice: Choice) {
  return Boolean(
    choice.candidate.shapeId || (choice.ref.currentTurn && choice.ref.source === "attached"),
  );
}

function redoSourcePrompt(chinese: boolean) {
  return chinese
    ? "请选择这次重新拆层的源图。选择其他图片将改为拆分那张图。"
    : "Choose the source for this rerun. Selecting a different image will separate that image instead.";
}

export function isRedoSourceQuestion(prompt: string) {
  return prompt === redoSourcePrompt(true) || prompt === redoSourcePrompt(false);
}

export function requestsImageEdit(ctx: ImageQuestionContext) {
  const message = editRequest(ctx);
  return EDIT.test(message) || ORIGINAL.test(message) || HISTORICAL_TARGET.test(message);
}

function resourceKey(url: string) {
  try {
    return mediaResourceKey(url);
  } catch {
    return undefined;
  }
}

function sameVersion(a: ImageQuestionCandidate, b: ImageQuestionCandidate) {
  return a.id === b.id && a.shapeId === b.shapeId && resourceKey(a.url) === resourceKey(b.url);
}

async function imageChoices(ctx: ImageQuestionContext) {
  const shapes = new Map(ctx.canvasContext?.shapes?.map((shape) => [shape.id, shape]));
  const selected = new Set(ctx.canvasContext?.selectedShapeIds);
  const refs = availableImageReferences(ctx).filter((ref) => ref.source !== "project_upload");
  let originalId: string | undefined;
  if (ORIGINAL.test(editRequest(ctx))) {
    const uploads = await projectImageUploads(ctx.userId, ctx.projectId);
    const first = uploads[0];
    if (
      first &&
      (uploads.length === 1 ||
        (FIRST.test(editRequest(ctx)) &&
          first.createdAt.getTime() !== uploads[1].createdAt.getTime()))
    )
      originalId = `project-upload:${first.id}`;
    for (const upload of uploads) {
      const id = `project-upload:${upload.id}`;
      if (!refs.some((ref) => ref.id === id))
        refs.push({
          id,
          url: upload.url,
          label: upload.label || "Uploaded image",
          source: "project_upload",
          currentTurn: false,
        });
    }
  }
  const choices = new Map<string, Choice>();
  for (const ref of refs) {
    if (!isReferenceUrlAllowedForProject(ref.url, ctx.projectId)) continue;
    const key = resourceKey(ref.url);
    if (!key) continue;
    const shapeId = referenceShapeId(ref);
    const shape = shapeId ? shapes.get(shapeId) : undefined;
    if (
      shapeId &&
      (shapeId.length > 500 ||
        shape?.type !== "image" ||
        shape.props?.mediaType === "video" ||
        typeof shape.props?.assetUrl !== "string" ||
        resourceKey(shape.props.assetUrl) !== key)
    )
      continue;
    const id = createHash("sha256")
      .update(JSON.stringify([ctx.projectId, shapeId ?? ref.id, key]))
      .digest("hex");
    const name = shape?.props?.name;
    const candidate = {
      id,
      ...(shapeId ? { shapeId } : {}),
      url: ref.url,
      label: (typeof name === "string" && name.trim() ? name : ref.label || "Image").slice(0, 500),
    };
    const prior = choices.get(id);
    if (!prior || ref.currentTurn)
      choices.set(id, {
        ref,
        key,
        candidate,
        selected: Boolean(shapeId && selected.has(shapeId)),
        originalUpload: ref.id === originalId,
      });
  }
  return [...choices.values()];
}

async function permittedChoices(ctx: ImageQuestionContext, choices: Choice[]) {
  const keys = await accessibleMediaResourceKeys(
    ctx.userId,
    choices.map((choice) => choice.key),
  );
  return choices.filter((choice) => keys.has(choice.key));
}

function questionChoiceRank(choice: Choice): number {
  let rank = 0;
  if (choice.candidate.shapeId) rank += 8;
  if (choice.selected) rank += 4;
  if (choice.ref.currentTurn) rank += 2;
  if (choice.originalUpload) rank += 1;
  return rank;
}

function dedupeQuestionChoices(choices: Choice[]): Choice[] {
  const liveCanvasKeys = new Set(
    choices.filter((choice) => choice.candidate.shapeId).map((choice) => choice.key),
  );
  const catalogByKey = new Map<string, Choice>();
  for (const choice of choices) {
    if (choice.candidate.shapeId || liveCanvasKeys.has(choice.key)) continue;
    const prior = catalogByKey.get(choice.key);
    if (!prior || questionChoiceRank(choice) > questionChoiceRank(prior)) {
      catalogByKey.set(choice.key, choice);
    }
  }
  const seenShapes = new Set<string>();
  const result: Choice[] = [];
  for (const choice of choices) {
    if (choice.candidate.shapeId) {
      if (seenShapes.has(choice.candidate.shapeId)) continue;
      seenShapes.add(choice.candidate.shapeId);
      result.push(choice);
      continue;
    }
    if (liveCanvasKeys.has(choice.key)) continue;
    if (catalogByKey.get(choice.key) === choice) {
      catalogByKey.delete(choice.key);
      result.push(choice);
    }
  }
  return result;
}

export async function currentImageQuestionCandidates(ctx: ImageQuestionContext) {
  const { subjects } = imageRoles(ctx, await imageChoices(ctx));
  const choices = dedupeQuestionChoices(
    await permittedChoices(ctx, redoPicker(ctx) ? subjects.filter(currentSource) : subjects),
  );
  return choices.slice(0, MAX_AGENT_CONTEXT_SHAPES + 64).map((choice) => choice.candidate);
}

export async function revalidateImageQuestionAnswer(
  candidate: ImageQuestionCandidate,
  ctx: ImageQuestionContext,
) {
  const { subjects } = imageRoles(ctx, await imageChoices(ctx));
  const redo = redoPicker(ctx);
  const match = subjects.find(
    (choice) => (!redo || currentSource(choice)) && sameVersion(choice.candidate, candidate),
  );
  return Boolean(match && (await permittedChoices(ctx, [match])).length);
}

/** Multiple pinned images are independent edit bases. A tool can name one, or ask. */
function pinnedEditBase(pinned: Choice[], submitted: string[], preserveId: unknown) {
  if (pinned.length === 1) return pinned[0];
  const match = (id: unknown) =>
    pinned.find(
      (choice) =>
        typeof id === "string" && (id === choice.ref.id || id === choice.candidate.shapeId),
    );
  const first = match(submitted[0]);
  if (!first) return undefined;
  if (preserveId !== undefined) return match(preserveId) === first ? first : undefined;
  const conflictingBase = submitted.slice(1).some((id) => {
    const other = match(id);
    return other && other !== first;
  });
  return conflictingBase ? undefined : first;
}

function unique(choices: Choice[]) {
  return choices.length === 1 ? choices[0] : undefined;
}

function namedStyle(message: string, choice: Choice) {
  const pointer = `@${choice.ref.label}`;
  const index = message.indexOf(pointer);
  if (index < 0) return false;
  const before =
    message
      .slice(Math.max(0, index - 48), index)
      .split(/[,，。;；\n]/)
      .at(-1) ?? "";
  const after = message
    .slice(index + pointer.length)
    .split(/[,，。;；\n]/)[0]
    .slice(0, 48);
  return (
    (/(?:use|using|reference|参考|借鉴|参照|套用)\s*$/iu.test(before) && STYLE.test(after)) ||
    /^(?:\s*(?:only|just|solely|as|for|仅|只|作为|当作|的)).{0,22}(?:style|palette|colou?r|参考|配色|色调|风格)/iu.test(
      after,
    )
  );
}

function imageRoles(
  ctx: ImageQuestionContext,
  choices: Choice[],
  submitted: string[] = [],
  proposedTarget?: unknown,
) {
  const message = editRequest(ctx);
  const supportingKeys =
    ctx.referenceRecovery?.supportingResources ??
    new Set(ctx.questionState?.referenceRecovery?.supportingResources);
  const current = choices.filter(
    (choice) => choice.ref.currentTurn && choice.ref.source === "attached",
  );

  const unresolvedPrimary =
    typeof proposedTarget === "string" &&
    !choices.some(
      (choice) => choice.ref.id === proposedTarget || choice.candidate.shapeId === proposedTarget,
    );
  const supportingIds = unresolvedPrimary
    ? new Set(submitted.filter((id) => id !== proposedTarget))
    : new Set<string>();
  const indicatedStyles = choices.filter(
    (choice) =>
      namedStyle(message, choice) ||
      supportingKeys.has(choice.key) ||
      supportingIds.has(choice.ref.id),
  );
  const styles = indicatedStyles.filter(
    (choice, index) => indicatedStyles.findIndex((item) => item.key === choice.key) === index,
  );
  if (
    !styles.length &&
    current.length === 1 &&
    STYLE.test(message) &&
    (STYLE_ONLY.test(message) ||
      /(?:参考|借鉴|参照|using|use).{0,25}(?:配色|风格|色调|palette|style|colou?r)/iu.test(
        message,
      )) &&
    !current[0].selected
  )
    styles.push(current[0]);
  const subjects = choices.filter((choice) => !styles.some((style) => style.key === choice.key));
  return { styles, subjects };
}

export async function prepareImageEditTarget(
  tool: ToolUseAction,
  ctx: EmitActionContext,
  confirmed?: ImageQuestionCandidate,
): Promise<ImageTargetResult> {
  const recovery = ctx.referenceRecovery;
  const decompose = tool.name === "decompose_image";
  if (!decompose && tool.name !== "generate_image" && !(tool.name === "generate_video" && recovery))
    return { tool };
  const message = editRequest(ctx);
  const requestedIds = decompose ? [tool.input.referenceId] : tool.input.referenceIds;
  const submitted = Array.isArray(requestedIds)
    ? requestedIds.filter((id): id is string => typeof id === "string")
    : [];
  const mentions = revisionMentions(message);
  const imageGeneration = tool.name === "generate_image";
  const declaredBase = imageGeneration ? tool.input.baseReferenceId : undefined;
  const hasRevisions = imageGeneration && ctx.referenceCatalog?.some((ref) => ref.revision);
  const proposedId = submitted[0];
  const references =
    hasRevisions || declaredBase !== undefined ? availableImageReferences(ctx) : [];
  const proposedRevision =
    proposedId !== undefined &&
    hasRevisions &&
    references.some(
      (ref) => ref.revision && (ref.id === proposedId || referenceShapeId(ref) === proposedId),
    );
  const structuredEdit =
    typeof declaredBase === "string" ||
    (declaredBase !== null &&
      proposedRevision &&
      (tool.input.preserveReferenceId !== undefined ||
        !NEW.test(message) ||
        requestsImageEdit(ctx)));
  const pinContext = pinsForEdit(ctx);
  const currentPins = Boolean(pinContext && !pinContext.carried);
  const refersToPins = !currentPins && refersToEarlierPin(message);
  const edit =
    requestsImageEdit(ctx) ||
    structuredEdit ||
    refersToPins ||
    (tool.name === "generate_image" && logoPlacementIntent(ctx).mode === "placement");
  const supportingCreation =
    tool.name === "generate_image" &&
    NEW.test(message) &&
    !edit &&
    STYLE.test(message) &&
    STYLE_SOURCE.test(message) &&
    (STYLE_ONLY.test(message) ||
      /(?:as (?:an? )?(?:style|palette|colou?r) reference|参考)/iu.test(message));
  const independent =
    /\b(?:independent|without (?:any )?(?:image )?references?|from scratch)\b|全新|不(?:要|用|需要)(?:任何)?参考图/iu.test(
      message,
    );
  if (
    !decompose &&
    !currentPins &&
    !supportingCreation &&
    declaredBase === undefined &&
    !structuredEdit &&
    independent &&
    NEW.test(message) &&
    !recovery
  )
    return { tool };
  if (
    !decompose &&
    !confirmed &&
    declaredBase === undefined &&
    !recovery &&
    !supportingCreation &&
    !currentPins &&
    !refersToPins
  ) {
    const declaredEdit = Boolean(
      tool.input.preserveReferenceId ||
        (Array.isArray(tool.input.supersedesShapeIds) && tool.input.supersedesShapeIds.length),
    );
    const creating = NEW.test(message);
    if (creating && !edit && !declaredEdit && !(hasRevisions && mentions.length)) return { tool };
    if (
      !edit &&
      !declaredEdit &&
      !hasRevisions &&
      !mentions.length &&
      (!submitted.length || STYLE.test(message) || !message)
    )
      return { tool };
  }

  const choices = await imageChoices(ctx);
  const roles = imageRoles(ctx, choices, submitted, tool.input.preserveReferenceId ?? submitted[0]);
  const rerun = decompose && requestsDecompositionRedo(ctx);
  const previous = rerun ? previousDecompositionForRedo(ctx) : undefined;
  const subjects = rerun ? roles.subjects.filter(currentSource) : roles.subjects;
  function findChoice(id: string | undefined) {
    if (id === undefined) return;
    const direct = choices.find(
      (choice) => choice.ref.id === id || choice.candidate.shapeId === id,
    );
    if (direct) return direct;
    // Several composer IDs can point to the same live shape binding.
    const alias = references.find((ref) => ref.id === id);
    const shapeId = alias && referenceShapeId(alias);
    if (shapeId)
      return choices.find(
        (choice) => choice.candidate.shapeId === shapeId && choice.key === resourceKey(alias.url),
      );
  }
  if (declaredBase === null && !confirmed) {
    if (
      tool.input.preserveReferenceId !== undefined ||
      (Array.isArray(tool.input.supersedesShapeIds) && tool.input.supersedesShapeIds.length)
    )
      return { error: "A new composition cannot also declare an edit source." };
    const samples = submitted.map(findChoice).filter((choice) => choice !== undefined);
    const accessible = await permittedChoices(ctx, samples);
    if (accessible.length !== submitted.length)
      return { error: "Choose available supporting images." };
    return { tool, candidates: accessible.map((choice) => choice.candidate), supportingOnly: true };
  }
  const structuredRoles = structuredEdit || Boolean(confirmed && imageGeneration && hasRevisions);
  const styles = structuredRoles ? [] : roles.styles;
  if (supportingCreation && !confirmed && !structuredEdit) {
    if (!styles.length) {
      const selected = /\bselected\b|选中/iu.test(message)
        ? unique(choices.filter((choice) => choice.selected))
        : undefined;
      if (!selected)
        return {
          error: /[\u3400-\u9fff]/u.test(message)
            ? "请选择或附上要借用风格的参考图。"
            : "Select or attach the image to use as the style reference.",
        };
      styles.push(selected);
    }
    // A sampled palette or layout can guide a new composition, with no version to supersede.
    const input: ToolUseAction["input"] = {
      ...tool.input,
      referenceIds: styles.map((style) => style.ref.id),
    };
    delete input.preserveReferenceId;
    delete input.supersedesShapeIds;
    return {
      tool: { ...tool, input },
      candidates: styles.map((style) => style.candidate),
      supportingOnly: true,
    };
  }
  const active = subjects.filter((choice) => choice.selected);
  const attached = subjects.filter(
    (choice) => choice.ref.currentTurn && choice.ref.source === "attached",
  );
  const canvas = subjects.filter((choice) => choice.candidate.shapeId);
  const original = subjects.find((choice) => choice.originalUpload);
  const pinned = subjects.filter((choice) =>
    pinContext?.pins.some((pin) => pinMatchesBase(pin, choice.key, choice.candidate.shapeId)),
  );
  const words = new Set(message.split(/[\s,，;；。.!！?？()（）]+/u));
  const explicit = subjects.filter(
    (choice) =>
      (message.includes(`@${choice.ref.label}`) && choice.ref.currentTurn) ||
      (choice.candidate.shapeId && words.has(choice.candidate.shapeId)),
  );
  const revisionKeys = new Set(
    choices.filter((choice) => choice.ref.revision).map((choice) => choice.key),
  );
  let target: Choice | undefined;
  if (confirmed) target = subjects.find((choice) => sameVersion(choice.candidate, confirmed));
  else if (structuredEdit) {
    const proposed = findChoice(proposedId);
    if (
      proposed &&
      (declaredBase === undefined || declaredBase === proposedId) &&
      (tool.input.preserveReferenceId === undefined ||
        tool.input.preserveReferenceId === proposedId)
    ) {
      // A catalog alias can identify an image but not one of several canvas copies.
      const copies = choices.filter(
        (choice) => choice.candidate.shapeId && choice.key === proposed.key,
      );
      target = !proposed.candidate.shapeId && copies.length ? unique(copies) : proposed;
      if (
        target &&
        ((currentPins && !pinned.includes(target)) ||
          recovery?.supportingResources?.has(target.key))
      )
        target = undefined;
    }
  } else if (rerun) {
    // A current selection alone does not change the input of an already submitted task.
    if (explicit.length) target = unique(explicit);
    else if (attached.length) target = unique(attached);
    else if (USE_SELECTED_SOURCE.test(message)) target = unique(active);
    else if (previous) {
      const source = await loadDecompositionSource(ctx.projectId, ctx.userId, previous.id);
      if (source && isReferenceUrlAllowedForProject(source.url, ctx.projectId)) {
        const key = resourceKey(source.url);
        const matches = subjects.filter(
          (choice) =>
            choice.key === key && (!source.shapeId || choice.candidate.shapeId === source.shapeId),
        );
        target = unique(await permittedChoices(ctx, matches));
      }
    }
  } else if (currentPins) {
    target = pinnedEditBase(pinned, submitted, tool.input.preserveReferenceId);
  } else if (ORIGINAL.test(message)) {
    target = original;
  } else if (HISTORICAL_TARGET.test(message) || (decompose && HISTORICAL_IMAGE.test(message))) {
    target = unique(explicit);
  } else if (explicit.length) target = unique(explicit);
  else if (refersToPins) {
    // A canvas selection alone does not relocate the previous pin.
    if (USE_SELECTED_SOURCE.test(message)) target = unique(active);
    else if (attached.length) target = unique(attached);
    else target = pinnedEditBase(pinned, submitted, tool.input.preserveReferenceId);
  } else if (hasRevisions && (mentions.length || revisionKeys.size > 1)) {
    // A round label can identify a supporting image just as easily as an edit base.
    target = undefined;
  } else if (active.length && attached.length) {
    if (active.length === 1 && attached.every((choice) => choice.key === active[0].key))
      target = active[0];
  } else if (active.length) target = unique(active);
  else if (attached.length) target = unique(attached);
  else target = unique(canvas);

  const stalePointer = ctx.referenceCatalog?.some((ref) => {
    const shapeId = referenceShapeId(ref);
    return (
      shapeId &&
      (ref.currentTurn || submitted.includes(ref.id)) &&
      !choices.some(
        (choice) => choice.candidate.shapeId === shapeId && choice.key === resourceKey(ref.url),
      )
    );
  });
  const missingDecomposeReference =
    decompose &&
    submitted.some(
      (id) => !choices.some((choice) => choice.ref.id === id || choice.candidate.shapeId === id),
    );
  if (!confirmed && !rerun && (stalePointer || missingDecomposeReference)) target = undefined;
  if (
    !target ||
    ((confirmed || structuredEdit) && !(await permittedChoices(ctx, [target])).length)
  ) {
    const options = dedupeQuestionChoices(await permittedChoices(ctx, subjects))
      .slice(0, MAX_AGENT_CONTEXT_SHAPES + 64)
      .map((choice) => choice.candidate);
    const chinese = /[\u3400-\u9fff]/u.test(message);
    if (!options.length && rerun)
      return {
        error: chinese
          ? "找不到上次拆层的源图。请重新附上原图，或选择另一张图片再拆层。"
          : "The previous source is unavailable. Reattach it or select a replacement before running layer separation again.",
      };
    if (!options.length)
      return {
        error: chinese
          ? "请选择要编辑的画布图片或重新附上原图。"
          : "Select the canvas image to edit or attach the original again.",
      };
    let prompt = chinese ? "你想编辑哪张图片？" : "Which image would you like to edit?";
    if (decompose)
      prompt = chinese ? "你想拆分哪张图片的图层？" : "Which image should I separate into layers?";
    if (rerun) prompt = redoSourcePrompt(chinese);
    return {
      question: {
        kind: "image",
        prompt,
        candidates: options,
      },
    };
  }
  if (
    target.ref.source === "project_upload" &&
    !ctx.referenceCatalog?.some((ref) => ref.id === target.ref.id)
  ) {
    ctx.referenceCatalog ??= [];
    ctx.referenceCatalog.push(target.ref);
  }
  if (decompose) {
    return {
      tool: { ...tool, input: { ...tool.input, referenceId: target.ref.id } },
      candidates: [target.candidate],
      ...(confirmed ? { confirmed: true } : {}),
    };
  }

  // A separate style input can come from the user's words, never from a guessed primary target.
  const remaining = choices.filter((choice) => choice.key !== target.key);
  if (
    !structuredRoles &&
    !styles.length &&
    STYLE.test(message) &&
    /\b(?:other|another|second)\b|另一|其他|第二/iu.test(message) &&
    remaining.length === 1
  )
    styles.push(remaining[0]);
  const referenceIds = [
    target.ref.id,
    ...styles.filter((choice) => choice.key !== target.key).map((choice) => choice.ref.id),
  ];
  // Keep remaining requested slots for normal limit/unknown-ID validation. A model guess cannot
  // silently erase an unresolved supporting image while correcting its primary.
  for (const id of submitted.slice(1)) {
    if (referenceIds.includes(id) || (confirmed && !structuredRoles)) continue;
    const support = findChoice(id);
    if (
      !support ||
      (support.key !== target.key && !styles.some((style) => style.key === support.key))
    )
      referenceIds.push(id);
  }
  const input = { ...tool.input, referenceIds };
  if (declaredBase !== undefined) Object.assign(input, { baseReferenceId: target.ref.id });
  const continuingRevision =
    imageGeneration && (Boolean(target.ref.revision) || typeof declaredBase === "string");
  if (continuingRevision || tool.input.preserveReferenceId !== undefined)
    Object.assign(input, { preserveReferenceId: target.ref.id });
  if (continuingRevision || tool.input.supersedesShapeIds !== undefined)
    Object.assign(input, {
      supersedesShapeIds: target.candidate.shapeId ? [target.candidate.shapeId] : [],
    });
  const bound = referenceIds.map(findChoice).filter((choice) => choice !== undefined);
  if (
    structuredRoles &&
    (bound.length !== referenceIds.length ||
      (await permittedChoices(ctx, bound.slice(1))).length !== bound.length - 1)
  )
    return { error: "Choose available supporting images." };
  const bindings = bound.map((choice) => choice.candidate);
  return {
    tool: { ...tool, input },
    candidates: bindings,
    ...(confirmed ? { confirmed: true } : {}),
  };
}

/** The clearance dialog can outlive the canvas snapshot that selected this resource. */
export async function verifyImageEditBeforeSubmit(tool: ToolUseAction, ctx: EmitActionContext) {
  const binding = ctx.imageEditBinding;
  if (!binding || binding.toolCallId !== tool.toolUseId) return;
  let live = ctx.canvasContext;
  if (live && binding.candidates.some((candidate) => candidate.shapeId)) {
    live = (await loadQuestionCanvasContext(ctx.projectId, ctx.userId, live))?.canvasContext;
    ctx.canvasContext = live;
    ctx.canvasShapeIds = new Set(live?.shapes.map((shape) => shape.id));
  }
  // Re-evaluate the branch head if another generation finished during clearance.
  if (live && ctx.referenceCatalog?.some((ref) => ref.revision)) {
    const revisions = await loadConversationImageRevisions(ctx.projectId, ctx.userId, live);
    ctx.referenceCatalog = withConversationRevisions(
      ctx.referenceCatalog,
      revisions,
      live,
      editRequest(ctx),
    );
  }
  const choices = await imageChoices(ctx);
  const accessible = await permittedChoices(ctx, choices);
  const missingIndex = binding.candidates.findIndex(
    (candidate) => !accessible.some((choice) => sameVersion(candidate, choice.candidate)),
  );
  // A surviving image can also lose its uniqueness when another image arrives during clearance.
  const confirmed = ctx.confirmedImageTarget;
  const resolved =
    missingIndex === -1
      ? await prepareImageEditTarget(
          tool,
          ctx,
          confirmed?.toolCallId === tool.toolUseId ? confirmed.candidate : undefined,
        )
      : undefined;
  if (
    resolved &&
    "tool" in resolved &&
    resolved.supportingOnly === binding.supportingOnly &&
    resolved.candidates?.length === binding.candidates.length &&
    resolved.candidates.every((candidate, index) =>
      sameVersion(candidate, binding.candidates[index]),
    )
  )
    return;
  const chinese = /[\u3400-\u9fff]/u.test(editRequest(ctx));
  const messages = chinese
    ? {
        target: "待编辑的图片或画布已更改，请重新选择。",
        support: "用于参考的图片已更改或不可用，请重新选择参考图。",
      }
    : {
        target: "The edit target or canvas changed. Choose the image again.",
        support:
          "A supporting image changed or is unavailable. Select the supporting reference again.",
      };
  const message = binding.supportingOnly || missingIndex > 0 ? messages.support : messages.target;
  const supports = new Set(
    binding.candidates.slice(1).map((candidate) => resourceKey(candidate.url)),
  );
  const redo = tool.name === "decompose_image" && requestsDecompositionRedo(ctx);
  const alternatives = accessible
    .filter((choice) => !supports.has(choice.key) && (!redo || currentSource(choice)))
    .slice(0, MAX_AGENT_CONTEXT_SHAPES + 64);
  ctx.pendingImageQuestion =
    !binding.supportingOnly && missingIndex <= 0
      ? {
          kind: "image",
          prompt: redo ? redoSourcePrompt(chinese) : message,
          candidates: alternatives.map((choice) => choice.candidate),
        }
      : undefined;
  throw new GenerationTaskSubmissionError(message, 409, "MODEL_EDIT_TARGET_CHANGED");
}
