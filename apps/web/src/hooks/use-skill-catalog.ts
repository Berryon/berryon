import { isOfficialSkillId } from "@repo/shared";
import { useQuery } from "@tanstack/react-query";
import { api, unwrap } from "@/lib/api";

export async function fetchSkillCatalog(signal: AbortSignal) {
  const { skills } = await unwrap(api.api.agent.skills.list.$post({}, { init: { signal } }));
  return skills
    .filter((skill) => isOfficialSkillId(skill.id))
    .sort((a, b) => a.order - b.order || a.id.localeCompare(b.id));
}

export function useSkillCatalog(enabled: boolean) {
  return useQuery({
    queryKey: ["agent", "official-skills"],
    enabled,
    queryFn: ({ signal }) => fetchSkillCatalog(signal),
  });
}
