export const formToEmail = {
    spec_version: 1,
    trigger: {
        type: 'form',
        methods: ['POST'],
        allowed_origins: ['https://acme.test'],
        redirect: { success: 'https://acme.test/thanks', error: 'https://acme.test/contact?error=1' },
        honeypot: 'website',
    },
    steps: [
        {
            id: 'notify_owner',
            type: 'email',
            to: ['owner@example.com'],
            reply_to: '{{ input.body.email }}',
            subject: 'New message from {{ input.body.name }}',
            text: '{{ input.body.message }}',
        },
    ],
};
export const webhookToApiChain = {
    spec_version: 1,
    trigger: { type: 'http', methods: ['POST'], response: { mode: 'async' }, on_quota_exceeded: 'hold' },
    steps: [
        {
            id: 'create_contact',
            type: 'http',
            request: {
                method: 'POST',
                url: 'https://api.example-crm.com/v1/contacts',
                auth: { credential: 'cred_crm' },
                body_format: 'json',
                body: {
                    first_name: "{{ input.body.full_name | first_word }}",
                    last_name: "{{ input.body.full_name | rest_words }}",
                    email: '{{ input.body.email | downcase | strip }}',
                    tags: '{{ input.body.interests }}',
                },
            },
            retry: { max_attempts: 5, backoff: 'exponential', on: ['5xx', '429', 'network'] },
        },
        {
            id: 'tag_contact',
            type: 'http',
            when: 'input.body.newsletter == "yes"',
            request: {
                method: 'POST',
                url: 'https://api.example-crm.com/v1/contacts/{{ steps.create_contact.response.body.id }}/tags',
                auth: { credential: 'cred_crm' },
                body: { tag: 'newsletter' },
            },
        },
    ],
};
export const failureToNotify = {
    spec_version: 1,
    trigger: { type: 'http' },
    steps: [
        {
            id: 'forward_order',
            type: 'http',
            request: { url: 'https://erp.acme.test/orders', body: '{{ input.body }}' },
            on_failure: 'goto:alert',
        },
        {
            id: 'confirm',
            type: 'http',
            request: { url: 'https://shop.acme.test/orders/{{ input.body.id }}/synced', method: 'PUT' },
        },
        {
            id: 'alert',
            type: 'email',
            when: 'steps.forward_order.status == "failed"',
            to: ['ops@example.com'],
            subject: 'Order {{ input.body.id }} failed to sync',
            text: 'ERP answered {{ steps.forward_order.response.status }}: {{ steps.forward_order.error.message }}',
        },
    ],
};
export const examples = { formToEmail, webhookToApiChain, failureToNotify };
