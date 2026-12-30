import { useEffect } from "react";
import { StudioWorkspace } from "@/components/studio/studio-workspace";
import { useStudioActivity } from "@/stores/use-studio-activity";
import { HomeWelcome } from "./home-welcome";
import { RecentProjects } from "./recent-projects";

export function HomePage() {
  const setActiveTaskCount = useStudioActivity((state) => state.setActiveTaskCount);
  useEffect(() => () => setActiveTaskCount(0), [setActiveTaskCount]);
  return (
    <StudioWorkspace
      Welcome={HomeWelcome}
      intro={<RecentProjects />}
      onActiveTaskCountChange={setActiveTaskCount}
    />
  );
}
