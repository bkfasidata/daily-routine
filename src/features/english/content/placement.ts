import type { PlacementItem } from "./types";

// Original placement bank: 6 items per level, mixed grammar and vocabulary.
export const PLACEMENT: PlacementItem[] = [
  // B1
  { id: "p-b1-1", level: "B1", prompt: "She ___ to the gym three times a week.", options: ["go", "goes", "going", "is go"], answer: 1 },
  { id: "p-b1-2", level: "B1", prompt: "I ___ my keys. I can't find them anywhere.", options: ["lose", "have lost", "losing", "am lose"], answer: 1 },
  { id: "p-b1-3", level: "B1", prompt: "We were tired, ___ we went home early.", options: ["because", "so", "although", "unless"], answer: 1 },
  { id: "p-b1-4", level: "B1", prompt: "A \"deadline\" is…", options: ["the time by which work must be finished", "a broken phone line", "the end of a holiday", "a type of contract"], answer: 0 },
  { id: "p-b1-5", level: "B1", prompt: "If it rains tomorrow, we ___ the meeting online.", options: ["will have", "would have", "had", "have had"], answer: 0 },
  { id: "p-b1-6", level: "B1", prompt: "He is interested ___ robotics.", options: ["on", "at", "in", "for"], answer: 2 },
  // B2
  { id: "p-b2-1", level: "B2", prompt: "By the time we arrived, the training ___.", options: ["already started", "has already started", "had already started", "was already start"], answer: 2 },
  { id: "p-b2-2", level: "B2", prompt: "I suggest that he ___ the supplier directly.", options: ["contacts", "contact", "to contact", "contacting"], answer: 1 },
  { id: "p-b2-3", level: "B2", prompt: "The report needs ___ before Friday.", options: ["to finish", "finishing", "finish", "finished"], answer: 1 },
  { id: "p-b2-4", level: "B2", prompt: "Which word means \"a person with an interest in a project\"?", options: ["bystander", "stakeholder", "shareholder only", "outsider"], answer: 1 },
  { id: "p-b2-5", level: "B2", prompt: "If I ___ more time, I would learn another language.", options: ["have", "had", "will have", "would have"], answer: 1 },
  { id: "p-b2-6", level: "B2", prompt: "The machine stopped ___ a power failure.", options: ["because", "due to", "despite", "so that"], answer: 1 },
  // C1
  { id: "p-c1-1", level: "C1", prompt: "Had we known about the defect, we ___ the batch.", options: ["would recall", "would have recalled", "will recall", "had recalled"], answer: 1 },
  { id: "p-c1-2", level: "C1", prompt: "The results ___ that the new process may be more efficient.", options: ["prove absolutely", "suggest", "are suggesting strongly sure", "know"], answer: 1 },
  { id: "p-c1-3", level: "C1", prompt: "The sensors must ___ every week.", options: ["calibrate", "be calibrated", "being calibrated", "have calibrate"], answer: 1 },
  { id: "p-c1-4", level: "C1", prompt: "\"Throughput\" is closest in meaning to…", options: ["output rate", "a gap in a fence", "an error", "an input cable"], answer: 0 },
  { id: "p-c1-5", level: "C1", prompt: "She objected ___ to the night shift.", options: ["to be moved", "to being moved", "being move", "moving to"], answer: 1 },
  { id: "p-c1-6", level: "C1", prompt: "___ the high cost, the board approved the project.", options: ["Although", "Despite", "However", "Even"], answer: 1 },
  // C2
  { id: "p-c2-1", level: "C2", prompt: "Not until the audit ___ the scale of the problem.", options: ["we realised", "did we realise", "we did realise", "realised we"], answer: 1 },
  { id: "p-c2-2", level: "C2", prompt: "The proposal was rejected, ___ came as no surprise to anyone.", options: ["that", "which", "what", "it"], answer: 1 },
  { id: "p-c2-3", level: "C2", prompt: "\"To cut corners\" means…", options: ["to save effort by doing something badly", "to make a turn", "to reduce prices fairly", "to finish early with good quality"], answer: 0 },
  { id: "p-c2-4", level: "C2", prompt: "It's high time we ___ a decision.", options: ["make", "made", "will make", "have made"], answer: 1 },
  { id: "p-c2-5", level: "C2", prompt: "Little ___ that the test had been cancelled.", options: ["they knew", "did they know", "they did know", "knew they"], answer: 1 },
  { id: "p-c2-6", level: "C2", prompt: "Which sentence is the most natural?", options: ["The findings are of considerable significance.", "The findings are of big significantness.", "The findings have much significant.", "The findings are significance considerable."], answer: 0 },
];
