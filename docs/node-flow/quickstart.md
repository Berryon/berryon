# Make a first video in Berryon Beta

On [Berryon Cloud](https://berryon.ai/flows), sign in and choose **New → Video** to start a project.

On Docker, sign in locally and open [the bundled examples](http://localhost:8080/examples/). Choose **Orbit** or the product film. Open **Film** at the top right, edit the first caption, then choose **Export → MP4**. Keep the tab open and click **Download** when rendering finishes. Both projects include clips, so this requires no model keys.

To start from scratch, sign in and open **Video** in the sidebar. A regular account can edit videos, use available templates and export a film. The editor works on Berryon Cloud and [local Docker installations](../self-hosting.md). You decide which nodes to run.

## Try it with your own clip

No model key is needed for these steps. Start with a short MP4 you can use.

1. Choose **New → Video**. To rename the project, open the menu next to its name at the top left.
2. Click **Upload media** in the bottom toolbar and pick the clip. Wait for the thumbnail. Changes save automatically. Refresh to check that the clip reopens.
3. Open **Film** at the top right. It appears once the canvas has a finished video. Drag the ends of the clip to trim it and enter a **Caption**. Captions are burned into the picture. You can turn this off or download an SRT file in **Film settings**.
4. Pick 1080p or 720p in **Film settings**, then choose **Export → MP4**. Keep the tab open while it renders. Click **Download** when it finishes. The same menu exports a project for Premiere or DaVinci and an experimental CapCut draft.
5. Close the film editor, then use the back arrow and **My videos** to open the saved project again. The downloaded file is separate from the editable project.

The screenshot below shows a film with two shots in the editor.

![The film editor with a preview, the caption panel and two clips on the timeline](../assets/oss/film-editor.webp)

## Try a connected workflow

When **Video → Templates** has no published films, it offers three starter projects. Opening one makes a private, editable project. It sends no generation requests and contains no footage. If the gallery already has published films, you can copy one or build the same connections with the bottom toolbar. Drag from the right side of a node to the left side of the next one.

| Starter | Connections | What to try |
| --- | --- | --- |
| Product reveal | Text → Image → Video | Double-click the text to change the brief. Select the image and use **Upload** to add a keyframe. Add a clip to the video node or generate one using a compatible model. |
| Travel postcard | One text node → two video nodes | Change the shared scene description. Upload a wide shot and a close-up. Check their order and trim them in **Film**. |
| Narrated short | Text → Video and Text → Audio | Use the script for a shot and its narration. Upload a recording or choose a voice. Attach the audio under **Voiceover** in **Film** before exporting. |

Use **Zoom to fit** in the project menu (Shift+1) to find off-screen nodes. A connection supplies context to the next step. Editing text does not rerun downstream models. If a shot is missing from the film, use **Add clip**. Existing clips can be reused.

## Turn a script into shots

1. Choose **Shot table** in the bottom toolbar, paste a script or a story, pick a format and choose **Break into shots**. You get one row per shot: the picture, the action and camera, the line with its speaker, the characters and the length.
2. Edit any cell. Drag the row number to reorder. Click a character to change the face and clothes, or to use a picture that is already on the canvas.
3. Choose **Add to canvas**. Every character and shot becomes a connected node. From then on a row and its nodes are the same thing: change either one and the other follows.
4. The button at the bottom right is always the next step: pictures, videos, voices for narrator lines, then the film. Each step shows its price before it starts. Up to four items are made at the same time.

With a video model that makes sound, characters say their own lines in the clip. Narrator lines are voiced afterwards.

## Ask the Agent

The Agent panel sits on the left of the canvas. If it is closed, use the Agent bar at the bottom left. Describe a workflow or a change, such as “Build a three-shot rain scene with a character reference” or “Make shot 3 a night scene”. Select nodes first to say “these”, or type `@` to name one.

![The Agent panel after adding a closing keyframe beside two shots on the canvas](../assets/oss/node-flow-agent.png)

- The Agent adds, connects and rewrites nodes on the canvas. It also changes settings you mention, such as the model, aspect ratio or length. **Undo these changes** or Cmd/Ctrl+Z reverts a whole turn.
- The Agent starts in **Manual** mode and asks before each generation. On Cloud, choose **Automatic** to charge your balance without asking when the price is known and you have enough funds. Reopening the project resets the mode to **Manual**.
- It can also finish the film. Ask for “a voiceover and music, cut to 20 seconds”. It trims and orders the clips at once, then shows the script, voice and music for you to edit and approve. Text changes are free until you generate.
- In **Film** the panel stays beside the editor. Select a shot and say “shorter”, or ask for faster cuts, another voice, other music or no captions. Changes to the cut are free.
- To make a film look like a livestream, open **Film settings** and turn on **Livestream comments**. Select a shot to add, move or rewrite its comments. When a video prompt lists timed beats with quoted words, such as `0-4s: he asks: "..."`, those words become the captions and follow the voice in the clip.
- It cannot delete your nodes, hear sound or export the film. If you edit a node while it works, your version stays.
- Keep the canvas open while it generates, unless Berryon says you can close the tab.
- Canvas text, titles and prompts go to the configured language model. When the Agent needs to look at a picture, it also sends that image or a few frames of the video. On Cloud each turn is billed by model usage.

## Share and comment

Choose **Share** to create a link. Anyone with the link can view the canvas and its comments. People who are signed in can also comment on a node and reply. Open **Comments** at the top right to read and resolve them. **Ask Agent to fix** puts a comment and its node into the Agent message box, and you decide when to send it. Turning the link off ends access at once.

## Before using an AI model

- Review the price, number of outputs, resolution, clip length and connected reference media. Model input limits differ. Text shortcuts fill an instruction. **Generate** or Enter submits it. Shift+Enter starts a new line.
- On Cloud, text generation costs $0.0024 plus $0.0012 per reference image when billed to the platform balance, and breaking a script into shots costs $0.01. Image, video and voice prices vary. On Docker, the canvas shows the work you submit. Check usage and charges in your provider’s dashboard.
- On Cloud, confirm group costs before starting. If an estimate increases, review it again. Stopping a queue cannot undo provider work that has already started. Before retrying an uncertain submission, check **Tasks** at the top right and **Assets → Generated**.
- A private project can still send prompts and references to a provider when you generate. Only use material you have permission to share. Publishing gallery templates is reserved for admins. Public templates may include prompts and media.

## Try one media key

After [configuring APIMart or fal.ai](../self-hosting.md#provider-keys), create a blank video project. These two optional tests can incur provider charges. Check access and cost before submitting. Leave the nodes unconnected so the provider needs no access to files on your computer.

1. Add an **Image** node. Choose **Nano Banana 2**, 1K, one image. Type “A blue ceramic cup on a white table in morning light” directly in its prompt. Generate once and check that the image appears.
2. Add a **Video** node. Choose **Kling 3.0 Pro**, text-to-video, 16:9, five seconds. Type “A slow camera push toward a blue ceramic cup as steam rises” and generate once. Wait for the clip, play it and reopen the project to confirm it was saved.

With a fal key you can also choose **Meta Muse Video 2**. Try the same five-second prompt at 720p. To animate the cup image, connect it to the video node and select **First frame**. To guide a new shot with a clip, select **Reference**. Check the estimate again after connecting a video because fal charges for its duration too.

These steps use the media provider alone. The AI writing button in a text node uses a language model separately.

## Beta limits and feedback

Try desktop Chrome or Edge for MP4 export. Unsupported codecs can cause a WebM fallback or a failed export. Short projects use less memory. Test a short export before committing to a long edit. Keep source media and a local copy of the finished film.

For a reproducible bug, [open an issue](https://github.com/Berryon/berryon/issues/new) with the browser, Cloud or Docker mode, steps and expected result. Remove private media, account details, keys, sign-in codes and signed URLs. Report sensitive security findings privately.
