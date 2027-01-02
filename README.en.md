<div lang="en">

<p align="center"><a href="README.md">简体中文</a> · <b>English</b></p>

<p align="center">
  <a href="https://jjgs9527.github.io/clip-master-9527-open/#windows"><picture><source media="(max-width: 640px)" srcset="docs/media/readme/cover-small.webp"><img src="docs/media/readme/cover.webp" width="100%" alt="ClipMaster9527 Open: edit video with AI on the same timeline. Click to see the editor workspace."></picture></a>
</p>

<p align="center">
  <a href="https://github.com/JJGS9527/clip-master-9527-open/releases/download/v0.1.9/ClipMaster9527Open-0.1.9-Windows-x64.zip"><img src="docs/media/readme/download-en.svg" width="32%" alt="Download the Windows x64 portable build, about 1 GiB"></a>
  <a href="https://jjgs9527.github.io/clip-master-9527-open/film/"><img src="docs/media/readme/film-en.svg" width="32%" alt="Play the open-source film The Next Frame Is Yours, 2 min 20 s, 1080p"></a>
  <a href="https://jjgs9527.github.io/clip-master-9527-open/showcase.html"><img src="docs/media/readme/clips-en.svg" width="32%" alt="Browse 659 sample clips from 38 sample groups"></a>
</p>

<p align="center">
  <a href="https://jjgs9527.github.io/clip-master-9527-open/film/"><b>The Next Frame Is Yours · 02:20</b></a> · <a href="https://jjgs9527.github.io/clip-master-9527-open/film/#trailer">Trailer 00:30</a> · <a href="https://jjgs9527.github.io/clip-master-9527-open/#tour">Walkthrough 10:27</a>
</p>

<p align="center">
  <a href="https://jjgs9527.github.io/clip-master-9527-open/">Homepage (Chinese)</a> · <a href="https://github.com/JJGS9527/clip-master-9527-open/wiki"><b>Wiki (中文)</b></a> · <a href="docs/codex-plugin.md#english"><b>Install the Codex plugin</b></a> · <a href="https://github.com/JJGS9527/clip-master-9527-open/releases/tag/v0.1.9">v0.1.9</a> · <a href="LICENSE"><code>GPL-3.0-only</code></a>
</p>

