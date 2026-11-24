import type { NodeFlowDocument, NodeFlowNode, Subject } from "@repo/shared";
import { useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { quietApi, unwrap } from "@/lib/api";
import {
  applyNodeFlowFirstFrameLink,
  applyNodeFlowReferenceInputs,
  getNodeFlowConsistencyReport,
} from "@/lib/node-flow-consistency";
import { insertNodeFlowCapturedFrame } from "@/lib/node-flow-frame-insert";
import type { useNodeFlowEditor } from "@/pages/node-flow/use-node-flow-editor";
import { FlowIcon } from "./flow-icons";
import "./consistency.css";

type NodeFlowEditor = ReturnType<typeof useNodeFlowEditor>;
type TailFrameInserter = (node: NodeFlowNode, time: number) => Promise<{ nodeId: string } | null>;

export interface NodeFlowConsistencyProps {
  document: NodeFlowDocument;
  editor: NodeFlowEditor;
  locked: boolean;
  /** Optional test/embedding injection for the subjects list. */
  loadSubjects?: () => Promise<Subject[]>;
  /** Optional test/embedding injection for the tail-frame capture. */
  insertTailFrame?: TailFrameInserter;
  /**
   * Controlled open state. The canvas owns one right-panel slot so the side panels never stack
   * on top of each other; standalone tests and embeds can leave it uncontrolled.
   */
  open?: boolean;
  onOpenChange?: (open: boolean) => void;
}

interface ChainStatus {
  running: boolean;
  success: number;
  failed: number;
}

interface SubjectStatus {
  targets: number;
  created: number;
  skipped: number;
  frameSkipped: number;
}

function subjectsFromListResponse(value: unknown): Subject[] {
  if (!value || typeof value !== "object") return [];
  const items = (value as { items?: unknown }).items;
  return Array.isArray(items) ? (items as Subject[]) : [];
}

async function defaultLoadSubjects(): Promise<Subject[]> {
  return subjectsFromListResponse(await unwrap(quietApi.api.subjects.list.$post({ json: {} })));
}

/**
 * P1 consistency tools: a read-only consistency checklist, a one-click tail→first-frame chain and
 * bulk application of a subject reference set to every video shot.
 *
 * All document changes go through the injected editor (`addNode` for reference images, `commit` for
 * the link updates), so undo/autosave semantics stay identical to the rest of the canvas. The
 * checklist only reads the document; take selection stays in the results gallery.
 */
export function NodeFlowConsistency({
  document,
  editor,
  locked,
  loadSubjects,
  insertTailFrame,
  open: openProp,
  onOpenChange,
}: NodeFlowConsistencyProps) {
  const { t } = useTranslation("nodeFlow");
  const [uncontrolledOpen, setUncontrolledOpen] = useState(false);
  const open = openProp ?? uncontrolledOpen;
  const setOpen = (next: boolean) => {
    if (onOpenChange) onOpenChange(next);
    else setUncontrolledOpen(next);
  };
  const [subjects, setSubjects] = useState<Subject[] | null>(null);
  const [subjectsFailed, setSubjectsFailed] = useState(false);
  const [selectedSubjectId, setSelectedSubjectId] = useState<string | null>(null);
  const [chainStatus, setChainStatus] = useState<ChainStatus | null>(null);
  const [subjectStatus, setSubjectStatus] = useState<SubjectStatus | null>(null);
  const editorRef = useRef(editor);
  const documentRef = useRef(document);
  const loadSubjectsRef = useRef<() => Promise<Subject[]>>(loadSubjects ?? defaultLoadSubjects);
  const insertTailFrameRef = useRef<TailFrameInserter>(
    insertTailFrame ?? ((node, time) => insertTailFrameWith(editor, node, time)),
  );
  editorRef.current = editor;
  documentRef.current = document;
  loadSubjectsRef.current = loadSubjects ?? defaultLoadSubjects;
  insertTailFrameRef.current =
    insertTailFrame ?? ((node, time) => insertTailFrameWith(editor, node, time));

  const report = useMemo(() => getNodeFlowConsistencyReport(document), [document]);
  const selectedSubject = subjects?.find((subject) => subject.id === selectedSubjectId) ?? null;
  const imageRefs = selectedSubject
    ? selectedSubject.refs.filter((ref) => ref.mediaType === "image")
    : [];
  const skippedRefs = selectedSubject ? selectedSubject.refs.length - imageRefs.length : 0;
  const subjectsLoading = subjects === null && !subjectsFailed;
  const chainRunning = chainStatus?.running ?? false;
  const canChain = !locked && !chainRunning && report.pairsWithSource > 0;

  useEffect(() => {
    let alive = true;
    setSubjects(null);
    setSubjectsFailed(false);
    loadSubjectsRef
      .current()
      .then((list) => {
        if (alive) setSubjects(list);
      })
      .catch(() => {
        if (!alive) return;
        setSubjects([]);
        setSubjectsFailed(true);
      });
    return () => {
      alive = false;
    };
  }, []);

  const runChain = async () => {
    if (!canChain) return;
    const pairs = getNodeFlowConsistencyReport(documentRef.current).pairs.filter(
      (pair) => pair.sourceMediaUrl && pair.nextMode !== "first-frame",
    );
    if (pairs.length === 0) return;
    setChainStatus({ running: true, success: 0, failed: 0 });
    let success = 0;
    let failed = 0;
    for (const pair of pairs) {
      try {
        const fromNode = documentRef.current.nodes.find((node) => node.id === pair.fromNodeId);
        if (!fromNode) throw new Error("missing source node");
        const captured = await insertTailFrameRef.current(fromNode, pair.tailTime);
        if (!captured) throw new Error("tail frame not captured");
        editorRef.current.commit((current) =>
          applyNodeFlowFirstFrameLink(current, {
            fromNodeId: pair.fromNodeId,
            toNodeId: pair.toNodeId,
            imageNodeId: captured.nodeId,
            edgeId: crypto.randomUUID(),
          }),
        );
        success += 1;
      } catch {
        // A single pair failure must not abort the rest of the chain.
        failed += 1;
      }
      setChainStatus({ running: success + failed < pairs.length, success, failed });
    }
    setChainStatus({ running: false, success, failed });
  };

  const applySubject = () => {
    if (locked || !selectedSubject || imageRefs.length === 0) return;
    // A first-frame/start-end shot is already chained; switching it to reference mode would break
    // that chain, so those shots are reported as skipped instead of overwritten.
    const targets = report.shots
      .filter((shot) => shot.mode !== "first-frame" && shot.mode !== "start-end")
      .map((shot) => shot.nodeId);
    const frameSkipped = report.shots.length - targets.length;
    if (targets.length === 0) {
      setSubjectStatus({ targets: 0, created: 0, skipped: skippedRefs, frameSkipped });
      return;
    }
    const created: string[] = [];
    for (const ref of imageRefs) {
      const node = editorRef.current.addNode(
        "image",
        editorRef.current.viewportCenter("image"),
        undefined,
        {
          id: ref.mediaId,
          url: ref.url,
          ...(ref.width !== undefined && { width: ref.width }),
          ...(ref.height !== undefined && { height: ref.height }),
        },
        selectedSubject.name,
      );
      if (node) created.push(node.id);
    }
    let applied = 0;
    if (created.length > 0) {
      for (const targetNodeId of targets) {
        const edgeIds = created.map(() => crypto.randomUUID());
        const accepted = editorRef.current.commit((current) =>
          applyNodeFlowReferenceInputs(current, {
            targetNodeId,
            imageNodeIds: created,
            edgeIds,
          }),
        );
        if (accepted) applied += 1;
      }
    }
    setSubjectStatus({
      targets: applied,
      created: created.length,
      skipped: skippedRefs,
      frameSkipped,
    });
  };

  const modeLabel = (mode: string | null) =>
    mode ? t(`video.modes.${mode}`) : t("consistency.noMode");

  return (
    <>
      <button
        type="button"
        className="nf-consistency-trigger nodrag nopan nowheel"
        data-consistency-trigger="true"
        aria-label={t("consistency.open")}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <FlowIcon name="selection-layout" />
        <span>{t("consistency.title")}</span>
      </button>
      {open && (
        <aside
          className="nf-consistency nodrag nopan nowheel"
          data-consistency-panel="true"
          aria-label={t("consistency.title")}
        >
          <header className="nf-consistency-header">
            <span className="nf-consistency-title">{t("consistency.title")}</span>
            <button
              type="button"
              className="nf-consistency-close"
              data-consistency-close="true"
              aria-label={t("consistency.close")}
              title={t("consistency.close")}
              onClick={() => setOpen(false)}
            >
              <FlowIcon name="shortcut-close" />
            </button>
          </header>
          <div className="nf-consistency-body">
            <section className="nf-consistency-section" data-consistency-report="true">
              <h3 className="nf-consistency-heading">{t("consistency.reportTitle")}</h3>
              <p className="nf-consistency-summary">
                <span data-consistency-total={String(report.totalShots)}>
                  {t("consistency.shots", { count: report.totalShots })}
                </span>
                {" · "}
                <span data-consistency-missing={String(report.missingPrompt.length)}>
                  {t("consistency.missingPrompt")}: {report.missingPrompt.length}
                </span>
                {" · "}
                <span data-consistency-with-references={String(report.shotsWithReferences)}>
                  {t("consistency.withReferences")}: {report.shotsWithReferences}
                </span>
                {" · "}
                <span data-consistency-chainable={String(report.pairsWithSource)}>
                  {t("consistency.chainable")}: {report.pairsWithSource}
                </span>
              </p>
              <div className="nf-consistency-shots">
                {report.shots.map((shot) => (
                  <div
                    key={shot.nodeId}
                    className="nf-consistency-shot"
                    data-consistency-shot="true"
                    data-consistency-shot-index={String(shot.index)}
                    data-consistency-missing-prompt={shot.hasPrompt ? undefined : "true"}
                  >
                    <span className="nf-consistency-shot-number">{shot.index}</span>
                    <span className="nf-consistency-shot-title">
                      {shot.title || t("media.video")}
                    </span>
                    <span className="nf-consistency-shot-meta">
                      {modeLabel(shot.mode)} · {t("consistency.takes", { count: shot.takeCount })} ·{" "}
                      {t("consistency.references", { count: shot.referenceInputs })}
                    </span>
                    {!shot.hasPrompt && (
                      <span className="nf-consistency-missing">
                        {t("consistency.missingPrompt")}
                      </span>
                    )}
                  </div>
                ))}
              </div>
            </section>
            <section className="nf-consistency-section">
              <h3 className="nf-consistency-heading">{t("consistency.chainTitle")}</h3>
              <button
                type="button"
                className="nf-consistency-button"
                data-consistency-chain="true"
                disabled={!canChain}
                onClick={() => void runChain()}
              >
                {t("consistency.chain")}
              </button>
              {report.pairsWithSource === 0 && (
                <p className="nf-consistency-hint">{t("consistency.chainEmpty")}</p>
              )}
              {chainStatus && (
                <p className="nf-consistency-status" data-consistency-chain-status="true">
                  {t("consistency.chainProgress", {
                    success: chainStatus.success,
                    failed: chainStatus.failed,
                  })}
                </p>
              )}
            </section>
            <section className="nf-consistency-section">
              <h3 className="nf-consistency-heading">{t("consistency.subjectsTitle")}</h3>
              {subjectsLoading && (
                <p className="nf-consistency-hint">{t("consistency.subjectsLoading")}</p>
              )}
              {subjectsFailed && (
                <p className="nf-consistency-hint">{t("consistency.subjectsFailed")}</p>
              )}
              {!subjectsLoading && !subjectsFailed && subjects?.length === 0 && (
                <p className="nf-consistency-hint">{t("consistency.noSubjects")}</p>
              )}
              {subjects && subjects.length > 0 && (
                <div className="nf-consistency-subjects">
                  {subjects.map((subject) => (
                    <button
                      key={subject.id}
                      type="button"
                      className="nf-consistency-subject"
                      data-consistency-subject="true"
                      data-consistency-subject-id={subject.id}
                      aria-pressed={selectedSubjectId === subject.id}
                      onClick={() => setSelectedSubjectId(subject.id)}
                    >
                      <span className="nf-consistency-subject-name">{subject.name}</span>
                      <span className="nf-consistency-subject-refs">
                        {t("consistency.references", { count: subject.refs.length })}
                      </span>
                    </button>
                  ))}
                </div>
              )}
              <button
                type="button"
                className="nf-consistency-button"
                data-consistency-apply-subject="true"
                disabled={locked || !selectedSubject || imageRefs.length === 0}
                onClick={applySubject}
              >
                {t("consistency.applySubject")}
              </button>
              {subjectStatus && (
                <p className="nf-consistency-status" data-consistency-subject-status="true">
                  {t("consistency.subjectProgress", {
                    targets: subjectStatus.targets,
                    created: subjectStatus.created,
                    skipped: subjectStatus.skipped,
                    frameSkipped: subjectStatus.frameSkipped,
                  })}
                </p>
              )}
            </section>
            <p className="nf-consistency-hint">{t("consistency.galleryHint")}</p>
            <p className="nf-consistency-hint">{t("consistency.modeHint")}</p>
            {locked && (
              <p className="nf-consistency-locked" data-consistency-locked="true">
                {t("consistency.lockedHint")}
              </p>
            )}
          </div>
        </aside>
      )}
    </>
  );
}

async function insertTailFrameWith(
  editor: NodeFlowEditor,
  node: NodeFlowNode,
  time: number,
): Promise<{ nodeId: string } | null> {
  const inserted = await insertNodeFlowCapturedFrame(editor, node, time);
  return inserted ? { nodeId: inserted.nodeId } : null;
}
