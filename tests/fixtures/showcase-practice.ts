/** Original fictional content for a disposable StudyOnTime showcase rehearsal.
 * Draft keys and worked solutions are proposed mechanical test expectations,
 * not human-reviewed gold labels, approved rubrics or actual student evidence. */
export type ShowcaseConceptKey = "unit-consistency" | "axial-stress" | "axial-strain" | "force-equilibrium";
export type ShowcaseDraftRule =
  | { kind: "numeric"; expected: number; absoluteTolerance: number; unit: string }
  | { kind: "choice"; options: { id: string; label: string }[]; expectedOptionId: string };
export interface ShowcaseDraftCriterion { id: string; prompt: string; points: number; rule: ShowcaseDraftRule }
export interface ShowcaseAnswerVector {
  name: string;
  answers: { criterionId: string; value: number | string; unit?: string }[];
  expectedEarnedPoints: number;
  expectedPossiblePoints: number;
}
export interface ShowcasePracticeItem {
  id: string;
  conceptKey: ShowcaseConceptKey;
  title: string;
  page: number;
  quote: string;
  criteria: ShowcaseDraftCriterion[];
  workedSolution: string[];
  vectors: ShowcaseAnswerVector[];
}

const unitQuote = "Unit consistency uses compatible units: 1 kN = 1000 N, 1 cm^2 = 100 mm^2, and 1 MPa = 1 N/mm^2.";
const stressQuote = "Axial stress is sigma = F / A for a uniform axial load. With force in N and area in mm^2, stress is in N/mm^2 or MPa.";
const strainQuote = "Axial strain is epsilon = extension / original length. Use the same length unit for both values; the ratio is dimensionless.";
const equilibriumQuote = "Force equilibrium means net force is zero. In this one-dimensional static model, equal forces in opposite directions balance.";

