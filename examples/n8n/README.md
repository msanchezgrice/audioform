# Collect client briefs with Talkform and Google Sheets

A CRM or intake service requests a private interview link. Its caller shares that link with the client. The client answers four project questions by voice or text and reviews the brief before submitting. Within ten minutes n8n writes the reviewed answers to Google Sheets.

## Setup

1. Import [the workflow](./client-brief-to-sheets.json) using **Import from File** in n8n.
2. Create a Talkform project and API key in the [dashboard](https://www.talkform.ai/dashboard). Create an n8n Header Auth credential named for Talkform, using header name `Authorization` and value `Bearer YOUR_PROJECT_KEY`. Select it on **Create private interview**, **Check interview status** and **Get reviewed brief**.
3. Create a separate Header Auth credential for **Start client brief**, with a header such as `X-Intake-Key` and a random secret known to your calling application. Keep both credentials server-side.
4. Create a spreadsheet with a tab named `Client briefs`. Add this header row in the first row, with each name in a separate cell:

   | handoffId | submittedAt | goal | deliverables | deadline | constraints |
   | --- | --- | --- | --- | --- | --- |

5. On **Save client brief**, connect Google Sheets, select that spreadsheet and confirm the tab and column mapping. The operation matches rows on `handoffId` and writes literal text so a client's answer beginning with `=` stays text.
6. Customize the interview questions and sender name in **Create private interview**. Publish the workflow and copy its production webhook URL.

## Request a brief

Call the n8n webhook from your server. Supply one request ID per client brief and reuse it if retrying the same request. Talkform accepts 8–128 printable ASCII characters without spaces.

```sh
curl --fail-with-body "$N8N_BRIEF_WEBHOOK_URL" \
  -H "X-Intake-Key: $N8N_BRIEF_INTAKE_KEY" \
  -H 'Content-Type: application/json' \
  --data '{"requestId":"client-brief-2026-001"}'
```

The response includes `handoffId`, `respondentUrl` and `expiresAt`. Send the complete `respondentUrl`, including its fragment, privately to the client. Avoid logging this URL. The template does not send a separate email.

A pending execution waits ten minutes between status checks. A completed interview produces a row keyed by its handoff ID. Expired and deleted interviews end without a row. Configure your n8n execution timeout to allow the desired response window, up to seven days. Polling pauses require n8n to persist waiting execution data, including the private link. Restrict access to executions and to the destination sheet. Sheets retains rows according to your own sharing and retention settings.

## Test the setup

Use a test Talkform project, a private test sheet and the n8n test webhook URL. Submit a synthetic brief in the respondent page, wait for the status check and compare the six sheet columns with the reviewed answers. A sequential retry with the same request ID should update the same row. Avoid submitting simultaneous duplicate intake requests because Google Sheets does not enforce unique keys. Before submission, or after expiry or deletion, no reviewed row should appear.

See the [Talkform HTTP API](https://www.talkform.ai/docs/http-api) for project limits, response fields and result retention.
