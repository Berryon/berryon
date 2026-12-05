import { pinsForEdit } from "./pin-prompt";
import type { EmitActionContext } from "./tool-execution";

export function currentLogoRequest(ctx: EmitActionContext) {
  return ctx.currentEditRequest ?? ctx.userMessage ?? "";
}

const placement =
  /\b(?:move|shift|relocate|reposition|paste|stamp|overlay|place|put|apply|add)\s+(?:(?:the|this|that|its|my|our|existing|original|supplied|attached|uploaded|brand)\s+)*(?:logo|wordmark|original mark)\b|(?:原标|标志|商标|字标|logo)\s*(?:挪|移到|移动到?|移至|移回|调整到|放到|放在|贴到|放回)|(?:挪动|移动|重定位|粘贴|贴上?)\s*(?:这个|原来的|现有的)?(?:原标|标志|商标|字标|logo)/iu;
const negated =
  /\b(?:do not|don't|never|avoid|without)\s*$|(?:不(?:用|要|必|需要)?|别|无需)(?:再|重新)?(?:把|将)?\s*$/iu;
const preserveArtwork =
  /底图像素完全保持|不(?:要|用|需)?重新生成|(?:without|no) (?:regenerating|regeneration)|keep (?:all )?(?:other |background )?pixels unchanged/iu;
const preserveClause =
  /^(?:thanks?|(?:(?:the|using the) )?same (?:size|margin|inset)|(?:margin|inset)(?: unchanged)?|(?:do not|don't|without|no) (?:regenerat|chang|edit|touch)|(?:keep|leave|preserve|retain)\b|(?:其余|其他|其它|底图|背景|大小|边距|尺寸|位置).*(?:不变|保持|不动|原样)|(?:保持|保留|(?:用|沿用)?同样(?:的)?(?:大小|尺寸|边距)|不要改|不用重新生成|不重新生成|谢谢))/iu;
const artworkAction =
  /\b(?:edit|change|replace|colou?r|recolou?r|paint|lighten|darken|brighten|enlarge|make|turn|draw|create|design|generate|add|remove|resize|crop|move|shift)\b|改|换|调亮|调暗|放大|缩小|重画|新建|画一|生成|设计|加上|加个|添加|删|移动|挪|提亮/iu;

function requestedPlacement(clause: string) {
  const match = placement.exec(clause);
  if (!match || negated.test(clause.slice(0, match.index))) return;
  // "Move the logo design team" and "move the cup next to the logo" do not relocate pasted pixels.
  if (
    /^\s+(?:design team|designer|team|file|layer panel|description)\b/iu.test(
      clause.slice(match.index + match[0].length),
    )
  )
    return;
  return match;
}

export function logoPlacementIntent(ctx: EmitActionContext) {
  const message = currentLogoRequest(ctx);
  const pinContext = pinsForEdit(ctx);
  const notes = pinContext?.carried
    ? []
    : (pinContext?.pins.flatMap((pin) => (pin.note ? [pin.note] : [])) ?? []);
  const clauses = [message, ...notes]
    .flatMap((text) =>
      text.split(
        /[，,。.!！?？;；\n]|\b(?:and|also|then|while|but)\b|同时|并且|然后|另外|并(?=把|将)/iu,
      ),
    )
    .map((part) => part.trim().replace(/^(?:please\s+|请)/iu, ""))
    .filter(Boolean);
  let requested = false;
  let existingArtwork = preserveArtwork.test(message);
  let artwork = false;
  let other = false;
  for (const clause of clauses) {
    const match = requestedPlacement(clause);
    if (match) {
      requested = true;
      if (
        /\b(?:move|shift|relocate|reposition)\b|移|挪|重定位/iu.test(match[0]) ||
        /\b(?:only|just)\s*$|(?:只|仅)(?:需要|要|需)?\s*$/iu.test(clause.slice(0, match.index))
      )
        existingArtwork = true;
      const extra = clause.slice(0, match.index) + clause.slice(match.index + match[0].length);
      if (artworkAction.test(extra)) artwork = true;
    } else if (!preserveClause.test(clause) && !preserveArtwork.test(clause)) {
      if (artworkAction.test(clause)) artwork = true;
      else other = true;
    }
  }
  if (!requested)
    return { requested: false, mode: artwork ? ("artwork" as const) : ("unspecified" as const) };
  if (artwork) {
    if (
      /不(?:要|用|需)?重新生成|\b(?:without regenerating|no regeneration|do not regenerate|don't regenerate)\b/iu.test(
        message,
      )
    )
      return { requested: true, mode: "unclear" as const };
    return { requested: true, mode: "artwork" as const };
  }
  if (other) return { requested: true, mode: "unclear" as const };
  return {
    requested: true,
    mode: existingArtwork ? ("placement" as const) : ("unspecified" as const),
  };
}
