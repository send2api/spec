import { conditionVariables, SCOPE_ROOTS, templateVariables, typePreservingExpression } from './liquid.js';
import { DEFAULT_EACH_VARIABLE, isEach } from './types.js';
import { validateSchema } from './validate.js';
const OPERATOR = String.raw `(==|!=|<>|<=|>=|<|>|\bcontains\b|\band\b|\bor\b)`;
const DANGLING_OPERATOR = new RegExp(`^${OPERATOR}|${OPERATOR}$`);
export function validateFlow(spec) {
    const schemaErrors = validateSchema(spec);
    if (schemaErrors.length)
        return schemaErrors;
    const flow = spec;
    const errors = [];
    const ids = flow.steps.map((step) => step.id);
    const idList = ids.join(', ');
    flow.steps.forEach((step, i) => {
        const first = ids.indexOf(step.id);
        if (first !== i)
            errors.push({ path: `steps[${i}].id`, message: `duplicate step id "${step.id}"; steps[${first}] already uses it` });
        if (step.on_failure?.startsWith('goto:')) {
            const target = step.on_failure.slice('goto:'.length);
            const targetIndex = ids.indexOf(target);
            const path = `steps[${i}].on_failure`;
            if (targetIndex === -1)
                errors.push({ path, message: `unknown step "${target}"; step ids: ${idList}` });
            else if (targetIndex <= i) {
                errors.push({ path, message: `goto can only jump to a later step; "${target}" is steps[${targetIndex}]` });
            }
        }
    });
    if (flow.trigger.type === 'form' && flow.trigger.response?.mode === 'sync') {
        errors.push({ path: 'trigger.response.mode', message: 'a form answers with a redirect; use an http trigger to return data' });
    }
    for (const [field, rule] of Object.entries(flow.trigger.validate ?? {})) {
        if (!rule.pattern)
            continue;
        try {
            new RegExp(rule.pattern);
        }
        catch (error) {
            errors.push({ path: `trigger.validate.${field}.pattern`, message: `not a valid regular expression: ${error instanceof Error ? error.message : String(error)}` });
        }
    }
    for (const ref of templatesOf(flow)) {
        if ('problem' in ref) {
            errors.push({ path: ref.path, message: ref.problem });
            continue;
        }
        if (ref.condition && /\{\{|\}\}/.test(ref.source)) {
            const bare = ref.source.replace(/\{\{\s*|\s*\}\}/g, '').trim();
            errors.push({ path: ref.path, message: `a condition is written without {{ }}, such as ${bare.includes('==') ? bare : `${bare} == "yes"`}` });
            continue;
        }
        // LiquidJS evaluates `a ==` as false instead of failing, which would make a filter drop every request.
        if (ref.condition && DANGLING_OPERATOR.test(ref.source.trim())) {
            errors.push({ path: ref.path, message: `incomplete condition "${ref.source.trim()}": an operator is missing a value on one side` });
            continue;
        }
        let segmentsList;
        try {
            segmentsList = ref.condition ? conditionVariables(ref.source) : templateVariables(ref.source);
        }
        catch (error) {
            errors.push({ path: ref.path, message: error instanceof Error ? error.message : String(error) });
            continue;
        }
        const loopVariables = Object.keys(ref.loopBindings ?? {});
        for (const [root, stepId] of segmentsList) {
            if (loopVariables.includes(root))
                continue;
            if (!SCOPE_ROOTS.includes(root)) {
                errors.push({ path: ref.path, message: `unknown variable "${root}"; available: ${[...SCOPE_ROOTS, ...loopVariables].join(', ')}` });
            }
            else if (root === 'steps' && typeof stepId === 'string') {
                const index = ids.indexOf(stepId);
                if (index === -1) {
                    errors.push({ path: ref.path, message: `steps.${stepId} is not a step; step ids: ${idList}` });
                }
                else if (!ref.earlierSteps.includes(stepId)) {
                    const allowed = ref.earlierSteps.length ? ref.earlierSteps.join(', ') : 'none, this is the first step';
                    errors.push({ path: ref.path, message: `steps.${stepId} has not run yet at this point; earlier steps: ${allowed}` });
                }
            }
        }
    }
    return errors;
}
function* templatesOf(flow) {
    const ids = flow.steps.map((step) => step.id);
    const { trigger } = flow;
    if (trigger.type === 'form')
        yield* leaves(trigger.redirect, 'trigger.redirect', ids);
    if (trigger.filter)
        yield { path: 'trigger.filter', source: trigger.filter, condition: true, earlierSteps: [] };
    for (const [field, rule] of Object.entries(trigger.validate ?? {})) {
        if (rule.when)
            yield { path: `trigger.validate.${field}.when`, source: rule.when, condition: true, earlierSteps: [] };
    }
    const { response } = trigger;
    yield* leaves(response?.headers, 'trigger.response.headers', ids);
    yield* leaves(response?.body, 'trigger.response.body', ids);
    for (const [i, step] of flow.steps.entries()) {
        const path = `steps[${i}]`;
        const earlierSteps = ids.slice(0, i);
        if (step.when)
            yield { path: `${path}.when`, source: step.when, condition: true, earlierSteps };
        if (step.type === 'http') {
            const { url, query, headers, body, body_template } = step.request;
            yield* leaves({ url, query, headers, body, body_template }, `${path}.request`, earlierSteps);
        }
        else {
            const { to, cc, bcc, reply_to, subject, text, html } = step;
            yield* leaves({ to, cc, bcc, reply_to, subject, text, html }, path, earlierSteps);
        }
    }
}
function* leaves(value, path, earlierSteps, loopBindings = {}) {
    if (typeof value === 'string')
        yield { path, source: value, condition: false, earlierSteps, loopBindings };
    else if (Array.isArray(value))
        for (const [i, item] of value.entries())
            yield* leaves(item, `${path}[${i}]`, earlierSteps, loopBindings);
    else if (isEach(value)) {
        const each = value;
        const as = each.as ?? DEFAULT_EACH_VARIABLE;
        let binding = null;
        if (typePreservingExpression(each.$each) === undefined) {
            yield { path: `${path}.$each`, problem: 'must be one {{ expression }} that evaluates to a list, such as {{ input.body.persons }}' };
        }
        else {
            yield { path: `${path}.$each`, source: each.$each, condition: false, earlierSteps, loopBindings, isEachList: true };
            binding = listElement(each.$each, loopBindings);
        }
        if (SCOPE_ROOTS.includes(as)) {
            yield { path: `${path}.as`, problem: `"${as}" would hide the ${as} variable; pick another name` };
        }
        yield* leaves(each.item, `${path}.item`, earlierSteps, { ...loopBindings, [as]: binding });
    }
    else if (value !== null && typeof value === 'object') {
        for (const [key, item] of Object.entries(value))
            yield* leaves(item, `${path}.${key}`, earlierSteps, loopBindings);
    }
}
function listElement(source, loopBindings) {
    try {
        const [segments] = templateVariables(source);
        const resolved = segments && resolveLoopVariable(segments, loopBindings);
        return resolved ? [...resolved, 0] : null;
    }
    catch {
        return null;
    }
}
function resolveLoopVariable(segments, loopBindings) {
    const [root, ...rest] = segments;
    if (typeof root === 'string' && Object.hasOwn(loopBindings, root)) {
        const binding = loopBindings[root];
        return binding ? [...binding, ...rest] : null;
    }
    return segments;
}
export function inputBodyPaths(flow) {
    const result = [];
    for (const ref of templatesOf(flow)) {
        if ('problem' in ref)
            continue;
        let variables;
        try {
            variables = ref.condition ? conditionVariables(ref.source) : templateVariables(ref.source);
        }
        catch {
            continue;
        }
        for (const segments of variables) {
            const resolved = resolveLoopVariable(segments, ref.loopBindings ?? {});
            if (resolved?.[0] === 'input' && resolved[1] === 'body' && resolved.length > 2) {
                result.push({ path: resolved.slice(2), repeatedByEach: ref.isEachList === true && variables.length === 1 });
            }
        }
    }
    return result;
}
