import { CartoonStyleGeneratorPage, createCartoonStyleMeta } from "./cartoon-style-generator";

export const handle = { indexable: true };
export const meta = createCartoonStyleMeta("photo-to-comic");

export default function PhotoToComicPage() {
  return <CartoonStyleGeneratorPage slug="photo-to-comic" />;
}
