import { DownloadSimpleIcon, ImagesIcon, UploadSimpleIcon, XIcon } from "@phosphor-icons/react";
import { useEffect, useRef, useState } from "react";
import { BerryonLoader } from "@/components/common/berryon-loader";
import { Button } from "@/components/ui/button";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { Switch } from "@/components/ui/switch";
import { socialImageCopy } from "../../data/locales/social-image-packs";
import { socialPlatforms, socialPresets } from "../../data/social-image-presets";
import type { MarketingLocale } from "../../lib/i18n";
import { downloadBlob, formatImageToolBytes } from "../../lib/image-tools";
import {
  loadSocialImages,
  MAX_SOCIAL_OUTPUTS,
  renderSocialPack,
  type SocialFit,
  type SocialInput,
  type SocialOutput,
  socialPackZip,
} from "../../lib/social-image-packs";

export function SocialImagePacks({ locale }: { locale: MarketingLocale }) {
  const copy = socialImageCopy[locale];
  const [inputs, setInputs] = useState<SocialInput[]>([]);
  const [included, setIncluded] = useState<string[]>([]);
  const [presetIds, setPresetIds] = useState(["instagram-portrait", "xiaohongshu-portrait"]);
  const [fit, setFit] = useState<SocialFit>("contain");
  const [background, setBackground] = useState("#ffffff");
  const [outputs, setOutputs] = useState<SocialOutput[]>([]);
  const [busy, setBusy] = useState<"load" | "render" | "zip" | null>(null);
  const [progress, setProgress] = useState(0);
  const [error, setError] = useState("");
  const [hydrated, setHydrated] = useState(false);
  const filesRef = useRef<HTMLInputElement>(null);
  const previewRef = useRef<HTMLHeadingElement>(null);
  const inputResources = useRef<SocialInput[]>([]);
  const outputResources = useRef<SocialOutput[]>([]);
  const active = useRef(true);
  const working = useRef(false);
  const controller = useRef<AbortController | null>(null);
  const selected = inputs.filter((input) => included.includes(input.id));
  const total = selected.length * presetIds.length;

  useEffect(() => {
    active.current = true;
    setHydrated(true);
    return () => {
      active.current = false;
      controller.current?.abort();
      for (const input of inputResources.current) URL.revokeObjectURL(input.objectUrl);
      for (const output of outputResources.current) URL.revokeObjectURL(output.url);
    };
  }, []);

  function clearOutputs() {
    for (const output of outputResources.current) URL.revokeObjectURL(output.url);
    outputResources.current = [];
    setOutputs([]);
    setError("");
  }

  async function addFiles(files: File[]) {
    if (working.current || !files.length) return;
    working.current = true;
    setBusy("load");
    setError("");
    try {
      const loaded = await loadSocialImages(files);
      if (!active.current) {
        for (const input of loaded) URL.revokeObjectURL(input.objectUrl);
        return;
      }
      clearOutputs();
      for (const input of inputResources.current) URL.revokeObjectURL(input.objectUrl);
      inputResources.current = loaded;
      setInputs(loaded);
      setIncluded(loaded.map((input) => input.id));
    } catch (error) {
      if (active.current)
        setError(
          error instanceof Error && error.message === "limits" ? copy.errorLimits : copy.errorFiles,
        );
    } finally {
      working.current = false;
      if (active.current) setBusy(null);
    }
  }

  function reset() {
    clearOutputs();
    for (const input of inputResources.current) URL.revokeObjectURL(input.objectUrl);
    inputResources.current = [];
    setInputs([]);
    setIncluded([]);
    if (filesRef.current) filesRef.current.value = "";
  }

  function togglePreset(id: string, checked: boolean) {
    clearOutputs();
    setPresetIds((current) =>
      checked ? [...current, id] : current.filter((value) => value !== id),
    );
  }

  async function generate() {
    if (working.current || !total || total > MAX_SOCIAL_OUTPUTS) return;
    working.current = true;
    clearOutputs();
    setBusy("render");
    setProgress(0);
    const abort = new AbortController();
    controller.current = abort;
    try {
      const next = await renderSocialPack(
        selected,
        presetIds,
        fit,
        background,
        (n) => {
          if (active.current) setProgress(n);
        },
        abort.signal,
      );
      if (!active.current || abort.signal.aborted) {
        for (const output of next) URL.revokeObjectURL(output.url);
        return;
      }
      outputResources.current = next;
      setOutputs(next);
      requestAnimationFrame(() => previewRef.current?.focus());
    } catch {
      if (active.current && !abort.signal.aborted) setError(copy.errorProcess);
    } finally {
      working.current = false;
      if (active.current) setBusy(null);
    }
  }

  async function downloadPack(pack: SocialOutput[], name: string) {
    if (working.current) return;
    working.current = true;
    setBusy("zip");
    setError("");
    try {
      const blob = await socialPackZip(pack);
      if (active.current) downloadBlob(blob, `${name}.zip`);
    } catch {
      if (active.current) setError(copy.errorZip);
    } finally {
      working.current = false;
      if (active.current) setBusy(null);
    }
  }

  return (
    <section
      className="public-tool-workbench"
      data-testid="social-image-packs"
      data-hydrated={hydrated}
    >
      <div className="public-tool-grid">
        <div className="min-w-0 space-y-7">
          <section aria-labelledby="social-upload-title">
            <div className="mb-3 flex items-center justify-between gap-2">
              <h2 className="font-semibold text-sm" id="social-upload-title">
                {copy.upload}
              </h2>
              {inputs.length > 0 && (
                <Button variant="ghost" size="sm" disabled={!!busy} onClick={reset}>
                  {copy.reset}
                </Button>
              )}
            </div>
            <fieldset
              aria-label={copy.uploadAction}
              className="rounded-xl border border-border border-dashed bg-muted/25 p-5 text-center"
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                void addFiles(Array.from(event.dataTransfer.files));
              }}
            >
              <UploadSimpleIcon className="mx-auto mb-3 size-6 text-muted-foreground" />
              <p className="text-sm">{copy.drop}</p>
              <p className="mt-2 text-xs leading-5 text-muted-foreground">{copy.limits}</p>
              <input
                ref={filesRef}
                className="sr-only"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                multiple
                tabIndex={-1}
                aria-label={copy.uploadAction}
                onChange={(event) => {
                  void addFiles(Array.from(event.target.files ?? []));
                  event.target.value = "";
                }}
              />
              <Button
                className="mt-4"
                variant="outline"
                disabled={!!busy}
                onClick={() => filesRef.current?.click()}
              >
                {inputs.length ? copy.replace : copy.uploadAction}
              </Button>
            </fieldset>
            {inputs.length > 0 && (
              <>
                <p className="my-3 text-xs text-muted-foreground">
                  {selected.length} / {inputs.length} {copy.selected}
                </p>
                <div className="public-tool-reference grid max-h-60 grid-cols-3 gap-2 overflow-y-auto overscroll-contain">
                  {inputs.map((input) => (
                    <div key={input.id} className="min-w-0 rounded-lg border border-border p-2">
                      <img
                        src={input.objectUrl}
                        alt={input.name}
                        className="aspect-square w-full object-contain"
                      />
                      <p className="mt-1 truncate text-[11px]" title={input.name}>
                        {input.name}
                      </p>
                      <div className="mt-2 flex items-center justify-between gap-1">
                        <Switch
                          aria-label={`${copy.selectImage}: ${input.name}`}
                          checked={included.includes(input.id)}
                          disabled={!!busy}
                          onCheckedChange={(checked) => {
                            clearOutputs();
                            setIncluded((ids) =>
                              checked ? [...ids, input.id] : ids.filter((id) => id !== input.id),
                            );
                          }}
                        />
                        <Button
                          size="icon"
                          variant="ghost"
                          className="size-7"
                          disabled={!!busy}
                          aria-label={`${copy.remove}: ${input.name}`}
                          onClick={() => {
                            clearOutputs();
                            URL.revokeObjectURL(input.objectUrl);
                            const next = inputs.filter((value) => value.id !== input.id);
                            inputResources.current = next;
                            setInputs(next);
                            setIncluded((ids) => ids.filter((id) => id !== input.id));
                          }}
                        >
                          <XIcon className="size-3" />
                        </Button>
                      </div>
                    </div>
                  ))}
                </div>
              </>
            )}
          </section>
          <section aria-labelledby="social-platform-title">
            <h2 className="mb-3 font-semibold text-sm" id="social-platform-title">
              {copy.platforms}
            </h2>
            <div className="divide-y divide-border rounded-xl border border-border">
              {socialPlatforms.map((platform) => {
                const presets = socialPresets.filter((p) => p.platform === platform.id);
                const enabled = presets.some((p) => presetIds.includes(p.id));
                return (
                  <div key={platform.id} className="p-4">
                    <div className="flex items-center justify-between gap-3">
                      <label
                        htmlFor={`platform-${platform.id}`}
                        className="cursor-pointer font-medium text-sm"
                      >
                        {platform.name}
                      </label>
                      <Switch
                        id={`platform-${platform.id}`}
                        aria-label={platform.name}
                        checked={enabled}
                        disabled={!!busy}
                        onCheckedChange={(checked) => {
                          clearOutputs();
                          setPresetIds((ids) =>
                            checked
                              ? [...ids, presets[0].id]
                              : ids.filter((id) => !presets.some((p) => p.id === id)),
                          );
                        }}
                      />
                    </div>
                    {enabled && (
                      <div className="mt-3 space-y-3 border-border border-t pt-3">
                        {presets.map((preset) => (
                          <div className="flex items-center justify-between gap-3" key={preset.id}>
                            <label htmlFor={preset.id} className="cursor-pointer text-xs leading-5">
                              {copy[preset.placement]}{" "}
                              <span className="text-muted-foreground">
                                {preset.ratio}
                                <br />
                                {preset.width} × {preset.height}
                              </span>
                            </label>
                            <Switch
                              id={preset.id}
                              aria-label={`${platform.name} ${copy[preset.placement]} ${preset.ratio}`}
                              checked={presetIds.includes(preset.id)}
                              disabled={!!busy}
                              onCheckedChange={(checked) => togglePreset(preset.id, checked)}
                            />
                          </div>
                        ))}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </section>
          <section className="space-y-4" aria-labelledby="social-settings-title">
            <h2 className="font-semibold text-sm" id="social-settings-title">
              {copy.settings}
            </h2>
            <Select
              value={fit}
              disabled={!!busy}
              onValueChange={(value: SocialFit) => {
                clearOutputs();
                setFit(value);
              }}
            >
              <SelectTrigger aria-label={copy.fit}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="contain">{copy.contain}</SelectItem>
                <SelectItem value="cover">{copy.cover}</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs leading-5 text-muted-foreground">{copy.fitHint}</p>
            <Select
              value={background}
              disabled={!!busy}
              onValueChange={(value) => {
                clearOutputs();
                setBackground(value);
              }}
            >
              <SelectTrigger aria-label={copy.background}>
                <SelectValue />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="#ffffff">{copy.white}</SelectItem>
                <SelectItem value="#000000">{copy.black}</SelectItem>
              </SelectContent>
            </Select>
            <p className="text-xs text-muted-foreground">{copy.outputHint}</p>
            <p className="font-medium text-sm">
              {total} {copy.outputs}
            </p>
            {total > MAX_SOCIAL_OUTPUTS && (
              <p role="alert" className="text-sm text-destructive">
                {copy.tooMany}
              </p>
            )}
            <Button
              className="w-full"
              aria-busy={busy === "render"}
              disabled={!!busy || !total || total > MAX_SOCIAL_OUTPUTS}
              onClick={() => void generate()}
            >
              {busy === "render" ? `${copy.processing} ${progress}/${total}` : copy.build}
            </Button>
            {busy === "render" && (
              <Button
                variant="outline"
                className="w-full"
                onClick={() => controller.current?.abort()}
              >
                {copy.cancel}
              </Button>
            )}
          </section>
        </div>
        <div className="min-w-0">
          <div className="mb-5 flex flex-wrap items-start justify-between gap-4 border-border border-b pb-5">
            <div>
              <h2
                ref={previewRef}
                tabIndex={-1}
                className="scroll-mt-32 font-serif text-2xl outline-none"
              >
                {copy.preview}
              </h2>
              <p className="mt-2 max-w-xl text-sm text-muted-foreground">{copy.previewHint}</p>
            </div>
            {outputs.length > 0 && (
              <Button
                variant="outline"
                disabled={!!busy}
                onClick={() => void downloadPack(outputs, "berryon-social-images")}
              >
                <DownloadSimpleIcon className="mr-2 size-4" />
                {copy.downloadAll}
              </Button>
            )}
          </div>
          <div role="status" aria-live="polite" className="text-sm text-muted-foreground">
            {busy === "zip" && copy.packing}
            {busy === "load" && copy.processing}
          </div>
          {error && (
            <p
              role="alert"
              className="mb-4 rounded-lg border border-destructive/30 p-3 text-sm text-destructive"
            >
              {error}
            </p>
          )}
          {busy === "render" && (
            <div className="grid min-h-96 place-items-center rounded-xl bg-muted/30">
              <BerryonLoader size="region" label={`${copy.processing} ${progress}/${total}`} />
            </div>
          )}
          {!outputs.length && busy !== "render" && (
            <div className="flex min-h-96 flex-col items-center justify-center rounded-xl bg-muted/30 px-6 py-16 text-center">
              <div className="mb-8 flex items-end gap-3 text-muted-foreground/45" aria-hidden>
                <div className="grid h-20 w-20 place-items-center rounded-md border border-current">
                  <ImagesIcon className="size-5" />
                </div>
                <div className="h-28 w-20 rounded-md border border-current" />
                <div className="h-36 w-20 rounded-md border border-current" />
              </div>
              <p className="font-serif text-2xl">{copy.empty}</p>
              <p className="mt-3 max-w-sm text-sm leading-6 text-muted-foreground">
                {copy.emptyHint}
              </p>
            </div>
          )}
          <div className="space-y-10">
            {socialPlatforms.map((platform) => {
              const pack = outputs.filter((output) => output.preset.platform === platform.id);
              if (!pack.length) return null;
              return (
                <section key={platform.id} data-platform-pack={platform.id} className="min-w-0">
                  <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
                    <h3 className="text-xl font-semibold">
                      {platform.name}{" "}
                      <span className="ml-1 text-sm font-normal text-muted-foreground">
                        {pack.length}
                      </span>
                    </h3>
                    <Button
                      variant="outline"
                      size="sm"
                      disabled={!!busy}
                      onClick={() => void downloadPack(pack, `berryon-${platform.id}`)}
                    >
                      {copy.downloadPack}
                    </Button>
                  </div>
                  {socialPresets
                    .filter(
                      (p) => p.platform === platform.id && pack.some((o) => o.preset.id === p.id),
                    )
                    .map((preset) => (
                      <div className="mb-6" key={preset.id}>
                        <h4 className="mb-3 text-sm text-muted-foreground">
                          {copy[preset.placement]} · {preset.ratio} · {preset.width} ×{" "}
                          {preset.height}
                        </h4>
                        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-3">
                          {pack
                            .filter((output) => output.preset.id === preset.id)
                            .map((output) => (
                              <article
                                key={output.id}
                                className="min-w-0 overflow-hidden rounded-xl border border-border bg-background"
                                data-output={output.id}
                              >
                                <a
                                  href={output.url}
                                  target="_blank"
                                  rel="noreferrer"
                                  aria-label={`${copy.preview}: ${output.fileName}`}
                                  className="block bg-muted/30 p-3 focus-visible:outline-2 focus-visible:outline-ring"
                                >
                                  <img
                                    src={output.url}
                                    alt={output.fileName}
                                    className="mx-auto max-h-72 max-w-full object-contain"
                                    width={preset.width}
                                    height={preset.height}
                                  />
                                </a>
                                <div className="space-y-2 p-3">
                                  <p className="truncate text-xs" title={output.fileName}>
                                    {output.fileName}
                                  </p>
                                  <p className="text-xs text-muted-foreground">
                                    {formatImageToolBytes(output.blob.size)} · JPG
                                  </p>
                                  {output.enlarged && (
                                    <p className="text-xs text-muted-foreground">{copy.enlarge}</p>
                                  )}
                                  <Button
                                    className="w-full"
                                    size="sm"
                                    variant="outline"
                                    disabled={!!busy}
                                    onClick={() => downloadBlob(output.blob, output.fileName)}
                                  >
                                    {copy.download}
                                  </Button>
                                </div>
                              </article>
                            ))}
                        </div>
                      </div>
                    ))}
                </section>
              );
            })}
          </div>
        </div>
      </div>
    </section>
  );
}
