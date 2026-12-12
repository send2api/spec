import { Liquid } from 'liquidjs';
/** The variables every template can read. */
export const SCOPE_ROOTS = ['input', 'steps', 'event', 'webhook', 'step'];
const words = (value) => String(value ?? '').trim().split(/\s+/).filter(Boolean);
/** Filters on top of standard Liquid. */
export const FILTERS = {
    first_word: (value) => words(value)[0] ?? '',
    rest_words: (value) => words(value).slice(1).join(' '),
    parse_json: (value) => JSON.parse(String(value)),
    uuid: () => crypto.randomUUID(),
    pluck: (value, key) => (Array.isArray(value) ? value.map((item) => item?.[key]) : []),
};
export const LIQUID_OPTIONS = {
    strictFilters: true,
    ownPropertyOnly: true,
    cache: true,
    parseLimit: 100_000,
    renderLimit: 1_000,
    memoryLimit: 10_000_000,
};
const parser = new Liquid(LIQUID_OPTIONS);
for (const [name, filter] of Object.entries(FILTERS))
    parser.registerFilter(name, filter);
export function templateVariables(source) {
    return parser.globalVariableSegmentsSync(parser.parse(source));
}
export function conditionVariables(expression) {
    return templateVariables(`{% if ${expression} %}{% endif %}`);
}
const TYPED_LEAF = /^\{\{-?([\s\S]*?)-?\}\}$/;
/** The expression of a template that is exactly one `{{ expression }}`, whose value keeps its type. */
export function typePreservingExpression(source) {
    const expression = TYPED_LEAF.exec(source.trim())?.[1];
    return expression !== undefined && !expression.includes('{{') && !expression.includes('}}') ? expression : undefined;
}
