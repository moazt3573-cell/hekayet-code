import { IcpcBankProblem, IcpcMockContestSet } from '../../types/icpcAcademy';
import { CORE_PROBLEMS } from './problemsCore';
import { FOUNDATIONS_PROBLEMS } from './problemsFoundations';
import {
  ICPC_MOCK_CONTEST_SETS,
  MOCK_CONTEST_EXTRA_PROBLEMS,
} from './problemsMock';

export const ICPC_PROBLEMS_BANK: IcpcBankProblem[] = [
  ...FOUNDATIONS_PROBLEMS,
  ...CORE_PROBLEMS,
  ...MOCK_CONTEST_EXTRA_PROBLEMS,
];

export { ICPC_MOCK_CONTEST_SETS };

const PROBLEM_MAP = new Map<string, IcpcBankProblem>(
  ICPC_PROBLEMS_BANK.map((p) => [p.id, p]),
);

export function getBankProblemById(id: string): IcpcBankProblem | undefined {
  return PROBLEM_MAP.get(id);
}

export function getMockContestSetById(id: string): IcpcMockContestSet | undefined {
  return ICPC_MOCK_CONTEST_SETS.find((s) => s.id === id);
}

export function getTrackProblems(trackId: string): IcpcBankProblem[] {
  return ICPC_PROBLEMS_BANK.filter((p) => p.trackId === trackId);
}
