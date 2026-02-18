"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";
import { TechnicalDifficulties } from "@playkit/ui/technical-difficulties";

export default function Error({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Log to Sentry with additional context for route-level errors
    Sentry.captureException(error, {
      tags: {
        errorBoundary: "app-root",
      },
      extra: {
        digest: error.digest,
      },
    });
  }, [error]);

  return <TechnicalDifficulties error={error} reset={reset} />;
}
