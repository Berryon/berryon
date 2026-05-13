import { Button } from "@/components/ui/button";
import { i18n } from "@/i18n";
import { APP_VERSION } from "@/lib/app-version";
import { getCurrentReloadPath, shouldReloadForChunkLoadError } from "@/lib/chunk-load-recovery";
import { captureException } from "@/lib/sentry";
import { Component, type ReactNode } from "react";

interface Props {
  children: ReactNode;
  fallback?: ReactNode;
}

interface State {
  hasError: boolean;
  error?: Error;
}

export class ErrorBoundary extends Component<Props, State> {
  state: State = { hasError: false };

  static getDerivedStateFromError(error: Error): State {
    return { hasError: true, error };
  }

  componentDidCatch(error: Error, errorInfo: React.ErrorInfo) {
    console.error("ErrorBoundary caught an error:", error, errorInfo);
    captureException(error, {
      contexts: {
        react: {
          componentStack: errorInfo.componentStack,
        },
      },
    });

    if (
      shouldReloadForChunkLoadError(error, {
        appVersion: APP_VERSION,
        path: getCurrentReloadPath(window.location),
        storage: window.sessionStorage,
      })
    ) {
      window.location.reload();
    }
  }

  handleReload = () => {
    window.location.reload();
  };

  render() {
    if (this.state.hasError) {
      if (this.props.fallback) {
        return this.props.fallback;
      }

      return (
        <div className="flex min-h-screen items-center justify-center bg-background">
          <div className="text-center">
            <h1 className="text-2xl font-bold text-foreground">
              {i18n.t("common:errorBoundary.title")}
            </h1>
            <p className="mt-2 text-muted-foreground">
              {this.state.error?.message || i18n.t("common:errors.unexpected")}
            </p>
            <Button onClick={this.handleReload} className="mt-4">
              {i18n.t("common:errorBoundary.reload")}
            </Button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
