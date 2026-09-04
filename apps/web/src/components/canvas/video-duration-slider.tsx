import { cn } from "@/lib/utils";

interface VideoDurationSliderProps {
  value: number;
  options: readonly number[];
  onChange: (value: number) => void;
  ariaLabel: string;
  className?: string;
}

function getClosestOptionIndex(options: readonly number[], value: number): number {
  if (options.length === 0) return 0;

  let closestIndex = 0;
  let closestDiff = Math.abs(options[0] - value);
  for (let index = 1; index < options.length; index += 1) {
    const diff = Math.abs(options[index] - value);
    if (diff < closestDiff) {
      closestIndex = index;
      closestDiff = diff;
    }
  }

  return closestIndex;
}

export function VideoDurationSlider({
  value,
  options,
  onChange,
  ariaLabel,
  className,
}: VideoDurationSliderProps) {
  const normalizedOptions = [...options].sort((a, b) => a - b);
  const selectedIndex = getClosestOptionIndex(normalizedOptions, value);
  const selectedValue = normalizedOptions[selectedIndex] ?? value;
  const maxIndex = Math.max(0, normalizedOptions.length - 1);
  const progress = maxIndex === 0 ? 0 : (selectedIndex / maxIndex) * 100;
  const minValue = normalizedOptions[0] ?? selectedValue;
  const maxValue = normalizedOptions[normalizedOptions.length - 1] ?? selectedValue;
  const showOptionButtons = normalizedOptions.length <= 6;

  return (
    <div className={cn("space-y-2.5", className)}>
      <div className="flex items-baseline justify-between gap-3">
        <span className="text-2xl font-semibold tracking-tight tabular-nums">{selectedValue}s</span>
        <span className="text-[11px] text-muted-foreground tabular-nums">
          {minValue}s - {maxValue}s
        </span>
      </div>

      <input
        type="range"
        min={0}
        max={maxIndex}
        step={1}
        value={selectedIndex}
        disabled={normalizedOptions.length <= 1}
        aria-valuemin={minValue}
        aria-valuemax={maxValue}
        aria-valuenow={selectedValue}
        aria-valuetext={`${selectedValue}s`}
        aria-label={ariaLabel}
        onChange={(event) => {
          const nextIndex = Number(event.target.value);
          const nextValue = normalizedOptions[nextIndex];
          if (nextValue !== undefined) {
            onChange(nextValue);
          }
        }}
        className={cn(
          "h-2 w-full cursor-pointer appearance-none rounded-full bg-border/70 outline-hidden transition-opacity focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-popover disabled:cursor-not-allowed disabled:opacity-50",
          "[&::-moz-range-thumb]:h-4 [&::-moz-range-thumb]:w-4 [&::-moz-range-thumb]:appearance-none [&::-moz-range-thumb]:rounded-full [&::-moz-range-thumb]:border [&::-moz-range-thumb]:border-border [&::-moz-range-thumb]:bg-primary",
          "[&::-webkit-slider-thumb]:h-4 [&::-webkit-slider-thumb]:w-4 [&::-webkit-slider-thumb]:appearance-none [&::-webkit-slider-thumb]:rounded-full [&::-webkit-slider-thumb]:border [&::-webkit-slider-thumb]:border-border [&::-webkit-slider-thumb]:bg-primary",
        )}
        style={{
          background: `linear-gradient(to right, hsl(var(--primary)) 0%, hsl(var(--primary)) ${progress}%, hsl(var(--border) / 0.7) ${progress}%, hsl(var(--border) / 0.7) 100%)`,
        }}
      />

      {showOptionButtons ? (
        <div className="flex items-center justify-between gap-1">
          {normalizedOptions.map((option) => (
            <button
              type="button"
              key={option}
              onClick={() => onChange(option)}
              className={cn(
                "h-5 min-w-5 rounded-[6px] px-1 text-[10px] font-medium tabular-nums transition-colors",
                option === selectedValue
                  ? "bg-background/95 text-foreground"
                  : "text-muted-foreground hover:bg-accent/80 hover:text-foreground",
              )}
            >
              {option}
            </button>
          ))}
        </div>
      ) : (
        <div className="flex items-center justify-between px-1">
          {normalizedOptions.map((option) => (
            <button
              type="button"
              key={option}
              aria-label={`${option}s`}
              onClick={() => onChange(option)}
              className={cn(
                "h-2.5 w-1 rounded-full transition-colors",
                option === selectedValue ? "bg-foreground" : "bg-border hover:bg-muted-foreground",
              )}
            />
          ))}
        </div>
      )}
    </div>
  );
}
