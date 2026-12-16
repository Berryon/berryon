import { useState } from "react";

type Profile = Record<"name" | "handle" | "bio" | "website", string>;

export function useAccountDraft(profile: Profile, saving: boolean) {
  // A timezone refetch may update clean fields, but must never replace local edits.
  const [edits, setEdits] = useState<Partial<Profile>>({});
  function edit(field: keyof Profile, value: string) {
    setEdits((current) => {
      const next = { ...current, [field]: value };
      if (!saving && value === profile[field]) delete next[field];
      return next;
    });
  }

  function markSaved() {
    // The closure captures the edits submitted, even if typing continued during save.
    setEdits((current) => {
      const next = { ...current };
      for (const field of Object.keys(edits) as (keyof Profile)[]) {
        if (current[field] === edits[field]) delete next[field];
      }
      return next;
    });
  }

  return { values: { ...profile, ...edits }, edits, edit, markSaved };
}
