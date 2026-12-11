import type { AudioformConfig } from "@talkform/core";

export const workshopFeedback: AudioformConfig = {
  id: "workshop-feedback",
  title: "Workshop feedback",
  fields: [
    { id: "workshop", label: "Workshop name", type: "text", required: true, promptTitle: "Which workshop did you attend?", promptDetail: "Ask for the name of the workshop." },
    { id: "rating", label: "Rating (1–5)", type: "rating", required: true, validation: { min: 1, max: 5 }, promptTitle: "How useful was it, from 1 to 5?", promptDetail: "One means not useful and five means very useful." },
    { id: "improvement", label: "Suggested improvement", type: "long_text", required: true, promptTitle: "What would you change for next time?", promptDetail: "Ask for one change that would improve the next workshop." },
  ],
};
