import { Validator } from '@cfworker/json-schema';
import schema from '../schema/flow.schema.json' with { type: 'json' };
const shortCircuit = false;
const validator = new Validator(schema, '2020-12', shortCircuit);
// Keywords that only say "something inside me failed"; the leaf errors under them carry the detail.
const WRAPPERS = new Set(['properties', 'items', '$ref', 'allOf', 'if', 'then', 'else']);
export function validateSchema(spec) {
    const { errors } = validator.validate(spec);
    const result = [];
    for (let i = 0; i < errors.length; i++) {
        const error = errors[i];
        if (WRAPPERS.has(error.keyword))
            continue;
        const path = pointerToPath(error.instanceLocation);
        if (error.keyword === 'anyOf') {
            const options = [];
            while (errors[i + 1]?.keyword === 'required' && errors[i + 1].instanceLocation === error.instanceLocation) {
                options.push(requiredProperty(errors[++i]));
            }
            result.push({ path, message: options.length ? `needs at least one of: ${options.join(', ')}` : error.error });
            continue;
        }
        // With a schema instead of `false`, the property is allowed; the errors after this one say what is wrong inside it.
        if (error.keyword === 'additionalProperties' && schemaAt(error.keywordLocation) !== false)
            continue;
        if (error.keyword === 'additionalProperties') {
            // The `false` error that follows names the same property; skip it.
            if (errors[i + 1]?.keyword === 'false')
                i++;
            const allowed = Object.keys(schemaAt(parentPointer(error.keywordLocation))?.properties ?? {});
            const name = /Property "(.+)" does not match/.exec(error.error)?.[1] ?? '?';
            result.push({ path: join(path, name), message: `unknown property "${name}"; allowed: ${allowed.join(', ')}` });
            continue;
        }
        result.push({ path, message: describe(error) });
    }
    return result;
}
function describe(error) {
    switch (error.keyword) {
        case 'false':
            return 'is not allowed here';
        case 'required':
            return `missing required property "${requiredProperty(error)}"`;
        case 'pattern': {
            const node = schemaAt(parentPointer(error.keywordLocation));
            return node?.description ? `invalid value: ${node.description}` : `must match pattern ${node?.pattern}`;
        }
        case 'const':
            return `must be ${JSON.stringify(schemaAt(error.keywordLocation))}`;
        default:
            return error.error.replace(/^Instance /, 'value ');
    }
}
function requiredProperty(error) {
    return /required property "(.+)"/.exec(error.error)?.[1] ?? '?';
}
function pointerToPath(instanceLocation) {
    return instanceLocation
        .replace(/^#\/?/, '')
        .split('/')
        .filter(Boolean)
        .reduce((path, segment) => (/^\d+$/.test(segment) ? `${path}[${segment}]` : join(path, segment)), '');
}
function join(path, key) {
    return path ? `${path}.${key}` : key;
}
function parentPointer(pointer) {
    return pointer.slice(0, pointer.lastIndexOf('/'));
}
// keywordLocation is the path the validator took through the schema, following each $ref,
// such as `#/properties/steps/items/$ref/allOf/0/then/$ref/properties/request/$ref/additionalProperties`.
function schemaAt(pointer) {
    return segments(pointer).reduce((node, segment) => (segment === '$ref' ? resolve(node?.$ref) : node?.[segment]), schema);
}
function resolve(ref) {
    return typeof ref === 'string' ? segments(ref).reduce((node, segment) => node?.[segment], schema) : undefined;
}
function segments(pointer) {
    return pointer
        .replace(/^#\/?/, '')
        .split('/')
        .filter(Boolean)
        .map((segment) => segment.replace(/~1/g, '/').replace(/~0/g, '~'));
}
