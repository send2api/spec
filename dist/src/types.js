export const DEFAULT_EACH_VARIABLE = 'item';
export const DEFAULT_ARRAY_FORMAT = 'indices';
export function isEach(template) {
    return template !== null && typeof template === 'object' && !Array.isArray(template) && Object.hasOwn(template, '$each');
}
