/** The variables every template can read. */
export declare const SCOPE_ROOTS: readonly ['input', 'steps', 'event', 'webhook', 'step'];
/** Filters on top of standard Liquid. */
export declare const FILTERS: Record<string, (value: unknown, ...args: any[]) => unknown>;
export declare const LIQUID_OPTIONS: {
    strictFilters: boolean;
    ownPropertyOnly: boolean;
    cache: boolean;
    parseLimit: number;
    renderLimit: number;
    memoryLimit: number;
};
export declare function templateVariables(source: string): (string | number)[][];
export declare function conditionVariables(expression: string): (string | number)[][];
/** The expression of a template that is exactly one `{{ expression }}`, whose value keeps its type. */
export declare function typePreservingExpression(source: string): string | undefined;
