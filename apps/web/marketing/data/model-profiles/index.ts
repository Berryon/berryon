import { falNewImageProfiles } from "./fal-new-images";
import { imageProfiles } from "./images";
import { nanoBanana21Profile } from "./nano-banana-21";
import { seedreamMidjourneyProfiles } from "./seedream-midjourney";
import { videoProfiles } from "./video";

export const modelProfiles = [
  nanoBanana21Profile,
  ...imageProfiles,
  ...falNewImageProfiles,
  ...seedreamMidjourneyProfiles,
  ...videoProfiles,
];
