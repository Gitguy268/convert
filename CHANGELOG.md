# Changelog

All notable changes to this project are recorded here. The format follows
[Keep a Changelog](https://keepachangelog.com/en/1.1.0/).

## [Unreleased]

### Text to SVG (2026-12-16)

- Added a plain text to editable SVG tool in `src/handlers/unlimitedVectorText.ts`, registered in `src/handlers/index.ts`. Its local vocabulary is in `src/handlers/unlimitedVector/text.json`.
- Added examples to the README, source credits to NOTICE and tests in `test/handlers/unlimitedVectorText.test.ts`.

### Subtitled video and more upscalers (2026-12-29)

- **Subtitled video (AI)**: a video with its speech burned in as subtitles, plus the `.srt` (`src/handlers/modelTools.ts`, `src/common/burnIn.ts`, moved out of the subtitle editor).
- **Translate to** for this output and for Subtitles, with PLaMo 3 Translate 0.8B on wllama. The model dialog shows its terms and asks for acceptance.
- Subtitles use Cohere Transcribe 2 Nano by default, with word timings (`src/localModels/transcribe.ts`). Qwen3-ASR stays as a choice under "Speech model". Dependency: `@huggingface/transformers`.
- Four upscalers from RePixel's selection: Photo, Web photo and Art at 4×, Text at 2× (`src/handlers/upscaleOnnx.ts`, `scripts/export-upscalers.py`).
- `src/localModels/transcribe.ts`, `src/handlers/upscaleOnnx.ts` and `scripts/export-upscalers.py` are also available under the MIT licence, as their headers say.
- Tests: `test/handlers/modelTools.test.ts`, `test/handlers/upscaleOnnx.test.ts`, `test/batch.test.ts` and, with `MODEL_E2E=1`, `test/localModels.browser.test.ts`.

### Blur faces (2026-12-29)

- A new output, "PNG with faces blurred": YuNet finds the faces in the browser, and each is reduced to at most 8 blocks across, so face recognition no longer matches it. The conversion fails when no face is found (`src/handlers/blurFaces.ts`, `yunet` in `recipe/requirements.config.ts`).
- Fixed: when a tool failed, the original could come back under the tool's name, unpacked from an archive that another route had made. That also concerned "PDF, redacted" (`detectFormatIds` in `src/main.ts`).

### Files over 2 GB (2026-11-29)

- From 1 GiB on, a file is passed on as a `Blob` instead of being read into memory (`src/common/largeFiles.ts`, `FileData.blob`). Only handlers marked `streams` get one, in a single step (`convertStreaming` in `src/main.ts`).
- FFmpeg reads the blob slice by slice through its own filesystem nodes and writes the output to the origin private file system (`src/handlers/FFmpeg.ts`). mediabunny uses `BlobSource` and `StreamTarget` (`src/handlers/mediabunny.ts`). The FFmpeg build is unchanged.
- Large results are saved one by one, and stored ones are cleared on the next visit.
- Tests: `test/largeFiles.test.ts`.

### Synced with upstream (2026-11-29)

Merged p2r3/convert up to `cf5ba98` (19 upstream commits): a result window that stays open with pause, discard and save, abortable long-running handlers, type-aware lints, handler options keyed by handler, and a sweep of handler fixes.

- Nothing downloads by itself any more. Results are saved from the window; several of them as one zip, encrypted if a zip password is set (`src/ui/scripts/download.ts`).
- The fork's batch summary, audio report and editor buttons moved from the result dialog into that window (`src/ui/pages/Conversion/index.tsx`, `src/ui/components/LoadingScreen/`).
- The fork's handlers use upstream's `ctx.checkpoint()` and pass the new lint rules.

### Browser-local tools (2026-11-18)

Fourteen tools that work on the file in the browser, from section C of the project ideas:

- **Frame screenshot** got windows: Windows 98, liquid glass and macOS, a title, and backgrounds (`src/handlers/imageTools.ts`).
- **Remove metadata** for JPEG, PNG and WebP without re-encoding: orientation and colour profile stay, the result lists what was found with the GPS position first (`src/handlers/stripMetadata.ts`).
- **Encrypt (age)** and **Decrypt**: any file, or several as one vault zip, with a passphrase or age public keys (`src/handlers/age.ts`, `age-encryption`).
- **Slides**: a Markdown or text note as an offline HTML deck or a PDF, in four looks (`src/handlers/slides.ts`, `src/common/markdown.ts`, `src/common/looks.ts`).
- **Board**: the Obsidian Tasks lines of a textarea-plus note as a Kanban board that saves the same note back (`src/handlers/kanban.ts`).
- **Theme from its colours**: a picture or a palette as CSS for the classic, Windows 98, liquid glass and Xiao looks, with textarea theme codes (`src/handlers/looks.ts`).
- **Page in one file**: MHTML or a zipped saved page as one HTML file, everything inlined, no script (`src/handlers/archive.ts`).
- **Font Lab**: subset to WOFF2 or TTF with HarfBuzz, and a specimen page that compares fonts (`src/handlers/fontLab.ts`, `harfbuzzjs`).
- **Redact** (words or a regular expression, removed from the file) and **Sign** (drawn or typed) for PDFs (`src/handlers/pdfTools.ts`, the signature pad in the settings panel).
- **Trim**: a preview with in and out points in the settings panel (`src/ui/components/Conversion/SettingsPanel/Trimmer.tsx`).
- **3D model** and **3D print (STL)** from a picture with forma3d-tiny-4 on ONNX Runtime: Gaussian splats, and a closed mesh by marching cubes (`src/handlers/imageTo3d.ts`).
- **Diagram to Mermaid**, **Receipt to CSV** and **Subtitles**, with models that run in the browser on llama.cpp (wllama): downloaded from Hugging Face once after asking, checked per 64 MiB and kept in the browser, or picked from disk (`src/handlers/modelTools.ts`, `src/localModels/`, `src/ui/components/ModelDialog/`, `public/vendor/wllama/`). The CSP now allows connections to Hugging Face, and nowhere else.
- An editor sheet for Mermaid (live drawing, SVG and PNG) and subtitles (waveform, timing, burn-in to MP4) (`src/ui/components/Studio/`).
- Tests: `test/handlers/localTools.test.ts`, `test/handlers/modelTools.test.ts`, more in `test/handlers/pdfTools.test.ts` and `test/batch.test.ts`, the built app in `test/localTools.browser.test.ts`, and the model tools end to end in `test/localModels.browser.test.ts` (only with `MODEL_E2E=1`).

### Synced with upstream (2026-11-15)

Merged p2r3/convert up to `45b889d` (109 upstream commits): its own FFmpeg build, prebuilts in GitHub Releases, the settings panel (`src/Settings.ts`), keyboard navigation, browsing formats without a file, the `ANY` format for archives, strict CSP with mini-coi, more three.js formats, new handlers, and GPL-2.0-or-later. How the fork's work fits on top:

- The fork's settings (`src/ConversionSettings.ts` and its form) are gone. Their keys are now in upstream's `Settings` (`maxSize`, `start`, `end`, `copyStreams`, `speed`, the audio edits, the PDF settings, `stripMetadata`, `watermark`, `colors`), declared per output format with `.options()` and read from `ctx.options`. The FFmpeg filters, the clean-up of conflicting settings and the Compress route moved to `src/edits.ts`, with tests in `test/edits.test.ts`. The zip password is a field in the settings panel.
- The FFmpeg handler is upstream's, with the fork's cuts, stream copy, audio edits, speed, longest side, metadata removal and GIF palette pass added. The multithreaded ffmpeg.wasm core and its hang workaround are dropped, because upstream's build has threads.
- coi-serviceworker and the fork's `<meta>` CSP gave way to upstream's mini-coi and shared security headers. The file:// warning moved to `public/file-protocol.js`, because the CSP allows no inline scripts.
- `threeModels` keeps only what upstream's threejs handler lacks: USDZ in and out, 3DS in, and glTF out.
- File type detection in `src/batch.ts` uses upstream's `src/detectFormat.ts`, and remembers the last choice per file extension, as upstream does.
- Handlers take no `args` parameter, as upstream's interface now requires.
- Fixed along the way: in dark mode, PPTX to PDF went through Pandoc and Typst, because html2canvas can't parse the dark theme's `color-mix()` text colour (pptxRenderer now sets its own). A cut that starts past the end stops the search with `NothingToConvertError` instead of returning an empty file.

### Changes in this fork

This repository is a fork of [p2r3/convert](https://github.com/p2r3/convert). The files below were changed or added by Lucas Van De Weerd between 2026-10-10 and 2026-10-20 and are, like the rest of the project, licensed under the GNU General Public License, version 2.

#### Added

- Per-conversion output settings (image quality, frame rate, video and audio bitrate): `src/ConversionSettings.ts`, `src/ui/components/ConversionSettings/`, with tests in `test/ConversionSettings.test.ts`.
- Two-pass palette generation for GIF output in the FFmpeg handler, and adding files to a selection that is already open.
- `NOTICE`, `CONTRIBUTING.md`, `CODE_OF_CONDUCT.md`, `SECURITY.md`, this changelog, a pull request template, `CODEOWNERS`, an issue template configuration and a Dependabot configuration.

- A separate output format for each selected file, and selections that mix file types: `src/batch.ts`, with tests in `test/batch.test.ts`.
- Zip downloads built with zip.js, with an optional AES-256 password.
- Compressing a file into its own format, with minifiers for SVG, HTML, CSS, JavaScript and JSON: `src/handlers/minify.ts`, with tests in `test/handlers/minify.test.ts`.
- Three output formats: recognised text (`src/handlers/ocr.ts`), PNG with the background removed (`src/handlers/removeBg.ts`) and merged PDF (`src/handlers/mergePdf.ts`, with tests in `test/handlers/mergePdf.test.ts`).
- Output settings for the longest side, start and end time, and removing metadata.
- Dependencies: `@zip.js/zip.js`, `svgo`, `html-minifier-terser`, `terser`, `tesseract.js`, `tesseract.js-core`, `@tesseract.js-data/eng`, `@tesseract.js-data/nld` and `onnxruntime-web`; the `u2netp` model in `recipe/requirements.config.ts`.
- `docs/multi-file.png`.

- A liquid glass action bar and dialogs, using LiquidGlass UI: `src/ui/glass.css`, with `liquid-glass-ui` in `recipe/requirements.config.ts`.
- Tests for choosing a target per file (`test/batch.test.ts`) and for the longest side setting on a video (`test/commonFormats.test.ts`).

- Compressing a PNG without changing its pixels, with OxiPNG: `src/handlers/oxipng.ts`, with tests in `test/handlers/oxipng.test.ts`. Dependency: `@jsquash/oxipng`.
- Compressing a PDF, and a "PDF pages" output that writes each page as its own file: `src/handlers/pdfTools.ts`, with tests in `test/handlers/pdfTools.test.ts`.
- Output settings for the pages of a PDF to keep, for rotating its pages, and for cutting video and audio without re-encoding.
- Colour dispersion at the edge of the glass action bar: `src/ui/glass.ts`.

- 3D model conversion with the loaders and exporters of three.js: `src/handlers/threeModels.ts`.
- Subtitle conversion between SRT, WebVTT and ASS: `src/handlers/subtitles.ts`.
- Spreadsheet conversion with SheetJS: `src/handlers/sheetjs.ts`, `recipe/sheetjs/`, with tests in `test/handlers/sheetjs.test.ts`.
- Outlook messages to EML and text (`src/handlers/outlookMsg.ts`, with tests in `test/handlers/outlookMsg.test.ts`) and vCard contacts to JSON (`src/handlers/vcard.ts`, with tests in `test/handlers/vcard.test.ts`). Dependency: `@kenjiuno/msgreader`.
- Upscaling of images and video with WebSR: `src/handlers/upscale.ts`. Dependency: `@websr/websr`.
- Threads on cross-origin isolated pages, with tests in `test/threads.test.ts` and `test/common.test.ts`. Dependencies: `@ffmpeg/core-mt` and `coi-serviceworker`.

- A Tools row above the format list with the outputs that fit the selected file, and a Help section about them: `src/batch.ts` (`toolsFor`, with tests in `test/batch.test.ts`), `src/ui/components/Conversion/FormatExplorer/`, `src/ui/pages/Conversion/index.tsx`, `src/ui/components/HelpButton/index.tsx`, `src/ConversionSettings.ts`.
- `start.command` and the `start` script in `package.json`, which serve the build on port 4319 and open it, and a message in `index.html` for a page opened from disk.
- A Content Security Policy in the build, with the inline scripts of `index.html` allowed by hash: `vite.config.js`.

- A "Check audio" tool that runs [audiocheck](https://github.com/Gitguy268/audiocheck) on MP3, FLAC, WAV, Ogg, M4A, AAC and AIFF files and shows its report in the result dialog, with a downloadable HTML copy: `src/handlers/audioCheck.ts`, `src/handlers/audiocheck/` (copied from audiocheck, MIT), `src/ui/components/AudioReport/`, with tests in `test/handlers/audiocheck.test.ts` and `test/commonFormats.test.ts`. Dependencies: `music-metadata`, `fft.js`, `loudness-worklet` and `@noble/hashes`.
- Audio settings for evening out loudness, fading in and out, mixing to mono, playing backwards, cutting silence and changing speed, applied by FFmpeg: `src/ConversionSettings.ts` (`ffmpegAudioFilter`), `src/handlers/FFmpeg.ts`, `src/handlers/mediabunny.ts`.
- PDF settings for opening a protected PDF, protecting one with a password, page numbers and a watermark, and a "Combine into one PDF" tool for pictures: `src/handlers/pdfTools.ts`, with tests in `test/handlers/pdfTools.test.ts`.
- A "Colours" setting that turns a PNG into a smaller palette image with ImageMagick and OxiPNG: `src/handlers/ImageMagick.ts`, `src/handlers/canvasToBlob.ts`. The Compress summary gives the sizes before and after.
- "Contact sheet" and "Make a video" tools: `src/handlers/videoTools.ts`.
- Format definitions for MOV, MKV, WebM, AVI, M4A, AAC and AIFF, and the `AUDIO_FILES` list: `src/Formats.ts`.

- Picture tools, from ideas of [BrowseryTools](https://github.com/aghyad97/browserytools) (no code taken): "Favicon set", "Collage", "Frame screenshot", "Halftone print" and "ASCII art in colour": `src/handlers/imageTools.ts`, with tests in `test/handlers/imageTools.test.ts`. The halftone engine is ported from [silk-screen-halftone](https://github.com/ZihangDong/silk-screen-halftone) (MIT): `src/handlers/halftone/engine.ts`.
- A "Depth map" tool with Depth Anything V2 Small: `src/handlers/depth.ts`, with `depth-anything-v2-small` in `recipe/requirements.config.ts`.
- A "Metadata report" for pictures, songs and videos, with the tempo of a song: `src/handlers/metadata.ts`, with tests in `test/handlers/metadata.test.ts` and a 120 BPM click track, `test/resources/click-120bpm.mp3`.
- Mermaid diagrams to SVG (`src/handlers/mermaid.ts`; the ELK layout is left out, see `src/handlers/mermaid/noElk.ts`) and JSON to TypeScript interfaces (`src/handlers/jsonToTs.ts`, with tests in `test/handlers/jsonToTs.test.ts`). Dependency: `mermaid`.
- A watermark setting for pictures (`src/common/canvas.ts`, `src/handlers/canvasToBlob.ts`, `src/handlers/ImageMagick.ts`) and a speed setting for video (`ffmpegSpeedFilter` in `src/ConversionSettings.ts`, `src/handlers/FFmpeg.ts`).
- Format definitions for Mermaid and TypeScript: `src/Formats.ts`.

#### Fixed

- MP4, MOV and MKV output no longer waits twenty seconds on a computer with ten or more cores: the filters of the multithreaded FFmpeg get four threads at most (`src/handlers/FFmpeg.ts`).
- WebM output from FFmpeg, which crashed in its VP9 encoder, is written as VP8 (`src/handlers/FFmpeg.ts`).
- The log of a running conversion draws its last 300 lines and not all of them for every new line, which made a conversion that tries many routes take three times as long (`src/ui/components/ConversionLogs/index.tsx`).
- A file-type icon bundle that failed to load is requested again, where no icon used to show until the page was reloaded (`src/ui/components/FileIcon/index.tsx`).

- A file that was removed from the selection can be added again.
- A single download no longer takes the type of another file whose conversion failed.
- Removing the first file no longer clears the output settings and the zip password.
- The button that adds files works from the keyboard.

#### Changed

- Files dropped or pasted onto an open selection are added to it. They used to replace it.
- The first FFmpeg conversion skips format discovery when the format cache has the formats (`src/handlers/FFmpeg.ts`, `src/Converter.ts`, `src/FormatHandler.ts`), and the development server serves `dist/cache.json` (`vite.config.js`).
- The target logic of the conversion page moved to `src/batch.ts`.
- `.github/workflows/pages.yml` gives write permissions to the deploy job only, both Bun workflows pin Bun 1.3.8, and the desktop build has the app id `com.gitguy268.convert`.
- Background removal uses the `silueta` model (44 MB) in place of `u2netp` (4.6 MB): `recipe/requirements.config.ts`, `src/handlers/removeBg.ts`.
- The glass action bar bends the format list before it frosts it, with less blur and tint, so that the bend can be seen: `src/ui/glass.css`, `src/ui/pages/Conversion/index.css`, `src/ui/index.tsx`.
- ImageMagick formats without a registered MIME type are offered, camera raw among them: `src/handlers/ImageMagick.ts`.
- A conversion keeps running while its tab is in the background, except presentation rendering and HTML to SVG, which draw with the page: `src/Converter.ts`, `src/main.ts`.
- The development server and the Docker image send the cross-origin isolation headers, and other hosts get them from a service worker: `vite.config.js`, `docker/nginx/default.conf`, `index.html`. FFmpeg, ONNX Runtime and OxiPNG use threads when they can: `src/handlers/FFmpeg.ts`, `src/handlers/removeBg.ts`, `src/common/index.ts`.
- The build system unpacks `.tgz` archives: `scripts/build/assemble.ts`.
- New format definitions: `src/Formats.ts`.
- A failed conversion names the error of the first route it tried: `src/ui/pages/Conversion/index.tsx`, `src/ui/ProgressStore.ts`, `src/main.ts`.
- `@xmldom/xmldom` is held at 0.8.15 for every package (`overrides` in `package.json`, `bun.lock`), because `epubjs` asks for 0.7, which has known vulnerabilities and no fixed release.
- For these additions, also: `src/ConversionSettings.ts`, `src/handlers/FFmpeg.ts`, `src/handlers/index.ts`, `src/main.ts`, `src/ui/components/ConversionSettings/index.tsx`, `src/ui/pages/Conversion/index.tsx`, `test/ConversionSettings.test.ts`, `vite.config.js`, `package.json`, `bun.lock`, `NOTICE` and `README.md`.

- The handlers and pages that pass those settings through: `src/Converter.ts`, `src/main.ts`, `src/common/canvas.ts`, `src/global.d.ts`, `src/handlers/FFmpeg.ts`, `src/handlers/ImageMagick.ts`, `src/handlers/canvasToBlob.ts`, `src/handlers/mediabunny.ts`, `src/ui/ProgressStore.ts`, `src/ui/components/FullPageDropOverlay/index.tsx`, `src/ui/pages/Conversion/index.tsx`, `src/ui/pages/Upload/index.tsx`, `test/commonFormats.test.ts`, `index.html`, `README.md` and `.gitignore`.
- Several pictures converted by ImageMagick to PNG, JPEG or BMP give one file each, where they used to give one file with only the first: `src/handlers/ImageMagick.ts`. This is what lets HEIC or TIFF photos reach the picture tools one by one, and two or more of them into one collage.
- `.mmd` files are read as Mermaid diagrams: the type the `mime` package gives them is mapped in `src/normalizeMimeType.ts`.
- The Tools row offers the new tools, and "Metadata" for songs and videos and "TypeScript types" for JSON: `src/batch.ts`, `src/ui/pages/Conversion/index.tsx`, `src/ui/components/HelpButton/index.tsx`. The FFmpeg helpers of `src/handlers/videoTools.ts` are exported for the metadata report.
- For the additions of 2026-10-20, also: `src/handlers/index.ts`, `test/batch.test.ts`, `test/ConversionSettings.test.ts`, `test/commonFormats.test.ts`, `vite.config.js`, `package.json`, `bun.lock`, `NOTICE` and `README.md`.
- For the additions of 2026-10-11: `src/handlers/index.ts`, `src/ui/components/FileInfo/`, `src/ui/pages/Conversion/index.css`, `vite.config.js`, `recipe/requirements.config.ts`, `package.json`, `bun.lock` and `NOTICE`, next to the files already listed above.
