import type { UpdateStatusEvent } from "../shared/types";

export function createUpdateFeedback(host: {
  send: (event: UpdateStatusEvent) => void;
  notify: (message: string) => void;
}) {
  let latest: UpdateStatusEvent | null = null;
  let manual = false;
  return {
    latest: () => latest,
    requested(): boolean {
      if (latest?.status === "downloaded") {
        host.notify("An update is ready to install.");
        return false;
      }
      if (latest?.status === "downloading" || latest?.status === "available") {
        host.notify("An update is downloading. Berryon will tell you when it is ready.");
        return false;
      }
      manual = true;
      return true;
    },
    receive(event: UpdateStatusEvent) {
      latest = event;
      host.send(event);
      if (!manual || event.status === "checking" || event.status === "downloading") return;
      manual = false;
      if (event.status === "not-available") host.notify(event.message ?? "Berryon is up to date.");
      else if (event.status === "error")
        host.notify("Berryon could not check for updates. Check your connection and try again.");
      else if (event.status === "available")
        host.notify("An update is downloading. Berryon will tell you when it is ready.");
      else host.notify("An update is ready to install.");
    },
  };
}
