"use client";

import * as Sentry from "@sentry/nextjs";
import { useEffect } from "react";
import { TechnicalDifficulties } from "@playkit/ui/technical-difficulties";

export default function GlobalError({
  error,
  reset,
}: {
  error: Error & { digest?: string };
  reset: () => void;
}) {
  useEffect(() => {
    // Log to Sentry with additional context
    Sentry.captureException(error, {
      tags: {
        errorBoundary: "global",
      },
      extra: {
        digest: error.digest,
      },
    });
  }, [error]);

  return (
    <html lang="en">
      <body>
        <TechnicalDifficulties error={error} reset={reset} />
      </body>
    </html>
  );
}