export const showcasePractice: {
  format: "showcase-practice-draft-v1";
  synthetic: true;
  reviewStatus: "pending_human_review";
  disclosure: string;
  course: { code: string; name: string };
  assignment: { name: string; instructions: string };
  source: { title: string; authorship: string };
  pages: string[];
  concepts: { key: ShowcaseConceptKey; name: string; page: number; quote: string }[];
  items: ShowcasePracticeItem[];
} = {
  format: "showcase-practice-draft-v1",
  synthetic: true,
  reviewStatus: "pending_human_review",
  disclosure: "Fictional demo material and synthetic software-test answer vectors. Human content/key review and authenticated target approval are still required. Practice categories are provisional and do not establish mastery or independent learning gains.",
  course: { code: "DEMO-MECH", name: "Fictional Mechanics Fundamentals" },
  assignment: {
    name: "Fictional units, axial stress and strain practice",
    instructions: "This is a fictional demonstration assignment. Use the accompanying original source to convert units, compute axial stress and calculate axial strain under its stated simplified models. Show substitutions and units. Practice is optional demo activity, not a Canvas submission or official grade. Presenter, institution contact and presentation date remain placeholders.",
  },
  source: { title: "StudyOnTime fictional mechanics demo.pdf", authorship: "Original material authored for this software demonstration; no actual student, instructor or private course content." },
  pages: [
    "StudyOnTime fictional mechanics demonstration. These original notes support a controlled software rehearsal, not real student assessment or structural design. Each exercise states hypothetical values. Human review of content, questions, keys and concept alignment is pending. The demonstration distinguishes practice signals, explicit self-report and missing evidence. It does not demonstrate a validated mastery model or improved learning. Presenter: [Presenter/team]. University contact: [University contact]. Presentation date: [Presentation date].",
    `${unitQuote} Converting a force from kN to N multiplies its numerical value by 1000. Converting an area from cm^2 to mm^2 multiplies its numerical value by 100. A stress of 17 N/mm^2 has the same numerical value, 17, when written in MPa. These factors are exact for the stated units.`,
    `${stressQuote} Assume a uniform member, a known cross-sectional area and the elementary axial-load model. Treat all problem values as hypothetical. For example, 1800 N divided by 60 mm^2 is 30 N/mm^2, or 30 MPa. A different example, 1500 N divided by 75 mm^2, gives 20 MPa. This simplified calculation is not an assessment of a real structure's safety.`,
    `${strainQuote} With a hypothetical extension of 0.25 mm and an original length of 250 mm, epsilon = 0.25 / 250 = 0.001. This ratio has no physical unit. Reporting the numerical ratio and identifying its dimensionless nature are separate parts of the practice item. A skipped part is missing evidence, not proof of an incorrect concept.`,
    `${equilibriumQuote} For example, a 100 N force to the left and a 100 N force to the right have zero net force. No force-equilibrium question is attempted in the initial rehearsal, so its concept should remain not yet assessed. Source availability and reading activity do not establish understanding.`,
  ],
  concepts: [
    { key: "unit-consistency", name: "Unit consistency", page: 2, quote: unitQuote },
    { key: "axial-stress", name: "Axial stress", page: 3, quote: stressQuote },
    { key: "axial-strain", name: "Axial strain", page: 4, quote: strainQuote },
    { key: "force-equilibrium", name: "Force equilibrium", page: 5, quote: equilibriumQuote },
  ],
  items: [
    {
      id: "demo-unit-force-v1", conceptKey: "unit-consistency", title: "Convert a hypothetical force", page: 2, quote: unitQuote,
      criteria: [{ id: "force", prompt: "A hypothetical load is 0.75 kN. Express the same force in N. Enter the numerical value and the unit N.", points: 1, rule: { kind: "numeric", expected: 750, absoluteTolerance: 0, unit: "N" } }],
      workedSolution: ["The source states 1 kN = 1000 N.", "0.75 kN * (1000 N / 1 kN) = 750 N."],
      vectors: [
        { name: "correct", answers: [{ criterionId: "force", value: 750, unit: "N" }], expectedEarnedPoints: 1, expectedPossiblePoints: 1 },
        { name: "incorrect", answers: [{ criterionId: "force", value: 0.75, unit: "N" }], expectedEarnedPoints: 0, expectedPossiblePoints: 1 },
      ],
    },
    {
      id: "demo-unit-area-v1", conceptKey: "unit-consistency", title: "Convert a hypothetical area", page: 2, quote: unitQuote,
      criteria: [{ id: "area", prompt: "A hypothetical cross-sectional area is 3 cm^2. Express the same area in mm^2. Enter the numerical value and the unit mm^2.", points: 1, rule: { kind: "numeric", expected: 300, absoluteTolerance: 0, unit: "mm^2" } }],
      workedSolution: ["The source states 1 cm^2 = 100 mm^2.", "3 cm^2 * (100 mm^2 / 1 cm^2) = 300 mm^2; area conversion uses the square of the length factor."],
      vectors: [
        { name: "correct", answers: [{ criterionId: "area", value: 300, unit: "mm^2" }], expectedEarnedPoints: 1, expectedPossiblePoints: 1 },
        { name: "incorrect", answers: [{ criterionId: "area", value: 30, unit: "mm^2" }], expectedEarnedPoints: 0, expectedPossiblePoints: 1 },
      ],
    },
    {
      id: "demo-unit-stress-v1", conceptKey: "unit-consistency", title: "Express stress in an equivalent unit", page: 2, quote: unitQuote,
      criteria: [{ id: "equivalent-stress", prompt: "A hypothetical stress is 17 N/mm^2. Express the same stress in MPa. Enter the numerical value and the unit MPa.", points: 1, rule: { kind: "numeric", expected: 17, absoluteTolerance: 0, unit: "MPa" } }],
      workedSolution: ["The source states 1 MPa = 1 N/mm^2.", "17 N/mm^2 * (1 MPa / (1 N/mm^2)) = 17 MPa."],
      vectors: [
        { name: "correct", answers: [{ criterionId: "equivalent-stress", value: 17, unit: "MPa" }], expectedEarnedPoints: 1, expectedPossiblePoints: 1 },
        { name: "incorrect", answers: [{ criterionId: "equivalent-stress", value: 17000, unit: "MPa" }], expectedEarnedPoints: 0, expectedPossiblePoints: 1 },
      ],
    },
    {
      id: "demo-axial-stress-first-v1", conceptKey: "axial-stress", title: "Calculate a first hypothetical axial stress", page: 3, quote: stressQuote,
      criteria: [{ id: "stress", prompt: "Use the source's uniform axial-load model with F = 1800 N and A = 60 mm^2. Calculate sigma in MPa. Enter the numerical value and the unit MPa.", points: 1, rule: { kind: "numeric", expected: 30, absoluteTolerance: 0, unit: "MPa" } }],
      workedSolution: ["The source gives sigma = F / A for the stated model.", "sigma = 1800 N / 60 mm^2 = 30 N/mm^2 = 30 MPa.", "The deliberately incorrect vector is only a software test; a wrong final answer alone does not establish why it was wrong."],
      vectors: [
        { name: "correct", answers: [{ criterionId: "stress", value: 30, unit: "MPa" }], expectedEarnedPoints: 1, expectedPossiblePoints: 1 },
        { name: "incorrect", answers: [{ criterionId: "stress", value: 300, unit: "MPa" }], expectedEarnedPoints: 0, expectedPossiblePoints: 1 },
      ],
    },
    {
      id: "demo-axial-strain-parts-v1", conceptKey: "axial-strain", title: "Calculate strain and identify its unit", page: 4, quote: strainQuote,
      criteria: [
        { id: "ratio", prompt: "For a hypothetical extension of 0.25 mm and original length of 250 mm, calculate epsilon. Enter its numerical value and leave the unit field empty.", points: 1, rule: { kind: "numeric", expected: 0.001, absoluteTolerance: 0, unit: "" } },
        { id: "dimension", prompt: "When both lengths use the same unit, which description applies to their ratio epsilon?", points: 1, rule: { kind: "choice", options: [{ id: "dimensionless", label: "Dimensionless: the length units cancel" }, { id: "force", label: "A force measured in N" }, { id: "stress", label: "A stress measured in MPa" }], expectedOptionId: "dimensionless" } },
      ],
      workedSolution: ["The source gives epsilon = extension / original length.", "epsilon = 0.25 mm / 250 mm = 0.001.", "The mm units cancel, so strain is dimensionless; this item scores the ratio and its dimension separately."],
      vectors: [
        { name: "correct", answers: [{ criterionId: "ratio", value: 0.001, unit: "" }, { criterionId: "dimension", value: "dimensionless" }], expectedEarnedPoints: 2, expectedPossiblePoints: 2 },
        { name: "incorrect", answers: [{ criterionId: "ratio", value: 0.01, unit: "" }, { criterionId: "dimension", value: "stress" }], expectedEarnedPoints: 0, expectedPossiblePoints: 2 },
        { name: "incomplete", answers: [{ criterionId: "ratio", value: 0.001, unit: "" }], expectedEarnedPoints: 1, expectedPossiblePoints: 2 },
      ],
    },
    {
      id: "demo-axial-stress-followup-v1", conceptKey: "axial-stress", title: "Try a different hypothetical axial-stress item", page: 3, quote: stressQuote,
      criteria: [{ id: "stress", prompt: "Use the source's uniform axial-load model with F = 1500 N and A = 75 mm^2. Calculate sigma in MPa. Enter the numerical value and the unit MPa.", points: 1, rule: { kind: "numeric", expected: 20, absoluteTolerance: 0, unit: "MPa" } }],
      workedSolution: ["Use the same stated model with the different hypothetical values.", "sigma = 1500 N / 75 mm^2 = 20 N/mm^2 = 20 MPa.", "A correct immediate follow-up is practice evidence, not proof of independent delayed mastery."],
      vectors: [
        { name: "correct", answers: [{ criterionId: "stress", value: 20, unit: "MPa" }], expectedEarnedPoints: 1, expectedPossiblePoints: 1 },
        { name: "incorrect", answers: [{ criterionId: "stress", value: 200, unit: "MPa" }], expectedEarnedPoints: 0, expectedPossiblePoints: 1 },
      ],
    },
  ],
};
