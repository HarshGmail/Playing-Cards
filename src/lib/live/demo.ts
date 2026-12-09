import type { LiveCoachCardView, LiveCoachStep, LiveCoachTrigger } from './engine';

export interface LiveDemoState {
  round: boolean;
  skipped: boolean;
  steps: LiveCoachStep[];
  dismissedCoachIds: string[];
}

export const NO_DEMO_STATE: LiveDemoState = {
  round: false,
  skipped: false,
  steps: [],
  dismissedCoachIds: [],
};

export function demoStateOf(doc: { demo?: LiveDemoState } | null): LiveDemoState {
  return doc?.demo ?? NO_DEMO_STATE;
}

export function resetDemoState(state: LiveDemoState): LiveDemoState {
  return { ...NO_DEMO_STATE, skipped: state.skipped };
}

export function startedDemoState(state: LiveDemoState, steps: LiveCoachStep[]): LiveDemoState {
  return { round: true, skipped: state.skipped, steps, dismissedCoachIds: [] };
}

export function dismissedDemoState(state: LiveDemoState, stepId: string): LiveDemoState {
  return { ...state, dismissedCoachIds: [...state.dismissedCoachIds, stepId] };
}

export function activeCoachStep(
  state: LiveDemoState,
  triggers: readonly LiveCoachTrigger[],
  viewerId: string | null
): LiveCoachStep | null {
  return (
    state.steps.find(
      (step) =>
        !state.dismissedCoachIds.includes(step.id) &&
        triggers.includes(step.trigger) &&
        (step.forPlayer === undefined || step.forPlayer === viewerId)
    ) ?? null
  );
}

export function coachCardFor(
  state: LiveDemoState,
  triggers: readonly LiveCoachTrigger[],
  viewerId: string | null
): LiveCoachCardView | null {
  if (!state.round) return null;
  const step = activeCoachStep(state, triggers, viewerId);
  if (!step) return null;
  return {
    id: step.id,
    title: step.title,
    body: step.body,
    stepNumber: state.steps.indexOf(step) + 1,
    totalSteps: state.steps.length,
  };
}

export function roundNeedsRecording(
  isRoundOver: boolean,
  roundRecorded: boolean,
  demo: LiveDemoState
): boolean {
  return isRoundOver && !roundRecorded && !demo.round;
}

export function isDemoOffered({
  hasScenario,
  hasTable,
  dealCount,
  demo,
}: {
  hasScenario: boolean;
  hasTable: boolean;
  dealCount: number;
  demo: LiveDemoState;
}): boolean {
  return hasScenario && !hasTable && dealCount === 0 && !demo.skipped;
}
