import type { ComponentProps } from "react";
import {
  MarketingVideoGenerator,
  type MarketingVideoGeneratorProps,
} from "../../../marketing/components/marketing/MarketingVideoGenerator";
import { ModelGenerator } from "./model-generator";

export type PublicImageModelGeneratorProps = ComponentProps<typeof ModelGenerator>;
export type PublicVideoModelGeneratorProps = MarketingVideoGeneratorProps;

export type PublicModelGeneratorProps =
  | ({ kind: "image" } & PublicImageModelGeneratorProps)
  | ({ kind: "video" } & PublicVideoModelGeneratorProps);

/**
 * Single public entry point for every image and video model landing page generator.
 * Both image and video models render through PublicModelGeneratorShell and share the
 * canonical auth, billing, active-task locking, and preview contracts.
 */
export function PublicModelGenerator(props: PublicModelGeneratorProps) {
  if (props.kind === "video") {
    const { kind: _kind, ...videoProps } = props;
    return <MarketingVideoGenerator {...videoProps} />;
  }
  const { kind: _kind, ...imageProps } = props;
  return <ModelGenerator {...imageProps} />;
}
