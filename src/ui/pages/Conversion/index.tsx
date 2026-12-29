import "./index.css";

import { h } from "preact";
import { useState, useMemo, useEffect, useRef } from "preact/hooks";
import {
  ConversionOptions,
  SelectedFiles,
  selectFiles,
  type ConversionOption,
  type ConversionOptionsMap,
} from "src/main";
import { Mode, ModeEnum } from "src/ui/ModeStore";
import { formatIdentifier, sameFormat, type FileData, type FileFormat } from "src/FormatHandler";
import { altersContent, compressorsFor, COMPRESS_DEFAULTS, tidyEdits } from "src/edits";
import {
  getMatchingFromFormats,
  groupByTarget,
  rememberTarget,
  resolveTargets,
  siblingKeys,
  toolsFor,
  type Target,
  type TargetGroup,
} from "src/batch";
import { stripExt } from "src/common";
import { describeFound, findMetadata } from "src/handlers/stripMetadata";
import { modelsFor, parseCues, SPEECH_OUTPUTS } from "src/handlers/modelTools";
import { Studio, type StudioState } from "src/ui/components/Studio";
import { decode } from "src/common";
import { ensureModel } from "src/ui/components/ModelDialog";

import ConversionHeader from "src/ui/components/Conversion/ConversionHeader";
import FormatExplorer from "src/ui/components/Conversion/FormatExplorer";
import LoadingScreen, { type ConversionRunState } from "src/ui/components/LoadingScreen";
import Footer from "src/ui/components/Footer";
import {
  AppWindow,
  ArrowLeft,
  ArrowRight,
  AudioLines,
  Braces,
  Clapperboard,
  Combine,
  Eraser,
  Frame,
  Grid3x3,
  ImageUpscale,
  Images,
  Info,
  Archive,
  ALargeSmall,
  PencilRuler,
  Box,
  Captions,
  ReceiptText,
  Workflow,
  PenTool,
  Highlighter,
  Signature,
  Type,
  Lock,
  LockOpen,
  Palette,
  Presentation,
  ShieldOff,
  SquareKanban,
  Layers,
  LayoutDashboard,
  LayoutGrid,
  Minimize2,
  Plus,
  ScanText,
  Scissors,
} from "lucide-preact";
import Chip from "src/ui/components/Chip";
import { popupOpen } from "src/ui/PopupStore";
import FileInfoBadge, { formatFileSize } from "src/ui/components/FileInfo";
import AudioReport, { readSummaries } from "src/ui/components/AudioReport";
import type { AudioSummary } from "src/handlers/audioCheck";
import { ConversionInProgress, CurrentPage, Pages } from "src/ui/AppState";
import { ProgressStore, ROUTE_FAILED } from "src/ui/ProgressStore";
import { fileSize, MEMORY_LIMIT, streamFrom } from "src/common/largeFiles";
import StyledButton, { ButtonVariant } from "src/ui/components/StyledButton";
import SettingsPanel from "src/ui/components/Conversion/SettingsPanel";
import {
  ConversionSettings,
  SettingsPanelOpen,
  setSetting,
  ZipPassword,
  applicableSettings,
  availableSettings,
} from "src/ui/ConversionSettingsStore";

type ConversionStep = "select-from" | "select-to" | "converting";

/** What a run ended with, shown in the result window until it is discarded. */
interface RunResult {
  title?: string;
  outputs: FileData[];
  mime: string;
  archiveName: string;
  password: string;
  summary: string[];
  reports: AudioSummary[];
  /** Results the editors can open. */
  editable: StudioState[];
}

const NO_RESULT: RunResult = {
  outputs: [],
  mime: "",
  archiveName: "converted",
  password: "",
  summary: [],
  reports: [],
  editable: [],
};

const readFiles = (files: File[]): Promise<FileData[]> =>
  Promise.all(
    files.map(async (file) => ({
      name: file.name,
      bytes: new Uint8Array(await file.arrayBuffer()),
    })),
  );

