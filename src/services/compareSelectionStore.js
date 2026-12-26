import {useSyncExternalStore} from "react";

const MAX_TUTORS = 3;
const MIN_TUTORS = 2;
let courseId = null;
let level = "Beginner";
const selected = new Map();
const listeners = new Set();
let snapshot = {courseId, level, tutorIds: [], tutors: []};
const emit = () => {
  snapshot = {courseId, level, tutorIds: [...selected.keys()], tutors: [...selected.values()]};
  listeners.forEach((listener) => listener());
};

export const CompareToggleResult = Object.freeze({
  SELECTED: "selected",
  UNSELECTED: "unselected",
  LIMIT_REACHED: "limitReached",
});

export const compareSelectionStore = {
  maxTutors: MAX_TUTORS,
  minTutors: MIN_TUTORS,
  subscribe(listener) { listeners.add(listener); return () => listeners.delete(listener); },
  getSnapshot() { return snapshot; },
  startSession(id) {
    const next = Number(id);
    if (!Number.isInteger(next) || next <= 0) throw new Error("A valid courseId is required.");
    if (courseId === next) return;
    courseId = next;
    if (selected.size) { selected.clear(); emit(); }
  },
  // Tutors of different levels have different fees, so a new level starts over.
  setLevel(next) {
    if (level === next) return;
    level = next;
    selected.clear();
    emit();
  },
  contains(id) { return selected.has(Number(id)); },
  positionOf(id) { const index = [...selected.keys()].indexOf(Number(id)); return index < 0 ? null : index + 1; },
  replaceSelection(tutors, id) {
    const nextCourseId = Number(id);
    if (!Number.isInteger(nextCourseId) || nextCourseId <= 0) throw new Error("A valid courseId is required.");
    courseId = nextCourseId;
    selected.clear();
    (Array.isArray(tutors) ? tutors : []).forEach((tutor) => {
      if (selected.size >= MAX_TUTORS) return;
      const key = Number(tutor?.tutor_id ?? tutor?.tutorId ?? tutor?.id);
      if (Number.isInteger(key) && key > 0 && !selected.has(key)) selected.set(key, {...tutor, tutorId: key});
    });
    emit();
    return selected.size;
  },
  toggle(id, tutor) {
    const key = Number(id);
    if (!Number.isInteger(key) || key <= 0) throw new Error("A valid tutorId is required.");
    if (selected.has(key)) { selected.delete(key); emit(); return CompareToggleResult.UNSELECTED; }
    if (selected.size >= MAX_TUTORS) return CompareToggleResult.LIMIT_REACHED;
    selected.set(key, { ...tutor, tutorId: key }); emit(); return CompareToggleResult.SELECTED;
  },
  remove(id) { const didRemove = selected.delete(Number(id)); if (didRemove) emit(); return didRemove; },
  clear() { if (selected.size) { selected.clear(); emit(); } },
};

export function useCompareSelection() {
  return useSyncExternalStore(compareSelectionStore.subscribe, compareSelectionStore.getSnapshot, compareSelectionStore.getSnapshot);
}

export { MAX_TUTORS, MIN_TUTORS };
