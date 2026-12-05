type DraftReporter = (dirty: boolean) => void;

// All retained node editors share the page's one navigation-protection callback.
const reportsByCallback = new WeakMap<DraftReporter, Map<symbol, boolean>>();

export function reportNodeFlowDraft(callback: DraftReporter, id: symbol, dirty: boolean) {
  let reports = reportsByCallback.get(callback);
  if (!reports) {
    reports = new Map();
    reportsByCallback.set(callback, reports);
  }
  reports.set(id, dirty);
  callback([...reports.values()].some(Boolean));
}

export function clearNodeFlowDraft(callback: DraftReporter, id: symbol) {
  const reports = reportsByCallback.get(callback);
  reports?.delete(id);
  callback(reports ? [...reports.values()].some(Boolean) : false);
}