/** The files as they are, to be read piece by piece (src/common/largeFiles.ts). */
const asBlobs = (files: File[]): FileData[] =>
  files.map((file) => ({ name: file.name, bytes: new Uint8Array(0), blob: file }));

const TOO_LARGE =
  "files of 2 GB and more can only go between audio and video formats that FFmpeg or mediabunny handle";

const NO_TARGET: Target = { from: null, to: null };

/** How the shortcuts of {@link toolsFor} are shown, by the `format` of their output. */
const TOOLS: Record<string, { label: string; icon: preact.JSX.Element }> = {
  ocr: { label: "Read text (OCR)", icon: <ScanText size={14} /> },
  nobg: { label: "Remove background", icon: <Eraser size={14} /> },
  "upscaled-photo": { label: "Upscale photo 2×", icon: <ImageUpscale size={14} /> },
  "upscaled-drawing": { label: "Upscale drawing 2×", icon: <ImageUpscale size={14} /> },
  "upscaled-general": { label: "Upscale photo 4×", icon: <ImageUpscale size={14} /> },
  "upscaled-film": { label: "Upscale film 2×", icon: <ImageUpscale size={14} /> },
  "upscaled-animation": { label: "Upscale animation 2×", icon: <ImageUpscale size={14} /> },
  "pdf-pages": { label: "Split into pages", icon: <Scissors size={14} /> },
  "pdf-merged": { label: "Merge PDFs", icon: <Combine size={14} /> },
  "pdf-from-images": { label: "Combine into one PDF", icon: <Images size={14} /> },
  "contact-sheet": { label: "Contact sheet", icon: <LayoutGrid size={14} /> },
  "audio-check": { label: "Check audio", icon: <AudioLines size={14} /> },
  "audio-video": { label: "Make a video", icon: <Clapperboard size={14} /> },
  favicon: { label: "Favicon set", icon: <AppWindow size={14} /> },
  framed: { label: "Frame screenshot", icon: <Frame size={14} /> },
  halftone: { label: "Halftone print", icon: <Grid3x3 size={14} /> },
  depth: { label: "Depth map", icon: <Layers size={14} /> },
  collage: { label: "Collage", icon: <LayoutDashboard size={14} /> },
  metadata: { label: "Metadata", icon: <Info size={14} /> },
  ts: { label: "TypeScript types", icon: <Braces size={14} /> },
  trim: { label: "Trim", icon: <Scissors size={14} /> },
  "edit-mermaid": { label: "Edit diagram", icon: <PencilRuler size={14} /> },
  "edit-subtitles": { label: "Edit subtitles", icon: <PencilRuler size={14} /> },
  "clean-jpeg": { label: "Remove metadata", icon: <ShieldOff size={14} /> },
  "clean-png": { label: "Remove metadata", icon: <ShieldOff size={14} /> },
  "clean-webp": { label: "Remove metadata", icon: <ShieldOff size={14} /> },
  looks: { label: "Theme from its colours", icon: <Palette size={14} /> },
  slides: { label: "Slides", icon: <Presentation size={14} /> },
  "slides-pdf": { label: "Slides as PDF", icon: <Presentation size={14} /> },
  kanban: { label: "Board", icon: <SquareKanban size={14} /> },
  "archived-page": { label: "Page in one file", icon: <Archive size={14} /> },
  "woff2-subset": { label: "Subset for the web", icon: <Type size={14} /> },
  "ttf-subset": { label: "Subset as TTF", icon: <Type size={14} /> },
  "font-specimen": { label: "Specimen", icon: <ALargeSmall size={14} /> },
  "pdf-redacted": { label: "Redact", icon: <Highlighter size={14} /> },
  "pdf-signed": { label: "Sign", icon: <Signature size={14} /> },
  "mermaid-from-image": { label: "Diagram to Mermaid (AI)", icon: <Workflow size={14} /> },
  "receipt-csv": { label: "Receipt to CSV (AI)", icon: <ReceiptText size={14} /> },
  "svg-unlimited-vector": { label: "Redraw as SVG (AI)", icon: <PenTool size={14} /> },
  "video-subtitled": { label: "Subtitled video (AI)", icon: <Captions size={14} /> },
  "transcript-srt": { label: "Subtitles (AI)", icon: <Captions size={14} /> },
  "mesh-3d-glb": { label: "3D model", icon: <Box size={14} /> },
  "mesh-3d-stl": { label: "3D print (STL)", icon: <Box size={14} /> },
  age: { label: "Encrypt (age)", icon: <Lock size={14} /> },
  "age-opened": { label: "Decrypt", icon: <LockOpen size={14} /> },
};