**ClipMaster9527 Open** (剪辑高手9527 开源版) is a free multitrack video editor for Windows x64. You can cut, voice and animate by hand, or let AI assistants such as Codex adjust shots and captions through the [built-in MCP server](#agent), then fine-tune the result on the timeline.

[**Download the portable build**](https://github.com/JJGS9527/clip-master-9527-open/releases/download/v0.1.9/ClipMaster9527Open-0.1.9-Windows-x64.zip), [extract the whole ZIP](docs/portable.md) and double-click `ClipMaster9527Open.exe`. `No sign-up, no license key.` The package includes FFmpeg and [659 sample clips](#samples) covering [657 editing styles in 36 groups](docs/style-counts.md). Large models and external software are [set up separately when you need them](docs/setup.md). Paid cloud services are billed by their providers.

**v0.1.9 · Incremental updates and the Zhu Dashan voice**. On the official 0.1.8 portable build, save your project and quit. Verify the [updater](https://github.com/JJGS9527/clip-master-9527-open/releases/download/v0.1.9/ClipMaster9527OpenUpdater.exe) and [delta](https://github.com/JJGS9527/clip-master-9527-open/releases/download/v0.1.9/ClipMaster9527Open-0.1.8-to-0.1.9.kbu) against SHA256SUMS.txt, then run the updater and select the old executable and patch. From 0.1.9 onward, use Help → Software Updates to check, pause, resume and install after saving. The built-in voice preview works offline. Generating new lines requires a separate local TTS model.

**Editing and plugins** · [Layer editing and timelines](docs/editing-layers.md) · [Changes](docs/updates.md) · [Bundled Codex plugin 1.3.0](docs/codex-plugin.md)

Edit text, graphics and 3D models on separate tracks, split covers into layers, and run a workflow for each video. This release also adds model-free matting and queues local AI tasks according to available RAM and GPU memory.

**v0.1.5 · Export and upload by hand**
After an AI edit, the built-in chat and MCP return a title, caption and full paths to each cover and video. Paste a path into your file picker. Account management and automatic publishing are off by default.

Try word highlighting, head-locked framing and the Bluepaper illustrated tutorial style. Drag the file from the portable build’s “风格包” folder into the media library. The source build also includes a [Codex workspace](scripts/codex-panel/README.md).

[What's new](docs/updates.md) · [Watch Bluepaper](https://jjgs9527.github.io/clip-master-9527-open/showcase.html#gsmotion/bluepaper) · [Download the style](https://github.com/JJGS9527/clip-master-9527-open/releases/download/v0.1.9/Bluepaper-1.0.2.GSmotion)

> The app interface, the documents under `docs/` and the demo videos are in Simplified Chinese. Menu paths below give the Chinese label first, followed by an English translation.

<p align="center">
  <a href="#workbench">Feature tour</a>　<a href="#editions">Editions</a>　<a href="#support">Support</a>　<a href="#start">Build from source</a>
</p>

<a id="film"></a>

## The Next Frame Is Yours

[![Watch the open-source film The Next Frame Is Yours, 2 min 20 s, with Chinese voice-over and subtitles](docs/film/cover.webp)](https://jjgs9527.github.io/clip-master-9527-open/film/)

A skateboard has just left the ground. When should the caption 「起飞」 ("takeoff") appear? Watch Codex move the caption six frames earlier through the built-in MCP server while the picture stays untouched. Then compare eight edits of the same color-test clip, and hear the editor's built-in "Clear Female" voice (清亮女声) narrate the film.

[**Watch the film**](https://jjgs9527.github.io/clip-master-9527-open/film/)　·　[30-second trailer](https://jjgs9527.github.io/clip-master-9527-open/film/#trailer)　·　[Download MP4](https://jjgs9527.github.io/clip-master-9527-open/film/full.mp4)　·　[Chinese subtitles](docs/film/full.srt)　·　[Media and voice credits](docs/film/credits.md)

<details>
<summary><b>Walkthrough "From First Cut to Final Film" · 10 min 27 s · expand for the 15 chapters and a 16-second GIF</b></summary>

[![Silent preview of From First Cut to Final Film, showing split screen, skateboard beat sync, portrait effects and 3D animation. Click to play the version with sound.](docs/media/preview.gif)](https://jjgs9527.github.io/clip-master-9527-open/#tour)

[**From First Cut to Final Film**](https://jjgs9527.github.io/clip-master-9527-open/#tour)　·　10 min 27 s　·　narrated by the built-in Clear Female voice　·　Chinese subtitles

Some transition and beat-sync examples contain fast cuts and flashes. Click a timestamp to jump to that chapter.

| Time | What happens on screen |
|:---|:---|
| [00:00](https://jjgs9527.github.io/clip-master-9527-open/?t=0) | One color test: when should you cut to the close-up? |
| [00:20](https://jjgs9527.github.io/clip-master-9527-open/?t=20.5) | Codex imports a skateboard clip and moves 「起飞」 ("takeoff") six frames earlier |
| [01:08](https://jjgs9527.github.io/clip-master-9527-open/?t=68.7083) | Build a multitrack edit from an empty project and add a push-in curve to the surf shot |
| [01:56](https://jjgs9527.github.io/clip-master-9527-open/?t=116.1667) | Find captions word by word, preview the Clear Female voice, move notes in the piano roll |
| [02:45](https://jjgs9527.github.io/clip-master-9527-open/?t=165.5417) | Compare the eight layouts of skill 1 |
| [03:35](https://jjgs9527.github.io/clip-master-9527-open/?t=215.7083) | Skateboard beat sync, infographics and kinetic type |
| [04:26](https://jjgs9527.github.io/clip-master-9527-open/?t=266.625) | Tell stories with characters, maps and data |
| [05:04](https://jjgs9527.github.io/clip-master-9527-open/?t=304.875) | Intros, transitions and chat conversations |
| [05:56](https://jjgs9527.github.io/clip-master-9527-open/?t=356.875) | Make masks, picture-in-picture and product close-ups follow the beat |
| [06:45](https://jjgs9527.github.io/clip-master-9527-open/?t=405.375) | Vlogs, before and after removing a bystander's interruption, an interior walkthrough |
| [07:43](https://jjgs9527.github.io/clip-master-9527-open/?t=463.1667) | Compare beauty, makeup and fun face warps on the same face |
| [08:12](https://jjgs9527.github.io/clip-master-9527-open/?t=492.625) | 3D cameras, frame-by-frame drawing and motion design |
| [08:39](https://jjgs9527.github.io/clip-master-9527-open/?t=519.4167) | Set up experimental features, inspect the picture and export |
| [09:19](https://jjgs9527.github.io/clip-master-9527-open/?t=559.0417) | Compare the skills and code size of the two editions |
| [09:46](https://jjgs9527.github.io/clip-master-9527-open/?t=586.375) | Support development, follow the tutorials, media credits |

[Download 1080p (340 MiB)](https://github.com/JJGS9527/clip-master-9527-open/releases/download/v0.1.3/ClipMaster9527Open-0.1.3-Tour-1080p.mp4)　·　[Save 720p (82 MiB)](https://jjgs9527.github.io/clip-master-9527-open/media/tour.mp4)　·　[SRT](docs/media/tour.zh-CN.srt)　·　[WebVTT](docs/media/tour.zh-CN.vtt)　·　[Shot list](docs/media/tour-shots.csv)　·　[Media sources](docs/media/SOURCES.md)

</details>

<a id="agent"></a>

## Connect AI assistants through the built-in MCP server

> Move the 「起飞」 caption 6 frames earlier and keep its length. Don't touch the video track. Show me a preview frame when you're done.

<a href="https://jjgs9527.github.io/clip-master-9527-open/#mcp"><picture><source media="(max-width: 640px)" srcset="docs/media/readme/mcp-small.webp"><img src="docs/media/readme/mcp.webp" width="100%" alt="Screen recording of Codex. In a 30 fps project the caption moves from frame 416 to frame 410 and stays 37 frames long."></picture></a>

[**Play the 20.5-second recording**](https://jjgs9527.github.io/clip-master-9527-open/#mcp)　·　[Tool calls](docs/mcp.md#trial)　·　[Full-size screenshot](docs/media/mcp/final.webp)

In this recording, Codex follows a script: it imports the skateboard clip, grabs a frame, adds a caption, then moves the caption from frame **416** to frame **410**. At 30 fps that is exactly **0.2 seconds** earlier, and the caption is still 37 frames long. If you want it a little later, drag the caption yourself.

**[Install ClipMaster9527 from the GitHub marketplace](docs/codex-plugin.md#english)** to use the same Codex plugin with Open or Pro. With the editor open, `connect_editor` in plugin 1.3.0 can enable the local MCP server with all tools. Try “Use ClipMaster to check the current timeline without changing it” in a local Windows session.

For manual setup, open `设置 → MCP 接口（外部 Agent）` (Settings → MCP interface (external agent)), turn on the local server and generate the config for your client. On the first connection, ask the assistant to read the timeline and check the frame rate before it changes anything.

[Codex](docs/mcp.md#codex)　·　[Doubao desktop](docs/mcp.md#doubao)　·　[WorkBuddy](docs/mcp.md#workbuddy)　·　[Claude Code](docs/mcp.md#claude)

<details>
<summary>Tested clients and tool list</summary>

Codex was tested over both HTTP and STDIO; the skateboard example uses HTTP. For Doubao desktop, WorkBuddy and Claude Code the config templates were checked, but the clients have not each been tested live yet. The demo script set the call order and the cut points.

With the bundled plugins loaded, full mode listed [289 tools](docs/reference/mcp.md). Three additional tools appear only when you enable account management. Start with `read_timeline` to read the edit, then use `capture_preview` to look at a composited frame.

The server is off by default. The connection token only authenticates local clients, so keep it on this machine. [Connection and permissions](docs/mcp.md)　·　[Tool parameters (JSON)](docs/reference/mcp-index.json)

</details>

<a id="samples"></a>

## One color test, eight edits

For color, cut to a close-up of the lips. To show the technique and the presenter's reaction, split the screen top and bottom, or keep the presenter in a round picture-in-picture. **Click any cover** to play the source and the edit side by side, and pause both on the same frame.

<p align="center">
  <a href="https://jjgs9527.github.io/clip-master-9527-open/showcase.html#visual-edit/broll"><picture><source media="(max-width: 700px)" srcset="docs/media/readme/sample-broll-small.webp"><img src="docs/media/readme/sample-broll.webp" width="23.8%" alt="Play: cut to B-roll"></picture></a>
  <a href="https://jjgs9527.github.io/clip-master-9527-open/showcase.html#visual-edit/split"><picture><source media="(max-width: 700px)" srcset="docs/media/readme/sample-split-small.webp"><img src="docs/media/readme/sample-split.webp" width="23.8%" alt="Play: top and bottom split"></picture></a>
  <a href="https://jjgs9527.github.io/clip-master-9527-open/showcase.html#visual-edit/pip"><picture><source media="(max-width: 700px)" srcset="docs/media/readme/sample-pip-small.webp"><img src="docs/media/readme/sample-pip.webp" width="23.8%" alt="Play: round avatar"></picture></a>
  <a href="https://jjgs9527.github.io/clip-master-9527-open/showcase.html#visual-edit/behind"><picture><source media="(max-width: 700px)" srcset="docs/media/readme/sample-behind-small.webp"><img src="docs/media/readme/sample-behind.webp" width="23.8%" alt="Play: text behind the subject"></picture></a><br>
  <a href="https://jjgs9527.github.io/clip-master-9527-open/showcase.html#visual-edit/backdrop"><picture><source media="(max-width: 700px)" srcset="docs/media/readme/sample-backdrop-small.webp"><img src="docs/media/readme/sample-backdrop.webp" width="23.8%" alt="Play: background swap"></picture></a>
  <a href="https://jjgs9527.github.io/clip-master-9527-open/showcase.html#visual-edit/spotlight"><picture><source media="(max-width: 700px)" srcset="docs/media/readme/sample-spotlight-small.webp"><img src="docs/media/readme/sample-spotlight.webp" width="23.8%" alt="Play: dim and outline"></picture></a>
  <a href="https://jjgs9527.github.io/clip-master-9527-open/showcase.html#visual-edit/punch"><picture><source media="(max-width: 700px)" srcset="docs/media/readme/sample-punch-small.webp"><img src="docs/media/readme/sample-punch.webp" width="23.8%" alt="Play: push in"></picture></a>
  <a href="https://jjgs9527.github.io/clip-master-9527-open/showcase.html#visual-edit/card"><picture><source media="(max-width: 700px)" srcset="docs/media/readme/sample-card-small.webp"><img src="docs/media/readme/sample-card.webp" width="23.8%" alt="Play: packaging card"></picture></a>
</p>

These are the eight styles of skill 1, Visual Design (画面设计). For other subjects, listen for whether the skateboard landing hits the drum beat, watch a small island turn into an animated infographic, or follow the camera into a living room.

<p align="center">
  <a href="https://jjgs9527.github.io/clip-master-9527-open/showcase.html#beatsync/cut"><picture><source media="(max-width: 700px)" srcset="docs/media/readme/sample-beat-small.webp"><img src="docs/media/readme/sample-beat.webp" width="32%" alt="Play: skateboard beat sync"></picture></a>
  <a href="https://jjgs9527.github.io/clip-master-9527-open/showcase.html#mg-video/isometric"><picture><source media="(max-width: 700px)" srcset="docs/media/readme/sample-mg-small.webp"><img src="docs/media/readme/sample-mg.webp" width="32%" alt="Play: animated infographic"></picture></a>
  <a href="https://jjgs9527.github.io/clip-master-9527-open/showcase.html#interior-design/style1"><picture><source media="(max-width: 700px)" srcset="docs/media/readme/sample-room-small.webp"><img src="docs/media/readme/sample-room.webp" width="32%" alt="Play: interior walkthrough"></picture></a>
</p>

[**Listen to the 19 2D presenters**](https://jjgs9527.github.io/clip-master-9527-open/showcase.html#character-host/avatar-cartoon-boy)　·　[Turn one effect into a whole video](docs/skill-film.md)

In Character Host (角色主播) you can pick each character on its own, such as the cartoon boy, the fox, the headphone dog or the orange cat. Listen to a sample first, then try it with your own voice-over. To carry one effect through a whole video, choose 「成片编排」 (arrange full video). To work on a single shot, choose 「单独使用」 (use on its own).

[**Browse 659 samples from 38 sample groups**](https://jjgs9527.github.io/clip-master-9527-open/showcase.html)　·　[Skill index](docs/editing-skills.md)　·　[Media sources and credits](docs/media/SHOWCASE-SOURCES.md)

In the app, open `对话 → 技能与任务` (Chat → Skills and tasks). The 659 samples cover **657 editing styles** in [36 groups](docs/style-counts.md), one interior design style and one demo of the tool that removes other speakers. Some samples contain fast cuts and flashes.

<a id="workbench"></a>

## Try editing "Tides and Stars"

[**Editor screenshots**](https://jjgs9527.github.io/clip-master-9527-open/#windows)　·　[133 how-to entries](https://jjgs9527.github.io/clip-master-9527-open/windows.html)　·　[Example projects](examples/README.md)

1. **Pick the shots**　Drag the coast, dusk and night-sky clips into the [Project panel](docs/guide.md#assets). In the [Source monitor](docs/guide.md#source), find the frame where the wave breaks white and mark the in and out points.
2. **Build the tracks**　Lay out the shots on the [Timeline](docs/guide.md#timeline), put the title above them, and keep narration and music on separate tracks. Give the title a [keyframe curve](docs/guide.md#keyframecurve) so it slows down before it settles.
3. **Check the result**　Step through the cuts frame by frame in the [Program monitor](docs/guide.md#preview) and open the [Scopes](docs/guide.md#scope) to check the highlights on the waves. Press `Ctrl+E` and choose [full composite](docs/guide.md#export) to export captions, animation and the mix together.

<details>
<summary>Editor screenshot and 21 panels</summary>

[![The editor workspace: project media on the left, program monitor in the middle, scopes on the right and the multitrack timeline at the bottom.](docs/media/editor.webp)](https://jjgs9527.github.io/clip-master-9527-open/#windows)

Restore or rearrange panels from the `视图` (View) menu. Each name below links to the matching section of the guide.

| Task | Panels to open |
|---|---|
| Import and pick ranges | [Project](docs/guide.md#assets) · [External assets](docs/guide.md#externalassets) · [Source monitor](docs/guide.md#source) |
| Layer shots, adjust sound | [Timeline](docs/guide.md#timeline) · [Program monitor](docs/guide.md#preview) · [Inspector](docs/guide.md#inspector) |
| Camera moves and color | [Keyframes](docs/guide.md#keyframes) · [Keyframe curves](docs/guide.md#keyframecurve) · [Scopes](docs/guide.md#scope) |
| Portraits, packaging and transitions | [Motion graphics](docs/guide.md#motion) · [Video effects](docs/guide.md#effects) · [Animated stickers](docs/guide.md#stickers) |
| Your own animation | [Motion design](docs/guide.md#motiondesign) · [Hand-drawn animation](docs/guide.md#handanim) |
| Voice-over and captions | [Sound effects](docs/guide.md#sfx) · [Subtitles](docs/guide.md#subtitles) · [TTS](docs/guide.md#tts) · [AI music](docs/guide.md#music) |
| AI help and covers | [Chat](docs/guide.md#chat) · [AI canvas](docs/guide.md#canvas) · [Cover](docs/guide.md#cover) |

[Start page](docs/guide.md#start)　·　[Recording, settings and separate windows](docs/guide.md#settings)　·　[Export](docs/guide.md#export)　·　[All operations](docs/windows.md)

</details>

### Voice-over, transcription and captions

<a href="https://raw.githubusercontent.com/JJGS9527/clip-master-9527-open/main/examples/line.wav"><picture><source media="(max-width: 640px)" srcset="docs/media/readme/voice-small.webp"><img src="docs/media/readme/voice.webp" width="100%" alt="Waveform of a Kokoro sample line with Whisper word timings. 「落下」 ends at 2.23 s and 「星星」 starts at 2.62 s. Click to open the audio shown in the image."></picture></a>

[Listen to the Clear Female voice](https://jjgs9527.github.io/clip-master-9527-open/media/clear-female.wav)　·　[Kokoro narration](https://raw.githubusercontent.com/JJGS9527/clip-master-9527-open/main/examples/line.wav)　·　[Word timings](docs/media/words.json)　·　[Companion sound effects and music](#audio-resources)

Try cutting to the night sky when the narrator first says 「星」 ("star"). The line in the image was synthesized with Kokoro and transcribed with Whisper: 「落下」 ("falls") ends at **2.23 s** and 「星星」 ("stars") starts at **2.62 s**. You can leave the **0.39 s** in between to the sound of the waves. The female voice in the intro film was synthesized with VoxCPM2 inside the editor.

<details>
<summary>TTS voices, timed voice-over and lip sync</summary>

[![TTS workspace, voice library and the timeline of the finished video](docs/media/tts.webp)](docs/reference/voice.md)

- **Text to narration**　In `TTS → 文本` (TTS → Text), pick an engine, model and voice. Try a line with ambiguous characters or numbers first, then adjust speed, emotion or the voice description, depending on the model. Use only your own voice, or a voice you have permission to use, as a reference recording.
- **Narration to captions**　In [Transcription and subtitles](docs/guide.md#subtitles), replay word by word to fix pauses, retakes, line breaks and keywords. Voice-over clips can be aligned to shots, and music volume and rhythm can be adjusted separately.
- **Voice-driven expressions**　Add real-time lip sync above a person, choose the voice track, check how the mouth opens and closes, then adjust the jaw and the blend area. The [seven modes](docs/reference/face.md) need different models and hosts.

The local audio.cpp setup registers 33 model configurations, and six kinds of cloud services are also supported. Zhipu GLM and Hunyuan cloud TTS are placeholders for now. Previewing a voice and synthesizing new text need different resources, and transcription and lip sync are set up separately.

[Voice workspace](docs/reference/voice.md)　·　[Timed voice-over](https://jjgs9527.github.io/clip-master-9527-open/windows.html?q=按时间配音)　·　[Piano roll and MIDI](https://jjgs9527.github.io/clip-master-9527-open/windows.html?q=MIDI)　·　[TTS catalog](https://jjgs9527.github.io/clip-master-9527-open/catalog.html?kind=TTS)

</details>

### Beauty, makeup and fun face warps

<a href="https://jjgs9527.github.io/clip-master-9527-open/#face"><picture><source media="(max-width: 640px)" srcset="docs/media/readme/face-small.webp"><img src="docs/media/readme/face.webp" width="100%" alt="Editor output on the same fictional digital-human portrait: original, beauty, everyday makeup, and big eyes with a big mouth. Click to drag and compare."></picture></a>

[**Drag to compare**](https://jjgs9527.github.io/clip-master-9527-open/#face)　·　[Six comparison images](docs/media/portrait.webp)　·　[29 parameters](docs/reference/face.md)

On the same fictional digital-human portrait you can smooth skin with two beauty levels, change lip color and eye makeup with seven makeup controls, or reshape the features with 19 fun face warps. The "big eyes, big mouth" result in the image only changes the shape of the face and keeps the person recognizable. A real-time lip sync driven by the voice is also available.

### Hand drawing, motion graphics and 3D compositing

<p align="center">
  <a href="docs/guide.md#handanim"><img src="docs/media/hand.webp" width="48.5%" alt="A sailboat drawn frame by frame"></a>
  <a href="docs/experiments.md"><img src="docs/media/depth.webp" width="48.5%" alt="Coast cards placed in 3D space with a moving camera"></a>
</p>

In [Hand-drawn animation](docs/guide.md#handanim), draw a small boat frame by frame and put the waves on their own layer. Or place two coast shots in [3D compositing](docs/experiments.md) and move the camera so the foreground and background slide past at different speeds. The first time you use the portable build, turn on hand drawing or 3D compositing under `设置 → 实验功能` (Settings → Experimental features).

<details>
<summary>Motion design, AI canvas and 18 experimental features</summary>

<p align="center">
  <a href="docs/guide.md#keyframecurve"><img src="docs/media/curve.webp" width="48.5%" alt="A keyframe curve controlling a push-in and its slowdown"></a>
  <a href="docs/guide.md#canvas"><img src="docs/media/canvas.webp" width="48.5%" alt="Reference images and generation nodes in the AI canvas"></a>
</p>

[Motion design](docs/guide.md#motiondesign) makes reusable titles, charts and animations. The [AI canvas](docs/guide.md#canvas) connects reference images, prompts and generation jobs as nodes. The image shows how the nodes are organized; actual generation needs a configured service.

v0.1.9 defines 18 experimental features, and 17 of them appear in Settings. With a fresh config, the portable build keeps them all off. Plugins, models, external hosts, character projects and platform authorization are prepared per feature.

- **Creation and assistance**　3D compositing, hand-drawn animation, tutorial screen recording, mouse-swarm intro, fruit assistant, quick workflows.
- **Character animation**　Blender block-figure presenter, MetaHuman digital-human host, Blender podcast expression balls, Blender singing character. The AIR SUIT motion-capture dance MV is hidden for now.
- **Live streaming and platforms**　AI live editing, account management, auto publishing, Douyin reference video download, Douyin assistant, mouse and keyboard control. Before you connect a real account or let it operate the desktop, check the target window and the permissions.

[Each experimental feature explained](docs/experiments.md)　·　[Settings screenshot](docs/media/labs.webp)　·　[Tutorial recording](https://jjgs9527.github.io/clip-master-9527-open/windows.html?q=录屏)　·　[Camera](https://jjgs9527.github.io/clip-master-9527-open/windows.html?q=摄像机)

</details>

<details>
<summary>Motion graphics, transitions and parameters · 8,602 entries</summary>

The [online catalog](https://jjgs9527.github.io/clip-master-9527-open/catalog.html) filters by name, description and parameter. Try looking up [chroma key](https://jjgs9527.github.io/clip-master-9527-open/catalog.html?q=fx-chroma), or compare [the face-slimming parameter of the two beauty levels](https://jjgs9527.github.io/clip-master-9527-open/catalog.html?q=美颜%20瘦脸). Expand an entry to see its default value, range, options and display conditions.

| Picture and text | Entries | Workspace and tools | Entries |
|---|---:|---|---:|
| [Motion graphics](https://jjgs9527.github.io/clip-master-9527-open/catalog.html?kind=动效) | 3,338 | [Dockable panels](docs/guide.md) | 21 |
| [Video effects](https://jjgs9527.github.io/clip-master-9527-open/catalog.html?kind=视频效果) | 3,275 | [Shortcut commands](docs/reference/shortcuts.md) | 63 |
| [Stickers](https://jjgs9527.github.io/clip-master-9527-open/catalog.html?kind=贴纸) | 1,054 | [General skills](docs/skills.md) | 53 |
| [Transitions](https://jjgs9527.github.io/clip-master-9527-open/catalog.html?kind=转场) | 357 | [MCP tools incl. 3 optional](docs/reference/mcp.md) | 292 |
| [Caption animations](https://jjgs9527.github.io/clip-master-9527-open/catalog.html?kind=字幕动画) | 69 | [TTS engines and models](docs/reference/voice.md) | 62 |
| [Experimental features](docs/experiments.md) | 18 | **Total** | **8,602** |

Counted from the v0.1.9 registry, including presets, no-animation options, hidden items and placeholder entries. Several presets may share one implementation. [See what was tested](docs/validation.md)

</details>

<a id="editions"></a>

## Open source or Pro?

<a href="docs/editions.md"><picture><source media="(max-width: 640px)" srcset="docs/media/readme/edition-en-small.svg"><img src="docs/media/readme/edition-en.svg" width="100%" alt="Open source is free with 53 skills and 657 editing styles in 36 groups. Pro costs CNY 198 with 76 skills and 1,140 editing styles in 59 groups. Click for the detailed comparison."></picture></a>

Both editions support multitrack editing, captions and voice-over, portrait effects, animation, 3D compositing and the built-in MCP server.

- **Open source**　`Free, no license key`. **53 skills** in total, with **657 editing styles in 36 groups**, one industry skill and 16 utility skills.
- **Pro**　`CNY 198, activated with a license key`. **76 skills** in total, with **1,140 editing styles in 59 groups**. The 23 additional Editor (剪辑师) groups contribute **483 styles** for shot selection, sequencing and caption timing.

Both editions also include one interior design style. Including it brings the totals to **658** for Open and **1,141** for Pro. [See the breakdown and samples](docs/style-counts.md)

The desktop apps contain 1,129,996 and 1,259,701 lines of code respectively, a difference of **129,705 lines**. Both editions are counted the same way, code lines only. Comments, blank lines, dependencies, models and licensing services are not counted.

[Editions and code size](docs/editions.md#size) · [General skills](docs/skills.md) · [Open-source verification record](docs/validation.md#activation-check)

<a id="support"></a>

## Support and follow

<a id="audio-resources"></a>

> **Companion media for the Douyin fan group**　[Royalty-free sound effects and music (Feishu sheet)](https://my.feishu.cn/sheets/K5zrsnqLLhrR3NtBpKtcCL0zn9f?from=from_copylink&sheet=0NARaZ)
>
> Check the license and attribution terms of each item before you use it.

**Videos and tutorials** are on Bilibili and Douyin. Click a card to open the full-size image, then scan it with the matching app.

<p align="center">
  <a href="https://jjgs9527.github.io/clip-master-9527-open/media/community/bilibili.png"><picture><source media="(max-width: 700px)" srcset="docs/media/readme/follow-bilibili-small.webp"><img src="docs/media/readme/follow-bilibili.webp" width="48.5%" alt="Bilibili · videos and tutorials. Click to view the full-size image."></picture></a>
  <a href="https://jjgs9527.github.io/clip-master-9527-open/media/community/douyin.png"><picture><source media="(max-width: 700px)" srcset="docs/media/readme/follow-douyin-small.webp"><img src="docs/media/readme/follow-douyin.webp" width="48.5%" alt="Douyin · videos and tutorials. Click to view the full-size image."></picture></a><br>
  <a href="https://jjgs9527.github.io/clip-master-9527-open/media/community/wechat.jpg"><picture><source media="(max-width: 700px)" srcset="docs/media/readme/follow-wechat-small.webp"><img src="docs/media/readme/follow-wechat.webp" width="48.5%" alt="WeChat official account · updates and edition questions. Click to view the full-size image."></picture></a>
  <a href="https://jjgs9527.github.io/clip-master-9527-open/media/community/support.png"><picture><source media="(max-width: 700px)" srcset="docs/media/readme/follow-support-small.webp"><img src="docs/media/readme/follow-support.webp" width="48.5%" alt="WeChat tip · optional support for development. Click to view the full-size image."></picture></a>
</p>

[Bilibili](https://space.bilibili.com/508715752) · [YouTube](https://youtube.com/@daiyude3d?si=EH11Kf9OsTDPoGa3) · [Instagram](https://www.instagram.com/jianjigaoshou9527) · [X](https://x.com/3DDaiyu)

If you like ClipMaster9527, give the project a star or [suggest an improvement](https://github.com/JJGS9527/clip-master-9527-open/issues/new?template=feature.yml).

You can also buy the **Pro edition (CNY 198)** to support development.

[`Ask about purchases through the WeChat official account`](https://jjgs9527.github.io/clip-master-9527-open/media/community/wechat.jpg)　·　[`WeChat tips are voluntary support only`](https://jjgs9527.github.io/clip-master-9527-open/media/community/support.png)

<a id="start"></a>

## Build from source

If you only want to edit videos, use the [Windows portable build](docs/portable.md). To change the code or rebuild the examples, you need Windows x64, Git, Node.js 24 and the C# compiler that ships with .NET Framework. Open PowerShell in a writable folder and run these commands in order.

```powershell
git clone https://github.com/JJGS9527/clip-master-9527-open.git ClipMasterOpen/source
Set-Location ClipMasterOpen/source
npm ci
npm run setup:ffmpeg
npm run build
npm run demo
npm start
```

`setup:ffmpeg` downloads and verifies FFmpeg and FFprobe. Press `Ctrl+O` and open `人像实验室.jjgs9527` (Portrait Lab) at the path the terminal printed. At **3.5 s**, lower the skin-smoothing strength. At **8.5 s**, compare the eye and mouth proportions, then save the project under a new name. Projects reference external media, so keep the original footage together with the project when you move to another computer.

[Setup and troubleshooting](docs/setup.md)　·　[Architecture](docs/technical.md)　·　[Plugin SDK](packages/plugin-sdk/README.md)　·　[Three example projects](examples/README.md)　·　[Contributing](CONTRIBUTING.md)　·　[Project board](https://github.com/JJGS9527/clip-master-9527-open/projects)　·　[Verification record](docs/validation.md)

### License and media sources

The project's own source code is licensed under [`GPL-3.0-only`](LICENSE). Terms for logos, media, fonts, models, third-party libraries and services are listed in [NOTICE](NOTICE.md) and the [third-party license list](THIRD-PARTY-LICENSES.txt).

> ‘Horizons’ by [Scott Buckley](https://www.scottbuckley.com.au/library/horizons/) - released under [CC-BY 4.0](https://creativecommons.org/licenses/by/4.0/). www.scottbuckley.com.au

The intro music was trimmed, level-adjusted, mixed and faded in and out. The coast, dusk and night-sky footage comes from Polina, Postcard Pictures, Dom Le Roy and Video Fullness on Pexels. Before reusing anything, check the [sources for the intro film and this page](docs/media/SOURCES.md) and the [sample authors and licenses](docs/media/SHOWCASE-SOURCES.md).

<p align="center">
  <a href="https://jjgs9527.github.io/clip-master-9527-open/">Homepage</a>　·　<a href="https://jjgs9527.github.io/clip-master-9527-open/windows.html">User guide</a>　·　<a href="https://jjgs9527.github.io/clip-master-9527-open/catalog.html">Feature catalog</a>　·　<a href="https://github.com/JJGS9527/clip-master-9527-open/issues/new/choose">Report an issue</a>
</p>

</div>
