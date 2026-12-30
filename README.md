<div align="center">

<img src="docs/logo.png" alt="" width="96">

# [Convert to it!](https://convert.to.it/)

**Truly universal online file converter.**

[What this fork adds](#what-this-fork-adds) · [Usage](#usage) · [Run it yourself](#deployment) · [Contributing](#contributing) · [Acknowledgements](#acknowledgements)

![Licence: GPL-2.0-or-later](https://img.shields.io/badge/licence-GPL--2.0--or--later-blue)
[![Fork of p2r3/convert](https://img.shields.io/badge/fork%20of-p2r3%2Fconvert-8250df)](https://github.com/p2r3/convert)
![Runs in the browser](https://img.shields.io/badge/uploads-none-brightgreen)
![Built with Bun and Vite](https://img.shields.io/badge/built%20with-Bun%20%2B%20Vite-black)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/screenshot-dark.png">
  <img src="docs/screenshot-light.png" alt="An MP4 file loaded and GIF chosen as the output, out of 82 image formats; category filters run from Image and Video to 3D Model and Database" width="860">
</picture>

</div>

Many online file conversion tools are **boring** and **insecure**. They only allow conversion between two formats in the same medium (images to images, videos to videos, etc.), and they require that you _upload your files to some server_.

This is not just terrible for privacy, it's also incredibly lame. What if you _really_ need to convert an AVI video to a PDF document? Try to find an online tool for that, I dare you.

[Convert.to.it](https://convert.to.it/) aims to be a tool that "just works". You're almost _guaranteed_ to get an output - perhaps not always the one you expected, but it'll try its best to not leave you hanging.

For a semi-technical overview of this tool, check out the video: https://youtu.be/btUbcsTbVA8

<!-- live-links -->

**Live:** [gitguy268.github.io/convert](https://gitguy268.github.io/convert/) · [convert-eight-sigma.vercel.app](https://convert-eight-sigma.vercel.app)
<!-- /live-links -->

<!-- run-steps:start -->

## Run it locally, step by step

1. **Install [Bun](https://bun.sh).**

2. **Get the code:**

   ```sh
   git clone https://github.com/Gitguy268/convert.git
   cd convert
   ```

3. **Install the dependencies:**

   ```sh
   bun install
   ```

4. **Start it:**

   ```sh
   bun run dev
   ```

5. **Open the address it prints** (usually <http://localhost:5173/>). Press `Ctrl+C` to stop.

<!-- run-steps:end -->

## What this fork adds

This is a fork of [p2r3/convert](https://github.com/p2r3/convert). The rest of this README is the original project's, apart from the notes that mention the fork. [CHANGELOG.md](CHANGELOG.md) lists every changed file.

<img src="docs/settings.png" alt="The Output settings dialog for an MP4 to GIF conversion, with fields for frame rate, longest side, start, end and a zip password" width="350" align="right">

- **Per-conversion output settings.** The settings button in the header (upstream's settings panel) offers the options the chosen output takes. Upstream's width, height, quality, codecs, frame rate, bitrates, sample rate and channels are joined by this fork's longest side, start and end time, speed, removing metadata, watermark, PNG colours, the audio edits and the PDF settings below. Leave a field empty to use the default.
- **Better GIFs.** GIF output from the FFmpeg handler generates its palette in a first pass and uses it in a second.
- **Adding files to a selection that is already open.**
- **Video and audio files over 2 GB.** A browser can't hold that much in one piece, so conversions failed. From 1 GB on, FFmpeg and mediabunny now read the file piece by piece and write the result to the browser's own storage on disk. Tried in Chrome with a 2.5 GB MP4 (cut without re-encoding, to MKV, Compress) and a 2.5 GB AVI (to WAV).

<br clear="right">

<img src="docs/multi-file.png" alt="Four files of three types in the file bar, each labelled with its own output: a JPG to JPEG, one PNG to OCR, another PNG to NOBG and an SVG to SVG" width="860">

- **A different output for every file.** Files of different types can be added together. Click a file in the bar to choose its output. A choice applies to all files of that type unless you untick "All files".
- **One download.** Results are saved from the result window. Several outputs go into one zip by default, built with [zip.js](https://github.com/gildas-lormeau/zip.js). A zip password in the settings panel encrypts it with AES-256.
- **Compress.** Converts a file to its own format and makes it smaller: JPEG, WebP and AVIF are re-encoded, PNG is optimised without changing a pixel (with OxiPNG, the codec of [Squoosh](https://github.com/GoogleChromeLabs/squoosh)), PDF is recompressed and its photos re-encoded, video and audio are transcoded, and SVG, HTML, CSS, JavaScript and JSON are minified. If the result is not smaller, you get the original back.
- **Four new outputs.** "Recognised text (OCR)" reads English and Dutch text from images and PDF pages, "PNG with background removed" cuts out the subject of an image, "Merged PDF" joins the selected PDFs in the order of the file bar, and "PDF pages" writes every page as a PDF of its own.
- **PDF pages and rotation.** With a PDF as input and PDF as output, Settings has "Pages to keep" (such as `2-5,8`, in the order you write them) and "Rotate pages". Bookmarks and form fields are kept. The tools follow those of [Stirling-PDF](https://github.com/Stirling-Tools/Stirling-PDF) and run on mupdf.
- **Cutting without re-encoding.** With a video or audio file and its own format as output, "Cut without re-encoding" in Settings copies the streams between the start and end time, the way [LosslessCut](https://github.com/mifi/lossless-cut) does. It takes a fraction of the time and loses no quality.
- **Liquid glass.** The action bar is a pane of glass that floats over the format list, and dialogs are glass sheets. The material comes from [LiquidGlass UI](https://github.com/hwyuanzi/LiquidGlass-UI). The action bar bends what is behind it at its edges and splits the colours slightly there, an effect of [Liquid Glass Studio](https://github.com/iyinchao/liquid-glass-studio).
- **More formats.** 3D models (STL, PLY, FBX, 3MF, Collada, 3DS and USDZ in; GLB, glTF, OBJ, STL, PLY and USDZ out) with the loaders of three.js. Subtitles (SRT, WebVTT and ASS). Spreadsheets (XLS, XLSX, ODS and CSV, in both directions) with [SheetJS](https://sheetjs.com/). Outlook messages (MSG to EML or text) and vCard contacts (to JSON, and from there to CSV). And about 65 image formats that ImageMagick could read all along but that were hidden, among them the raw files of Canon, Nikon, Sony, Fuji and other cameras. The list of what was missing came from [ConvertX](https://github.com/C4illin/ConvertX).
- **Upscaling.** Four outputs double the size of an image or a video on the graphics card, with the networks of [WebSR](https://github.com/sb2702/websr): "Photo, upscaled 2×" and "Drawing, upscaled 2×" as PNG, and "Film, upscaled 2×" and "Animation, upscaled 2×" as MP4. Video goes frame by frame through mediabunny, as in [Upscaler Studio](https://github.com/avelinocarloscorrea/upscaler-studio), and keeps its sound. Four more outputs for images use the models of [RePixel](https://github.com/juansebsol/re-pixel) on ONNX Runtime: "Photo", "Web photo" (repairs JPEG damage) and "Art" at 4×, and "Text" at 2×. They are 3 to 30 MB each, downloaded once after asking.
- **A Tools row.** Above the list of 459 formats, the outputs that are tools and not formats get a button of their own, for the files they fit: "Read text (OCR)", "Remove background", "Favicon set", "Frame screenshot", "Halftone print", "Depth map", "Collage" and "Combine into one PDF" for images, "Upscale 2×" for images and video, "Upscale photo 4×" for images, "Contact sheet" and "Subtitled video" for video, "Check audio" and "Make a video" for audio, "Metadata" for audio and video, "Split into pages" and "Merge PDFs" for PDFs, and "TypeScript types" for JSON. Help describes them, and Compress and the settings.
- **A double-click start.** `start.command` builds the app when the build is missing or older than the source, serves it on `http://localhost:4319` and opens the browser. `bun run start` does the last two anywhere. Opened straight from disk, `index.html` now says why that cannot work.
- **A Content Security Policy.** The build keeps the page to its own origin: an HTML, SVG or EPUB that you convert cannot load a tracking image or send anything out, and script inside it does not run.
- **Less waiting.** The first conversion that uses FFmpeg no longer spends about six seconds listing its formats, and the development server uses the format cache. A conversion no longer stands still while its tab is in the background, except the two that draw with the page itself: rendering a presentation, and HTML to SVG.
- **Threads.** On a page that is cross-origin isolated, background removal and PNG compression use several cores, as upstream's own FFmpeg build does for every conversion. The development server, the Docker image and the desktop app send the headers this needs; on GitHub Pages, which cannot, upstream's mini-coi service worker adds them.

<img src="docs/audio-check.png" alt="The result of Check audio on an MP3: a spectrogram with a dashed line where the content stops at 15.5 kHz, the verdict No problems found, two findings, and loudness −17.5 LUFS, true peak −5.6 dBTP, loudness range 0.0 LU and 0 clipped samples" width="350" align="right">

- **Check audio.** A tool for music files that runs audiocheck (my audio checker, not published yet): it finds lossy files sold as lossless, fake hi-res, clipping and damage, and measures loudness and true peak (EBU R128). The result window shows the spectrogram with the frequency where the content stops, the verdict and the numbers; saving it there gives an HTML page that works offline.
- **Audio edits.** For audio output, Settings can even out loudness to −14 LUFS, fade in and out, mix down to mono, play backwards, cut silence at the start and end, and change the speed without changing the pitch. The ideas come from [AudioMass](https://github.com/pkalogiros/AudioMass) and [audiosaw](https://github.com/andrewnakas/audiosaw); FFmpeg's filters do the work.
- **More for PDFs.** For a PDF that stays a PDF, Settings can open a protected file with its password (the result has none), protect the result with a password (AES-256), number the pages and print a watermark across them. "Combine into one PDF" puts two or more pictures on pages of their own size. The list of tools follows [PDFCraft](https://github.com/PDFCraftTool/pdfcraft) and [pdfToPng](https://github.com/Durgeshwar-AI/pdfToPng).
- **Smaller PNGs.** A "Colours" setting turns a PNG into a palette image of 2 to 256 colours with dithering and then optimises it with OxiPNG, the chain of [limitPNG](https://github.com/nullice/limitPNG). Compress shows the size before and after, and keeps the original when it is smaller.
- **Video tools.** "Contact sheet" lays 16 evenly spaced stills of a video out in one PNG. "Make a video" turns a song into an MP4 that shows its cover art, or a waveform if it has none. Found by going through [awesome-video](https://github.com/krzemienski/awesome-video).
- **Picture tools.** "Favicon set" makes the icons a website needs from one picture: an ICO with 16, 32 and 48 pixels, the PNGs for Apple and Android, a web manifest and the HTML tags, in one zip. "Collage" lays two or more pictures out in one grid. "Frame screenshot" puts a picture on a gradient with rounded corners and a shadow. "Halftone print" prints it as a three-colour silk screen of dots, with the engine of [silk-screen-halftone](https://github.com/ZihangDong/silk-screen-halftone). "ASCII art in colour" writes it as coloured characters in an HTML page, next to the plain text version the project already had. The ideas come from [BrowseryTools](https://github.com/aghyad97/browserytools).
- **Depth map.** Shows how far away each part of a photo is, near in light and far in dark, with [Depth Anything V2](https://github.com/DepthAnything/Depth-Anything-V2) Small on ONNX Runtime. The 27 MB model comes from this site the first time it is used.
- **Metadata report.** A JSON file with everything a picture, a song or a video says about itself: EXIF, IPTC and XMP for pictures (read as they are, raw files and HEIC included), the streams and tags of songs and videos, and the tempo of a song in beats per minute.
- **Watermarks and speed.** The watermark setting also works for pictures, and the speed setting for video.
- **Mermaid and TypeScript.** Mermaid diagrams (`.mmd`) become SVG, and from there PNG, with [mermaid](https://github.com/mermaid-js/mermaid). Its ELK layout is left out, because elkjs is EPL-2.0. A JSON file becomes TypeScript interfaces, with optional keys and unions where the objects of a list differ.

<img src="docs/tools-row.png" alt="The Tools row for a PNG: Read text, Remove background, Upscale 2× and 4×, Favicon set, Frame screenshot, Halftone print, Depth map, Remove metadata, Theme from its colours, 3D model, 3D print (STL), Diagram to Mermaid (AI), Receipt to CSV (AI) and Encrypt (age)" width="860">

- **Tools that keep your files private.** Fourteen tools work on the file in this browser tab and send it nowhere:
  - **Frame screenshot** now also puts a picture in a Windows 98, liquid glass or macOS window, with a title and one of six backgrounds.
  - **Remove metadata** takes the camera, time, place and comments out of a JPEG, PNG or WebP without re-encoding it. The orientation and colour profile stay. The result lists what was in each file, the GPS position first.
  - **Encrypt (age)** locks any file, or several as one vault, with a passphrase or [age](https://age-encryption.org) public keys, using [typage](https://github.com/FiloSottile/typage). **Decrypt** opens it again. The files work with `age -d` and with Skyhold's vault.
  - **Slides** presents a Markdown note as a deck that works offline, in HTML or PDF, in the plain, Windows 98, liquid glass or Xiao look. **Board** shows the tasks of a textarea-plus note ([Obsidian Tasks](https://github.com/obsidian-tasks-group/obsidian-tasks) syntax) as a Kanban board. Moving a card changes only its status, and "Save" writes the same note back.
  - **Theme from its colours** turns a picture or a palette into a theme pack: CSS for the four looks, textarea theme codes and previews.
  - **Page in one file** turns a saved web page (MHTML, or the "Webpage, Complete" folder as a zip) into one HTML file with every picture, style and font inside it and no script. It's ready for Xiao's openfinder library.
  - **Subset for the web** (WOFF2 or TTF) keeps only the characters you name, with HarfBuzz's subsetter. **Specimen** compares fonts on one page you can type in.
  - **Redact** blacks out words, or whatever a `/regular expression/` matches, and removes the text under them from the PDF. **Sign** puts a signature you draw or type on a page.
  - **Trim** shows the video or song with in and out points, a strip of stills and frame steps, over the start and end settings.
  - **3D model** and **3D print (STL)** guess an object's shape from one picture with [forma3d-tiny-4](https://huggingface.co/Lucasgitguy-co/forma3d-tiny-4) on ONNX Runtime (1.7 MB, part of this site). The output is Gaussian splats as PLY, or a closed mesh as GLB, STL or OBJ.
  - **Text to SVG (LvW-SVG, local)** takes one short prompt per plain text file. Try `blue folder plus` or `teal orbit logo "Nuviro"`. It uses a compact offline vocabulary distilled from Unlimited-Vector-Text. It combines editable icon shapes, badges and four geometric marks. Unfamiliar subjects can give an approximate match.
  - **Redraw as SVG (AI)** turns a picture into editable SVG code with [Unlimited-Vector](https://huggingface.co/Lucasgitguy-co/Unlimited-Vector): Baidu's Unlimited-SVG on WebGPU, through ONNX Runtime ([ONNX files](https://huggingface.co/Lucasgitguy-co/Unlimited-Vector-ONNX)). On a square picture its chart head also proposes clean bar and line charts, and keeps one only if it redraws the picture better. The model is 3.3 GB, asked for and checked the same way as the models below. It needs WebGPU and about 4 GB of graphics memory. An SVG that embeds pictures, scripts or outside links is refused. "Longest SVG" in the settings sets the token budget, 8192 by default.
  - **Diagram to Mermaid** ([MiniCPM-V Mermaid](https://huggingface.co/Lucasgitguy-co/minicpm-mermaid-gguf)), **Receipt to CSV** (Xiaomi-OCR-0 with the [CORD receipt LoRA](https://huggingface.co/Lucasgitguy-co/Xiaomi-OCR-0-CORD-LoRA-GGUF)) and **Subtitles** run an AI model in the browser on llama.cpp ([wllama](https://github.com/ngxson/wllama)). The first time, the page says how large the model is and downloads it from Hugging Face only when you agree. It checks every 64 MiB against its SHA-256 and keeps the model in the browser. You can also pick the GGUF files from your own disk. A diagram or subtitles then open in an editor: Mermaid with a live drawing, or subtitles with the waveform, the video and a burn-in to MP4.
  - **Subtitled video (AI)** writes down what is said in a video, burns it in as subtitles and gives you the MP4 and the `.srt`. "Translate to" in the settings translates them into one of 53 languages with [PLaMo 3 Translate 0.8B](https://huggingface.co/pfnet/plamo-3-translate-0.8b), and works for **Subtitles** too. [Cohere Transcribe 2 Nano](https://huggingface.co/CohereLabs/cohere-transcribe-2.0-nano) does the listening, on ONNX Runtime through [transformers.js](https://github.com/huggingface/transformers.js). It knows 14 languages and recognises which one it hears. For other languages, choose [Qwen3-ASR 0.6B](https://huggingface.co/ggml-org/Qwen3-ASR-0.6B-GGUF) under "Speech model".

<img src="docs/studio-mermaid.png" alt="The diagram editor: Mermaid code for a four-step flowchart on the left, its drawing on the right, and buttons to save it as .mmd, SVG or PNG" width="425"> <img src="docs/studio-subtitles.png" alt="The subtitle editor for a speech: four timed subtitles that can be edited, split, joined or deleted, a player, and the waveform with each subtitle as a band over it" width="425">

<br clear="right">

<details>
<summary>Limits of these additions</summary>

- Files of 2 GB and more only work where FFmpeg or mediabunny get to the chosen output in one step, mostly video and audio. Documents, archives, models and the other tools hold the whole file in memory and say that it is too large. Between 1 and 2 GB they still try it the old way.
- The results of large conversions take up disk space in the browser until the site is opened again with no other tab of it open. The browser decides how much space a site may use, and FFmpeg itself still has 2 GB of working memory, so a demanding transcode can run out.
- Large results are saved one by one by default, and can't be saved as a tar. Firefox, Safari and the desktop app have not been tried with large files.
- The output settings are read by six of the conversion tools (FFmpeg, mediabunny, ImageMagick, the browser canvas and the two PDF tools). When a conversion ends in another tool, the result window says the settings were not applied. That includes Compress on a PNG, which keeps the metadata and the size. The page and rotation settings are only offered where they work: for a PDF that stays a PDF, and for "PDF pages".
- Background removal uses silueta, a U2-Net reduced to 44 MB. It works well on clear subjects and is rough on hair and fine edges. Its first use downloads about 58 MB.
- Blurring faces can miss a face, or blur something that is not one, so check the picture before you share it. If no face is found the conversion fails, so you never get an unchanged picture with that name. Its first use downloads about 15 MB.
- OCR downloads about 10 MB on first use. A PDF with several pages gives one text file per page.
- Windows Explorer and macOS Archive Utility cannot open AES-encrypted zips; 7-Zip and Keka can.
- Compress has no effect on formats that are already compressed, such as ZIP.
- Compress on a PDF re-encodes its photos as JPEG at quality 70 unless you set another. Images with transparency, CMYK or indexed colour are left as they are, and no image is scaled down. Choosing pages or a rotation without setting a quality leaves the images untouched.
- A cut without re-encoding starts at the keyframe before the start time, so it can begin a little early. It only applies when the output has the input's format.
- Upscaling needs WebGPU, which Chrome, Edge, Brave and Safari 26 have; elsewhere the conversion fails and says why. An image or a frame can be at most half the texture limit of the graphics card on each side, usually 4096 pixels. The weights for photos are weaker than those for animation, by their author's own account. The four RePixel models work in tiles, so there the result can be up to 16384 pixels a side. On an M4 Mac, Photo 4× took 7 seconds for a 1067 × 1600 picture. Web photo and Text are much slower, about 40 seconds for 1152 × 768 with Web photo.
- 3D models keep their meshes, materials and the textures stored inside the file. Textures in separate files are left out, and animations are not carried over.
- Subtitles lose the styling of ASS when they become SRT or WebVTT.
- Spreadsheets keep values and formulas, not fonts, colours, charts or pictures. A workbook with several sheets becomes one CSV per sheet. Non-Western text in workbooks older than Excel 97 can come out wrong.
- An Outlook message keeps its attachments, except other messages attached to it. A body written in rich text comes out as plain text. vCard values in the quoted-printable encoding of version 2.1 are not decoded.
- Camera raw files are developed with LibRaw's defaults.
- Because of that policy, an HTML, SVG or EPUB that points at images or fonts on the internet is converted without them. The policy covers the page, not the worker that most conversion tools run in; the worker draws nothing that a file could script.
- A conversion that fails tries other routes before it gives up, which can take a while. The popup then shows the error of the first route. Cancel stops the search.
- WebM from FFmpeg is VP8: the VP9 encoder of its WebAssembly build crashes. mediabunny, which is tried first for most video, is not affected.
- The service worker reloads the page once on the first visit, and is not installed on localhost.
- Check audio needs the browser's own decoder, so it reads what the browser can play. Brave Shields changes decoded audio slightly against fingerprinting, which turns off the bit-depth and checksum checks; the report says so. Formats other than MP3, FLAC, WAV, Ogg, M4A, AAC and AIFF are converted to WAV first, which hides their original encoding.
- Audio edits apply to audio output only, not to the sound of a video. Fades at the end and cutting silence at the end hold the whole decoded file in memory, about 500 MB for an hour of stereo.
- Page numbers and watermarks use Helvetica, so characters outside Latin-1 print as "?". On a page that a PDF turns with /Rotate they are placed as if it were upright. A PDF password can't contain a comma or an equals sign.
- "Make a video" with a waveform encodes every frame and takes a while for a long song.
- The model tools need WebGPU or a fast processor, about 2 to 4 GB of free memory, and a browser with WebAssembly JSPI and memory64: recent Chrome, Edge and Brave. The models take 0.5 to 1.8 GB of the browser's storage each, until you clear the site's data. They're the only thing this site downloads from somewhere else, and it does so only after asking. The page's security policy allows Hugging Face and nothing else.
- PLaMo 3 Translate is not open source. The [PLaMo Community License](https://huggingface.co/pfnet/plamo-3-translate-0.8b/blob/main/LICENSE) allows personal and other non-commercial use for free and sets conditions for commercial use. The download dialog says so and asks you to accept it. Without translation it is never downloaded.
- Receipt to CSV is a small model with a LoRA trained on Indonesian and Malaysian receipts (CORD). It often writes broken JSON, which is read as leniently as possible, and it misses or mixes up fields. Check the numbers.
- Subtitles from Cohere follow the timing of each word. Qwen3-ASR gives no timings, so there a cue is a stretch of speech between pauses, at most 15 seconds. Translation goes cue by cue and keeps the timing, so a sentence split over two cues can read a little stiffly. The whole soundtrack is decoded into memory, so a very long video can run out of it. Burn-in draws the text in the browser's own font and re-encodes the video.
- Mermaid from a picture works on clear diagrams (flowcharts above all). The editor shows when the code doesn't draw.
- 3D from a picture is a research model of 306,000 parameters (silhouette IoU 0.54 on objects it never saw): a rough shape, not a scan. The mesh is the surface of the Gaussians' density on a 56³ grid, about 100 mm across in the STL.
- Remove metadata reads JPEG, PNG and WebP. For other formats, use the "Remove metadata" setting, which re-encodes. Redaction finds text the PDF stores as text, not text in scanned images: OCR it first. Signatures sit in a corner of one page.
- The board reads task lines (`- [ ]`, `[/]`, `[x]`, `[-]`) and keeps every other line as it is. Moving a card to Done adds the ✅ date, as Obsidian Tasks does.
- Page in one file can't download pages itself (the security policy and CORS forbid it): save the page with the browser first. Scripts are removed, so pages that build themselves with script come out as they were saved.
- Slides as PDF use Helvetica, so characters outside Latin-1 print as "?", and pictures are left out. The HTML deck has all of them.
- The glass bends what is behind it at its edges, and shows the colour fringe, only in Chromium-based browsers. Firefox and Safari show the frosted pane without that. With "reduce transparency" switched on in the system settings, the panes are opaque.

</details>

## Usage

1. Go to [convert.to.it](https://convert.to.it/). That is the original project's hosted version; to use this fork's additions, [run it yourself](#deployment). On a Mac with [Bun](https://bun.sh/) installed, that is a double-click on `start.command`.
2. Click the big box to add your file (or just drag it on to the window).
3. An input format should have been automatically selected (as shown at the top). If not, yikes! Try pressing "Show all" and searching for it, or if it's really not there, see the "Issues" section below.
4. Press "Next" and select your output format.
5. Click **Convert**!
6. Hopefully, after a bit (or a lot) of thinking, the program will spit out the file you wanted. If not, see the "Issues" section below.

## Issues

Ever since the YouTube video released, we've been getting spammed with issues suggesting the addition of all kinds of niche file formats. To keep things organized, I've decided to specify what counts as a valid issue and what doesn't.

> [!IMPORTANT]
> **SIMPLY ASKING FOR A FILE FORMAT TO BE ADDED IS NOT A MEANINGFUL ISSUE!**

There are thousands of file formats out there. It can take hours to add support for just one. The math is simple - we can't possibly support every single file. As such, simply listing your favorite file formats is not helpful. We already know that there are formats we don't support, we don't need tickets to tell us that.

When suggesting a file format, you must _at minimum_:

- Make sure that there isn't already an issue about the same thing, and that we don't already support the format.
- Explain what you expect the conversion to be like (what medium is it converting to/from). It's important to note here that simply parsing the underlying data is _not sufficient_. Imagine if we only treated SVG images as raw XML data and didn't support converting them to raster images - that would defeat the point. In other words, try to avoid crude ["waterfalls"](docs/design/WATERFALLS.md).
- Provide links to existing browser-based solutions if possible, or at the very least a reference for implementing the format, and make sure the license is compatible with GPL-2.0-or-later.

If this seems like a lot, please remember - a developer will have to do 100x more work to actually implement the format. Doing a bit of research not only saves them precious time, it also weeds out "unserious" proposals that would only bloat our to-do list.

**If you're submitting a bug report,** you only need to do step 1 - check if the problem isn't already reported by someone else. Bug reports are generally quite important otherwise.

Though please note, "converting X to Y doesn't work" is **not** a bug report. However, "converting X to Y works but not how I expected" likely **is** a bug report.

## Deployment

### Just using it

Install [Bun](https://bun.sh/), then double-click `start.command` (macOS) or run:

```bash
bun install
bun run build && bun run cache:build
bun run start
```

The app opens at `http://localhost:4319`. Opening `index.html` or `dist/index.html` from the file manager does not work: a page at a `file://` address may not load its own scripts, workers and WebAssembly.

### Local development (Bun + Vite)

1. Clone this repository.
2. Install [Bun](https://bun.sh/).
3. Run `bun install` to install dependencies.
4. Run `bun run dev` to prepare and start the development server.

_The following steps are optional, but recommended for performance:_

When you first open the page, it'll take a while to generate the list of supported formats for each tool. If you open the console, you'll see it complaining a bunch about missing caches.

You can generate this list beforehand and save it into `dist/` by running `bun run cache:build` after `bun run build`. If you run into issues where your changes seem to not be applying, try deleting `dist/cache.json`.

In this fork the development server also uses `dist/cache.json` when it exists, so `bun run dev` starts as fast as a build. A handler that is not in the cache yet is still picked up; after changing the formats of an existing handler, delete the file or run `bun run cache:build` again.

### Docker (prebuilt image)

> [!NOTE]
> The prebuilt image is the original project's and does not have this fork's additions. For those, use the [local build](#docker-local-build-for-development) below.

Docker compose files live in the `docker/` directory, so run compose with `-f` from the repository root:

```bash
docker compose -f docker/docker-compose.yml up -d
```

Alternatively download the `docker-compose.yml` separately and start it by executing `docker compose up -d` in the same directory.

This runs the container on `http://localhost:8080/convert/`.

### Docker (local build for development)

Use the override file to build the image locally:

```bash
docker compose -f docker/docker-compose.yml -f docker/docker-compose.override.yml up --build -d
```

The first Docker build is expected to be slow because Chromium and related system packages are installed in the build stage (needed for puppeteer in `buildCache.js`). Later builds are usually much faster due to Docker layer caching.

### Manual

Run `bun run build` and then `bun run cache:build`. Then serve the `dist/` folder on any HTTP server of your choice.

In this fork, conversions use several threads when the page is cross-origin isolated. A server does that by sending `Cross-Origin-Opener-Policy: same-origin` and `Cross-Origin-Embedder-Policy: require-corp` with every file, as `docker/nginx/default.conf` does. On a host where you cannot set headers, a service worker in the build adds them after the first page load.

## Acknowledgements

Some features were inspired by other open source converters. The ideas were reimplemented here; no code was copied.

- [VERT](https://github.com/VERT-sh/VERT): per-conversion output settings.
- [CompressZ](https://github.com/ADJ189/CompressZ): two-pass GIF palette generation and bundling multiple outputs into one zip.
- [Arachnidium](https://github.com/p2r3/Arachnidium): minifying web formats and keeping the original when the result is not smaller.
- [Stirling-PDF](https://github.com/Stirling-Tools/Stirling-PDF): splitting, compressing and rotating PDFs and extracting pages.
- [LosslessCut](https://github.com/mifi/lossless-cut): cutting video and audio by copying the streams.
- [Liquid Glass Studio](https://github.com/iyinchao/liquid-glass-studio) by Charles Yin: the colour dispersion at the edge of the glass.
- [ConvertX](https://github.com/C4illin/ConvertX): its format lists showed which formats were missing here. It converts on a server with native programs, so the conversions themselves are built on other libraries.
- [Upscayl](https://github.com/upscayl/upscayl), [Enhance](https://github.com/addyosmani/enhance) and [Upscaler Studio](https://github.com/avelinocarloscorrea/upscaler-studio): upscaling images and video in the browser.
- [RePixel](https://github.com/juansebsol/re-pixel): the choice of the four extra upscaling models. It is a desktop app in Rust; none of its code is included.
- [background-removal-js](https://github.com/imgly/background-removal-js) by IMG.LY: the reason for the larger background removal model. Its code and models are not included, because its AGPL-3.0 licence cannot be combined with this project's.
- [audiosaw](https://github.com/andrewnakas/audiosaw) and [AudioMass](https://github.com/pkalogiros/AudioMass): the audio edits. audiosaw is AGPL-3.0, so none of its code is included.
- [PDFCraft](https://github.com/PDFCraftTool/pdfcraft) and [pdfToPng](https://github.com/Durgeshwar-AI/pdfToPng): the PDF password, page number, watermark and pictures-to-PDF tools. PDFCraft is AGPL-3.0, so none of its code is included.
- [limitPNG](https://github.com/nullice/limitPNG): reducing the colours of a PNG before optimising it, and showing the size before and after.
- [awesome-video](https://github.com/krzemienski/awesome-video): the list where the contact sheet and the song-to-video tool were found.
- [BrowseryTools](https://github.com/aghyad97/browserytools): the favicon set, collage, screenshot frame, coloured ASCII art, picture watermark, metadata report, depth map, Mermaid and JSON-to-TypeScript tools. BrowseryTools is AGPL-3.0, so none of its code is included.
- [ToolKnit](https://github.com/ZihangDong/toolknit): the tempo in the metadata report and the speed setting for video.

The additions also use these projects:

| Project                                                                                                                                                                                                                                                                      | Used for                                     | Licence              |
| ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------------- | -------------------- |
| [zip.js](https://github.com/gildas-lormeau/zip.js) by Gildas Lormeau                                                                                                                                                                                                         | Zip download and encryption                  | BSD-3-Clause         |
| [SVGO](https://github.com/svg/svgo)                                                                                                                                                                                                                                          | SVG minification                             | MIT                  |
| [html-minifier-terser](https://github.com/terser/html-minifier-terser) and [terser](https://github.com/terser/terser)                                                                                                                                                        | HTML and JavaScript minification             | MIT, BSD-2-Clause    |
| [tesseract.js](https://github.com/naptha/tesseract.js) and [Tesseract](https://github.com/tesseract-ocr/tesseract)                                                                                                                                                           | OCR                                          | Apache-2.0           |
| [ONNX Runtime](https://github.com/microsoft/onnxruntime)                                                                                                                                                                                                                     | Running the background removal model         | MIT                  |
| [silueta](https://github.com/xuebinqin/U-2-Net/issues/295), a reduced [U2-Net](https://github.com/xuebinqin/U-2-Net), model file from [rembg](https://github.com/danielgatis/rembg)                                                                                          | Background removal model                     | See [NOTICE](NOTICE) |
| [jSquash](https://github.com/jamsinclair/jSquash) OxiPNG, the codec of [Squoosh](https://github.com/GoogleChromeLabs/squoosh)                                                                                                                                                | PNG compression                              | Apache-2.0           |
| [WebSR](https://github.com/sb2702/websr) by Sam Bhattacharyya, with the networks of [Anime4K](https://github.com/bloc97/Anime4K)                                                                                                                                             | Upscaling                                    | MIT                  |
| [Real-ESRGAN](https://github.com/xinntao/Real-ESRGAN) by Xintao Wang and others, [ONNX files](https://huggingface.co/Lucasgitguy-co/upscalers-ONNX)                                                                                                                          | Upscaling 4× (Photo, Art)                    | BSD-3-Clause         |
| [4xNomosWebPhoto](https://huggingface.co/Phips/4xNomosWebPhoto_RealPLKSR) by Philip Hofmann                                                                                                                                                                                  | Upscaling 4× (Web photo)                     | CC-BY-4.0            |
| [2x Text2HD](https://github.com/starinspace/StarinspaceUpscale) by asterixcool                                                                                                                                                                                               | Upscaling 2× (Text)                          | CC-BY-SA-4.0         |
| [transformers.js](https://github.com/huggingface/transformers.js)                                                                                                                                                                                                            | Running the Cohere speech model              | Apache-2.0           |
| [SheetJS Community Edition](https://git.sheetjs.com/sheetjs/sheetjs)                                                                                                                                                                                                         | Spreadsheets                                 | Apache-2.0           |
| [msgreader](https://github.com/HiraokaHyperTools/msgreader)                                                                                                                                                                                                                  | Reading Outlook messages                     | Apache-2.0           |
| [ffmpeg.wasm](https://github.com/ffmpegwasm/ffmpeg.wasm) core                                                                                                                                                                                                                | Subtitles, contact sheets and "Make a video" | GPL-2.0-or-later     |
| [LiquidGlass UI](https://github.com/hwyuanzi/LiquidGlass-UI) by Hollan Yuan                                                                                                                                                                                                  | Glass action bar and dialogs                 | MIT                  |
| audiocheck (not published yet), with [music-metadata](https://github.com/Borewit/music-metadata), [fft.js](https://github.com/indutny/fft.js), [loudness-worklet](https://github.com/lcweden/loudness-worklet) and [noble-hashes](https://github.com/paulmillr/noble-hashes) | Check audio                                  | MIT                  |
| [silk-screen-halftone](https://github.com/ZihangDong/silk-screen-halftone) by ToolKnit                                                                                                                                                                                       | Halftone print                               | MIT                  |
| [YuNet](https://huggingface.co/opencv/face_detection_yunet) by Shiqi Yu                                                                                                                                                                                                      | Finding faces to blur                        | MIT                  |
| [Depth Anything V2](https://github.com/DepthAnything/Depth-Anything-V2) Small, as ONNX from [onnx-community](https://huggingface.co/onnx-community/depth-anything-v2-small)                                                                                                  | Depth map                                    | Apache-2.0           |
| [mermaid](https://github.com/mermaid-js/mermaid)                                                                                                                                                                                                                             | Mermaid diagrams                             | MIT                  |

This is a fork of [p2r3/convert](https://github.com/p2r3/convert). [NOTICE](NOTICE) says where it comes from and what is known about the licences of its dependencies; [CHANGELOG.md](CHANGELOG.md) lists what the fork changes.

## Contributing

The best way to contribute is by adding support for new file formats (duh). If you don't have a format to add but are eager to help, take a look at our issues. There are plenty of suggestions there.

Here's how adding a format works works:

### Creating a handler

Each "tool" used for conversion has to be normalized to a standard form - effectively a "wrapper" that abstracts away the internal processes. These wrappers are available in [src/handlers](src/handlers/).

Below is a super barebones handler that does absolutely nothing. You can use this as a starting point for adding a new format:

```ts
// file: dummy.ts

import type { FileData, FileFormat, FormatHandler } from "../FormatHandler.ts";
import Formats from "src/Formats.ts";

class dummyHandler implements FormatHandler {
  public readonly name = "dummy";
  public supportedFormats = [
    Formats.PNG.builder("png").lossless().fromTo(),
    // modifiers go before the direction
    Formats.GIF.builder("gif").to(),
    // add custom formats to Formats.ts
  ];
  public ready = false;

  async init() {
    this.ready = true;
  }

  async doConvert(
    inputFiles: FileData[],
    inputFormat: FileFormat,
    outputFormat: FileFormat,
  ): Promise<FileData[]> {
    const outputFiles: FileData[] = [];
    return outputFiles;
  }
}

export default dummyHandler;
```

After that, make sure to add `dummy: {}` into the HANDLERS object in [src/handlers/index.ts](src/handlers/index.ts) so it can be used in conversions.

For more details on how all of these components work, refer to the doc comments in [src/FormatHandler.ts](src/FormatHandler.ts). You can also take a look at existing handlers to get a more practical example.

There are a few additional things that I want to point out in particular:

- Pay attention to the naming system. If your tool is called `dummy`, then the class should be called `dummyHandler`, and the file should be called `dummy.ts`.
- The handler is responsible for setting the output file's name. This is done to allow for flexibility in rare cases where the _full_ file name matters. Of course, in most cases, you'll only have to swap the file extension.
- When handling MIME types, run them through [normalizeMimeType](src/normalizeMimeType.ts) first. One file can have multiple valid MIME types, which isn't great when you're trying to match them algorithmically.
- Your handler may run in a web worker, so make sure that you do not use any incompatible Web APIs. `HTMLCanvasElement` -> `OffscreenCanvas` (`toBlob()` -> `convertToBlob()`), `new Image()` -> `createImageBitmap()`, avoid web audio and DOM APIs where possible. `offload` is last resort.
- When implementing/suggesting a new file format, please treat the file as the media that it represents, not the data that it contains. For example, if you were making an SVG handler, you should treat the file as an _image_, not as XML. In other words, avoid ["waterfalls"](docs/design/WATERFALLS.md), as they're not semantically meaningful.

### Testing

This project currently uses two levels of tests:

- Broad project-level tests live directly in `test/` (for example graph traversal and end-to-end conversion smoke tests).
- Optional handler-specific unit tests live in `test/handlers/`, using the file name pattern `<handlerName>.test.ts`. These are a good fit for handlers with meaningful parsing, serialization, or file-naming logic that is hard to exercise reliably through traversal alone.

Not every handler needs a dedicated unit test, but handlers with non-trivial custom internal logic may benefit from having one.

### Adding dependencies

If your tool requires an external dependency (which it likely does), there are currently two well-established ways of going about this:

- If it's an `npm` package, just install it to the project like you normally would.
- Everything else should use our build system. Usually you can just run `bun run build:add <name> <tar.gz or zip url>`, then `bun run build:assemble`, then import from the `built/<name>` folder. The full reference is under [recipe/README.md](recipe/README.md).

**Please do not use CDNs (Content Delivery Networks).** They're really cool on paper, but they don't work well with TypeScript, and each one introduces a tiny bit of instability. For a project that leans heavily on external dependencies, those bits of instability can add up fast.

- If you need to load a WebAssembly binary (or similar), use vite's ?url imports, like `import wasmUrl from "node_modules/stuff/wasm.wasm?url"` (or copy it into the output using vite.config.js). Don't try to fetch stuff from node_modules directly.

### AI Usage Policy

If you intend to use an AI/agentic/LLM tool for your contribution, please follow these guidelines:

- State where and how you used the LLM. Not disclosing it may get your PR insta-closed.
- Do not use it to write descriptions for issues/PRs (except for translation). This may also lead to your contribution being insta-closed.
- Explain what you (and the LLM) are doing, in a way that makes it clear that you understand the changes you're making.
- Review the full diff of your PR manually (skipping over bulk thoughtless parts is fine).
- Keep the scope to things you could do by hand. In other words, there should _never_ be a scenario where you _need_ an LLM. In other other words, if you don't understand what the LLM did, don't pull request it.
- Do not overindulge. If your contribution is trivial or simple enough to be written by hand, please opt to write it by hand, especially if it's your first contribution. You are much more likely to retain architectural knowledge that way.
- All agentic tools are not allowed to create pull requests without human oversight.

Not adhering to these rules will likely get your pull request closed.

I figure that there are people who'd prefer if I merged _zero_ AI-written code, but I believe that's simply not feasible. Just from a code integrity perspective, it's much safer to be transparent about AI usage and define clear guidelines than to make it a taboo and risk people "sneaking in" unvetted AI code. Making things illegal doesn't stop everyone from doing those things - some will still do them, just in secret and with less oversight.
