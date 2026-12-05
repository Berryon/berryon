import { toast } from "sonner";

type CheckoutSuccessToastOptions = {
  notify: (message: string) => void;
  setTimeout: (handler: () => void, delay: number) => number;
};

const defaultToastOptions: CheckoutSuccessToastOptions = {
  notify: (message) => toast.success(message),
  setTimeout: (handler, delay) => window.setTimeout(handler, delay),
};

export function showCheckoutSuccessToast(
  message: string,
  options: CheckoutSuccessToastOptions = defaultToastOptions,
) {
  options.setTimeout(() => options.notify(message), 0);
}
