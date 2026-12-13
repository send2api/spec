# @send2api/spec

The format of a Send2Api flow: what a webhook does with each request it receives. This package holds the JSON Schema, TypeScript types, and a validator that checks a flow the same way Send2Api does.

A flow is one JSON document. Send2Api's editor shows it under **Code**, and **Download webhooks** in team settings exports every flow of a team.

```json
{
  "spec_version": 1,
  "trigger": { "type": "form", "redirect": { "success": "https://www.example.org/thanks" } },
  "steps": [
    {
      "id": "crm",
      "type": "http",
      "request": {
        "method": "POST",
        "url": "https://api.yourcrm.com/contacts",
        "auth": { "credential": "cred_crm" },
        "body": { "email": "{{ input.body.email }}", "name": "{{ input.body.name }}" }
      }
    }
  ]
}
```

## Install and validate

```sh
npm install @send2api/spec
```

```js
import { validateFlow } from '@send2api/spec'

const errors = validateFlow(flow)
// [{ path: 'steps[0].request.url', message: 'steps.b has not run yet at this point; earlier steps: none, this is the first step' }]
```

`validateFlow` returns an empty list for a valid flow. Each error names where the problem is. It checks the shape against the JSON Schema, then the rules a schema can't express: step ids are unique, `goto:<id>` jumps to a later step, templates only read variables that exist at that point, and `pattern` rules are valid regular expressions.

`inputBodyPaths` lists the `input.body` fields a flow reads, which helps when building a sample request.

`validateSchema` checks the shape only. The schema itself is at `@send2api/spec/schema.json` and at [send2api.com/schema/flow.schema.json](https://send2api.com/schema/flow.schema.json).

## Templates

Every string in `request`, `to`, `subject`, `body` and the other template fields is a [Liquid](https://liquidjs.com/) template. Conditions, such as `when` and `trigger.filter`, are Liquid expressions without `{{ }}`, such as `input.body.email != blank`.

A template can read these variables:

| Variable | What it holds |
| --- | --- |
| `input.method`, `input.headers`, `input.query` | The request the webhook received. Header names are lowercase. |
| `input.body` | The request body. JSON stays as sent. Form and multipart fields are keyed by the name they were sent with, so `person[name]` is `input.body["person[name]"]`, and a name sent twice becomes a list. An uploaded file appears as a file object, and any other body is text. |
| `input.files` | Uploaded files, each with `id`, `filename`, `content_type`, `size` and `url`. |
| `steps.<id>.status` | `succeeded`, `failed` or `skipped`, for a step that ran earlier. |
| `steps.<id>.response` | An earlier HTTP step's response: `status`, `headers` and `body`. |
| `steps.<id>.error.message` | Why an earlier step failed. |
| `event.id`, `event.received_at`, `event.attempt` | The request's event, and which attempt of the run this is. |
| `webhook.id`, `webhook.name` | The webhook the flow belongs to. |
| `step.id`, `step.idempotency_key` | The current step. The key is the same for every retry of the step in one event. |

A step can only read steps before it. `trigger.response` renders after every step, so it can read all of them.

Rendering follows three rules:

- **A string that is exactly one `{{ expression }}` keeps the value's type.** `"{{ input.body.age }}"` renders the number `42`, and `"{{ input.body.tags }}"` renders the list. Any other string renders as text.
- **A missing variable renders as empty.** In a single-expression string it becomes `null`. In a condition it counts as false.
- **`$each` repeats a value per list element.** `{"$each": "{{ input.body.persons }}", "as": "person", "item": {"name": "{{ person.name }}"}}` renders one `item` per person. A missing list renders as `[]`.

On top of standard Liquid filters, flows can use:

| Filter | Result |
| --- | --- |
| `first_word` | The first word: `"Ada Lovelace" \| first_word` is `Ada`. |
| `rest_words` | Everything after the first word: `Lovelace`. |
| `parse_json` | The value of a JSON string. |
| `uuid` | A new random UUID. |
| `pluck: "key"` | Each list element's `key`: `steps.crm.response.body.items \| pluck: "id"`. |

`FILTERS`, `SCOPE_ROOTS` and `LIQUID_OPTIONS` export these definitions, so a runner can set up its Liquid engine the same way.

## Credentials

A flow names credentials by id, such as `"auth": { "credential": "cred_crm" }`, and doesn't contain secrets. A runner looks up the id in its own store and adds the key, token or password to the request.

## Fields only Send2Api uses

Some fields describe the hosted service rather than the flow. Other runners treat them like this:

| Field | Other runners |
| --- | --- |
| `steps[].preset` | Ignore it. It picks the brand icon in Send2Api's editor. |
| `trigger.on_quota_exceeded`, `trigger.hold_expiry_days` | Ignore them. They apply to Send2Api's plan quotas. |
| `trigger.shield` | Refuse every request to the form. S2A Shield tokens can only be checked by Send2Api. |

## Versions

`spec_version` is `1`. Within version 1, new fields are always optional, so every valid flow stays valid. A change that would break an existing flow becomes version 2, and Send2Api keeps running version 1 flows.

The validator rejects fields it doesn't know, which catches typos. A flow exported after a new field was added therefore needs a package release at least as new as the export. New fields come in minor releases of this package.

## License

MIT
