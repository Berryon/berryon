import { CartoonStyleGeneratorPage, createCartoonStyleMeta } from "./cartoon-style-generator";

export const handle = { indexable: true };
export const meta = createCartoonStyleMeta("photo-to-anime");

export default function PhotoToAnimePage() {
  return <CartoonStyleGeneratorPage slug="photo-to-anime" />;
}
