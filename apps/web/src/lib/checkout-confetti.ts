import type confetti from "canvas-confetti";

type ConfettiOptions = NonNullable<Parameters<typeof confetti>[0]>;
type ConfettiFunction = (options: ConfettiOptions) => unknown;

type CheckoutConfettiScheduler = {
  now: () => number;
  random: () => number;
  setInterval: (handler: () => void, delay: number) => number;
  clearInterval: (id: number) => void;
};

const DURATION_MS = 5 * 1000;
const INTERVAL_MS = 250;

const defaultScheduler: CheckoutConfettiScheduler = {
  now: () => Date.now(),
  random: () => Math.random(),
  setInterval: (handler, delay) => window.setInterval(handler, delay),
  clearInterval: (id) => window.clearInterval(id),
};

function randomInRange(random: () => number, min: number, max: number) {
  return random() * (max - min) + min;
}

export function runCheckoutConfettiFireworks(
  fireConfetti: ConfettiFunction,
  scheduler = defaultScheduler,
) {
  const animationEnd = scheduler.now() + DURATION_MS;
  const defaults = {
    startVelocity: 30,
    spread: 360,
    ticks: 60,
    zIndex: 9999,
    disableForReducedMotion: true,
  } satisfies ConfettiOptions;

  const interval = scheduler.setInterval(() => {
    const timeLeft = animationEnd - scheduler.now();

    if (timeLeft <= 0) {
      scheduler.clearInterval(interval);
      return;
    }

    const particleCount = 50 * (timeLeft / DURATION_MS);
    fireConfetti({
      ...defaults,
      particleCount,
      origin: { x: randomInRange(scheduler.random, 0.1, 0.3), y: scheduler.random() - 0.2 },
    });
    fireConfetti({
      ...defaults,
      particleCount,
      origin: { x: randomInRange(scheduler.random, 0.7, 0.9), y: scheduler.random() - 0.2 },
    });
  }, INTERVAL_MS);

  return () => scheduler.clearInterval(interval);
}
