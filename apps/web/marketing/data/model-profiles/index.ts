import { imageProfiles } from "./images";
import { seedreamMidjourneyProfiles } from "./seedream-midjourney";
import { videoProfiles } from "./video";

export const modelProfiles = [...imageProfiles, ...seedreamMidjourneyProfiles, ...videoProfiles];
