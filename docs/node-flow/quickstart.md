# Make a first video in Berryon Beta

On [Berryon Cloud](https://berryon.ai/flows), sign in and choose **New → Video** to start a project.

On Docker, sign in locally and open [the bundled examples](http://localhost:8080/examples/). Choose **Orbit** or the product film. In **Film → Timeline**, edit the first caption, then choose **Export → Export film**. Keep the tab open and click **Download** when rendering finishes. Both projects include clips, so this requires no model keys.

To start from scratch, sign in and open **Video** in the sidebar. A regular account can edit videos, use available templates and export a film. The editor works on Berryon Cloud and [local Docker installations](../self-hosting.md). You decide which nodes to run.

## Try it with your own clip

No model key is needed for these steps. Start with a short MP4 you can use.

1. Choose **New → Video**. Rename the project at the top left.
2. Open **Add node → Upload** and pick the clip. Wait for the thumbnail and the **Saved** indicator. Refresh to check that the clip reopens.
3. Open **Film → Timeline**. Adjust the trim points and enter a shot caption. The caption will be burned into the picture. You can also download subtitles as an SRT file.
4. Choose **Export**, select a quality setting, then **Export film**. Keep the tab open while it renders. Click **Download** when it finishes.
5. Use **Back to videos → My videos** to open the saved project again. The downloaded file is separate from the editable project.

The screenshot below shows the product starter after its text was edited and local media was uploaded. The starters themselves contain drafts without generated footage.

![A product description linked to a keyframe and a video clip above the film timeline](../assets/oss/node-flow-beta.png)

## Try a connected workflow

When the **Templates** gallery has no published films, it offers three starter projects. Opening one makes a private, editable project. It sends no generation requests. If the gallery already has published films, you can copy one or build the same connections with **Add node**. Drag from the right side of a node to the left side of the next one.

| Starter | Connections | What to try |
| --- | --- | --- |
| Product reveal | Text → Image → Video | Double-click the text to change the brief. Select the image and use **Upload** to add a keyframe. Add a clip to the video node or generate one using a compatible model. |
| Travel postcard | One text node → two video nodes | Change the shared scene description. Upload a wide shot and a close-up. Check their order in **Film → Storyboard** and trim them in **Timeline**. |
| Narrated short | Text → Video and Text → Audio | Use the script for a shot and its narration. Upload a recording or choose a voice. Attach the audio to the shot in the timeline before exporting. |

Use **Fit view** to find off-screen nodes. A connection supplies context to the next step. Editing text does not rerun downstream models. If a shot is missing from an edited timeline, use its add-shot control. Existing clips can be reused.

## Ask the Flow Agent

Open **Flow Agent** at the top right and describe a workflow or a change, such as “Build a three-shot rain scene with a character reference” or “Make shot 3 a night scene”. Select nodes first to say “these”.

- The agent adds, connects and rewrites nodes directly on the canvas. **Undo these changes** or Cmd/Ctrl+Z reverts a whole turn.
- It never starts a generation, changes models or deletes your nodes. If you edit a node while it works, your version stays.
- Canvas text, titles and prompts are sent to the configured language model. Media files are not. On Cloud each turn is billed by model usage.

## Before using an AI model

- Review the price, number of outputs, resolution, clip length and connected reference media. Model input limits differ. Text shortcuts fill an instruction. **Generate** or Cmd/Ctrl+Enter submits it.
- On Cloud, text generation costs $0.0024 plus $0.0012 per reference image when billed to the platform balance. Image, video and voice prices vary. On Docker, the canvas shows the work you submit. Check usage and charges in your provider’s dashboard.
- On Cloud, confirm batch or group costs before starting. If an estimate increases, review it again. Stopping a queue cannot undo provider work that has already started. Check **Tasks** and **History** before retrying an uncertain submission.
- A private project can still send prompts and references to a provider when you generate. Only use material you have permission to share. Publishing gallery templates is reserved for admins. Public templates may include prompts and media.

## Try one media key

After [configuring APIMart or fal.ai](../self-hosting.md#provider-keys), create a blank video project. These two optional tests can incur provider charges. Check access and cost before submitting. Leave the nodes unconnected so the provider needs no access to files on your computer.

1. Add an **Image** node. Choose **Nano Banana 2**, 1K, one image. Type “A blue ceramic cup on a white table in morning light” directly in its prompt. Generate once and check that the image appears.
2. Add a **Video** node. Choose **Kling 3.0 Pro**, text-to-video, 16:9, five seconds. Type “A slow camera push toward a blue ceramic cup as steam rises” and generate once. Check **Tasks**, play the clip and reopen the project to confirm it was saved.

With a fal key you can also choose **Meta Muse Video 2**. Try the same five-second prompt at 720p. To animate the cup image, connect it to the video node and select **First frame**. To guide a new shot with a clip, select **Reference**. Check the estimate again after connecting a video because fal charges for its duration too.

These steps use the media provider alone. The AI writing button in a text node uses a language model separately.

## Beta limits and feedback

Try desktop Chrome or Edge for MP4 export. Unsupported codecs can cause a WebM fallback or a failed export. Short projects use less memory. Test a short export before committing to a long edit. Keep source media and a local copy of the finished film.

For a reproducible bug, [open an issue](https://github.com/Berryon/berryon/issues/new) with the browser, Cloud or Docker mode, steps and expected result. Remove private media, account details, keys, sign-in codes and signed URLs. Report sensitive security findings privately.
