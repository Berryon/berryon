import assert from "node:assert/strict";
import test, { after, afterEach, mock } from "node:test";
import { renderToString } from "react-dom/server";
import { installDomTestGlobals } from "@/lib/dom-test-setup";
import { getActiveCampaigns, RELEASE_CAMPAIGNS } from "@/lib/release-campaign";

const launchDay = Date.parse(RELEASE_CAMPAIGNS[0].startedAt) + 3_600_000;
mock.timers.enable({ apis: ["Date"], now: launchDay });
const dom = installDomTestGlobals();
const { cleanup, renderHook } = await import("@testing-library/react");
const { useActiveReleaseCampaigns } = await import("./use-release-campaign-launch");
const { ReleaseLaunchBar } = await import("@/components/layout/release-launch-bar");

afterEach(cleanup);
after(() => {
  mock.timers.reset();
  dom.restore();
});

test("prerendered pages already contain the bar, so it cannot push the page down later", () => {
  const html = renderToString(<ReleaseLaunchBar locale="en" selfHostMode={false} />);
  for (const campaign of getActiveCampaigns(launchDay)) assert.ok(html.includes(campaign.label.en));
  assert.match(html, /<aside/);
});

test("an old build stops announcing campaigns that have ended", () => {
  const { result, unmount } = renderHook(() => useActiveReleaseCampaigns());
  assert.deepEqual(result.current, getActiveCampaigns(launchDay));
  unmount();
  mock.timers.setTime(launchDay + 400 * 86_400_000);
  const later = renderHook(() => useActiveReleaseCampaigns());
  assert.deepEqual(later.result.current, []);
});
