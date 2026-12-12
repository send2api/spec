import { type FlowSpec } from './types.ts';
import { type SpecError } from './validate.ts';
type Segments = (string | number)[];
export declare function validateFlow(spec: unknown): SpecError[];
export declare function inputBodyPaths(flow: FlowSpec): Array<{
    path: Segments;
    repeatedByEach: boolean;
}>;
export {};
