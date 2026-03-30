export function LoadingScreen() {
  return (
    <div className="fixed inset-0 flex items-center justify-center bg-[#0C0C0E]">
      <div className="h-6 w-6 animate-spin rounded-full border-2 border-muted-foreground/20 border-t-muted-foreground" />
    </div>
  );
}
