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
import { loadDecompositionSource } from "./generation-task-context";
import { pinMatchesBase } from "./pin-prompt";
import {
  type AgentReferenceCandidate,
  availableImageReferences,
  isReferenceUrlAllowedForProject,
  referenceShapeId,
} from "./prompt-messages";
import { loadQuestionCanvasContext } from "./question-canvas-context";
import { usesChineseCopy } from "./response-language";
import type { EmitActionContext } from "./tool-execution";
import type { ToolUseAction } from "./tool-result";

export type ImageQuestionCandidate = AgentQuestionCandidate;
export type ImageQuestionContext = Pick<
  EmitActionContext,
  | "projectId"
  | "userId"
  | "canvasContext"
  | "referenceCatalog"
  | "userMessage"
  | "currentEditRequest"
  | "referenceRecovery"
> & {
  questionState?: {
    currentEditRequest?: string;
    referenceRecovery?: { supportingResources?: string[] };
  };
};
type Choice = {
  ref: AgentReferenceCandidate;
  key: string;
  candidate: ImageQuestionCandidate;
  selected: boolean;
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

export function editCopyIsChinese(
  ctx: Pick<EmitActionContext, "responseLanguage" | "currentEditRequest" | "userMessage">,
) {
  return usesChineseCopy({
    responseLanguage: ctx.responseLanguage,
    text: ctx.currentEditRequest ?? ctx.userMessage,
  });
}

function unavailableSupport(ctx: EmitActionContext) {
  return editCopyIsChinese(ctx) ? "请选择可用的参考图片。" : "Choose available supporting images.";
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

export function isRedoSourceQuestion(prompt?: string) {
  return prompt === redoSourcePrompt(true) || prompt === redoSourcePrompt(false);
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

function imageChoices(ctx: ImageQuestionContext, refs = availableImageReferences(ctx)) {
  const shapes = new Map(ctx.canvasContext?.shapes?.map((shape) => [shape.id, shape]));
  const selected = new Set(ctx.canvasContext?.selectedShapeIds);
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

function dedupeQuestionChoices(choices: Choice[]): Choice[] {
  const liveCanvasKeys = new Set(
    choices.filter((choice) => choice.candidate.shapeId).map((choice) => choice.key),
  );
  const catalogByKey = new Map<string, Choice>();
  for (const choice of choices) {
    if (choice.candidate.shapeId || liveCanvasKeys.has(choice.key)) continue;
    const prior = catalogByKey.get(choice.key);
    if (!prior || (choice.ref.currentTurn && !prior.ref.currentTurn)) {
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

export async function currentImageQuestionCandidates(ctx: ImageQuestionContext, prompt?: string) {
  const choices = dedupeQuestionChoices(await permittedChoices(ctx, questionSubjects(ctx, prompt)));
  return choices.slice(0, MAX_AGENT_CONTEXT_SHAPES + 64).map((choice) => choice.candidate);
}

function questionSubjects(ctx: ImageQuestionContext, prompt?: string) {
  const subjects = subjectChoices(ctx, imageChoices(ctx));
  return isRedoSourceQuestion(prompt) ? subjects.filter(currentSource) : subjects;
}

export async function revalidateImageQuestionAnswer(
  candidate: ImageQuestionCandidate,
  ctx: ImageQuestionContext,
  prompt?: string,
) {
  const match = questionSubjects(ctx, prompt).find((choice) =>
    sameVersion(choice.candidate, candidate),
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

function subjectChoices(ctx: ImageQuestionContext, choices: Choice[]) {
  const supporting =
    ctx.referenceRecovery?.supportingResources ??
    new Set(ctx.questionState?.referenceRecovery?.supportingResources);
  return choices.filter((choice) => !supporting.has(choice.key));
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
  const requestedIds = decompose ? [tool.input.referenceId] : tool.input.referenceIds;
  const submitted = Array.isArray(requestedIds)
    ? requestedIds.filter((id): id is string => typeof id === "string")
    : [];
  const imageGeneration = tool.name === "generate_image";
  const declaredBase = imageGeneration ? tool.input.baseReferenceId : undefined;
  const logo = tool.input.exactLogo;
  const placementBase =
    logo && typeof logo === "object" && "baseReferenceId" in logo
      ? logo.baseReferenceId
      : undefined;
  if (placementBase !== undefined && declaredBase !== undefined && placementBase !== declaredBase)
    return {
      error: editCopyIsChinese(ctx)
        ? "请只选择一张图片来放置原始标志。"
        : "Choose one artwork for the original logo placement.",
    };
  const baseId = declaredBase ?? placementBase;
  const references = availableImageReferences(ctx);
  const pins =
    !ctx.imagePins?.carried && ctx.currentEditRequest === undefined
      ? ctx.imagePins?.pins
      : undefined;
  const hasRevisions = references.some((ref) => ref.revision);
  if (
    !decompose &&
    !confirmed &&
    !recovery &&
    declaredBase === undefined &&
    !baseId &&
    !pins?.length &&
    !submitted.length &&
    !tool.input.preserveReferenceId &&
    !tool.input.supersedesShapeIds &&
    !hasRevisions
  )
    return { tool };

  const choices = imageChoices(ctx, references);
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
    // A new layout can replace a prior draft without editing its pixels.
    // supersedesShapeIds is provenance only and is checked against the canvas by prepareToolAction.
    if (tool.input.preserveReferenceId !== undefined)
      return {
        error: editCopyIsChinese(ctx)
          ? "全新构图不能同时指定要编辑的原图。"
          : "A new composition cannot also declare an edit source.",
      };
    const samples = submitted.map(findChoice).filter((choice) => choice !== undefined);
    const accessible = await permittedChoices(ctx, samples);
    if (accessible.length !== submitted.length) return { error: unavailableSupport(ctx) };
    return { tool, candidates: accessible.map((choice) => choice.candidate), supportingOnly: true };
  }
  const proposedId = typeof baseId === "string" ? baseId : submitted[0];
  const proposed = findChoice(proposedId);
  // Subsequent slots in an explicit edit are supporting resources, even if the proposed base disappeared.
  const supportKeys = new Set(
    baseId !== undefined || recovery ? submitted.slice(1).map((id) => findChoice(id)?.key) : [],
  );
  const subjects = subjectChoices(ctx, choices).filter(
    (choice) => !supportKeys.has(choice.key) || choice.key === proposed?.key,
  );
  const pinned = subjects.filter((choice) =>
    pins?.some((pin) => pinMatchesBase(pin, choice.key, choice.candidate.shapeId)),
  );
  const taskId =
    decompose && typeof tool.input.sourceTaskId === "string" ? tool.input.sourceTaskId : undefined;
  let target: Choice | undefined;
  if (confirmed)
    target = subjects.find(
      (choice) => (!taskId || currentSource(choice)) && sameVersion(choice.candidate, confirmed),
    );
  else if (taskId) {
    const source = await loadDecompositionSource(ctx.projectId, ctx.userId, taskId);
    if (source) {
      const matches = subjects.filter(
        (choice) =>
          currentSource(choice) &&
          choice.key === resourceKey(source.url) &&
          (!source.shapeId || choice.candidate.shapeId === source.shapeId),
      );
      target = unique(dedupeQuestionChoices(matches));
      if (submitted.length && proposed?.key !== target?.key) target = undefined;
    }
  } else if (
    baseId !== undefined ||
    ((decompose || recovery?.supportingResources?.size) && proposedId) ||
    (proposed?.ref.revision && !pins?.length)
  ) {
    if (
      proposed &&
      subjects.includes(proposed) &&
      (!submitted.length || submitted[0] === proposedId) &&
      (!tool.input.preserveReferenceId || tool.input.preserveReferenceId === proposedId) &&
      (!pins?.length || pinned.includes(proposed))
    ) {
      const copies = subjects.filter(
        (choice) => choice.candidate.shapeId && choice.key === proposed.key,
      );
      target =
        proposed.ref.source !== "project_upload" && !proposed.candidate.shapeId && copies.length
          ? unique(copies)
          : proposed;
    }
  } else if (pins?.length) {
    target = pinnedEditBase(pinned, submitted, tool.input.preserveReferenceId);
  } else if (!hasRevisions || decompose || recovery) {
    // Older calls may omit the base. Only bind a unique current subject, without repairing a conflicting ID.
    const current = dedupeQuestionChoices(
      subjects.filter(
        (choice) => choice.selected || (choice.ref.currentTurn && choice.ref.source === "attached"),
      ),
    );
    target = unique(
      current.length ? current : subjects.filter((choice) => choice.candidate.shapeId),
    );
    if (submitted.length && proposed?.key !== target?.key) target = undefined;
  }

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
  if (!confirmed && (stalePointer || missingDecomposeReference)) target = undefined;
  if (!target || !(await permittedChoices(ctx, [target])).length) {
    const options = dedupeQuestionChoices(
      await permittedChoices(ctx, taskId ? subjects.filter(currentSource) : subjects),
    )
      .slice(0, MAX_AGENT_CONTEXT_SHAPES + 64)
      .map((choice) => choice.candidate);
    const chinese = editCopyIsChinese(ctx);
    if (!options.length && taskId)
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
    if (taskId) prompt = redoSourcePrompt(chinese);
    return {
      question: {
        kind: "image",
        prompt,
        candidates: options,
      },
    };
  }
  if (decompose) {
    return {
      tool: {
        ...tool,
        input: {
          ...tool.input,
          ...(confirmed && { sourceTaskId: undefined }),
          referenceId: target.ref.id,
        },
      },
      candidates: [target.candidate],
      ...(confirmed ? { confirmed: true } : {}),
    };
  }

  const referenceIds = [target.ref.id];
  // A legacy image picker resolves the guessed subject. Preserve slots with a declared support role.
  if (!confirmed || baseId !== undefined || proposed?.ref.revision || recovery) {
    for (const id of submitted.slice(1)) {
      const support = findChoice(id);
      if (support?.key === target.key) continue;
      const recovered =
        support && !support.candidate.shapeId && recovery?.supportingResources?.has(support.key)
          ? choices.find((choice) => !choice.candidate.shapeId && choice.key === support.key)
          : undefined;
      referenceIds.push(recovered?.ref.id ?? id);
    }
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
    bound.length !== referenceIds.length ||
    (await permittedChoices(ctx, bound.slice(1))).length !== bound.length - 1
  )
    return { error: unavailableSupport(ctx) };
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
  // Refresh revision lineage along with the live canvas before validating the same bound resources.
  if (live && ctx.referenceCatalog?.some((ref) => ref.revision)) {
    const revisions = await loadConversationImageRevisions(ctx.projectId, ctx.userId, live);
    ctx.referenceCatalog = withConversationRevisions(ctx.referenceCatalog, revisions);
  }
  const choices = imageChoices(ctx);
  const boundIds = new Set(binding.candidates.map((candidate) => candidate.id));
  const accessible = await permittedChoices(
    ctx,
    choices.filter((choice) => boundIds.has(choice.candidate.id)),
  );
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
  const chinese = editCopyIsChinese(ctx);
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
  const redo = tool.name === "decompose_image" && Boolean(tool.input.sourceTaskId);
  const alternatives =
    !binding.supportingOnly && missingIndex <= 0
      ? await permittedChoices(
          ctx,
          choices.filter((choice) => !supports.has(choice.key) && (!redo || currentSource(choice))),
        )
      : [];

  ctx.pendingImageQuestion =
    !binding.supportingOnly && missingIndex <= 0
      ? {
          kind: "image",
          prompt: redo ? redoSourcePrompt(chinese) : message,
          candidates: dedupeQuestionChoices(alternatives)
            .slice(0, MAX_AGENT_CONTEXT_SHAPES + 64)
            .map((choice) => choice.candidate),
        }
      : undefined;
  throw new GenerationTaskSubmissionError(message, 409, "MODEL_EDIT_TARGET_CHANGED");
}
