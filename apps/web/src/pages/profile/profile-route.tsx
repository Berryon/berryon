import { useParams } from "react-router-dom";

export function ProfileRoute() {
  const { handle = "" } = useParams<{ handle: string }>();

  return (
    <div
      className="mx-auto min-h-[calc(100vh-3.5rem)] w-full max-w-6xl px-4 py-10 sm:px-6"
      data-profile-handle={handle}
    />
  );
}