/** Video and sound: what has a start and an end to cut between. */
const isTimed = (format: FileFormat) => {
  const categories = Array.isArray(format.category) ? format.category : [format.category];
  return (
    (categories.includes("video") && !categories.includes("image")) || categories.includes("audio")
  );
};

/** Tools that can't run without one setting, or that few would guess have it: picking them opens the settings. */
const NEEDS_SETTING: Record<string, string> = {
  age: "passphrase",
  "age-opened": "passphrase",
  "pdf-redacted": "redact",
  "pdf-signed": "signature",
  "video-subtitled": "translateTo",
};

function countAvailableFormats(
  options: ConversionOptionsMap,
  direction: "from" | "to",
  advancedMode: boolean,
): number {
  const seen = new Set<string>();
  let count = 0;

  for (const [format] of options) {
    if (direction === "from" && !format.from) continue;
    if (direction === "to" && !format.to) continue;

    if (advancedMode) {
      count += 1;
      continue;
    }

    const dedupeKey = formatIdentifier(format);
    if (seen.has(dedupeKey)) continue;
    seen.add(dedupeKey);
    count += 1;
  }

  return count;
}

function getConversionOptions(): ConversionOptionsMap {
  if (ConversionOptions.size) return ConversionOptions;
  throw new Error("Can't build format list!", { cause: "UI got empty global format list" });
}

function totalSize(files: FileData[]) {
  return files.reduce((sum, file) => sum + fileSize(file), 0);
}

function removeFile(key: string) {
  const rest = Object.fromEntries(Object.entries(SelectedFiles.value).filter(([k]) => k !== key));
  SelectedFiles.value = rest;
  if (Object.keys(rest).length === 0) CurrentPage.value = Pages.Upload;
}

/**
 * The settings an output format takes. In simple mode a format stands for every handler's
 * version of it, so only the settings they share by name are offered (as upstream does).
 */
function specsFor(options: ConversionOptionsMap, formats: FileFormat[], advanced: boolean) {
  if (advanced) {
    return availableSettings(
      formats.flatMap((format) => {
        const handler = options.get(format);
        return handler ? [[format, handler] as ConversionOption] : [];
      }),
    );
  }
  const ids = new Set(formats.map(formatIdentifier));
  return availableSettings(
    [...options].filter(([f]) => f.to && ids.has(formatIdentifier(f))),
    true,
  );
}

