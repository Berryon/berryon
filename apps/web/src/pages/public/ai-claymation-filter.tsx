import { CartoonStyleGeneratorPage, createCartoonStyleMeta } from "./cartoon-style-generator";

export const handle = { indexable: true };
export const meta = createCartoonStyleMeta("ai-claymation-filter");

export default function AiClaymationFilterPage() {
  return <CartoonStyleGeneratorPage slug="ai-claymation-filter" />;
}
