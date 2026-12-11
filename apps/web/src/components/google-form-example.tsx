"use client";

import { useState } from "react";
import { AudioformWidget } from "@talkform/react";
import "@talkform/react/styles.css";
import { workshopFeedback } from "@/lib/workshop-feedback";
import { ImportWorkbench } from "./import-workbench";
import styles from "@/app/content.module.css";

export function GoogleFormExample({ voiceEnabled }: { voiceEnabled: boolean }) {
  const [started, setStarted] = useState(false);
  const [answers, setAnswers] = useState<Record<string, unknown>>({});
  return (
    <section className={styles.section} aria-label="Google Forms conversion example">
      <h2>Try a three-question workshop survey</h2>
      <div className={styles.facts}>
        <div className={styles.fact}>
          <h3>Original form questions</h3>
          <ol>{workshopFeedback.fields.map(field => <li key={field.id}>{field.promptTitle}</li>)}</ol>
        </div>
        <div className={styles.fact}>
          <h3>Your structured answers</h3>
          {Object.keys(answers).length
            ? <pre className={styles.exampleAnswers} data-testid="guide-answers">{JSON.stringify(answers, null, 2)}</pre>
            : <p>Answer the first question to see its JSON field here.</p>}
        </div>
      </div>
      {started
        ? <AudioformWidget config={workshopFeedback} voiceEnabled={voiceEnabled} heading="Workshop feedback" onChange={(result) => setAnswers(result.fields)} />
        : <button className={styles.primaryButton} onClick={() => setStarted(true)} data-agent-action="try-workshop-example">Try the interview</button>}
      <ImportWorkbench embedded />
    </section>
  );
}
