import { StudioWorkspace } from "@/components/studio/studio-workspace";
import { HomeWelcome } from "./home-welcome";
import { RecentProjects } from "./recent-projects";

export function HomePage() {
  return <StudioWorkspace Welcome={HomeWelcome} intro={<RecentProjects />} />;
}
