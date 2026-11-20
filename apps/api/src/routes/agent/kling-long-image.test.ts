import { describe, expect, it } from "vitest";
import { GenerationTaskSubmissionError } from "../../lib/generation-task-service-helpers";
import { agentKlingLongImageOptions } from "./kling-long-image";

const style = "https://img.berryon.ai/users/user/style.png";
const subject = "https://img.berryon.ai/users/user/subject.png";

describe("agent Kling long image options", () => {
  it("requires a skill and defaults ecommerce length to medium", () => {
    expect(() => agentKlingLongImageOptions({}, [])).toThrow(GenerationTaskSubmissionError);
    expect(agentKlingLongImageOptions({ longImageSkill: "ecommerce" }, [style])).toEqual({
      skill: "ecommerce",
      length: "medium",
    });
  });

  it("assigns webpage roles without sending a length", () => {
    expect(
      agentKlingLongImageOptions({ longImageSkill: "webpage", longImageWebpageRole: "subject" }, [
        subject,
      ]),
    ).toEqual({ skill: "webpage", webpageRoles: ["subject"] });
    expect(
      agentKlingLongImageOptions({ longImageSkill: "webpage", longImageLength: "long" }, [
        style,
        subject,
      ]),
    ).toEqual({ skill: "webpage", webpageRoles: ["style", "subject"] });
  });
});
