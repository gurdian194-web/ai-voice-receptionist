export const COMPANY = {
  name: "Ridge & Pine Remodeling",
  receptionist: "Avery",
  owner: "Jonah Hale",
  city: "Portland, OR",
  phone: "(503) 555-0148",
  email: "hello@ridgeandpine.example",
  license: "Oregon CCB #198442, bonded and insured",
  hours: "Monday through Friday 7:30am to 5:30pm, Saturday 9:00am to 1:00pm, closed Sunday",
  serviceArea: "Portland metro, including Beaverton, Lake Oswego, Gresham, Milwaukie, and Vancouver WA. ZIP codes 97005 through 97299.",
  services: "Kitchen and bathroom remodels, home additions, decks, siding, window replacement, flooring, and interior repairs.",
  warranty: "Two-year workmanship warranty, plus the manufacturer warranty on materials.",
  emergency: "Active leaks, sewage backups, no heat in winter, gas smell, or a ceiling that is sagging. Those calls go to Jonah immediately.",
};

export const FAQ: Array<{ keys: string[]; answer: string }> = [
  {
    keys: ["hour", "open", "close", "when are you"],
    answer: `We're open ${COMPANY.hours}. After hours I can still take a message or book a visit.`,
  },
  {
    keys: ["area", "serve", "where do you", "zip", "portland", "beaverton", "vancouver"],
    answer: `We serve ${COMPANY.serviceArea}`,
  },
  {
    keys: ["service", "what do you do", "remodel", "do you do"],
    answer: `We handle ${COMPANY.services}`,
  },
  {
    keys: ["license", "licensed", "insured", "bonded", "ccb"],
    answer: `Yes. Ridge & Pine is ${COMPANY.license}.`,
  },
  {
    keys: ["warranty", "guarantee"],
    answer: COMPANY.warranty,
  },
  {
    keys: ["price", "cost", "how much", "ballpark"],
    answer: "Every house is different, so we don't quote a firm price on the phone. A site visit is free, and Jonah brings a written estimate after he sees the space.",
  },
];

export function answerFaq(text: string): string | null {
  const lower = text.toLowerCase();
  for (const item of FAQ) {
    if (item.keys.some((key) => lower.includes(key))) return item.answer;
  }
  return null;
}

export function knowledgeBlock(): string {
  return [
    `Company: ${COMPANY.name} in ${COMPANY.city}.`,
    `Hours: ${COMPANY.hours}.`,
    `Service area: ${COMPANY.serviceArea}`,
    `Services: ${COMPANY.services}`,
    `License: ${COMPANY.license}.`,
    `Warranty: ${COMPANY.warranty}`,
    `Emergencies: ${COMPANY.emergency}`,
    "Site visits are free. Do not invent prices or appointment times.",
  ].join(" ");
}
