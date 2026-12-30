import { CaseStories } from './CaseStories.js';

export const REGION_COUNT = CaseStories.length;
export const CASES_PER_REGION = 4;
export const CASE_COUNT = REGION_COUNT * CASES_PER_REGION;
export const GROUP_SIZE = 8;
export const RIDDLES_PER_REGION = CASES_PER_REGION * GROUP_SIZE;
export const STANDARD_COUNT = REGION_COUNT * RIDDLES_PER_REGION;
export const RIDDLE_COUNT = STANDARD_COUNT * 2;
export const COLLECTIONS = ['cases', 'riddles', 'trials'];
