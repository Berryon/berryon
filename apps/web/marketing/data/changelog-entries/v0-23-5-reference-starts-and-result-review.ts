export const meta = {
  version: "v0.23.5",
  date: "2026-06-01",
  title: "Reference-led starts are smoother, and reviewing results is easier",
  titleZh: "参考图驱动的开工更顺了，查看结果也更轻松了",
};

export const body = `
This update tightens a few high-frequency parts of actually making work in Berryon: starting from reference images, checking what came back, and continuing to browse public work without small interruptions.

**Reference-based starts now hold together more reliably.** You can work with multiple reference images more smoothly, and Berryon does a better job carrying those references from Home or the canvas into the actual generation run. That makes it easier to set direction up front without having to re-stage the same context once you press generate.

**Task results are easier to inspect before you decide what to keep.** The task flow now does a better job opening generated results into a larger, more review-friendly preview, so you can check details, compare directions, and decide what is worth continuing without as much back-and-forth.

**Public Explore browsing is also steadier when you keep scrolling.** Loading additional work now behaves more consistently, which makes longer browsing sessions feel less fragile when you are looking for references or checking what others have published.

- Make multiple reference-image starts smoother across Home and the canvas
- Improve result preview flow so generated work is easier to inspect and compare
- Keep longer Explore browsing sessions more consistent when loading more work
`;

export const bodyZh = `
这次更新主要收紧了 Berryon 里几个真正高频的创作环节：带着参考图开始、查看生成结果，以及在公开 Explore 里持续往下浏览时的连续性。

**基于参考图的开工现在更可靠了。** 你现在可以更顺地使用多张参考图，Berryon 也会更稳定地把这些参考图从 Home 或画布带进真正的生成流程里。这样在点下生成之前设好的方向，不用再反复重新整理一次。

**任务结果在决定要不要继续之前，也更容易检查了。** 任务流现在会更自然地把生成结果带到更适合查看的大预览里，让你在保留、比较和继续推进某个方向之前，更容易先看清细节，不用来回跳很多次。

**Public Explore 在持续浏览时也更稳了一些。** 继续加载更多公开作品时，整体行为更一致了；当你在找参考、看别人发布了什么时，长一点的浏览过程不那么容易被小问题打断。

- 让 Home 和画布里的多参考图开工流程更顺、更稳
- 优化结果预览流程，让生成内容更容易查看和比较
- 提升 Explore 长列表继续加载时的一致性和连续性
`;
