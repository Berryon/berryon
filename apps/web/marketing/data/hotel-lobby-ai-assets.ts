/** /hotel-lobby-ai trend proofs. Rendered MP4s stay silent; posters are the visible stills.
 * Paths map through public-media-assets.json once these clips are published to the marketing CDN.
 * Both examples come from this page's fixed trend prompt and two uploaded photos (Seedance 2.0,
 * 9:16, 4s). Posters are 720 × 1254; the source renders are 496 × 864.
 */
export const hotelLobbyAiAssets = {
  couple: {
    id: "couple",
    src: "/hotel-lobby-ai/couple.mp4",
    poster: "/hotel-lobby-ai/couple-poster.webp",
    width: 720,
    height: 1280,
    generated: true,
  },
  pets: {
    id: "pets",
    src: "/hotel-lobby-ai/pets.mp4",
    poster: "/hotel-lobby-ai/pets-poster.webp",
    width: 720,
    height: 1280,
    generated: true,
  },
  og: {
    id: "og",
    src: "/hotel-lobby-ai/og.webp",
    width: 1200,
    height: 630,
    generated: true,
  },
} as const;

export const hotelLobbyAiOg = hotelLobbyAiAssets.og;

export const hotelLobbyAiExamples = [hotelLobbyAiAssets.couple, hotelLobbyAiAssets.pets] as const;

export type HotelLobbyAiExampleId = (typeof hotelLobbyAiExamples)[number]["id"];
