export interface SpecError {
    /** Where the problem is, such as `steps[0].request.url`. Empty for the root. */
    path: string;
    message: string;
}
export declare function validateSchema(spec: unknown): SpecError[];
