export const meta = {
  version: "v0.23.8",
  date: "2026-06-15",
  title: "Moodboards are easier to build, name, and carry into generation",
  titleZh: "风格板现在更容易整理，也更能顺着生成流程带下去了",
};

export const body = `
This update improves a workflow that often happens before the actual prompt: collecting references, organizing them into a moodboard, and making sure that context still shows up later when you generate and review results.

**Building a moodboard now takes less rework.** You can add reference images from direct links, pull in multiple saved assets more easily, and make quick naming fixes right from the picker. That makes it faster to turn scattered inspiration into something you can actually use.

**Moodboard context now carries through more clearly once generation starts.** When a run uses moodboard guidance, Berryon does a better job preserving that connection in generation and canvas follow-through, so it is easier to remember what references shaped a result when you come back to inspect it.

**Browsing larger moodboard sets also feels steadier.** Loading and scanning moodboards is more efficient, which helps the library stay responsive as you collect more references over time.

- Add reference images to moodboards from direct image links
- Bring saved assets into a moodboard more smoothly and rename boards more quickly
- Keep moodboard context more visible when reviewing generated results later
`;

export const bodyZh = `
这次更新打磨的是一个经常发生在真正写 prompt 之前的环节：收集参考图、整理成风格板，以及在开始生成、回看结果时，这些上下文还能不能顺着保留下来。

**现在搭建风格板更省来回操作了。** 你可以直接从图片链接添加参考图，也能更顺地一次带入多张已经保存的素材，并且在选择器里快速改名。零散灵感现在更容易被整理成一个真正可用的风格板。

**一旦开始生成，风格板上下文也会更清楚地跟着走。** 当一次生成用了风格板作为引导，Berryon 现在会更好地把这层关联保留到生成结果和画布回看里，让你之后再回来检查时，更容易记起这张结果到底受了哪些参考影响。

**当风格板变多时，浏览和查看也更稳了。** 更大的风格板列表在加载和浏览时效率更高，所以当你持续积累参考图时，整个资料库会更不容易变得迟钝。

- 支持通过直接图片链接把参考图加入风格板
- 从资产库带入素材更顺手，也能更快给风格板改名
- 回看生成结果时，更容易看到它和风格板之间的关联
`;
