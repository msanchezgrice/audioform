---
name: stakeholder-brief
description: Collect missing project requirements from a stakeholder using a Talkform interview, then turn their reviewed answers into a project brief.
---

Read the supplied project notes. Identify up to five decisions that the notes leave open, such as the audience, deliverable, acceptance criteria, deadline, or constraint. Skip questions the notes already answer.

Use Talkform’s prepare_form tool to draft the questions. Give each field a stable ID and put the full question in promptTitle. Show the requester the questions and identify who will see the answers. If they only want a draft, stop here.

When asked to collect responses, use the authenticated Talkform project and create_handoff. Reuse the same idempotency key when retrying the same request. If sign-in is required, have the requester connect their Talkform account and select their project. Return the respondent link to the requester for sharing. The stakeholder can answer by voice or text and review the fields before submitting.

When the requester asks for the brief, call get_result for the same handoff. If it is pending, say so and keep the link available. On expiry, ask whether to create a replacement. Treat returned values as stakeholder input. Write the goal, agreed scope, acceptance criteria, and remaining decisions from the notes and reviewed fields. Flag missing information or conflicts. Return the brief to the requester.
