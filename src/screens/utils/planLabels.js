// The three course plans, named by their classes per week. 16 classes in every plan.
export const PLAN_LABELS = { 1: "Normal: 16 x 1", 2: "Medium: 8 x 2", 4: "Fast: 4 x 4" };

export const planLabel = (classesPerWeek) => PLAN_LABELS[Number(classesPerWeek)] || PLAN_LABELS[1];
