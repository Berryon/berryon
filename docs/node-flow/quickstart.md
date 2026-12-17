# Make a first video in Berryon Beta

Open the [video demo](https://demo.berryon.ai/video) in desktop Chrome. In **Film → Timeline**, edit the first caption in **Orbit**. Choose **Export → Export film**, keep the tab open, then click **Download**. The clips are included. You need no account or API key. The demo saves edits only in this browser and disables AI generation.

To keep a project in your own Docker workspace, sign in locally and select **Orbit** or the product film from [the examples](http://localhost:8080/examples/). Each import starts with the original project. Guest edits stay in the demo.

To start from scratch, sign in and open **Video** in the sidebar. A regular account can edit videos, use available templates and export a film. The editor works on Berryon Cloud and [local Docker installations](../self-hosting.md). Flow Agent is disabled. You decide which nodes to run.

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

## Before using an AI model

- Review the price, number of outputs, resolution, clip length and connected reference media. Model input limits differ. Text shortcuts fill an instruction. **Generate** or Cmd/Ctrl+Enter submits it.
- On Cloud, text generation costs $0.0024 plus $0.0012 per reference image when billed to the platform balance. Image, video and voice prices vary. Self-hosting shows estimates where available. Your provider determines the final bill.
- Confirm batch or group costs before starting. If an estimate increases, review it again. Stopping a queue cannot undo provider work that has already started. Check **Tasks** and **History** before retrying an uncertain submission.
- A private project can still send prompts and references to a provider when you generate. Only use material you have permission to share. Publishing gallery templates is reserved for admins. Public templates may include prompts and media.

## Try one media key

After [configuring APIMart or fal.ai](../self-hosting.md#provider-keys), create a blank video project. These two optional tests can incur provider charges. Check access and cost before submitting. Leave the nodes unconnected so the provider needs no access to files on your computer.

1. Add an **Image** node. Choose **Nano Banana 2**, 1K, one image. Type “A blue ceramic cup on a white table in morning light” directly in its prompt. Generate once and check that the image appears.
2. Add a **Video** node. Choose **Kling 3.0 Pro**, text-to-video, 16:9, five seconds. Type “A slow camera push toward a blue ceramic cup as steam rises” and generate once. Check **Tasks**, play the clip and reopen the project to confirm it was saved.

These steps use the media provider alone. The AI writing button in a text node uses a language model separately.

## Beta limits and feedback

Try desktop Chrome or Edge for MP4 export. Unsupported codecs can cause a WebM fallback or a failed export. Short projects use less memory. Test a short export before committing to a long edit. Keep source media and a local copy of the finished film.

For a reproducible bug, [open an issue](https://github.com/Berryon/berryon/issues/new) with the browser, Cloud or Docker mode, steps and expected result. Remove private media, account details, keys, sign-in codes and signed URLs. Report sensitive security findings privately.
