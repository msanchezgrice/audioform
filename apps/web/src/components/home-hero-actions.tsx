"use client";

import Link from "next/link";
import { emitTalkformEvent } from "@talkform/react";
import styles from "@/app/site.module.css";

function trackHeroClick(destination: string) {
  emitTalkformEvent("conversion_clicked", {
    source: "home_hero",
    destination,
  });
}

export function HomeHeroActions() {
  return (
    <>
      <div className={styles.heroActions}>
        <Link
          href="/docs/getting-started"
          className={styles.primaryAction}
          data-agent-action="get-started-free"
          data-testid="cta-get-started-free"
          onClick={() => trackHeroClick("getting_started")}
        >
          Get started free
        </Link>
        <Link
          href="/app"
          className={styles.secondaryAction}
          data-agent-action="try-demo"
          data-testid="cta-try-demo"
          onClick={() => trackHeroClick("demo")}
        >
          Try the live demo
        </Link>
      </div>
      <div className={styles.heroSecondaryLinks} aria-label="Additional starting points">
        <span>Or:</span>
        <Link
          href="/import"
          data-agent-action="import-form"
          data-testid="cta-import-form"
          onClick={() => trackHeroClick("import")}
        >
          Import a form
        </Link>
        <span aria-hidden="true">·</span>
        <Link
          href="/dashboard"
          data-agent-action="open-human-workspace"
          onClick={() => trackHeroClick("dashboard")}
        >
          Open dashboard
        </Link>
        <span aria-hidden="true">·</span>
        <Link
          href="/docs"
          data-testid="cta-read-docs"
          onClick={() => trackHeroClick("docs")}
        >
          Read docs
        </Link>
      </div>
    </>
  );
}
