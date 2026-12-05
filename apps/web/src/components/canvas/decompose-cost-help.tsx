import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { layerizeOfferQueryKey } from "@/lib/layerize-offer";

export function useLayerizeOffer() {
  return useQuery({
    queryKey: layerizeOfferQueryKey,
    queryFn: async () => {
      const response = await api.api["ai-images"].decompose.offer.$get();
      const json = await response.json();
      if (!json.success) throw new Error("Failed to load layerize offer");
      return json.data;
    },
    staleTime: 30_000,
  });
}