export default function Conversion() {
  const actionRef = useRef<HTMLButtonElement>(null);
  const filesRef = useRef<HTMLDivElement>(null);
  const actionBarRef = useRef<HTMLDivElement>(null);
  const addButtonRef = useRef<HTMLButtonElement>(null);
  const previousStep = useRef<ConversionStep | null>(null);
  const allOptions = getConversionOptions();
  const entries = useMemo(
    // oxlint-disable-next-line typescript/no-unnecessary-type-assertion -- SelectedFiles holds files
    () => Object.entries(SelectedFiles.value) as [string, File][],
    [SelectedFiles.value],
  );
  const isAdvanced = Mode.value === ModeEnum.Advanced;

  // targets the user has touched; resolveTargets derives the rest
  const [stored, setStored] = useState<Record<string, Target>>({});
  const targets = useMemo(
    () => resolveTargets(allOptions, entries, stored, Mode.value === ModeEnum.Simple),
    [allOptions, entries, stored],
  );

  const [chosenKey, setChosenKey] = useState<string>();
  const activeKey = chosenKey && targets[chosenKey] ? chosenKey : entries[0]?.[0];
  const activeFile = entries.find(([key]) => key === activeKey)?.[1];
  const { from: fromOption, to: toOption } = targets[activeKey] ?? NO_TARGET;

  const matchingFrom = useMemo(
    () => getMatchingFromFormats(allOptions, activeFile ? [activeFile] : []),
    [allOptions, activeFile],
  );

  const matchingFromSet = useMemo(() => new Set([...matchingFrom].map(([f]) => f)), [matchingFrom]);

  const [step, setStep] = useState<ConversionStep>(fromOption ? "select-to" : "select-from");
  // with no file at all, the page is for browsing the formats
  const [showAll, setShowAll] = useState(entries.length === 0);
  const [applyToAll, setApplyToAll] = useState(true);
  const [isConverting, setIsConverting] = useState(false);
  const [converting, setConverting] = useState<TargetGroup<{ file: File }> | null>(null);
  const [runState, setRunState] = useState<ConversionRunState>("running");
  const [run, setRun] = useState<RunResult>(NO_RESULT);
  const runId = useRef(0);

  useEffect(() => {
    if (!activeFile || isConverting) return;
    setStep(fromOption ? "select-to" : "select-from");
    setShowAll(false);
  }, [activeKey]);

  // the next file of the same kind starts from this choice
  useEffect(() => {
    for (const [key, file] of entries) if (targets[key]) rememberTarget(file, targets[key]);
  }, [targets]);

  useEffect(() => {
    if (previousStep.current === "converting" && step !== "converting" && !popupOpen.peek()) {
      actionRef.current?.focus();
    }
    previousStep.current = step;
  }, [step]);

  const toFormats = [...new Set(Object.values(targets).flatMap((t) => (t.to ? [t.to[0]] : [])))];
  const settingSpecs = useMemo(
    () => specsFor(allOptions, toFormats, isAdvanced),
    [allOptions, toFormats.map(formatIdentifier).join(), isAdvanced],
  );
  const settings = applicableSettings(settingSpecs);

  const toSiblings = siblingKeys(entries, targets, activeKey, "to");

  const setOption = (kind: keyof Target, option: ConversionOption | null) => {
    if (!activeKey) return;
    const next = { ...targets };
    const siblings = applyToAll ? siblingKeys(entries, targets, activeKey, kind) : [];
    for (const key of [activeKey, ...siblings]) {
      next[key] = { ...targets[key], [kind]: option };
    }
    setStored(next);
  };

  const handleFromSelect = (option: ConversionOption | null) => setOption("from", option);
  const handleToSelect = (option: ConversionOption | null) => setOption("to", option);

  const handleNext = () => {
    if (step === "select-from" && fromOption) {
      setStep("select-to");
    }
  };

  const handleBack = () => {
    if (step === "select-to") {
      setStep("select-from");
    }
  };

  const handleFromToClickFrom = () => {
    setStep("select-from");
  };

  const handleFromToClickTo = () => {
    setStep("select-to");
  };

  const compressors = fromOption ? compressorsFor(fromOption[0], window.handlerDefs) : [];
  const allReady =
    entries.length > 0 && entries.every(([key]) => targets[key].from && targets[key].to);

  const handleConvert = async () => {
    if (!allReady) return;

    const id = ++runId.current;
    const isCurrent = () => runId.current === id;
    setIsConverting(true);
    ConversionInProgress.value = true;
    setStep("converting");
    setRunState("running");
    setRun(NO_RESULT);
    ProgressStore.reset();
    const abortController = ProgressStore.controller;

    try {
      const groups = groupByTarget(
        entries.map(([key, file]) => ({ file, from: targets[key].from!, to: targets[key].to! })),
      );
      setConverting(groups[0]);
      // the model tools ask for their model first, once (src/ui/components/ModelDialog)
      for (const model of new Set(groups.flatMap((g) => modelsFor(g.to[0].format, settings)))) {
        if (!(await ensureModel(model))) {
          // declined: back to the choice of formats, there is nothing to resume
          handleDiscard();
          return;
        }
      }

      const outputs: FileData[] = [];
      const summary: string[] = [];
      // results the editors can open: Mermaid read from a picture, subtitles from speech
      const editable: StudioState[] = [];
      let outputMime = "";
      let failed = 0;

      for (const group of groups) {
        abortController.signal.throwIfAborted();
        setConverting(group);

        const [fromFormat, fromHandler] = group.from;
        const [toFormat, toHandler] = group.to;
        const label = `${fromFormat.format.toUpperCase()} → ${toFormat.format.toUpperCase()}`;
        const files = group.items.map(({ file }) => file);
        const inputSize = files.reduce((sum, file) => sum + file.size, 0);
        const large = files.some((file) => file.size >= streamFrom());
        const fits = files.every((file) => file.size < MEMORY_LIMIT);

        const compress = sameFormat(fromFormat, toFormat);
        if (compress && !compressorsFor(toFormat, window.handlerDefs).length) {
          outputs.push(...(large ? asBlobs(files) : await readFiles(files)));
          outputMime = toFormat.mime;
          summary.push(`${label}: already in this format, returned as is.`);
          continue;
        }

        // the settings this group's output takes, plus a default quality when compressing
        const groupSpecs = specsFor(allOptions, [toFormat], isAdvanced);
        const chosen = applicableSettings(groupSpecs, settings);
        const defaults = compress ? applicableSettings(groupSpecs, COMPRESS_DEFAULTS) : {};
        const groupSettings = tidyEdits({ ...defaults, ...chosen }, chosen);
        const logStart = ProgressStore.logs.value.length;
        const convert = (inputs: FileData[]) =>
          window.tryConvertByTraversing(
            inputs,
            { handler: fromHandler, format: fromFormat },
            { handler: toHandler, format: toFormat },
            { abort: abortController.signal, settings: groupSettings },
          );
        // a large file is streamed if a handler can; else read whole, if it fits in memory
        let output = large ? await convert(asBlobs(files)) : null;
        let inputs: FileData[] = [];
        if (!output && fits) {
          abortController.signal.throwIfAborted();
          inputs = await readFiles(files);
          output = await convert(inputs);
        }
        abortController.signal.throwIfAborted();

        if (!output) {
          failed++;
          // the route tried first is the most direct one, so its error says most about why
          const reason = ProgressStore.logs.value
            .slice(logStart)
            .find((log) => log.message.startsWith(ROUTE_FAILED))
            ?.message.slice(ROUTE_FAILED.length)
            .split("\n")[0];
          summary.push(
            `${label}: failed, ${fits ? "no working conversion route" : TOO_LARGE}.` +
              (reason ? ` The first route gave: ${reason}` : ""),
          );
          continue;
        }
        outputs.push(...output.files);
        if (toFormat.format === "mermaid-from-image") {
          for (const file of output.files)
            editable.push({ kind: "mermaid", name: file.name, text: decode(file.bytes) });
        } else if (SPEECH_OUTPUTS.includes(toFormat.format)) {
          // a subtitled video comes with its subtitles next to it
          const subtitles = output.files.filter((file) => /\.(srt|vtt)$/.test(file.name));
          for (const [i, file] of subtitles.entries()) {
            editable.push({
              kind: "subtitles",
              name: file.name,
              cues: parseCues(decode(file.bytes)),
              media: group.items[i]?.file,
            });
          }
        }
        // set here, not earlier, so a group that failed can't label another group's file
        // and it is not of one kind when a video comes with its subtitles
        outputMime =
          toFormat.format === "video-subtitled" ? "application/octet-stream" : toFormat.mime;

        let line = `${label}: via ${output.path.map((c) => c.format.format).join(" → ")}.`;
        // what was in the pictures, above all where they were taken, is the point of the tool
        if (toFormat.format.startsWith("clean-")) {
          for (const input of inputs)
            summary.push(describeFound(input.name, findMetadata(input.bytes)));
        }
        if (compress) {
          const outputSize = totalSize(output.files);
          const saved = 1 - outputSize / inputSize;
          const sizes = `${formatFileSize(inputSize)} → ${formatFileSize(outputSize)}`;
          if (saved > 0) line = `${label}: ${Math.round(saved * 100)}% smaller (${sizes}).`;
          else if (altersContent(groupSettings)) line = `${label}: done (${sizes}).`;
          else line = `${label}: could not be made smaller, original kept.`;
          if (groupSettings.protect) line += " Protected with a password.";
          else if (groupSettings.password) line += " Unlocked: it opens without a password now.";
        }
        // a setting that silently did nothing is worse than no setting, above all "remove metadata"
        const applied = new Set(output.path.flatMap((node) => Object.keys(node.options ?? {})));
        const skipped = Object.keys(groupSettings).filter((key) => !applied.has(key));
        if (skipped.length) {
          const names = skipped.map((key) => settingSpecs.get(key)?.label ?? key);
          line += ` Not applied, no step of this route supports it: ${names.join(", ")}.`;
        }
        summary.push(line);
      }

      if (!isCurrent()) return;
      // a report is read here, and saved only when asked for
      const reports = groups.every((group) => group.to[0].format === "audio-check")
        ? readSummaries(outputs)
        : [];
      setRun({
        title: failed && failed < groups.length ? "Converted, with failures" : undefined,
        outputs,
        mime: outputMime,
        archiveName: `${stripExt(entries[0][1].name) || "files"}-converted`,
        password: ZipPassword.value,
        summary,
        reports,
        editable,
      });
      setRunState(failed === groups.length ? "error" : "done");
    } catch (e) {
      console.error(e);
      if (!isCurrent()) return;
      if (e instanceof Error && e.name === "AbortError") {
        setRunState("paused");
      } else {
        setRunState("error");
        const reason = e instanceof Error ? e.message : String(e);
        setRun({ ...NO_RESULT, summary: [`An unexpected error occurred: ${reason}`] });
      }
    } finally {
      if (isCurrent()) {
        setIsConverting(false);
        ConversionInProgress.value = false;
      }
    }
  };

  const handleDiscard = () => {
    runId.current++;
    ProgressStore.abort();
    setIsConverting(false);
    ConversionInProgress.value = false;
    setRun(NO_RESULT);
    setConverting(null);
    setStep("select-to");
  };

  // files added or dropped while a result is on screen go back to the choice of formats
  useEffect(() => {
    if (step === "converting" && !isConverting) handleDiscard();
  }, [entries]);

  const addFileRef = useRef<HTMLInputElement>(null);

  const handleAddClick = (ev: MouseEvent) => {
    ev.preventDefault();
    addFileRef.current?.click();
  };

  const handleAddChange = () => {
    selectFiles(Array.from(addFileRef.current?.files ?? []), true);
    // otherwise picking a file that was removed again fires no change event
    if (addFileRef.current) addFileRef.current.value = "";
  };

  const tools =
    step === "select-to" && fromOption
      ? [
          // a cut keeps the format: the trimmer in the settings marks it
          ...(isTimed(fromOption[0]) && compressors.length
            ? [{ id: "trim", option: compressors[0] }]
            : []),
          // the editors open the file as it is, without converting
          ...(fromOption[0].mime === "text/vnd.mermaid"
            ? [{ id: "edit-mermaid", option: fromOption }]
            : []),
          ...(["application/x-subrip", "text/vtt"].includes(fromOption[0].mime)
            ? [{ id: "edit-subtitles", option: fromOption }]
            : []),
          ...toolsFor(fromOption[0], toSiblings.length + 1, "gpu" in navigator).flatMap((id) => {
            const matches = [...allOptions].filter(([format]) => format.to && format.format === id);
            const option = matches.find(([f]) => f.mime === fromOption[0].mime) ?? matches[0];
            return option ? [{ id, option }] : [];
          }),
        ]
      : [];

  /** Opens the chosen file in its editor; subtitles take a video or song selected with them. */
  const openEditor = async (id: string) => {
    if (!activeFile) return;
    const text = await activeFile.text();
    if (id === "edit-mermaid") {
      Studio.value = { kind: "mermaid", name: activeFile.name, text };
      return;
    }
    const media = entries
      .map(([, file]) => file)
      .find((file) => /^(video|audio)\//.test(file.type));
    Studio.value = { kind: "subtitles", name: activeFile.name, cues: parseCues(text), media };
  };

  const canProceed = step === "select-from" ? !!fromOption : allReady;
  const multiple = entries.length > 1;

  return (
    <div className="conversion-body">
      <ConversionHeader
        logoDisabled={isConverting}
        settingsCount={Object.keys(settings).length}
        settingsDisabled={step === "converting"}
      />

      <main className="conversion-main">
        {step === "converting" ? (
          <LoadingScreen
            fileName={converting?.items[0].file.name || "file"}
            fileSize={converting?.items[0].file.size}
            from={converting?.from[0]}
            to={converting?.to[0]}
            state={runState}
            title={runState === "done" ? run.title : undefined}
            outputFiles={run.outputs}
            outputMime={run.mime}
            archiveName={run.archiveName}
            password={run.password}
            onPause={() => ProgressStore.abort()}
            onResume={handleConvert}
            onDiscard={handleDiscard}
          >
            {run.reports.length > 0 && <AudioReport summaries={run.reports} />}
            {/* a report says it all, unless something failed beside it */}
            {(!run.reports.length || run.title || runState === "error") &&
              run.summary.map((line) => <p key={line}>{line}</p>)}
            {run.editable.length > 0 && (
              <div className="conversion-editors">
                {run.editable.map((state) => (
                  <button
                    key={state.name}
                    type="button"
                    onClick={() => {
                      Studio.value = state;
                    }}
                  >
                    Open {state.name} in the editor
                  </button>
                ))}
              </div>
            )}
          </LoadingScreen>
        ) : (
          <FormatExplorer
            searchScopeRef={actionBarRef}
            conversionOptions={allOptions}
            matchingFrom={matchingFromSet}
            onBack={handleBack}
            onAdvance={(option) => {
              if (step === "select-from") {
                handleFromSelect(option);
                setStep("select-to");
              } else {
                handleToSelect(option);
                requestAnimationFrame(() => actionRef.current?.focus());
              }
            }}
            onSelect={step === "select-from" ? handleFromSelect : handleToSelect}
            direction={step === "select-from" ? "from" : "to"}
            fromOption={fromOption}
            toOption={toOption}
            fromCount={countAvailableFormats(
              showAll ? allOptions : matchingFrom,
              "from",
              isAdvanced,
            )}
            toCount={countAvailableFormats(allOptions, "to", isAdvanced)}
            onClickFrom={handleFromToClickFrom}
            onClickTo={handleFromToClickTo}
            showAll={showAll}
            onShowAll={() => setShowAll(true)}
            tools={
              tools.length > 0 &&
              tools.map(({ id, option }) => {
                const selected =
                  id === "trim"
                    ? !!toOption &&
                      toOption[0] === option[0] &&
                      !!ConversionSettings.value.copyStreams
                    : toOption?.[0].format === id;
                return (
                  <Chip
                    key={id}
                    label={TOOLS[id].label}
                    icon={TOOLS[id].icon}
                    selected={selected}
                    onClick={() => {
                      if (id === "edit-mermaid" || id === "edit-subtitles") {
                        void openEditor(id);
                        return;
                      }
                      handleToSelect(selected ? null : option);
                      if (id === "trim" && !selected) {
                        setSetting("copyStreams", true);
                        SettingsPanelOpen.value = true;
                      }
                      // show where the setting of these tools goes
                      const needs = NEEDS_SETTING[id];
                      if (!selected && needs && !ConversionSettings.value[needs]) {
                        SettingsPanelOpen.value = true;
                      }
                    }}
                  />
                );
              })
            }
          />
        )}
        {SettingsPanelOpen.value && step !== "converting" && (
          <SettingsPanel
            specs={settingSpecs}
            trimFile={activeFile && fromOption && isTimed(fromOption[0]) ? activeFile : undefined}
            formatName={toFormats.map((f) => f.format.toUpperCase()).join(", ") || undefined}
          />
        )}
      </main>

      {step !== "converting" &&
        // h() because Preact's JSX types don't know this custom element (src/ui/glass.ts)
        h(
          "dispersive-glass",
          { class: "conversion-dock", refraction: true, "refraction-scale": 28 },
          <div className="conversion-action-bar" ref={actionBarRef}>
            <div className="conversion-action-files" ref={filesRef}>
              {entries.map(([key, file]) => (
                <FileInfoBadge
                  key={key}
                  fileName={file.name}
                  fileSize={file.size}
                  extension={file.name.split(".").pop()}
                  mimeType={file.type}
                  onRemove={() => {
                    // badges render in SelectedFiles order, so the key's index matches the DOM
                    const buttons = [
                      ...(filesRef.current?.querySelectorAll<HTMLButtonElement>(
                        ".file-info-remove",
                      ) ?? []),
                    ];
                    const index = Object.keys(SelectedFiles.value).indexOf(key);
                    const next = buttons[index + 1] ?? buttons[index - 1];
                    removeFile(key);
                    requestAnimationFrame(() => {
                      if (next?.isConnected) next.focus();
                      else addButtonRef.current?.focus();
                    });
                  }}
                  active={multiple && key === activeKey}
                  target={
                    multiple ? (targets[key]?.to?.[0].format.toUpperCase() ?? "?") : undefined
                  }
                  onClick={multiple ? () => setChosenKey(key) : undefined}
                />
              ))}
              <button
                ref={addButtonRef}
                type="button"
                className="file-info-badge file-info-add"
                onClick={handleAddClick}
                aria-label="Add more files"
              >
                <Plus size={16} />
              </button>
              <input ref={addFileRef} type="file" multiple hidden onChange={handleAddChange} />
            </div>
            {step === "select-to" && toSiblings.length > 0 && (
              <label
                className="conversion-apply-all"
                title="Untick to choose a different output for this file only"
              >
                <input
                  type="checkbox"
                  checked={applyToAll}
                  onChange={(ev) => setApplyToAll(ev.currentTarget.checked)}
                />
                All {toSiblings.length + 1} {fromOption?.[0].format.toUpperCase()} files
              </label>
            )}
            {step === "select-to" && compressors.length > 0 && (
              <StyledButton
                onClick={() => handleToSelect(compressors[0])}
                title="Keep the format and make the file smaller"
              >
                <Minimize2 size={16} />
                Compress
              </StyledButton>
            )}
            {step === "select-to" && (
              <StyledButton onClick={handleBack}>
                <ArrowLeft size={16} />
                Back
              </StyledButton>
            )}
            <StyledButton
              buttonRef={actionRef}
              className="conversion-primary-action"
              variant={ButtonVariant.Primary}
              disabled={!canProceed}
              title={
                step === "select-to" && !allReady ? "Choose an output for every file" : undefined
              }
              onClick={step === "select-from" ? handleNext : handleConvert}
            >
              {step === "select-from" ? "Next" : "Convert"}
              {step === "select-from" && <ArrowRight size={16} />}
            </StyledButton>
          </div>,
        )}

      <Footer />
    </div>
  );
}
