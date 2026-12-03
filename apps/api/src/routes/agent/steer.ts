import { zValidator } from "@hono/zod-validator";
import {
  agentSteerListRequestSchema,
  agentSteerRequestSchema,
  skillSubmissionIssues,
} from "@repo/shared";
import { type Context, Hono } from "hono";
import { AgentChatRateLimitError } from "../../lib/agent-chat-rate-limit";
import { assertMediaResourceAccess, collectMediaReferences } from "../../lib/media-resource-access";
import { getSessionOrMock } from "../../lib/mock-session";
import { loadMoodboardContext } from "../../lib/moodboard-context";
import { errors, ok } from "../../lib/response";
import { verifyProjectAccess } from "../ai-images/helpers";
import {
  AgentSteeringError,
  acceptAgentSteering,
  listAgentSteering,
} from "./agent-steering-persistence";
import { loadAgentSkillVersion } from "./skill-history";
import {
  getProductSkillDefinition,
  getProductSkillMetadata,
  snapshotForStorage,
} from "./skill-registry";
import { normalizeUserMessage } from "./user-message-content";

function steeringError(c: Context, error: unknown) {
  if (error instanceof AgentChatRateLimitError) return error.response(c);
  if (!(error instanceof AgentSteeringError)) throw error;
  if (error.reason === "not_found") return errors.notFound(c, "Agent run not found");
  if (error.reason === "limit") return errors.conflict(c, "The steering queue is full");
  if (error.reason === "submission_conflict")
    return errors.conflict(c, "This submission was already accepted with another intent");
  return errors.conflict(c, "This Agent run is no longer accepting steering");
}

const steerRoute = new Hono()
  .post(
    "/submit",
    zValidator("json", agentSteerRequestSchema, (result, c) => {
      if (!result.success)
        return errors.badRequest(c, "Invalid steering request", result.error.issues);
    }),
    async (c) => {
      const session = await getSessionOrMock(c);
      if (!session) return errors.unauthorized(c);
      const body = c.req.valid("json");
      const { error } = await verifyProjectAccess(c, body.projectId, session.user.id);
      if (error) return error;
      const scope = { runId: body.runId, projectId: body.projectId, userId: session.user.id };
      try {
        const state = await listAgentSteering(scope);
        const existing = state.inputs.find(
          (input) => input.clientSubmissionId === body.clientSubmissionId,
        );
        if (existing) return ok(c, { input: existing, duplicate: true });

        if (state.status !== "running" || !state.acceptsSteering)
          throw new AgentSteeringError("closed");
        const normalized = normalizeUserMessage(body);
        if (!normalized.message || normalized.message.length > 10_000)
          return errors.badRequest(c, "Message content must be between 1 and 10000 characters");
        // Pins are verified and rendered when a run starts; queue them as the next message.
        if (normalized.pins?.length)
          return errors.badRequest(c, "Image pins must be sent as a new message");
        const moodboardContext = body.moodboardId
          ? await loadMoodboardContext(session.user.id, body.moodboardId)
          : null;
        if (body.moodboardId && !moodboardContext) return errors.notFound(c, "Moodboard not found");
        try {
          await assertMediaResourceAccess(session.user.id, [
            ...normalized.referenceImages,
            ...collectMediaReferences(body.canvasContext),
            ...(moodboardContext?.referenceImages ?? []),
          ]);
        } catch {
          return errors.forbidden(
            c,
            "Reference images must be confirmed resources accessible to this account",
          );
        }
        const skillId = body.content.find((segment) => segment.type === "skill")?.skillId;
        let skill = skillId ? getProductSkillDefinition(skillId) : undefined;
        if (body.selectedSkillVersion) {
          skill = skillId
            ? await loadAgentSkillVersion(
                body.projectId,
                session.user.id,
                skillId,
                body.selectedSkillVersion,
              )
            : undefined;
        }
        if ((skillId || body.selectedSkillVersion) && !skill)
          return errors.badRequest(c, "Skill version is not available");
        if (skill && skill.category !== "style")
          return errors.conflict(c, "Start a quoted skill submission to execute this pack");
        if (skill) {
          const text = body.content
            .flatMap((part) => (part.type === "text" ? [part.content] : []))
            .join("");
          const issues = skillSubmissionIssues(skill.inputs, text, normalized.referenceImages);
          if (issues.length)
            return errors.badRequest(
              c,
              "Complete the selected Skill inputs before creating.",
              issues,
            );
          const segment = {
            type: "skill" as const,
            skill: getProductSkillMetadata([skill])[0]!,
            source: "user_selected" as const,
          };
          const currentIndex = normalized.persistedContent.findIndex(
            (part) => part.type === "skill",
          );
          if (currentIndex >= 0) normalized.persistedContent[currentIndex] = segment;
          else {
            // Historical Skills may no longer be present in the current registry.
            const index = body.content.findIndex((part) => part.type === "skill");
            const preceding = body.content
              .slice(0, index)
              .filter((part) => part.type !== "text" || part.content).length;
            normalized.persistedContent.splice(preceding, 0, segment);
          }
        }
        return ok(
          c,
          await acceptAgentSteering({
            ...scope,
            clientSubmissionId: body.clientSubmissionId,
            content: body.content,
            ...normalized,
            canvasContext: body.canvasContext,
            skillSnapshot: skill && snapshotForStorage(skill),
            generationOverrides: body.generationOverrides,
            moodboardContext,
          }),
        );
      } catch (error) {
        return steeringError(c, error);
      }
    },
  )
  .post(
    "/list",
    zValidator("json", agentSteerListRequestSchema, (result, c) => {
      if (!result.success)
        return errors.badRequest(c, "Invalid steering list request", result.error.issues);
    }),
    async (c) => {
      const session = await getSessionOrMock(c);
      if (!session) return errors.unauthorized(c);
      const body = c.req.valid("json");
      const { error } = await verifyProjectAccess(c, body.projectId, session.user.id);
      if (error) return error;
      try {
        return ok(c, await listAgentSteering({ ...body, userId: session.user.id }));
      } catch (error) {
        return steeringError(c, error);
      }
    },
  );

export default steerRoute;
