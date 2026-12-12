export type LiquidTemplate = string;
export type LiquidCondition = string;
export type JsonTemplate = LiquidTemplate | number | boolean | null | JsonTemplate[] | EachTemplate | {
    [key: string]: JsonTemplate;
};
export declare const DEFAULT_EACH_VARIABLE = "item";
export declare const DEFAULT_ARRAY_FORMAT = "indices";
export interface EachTemplate {
    $each: LiquidTemplate;
    as?: string;
    item: JsonTemplate;
}
export declare function isEach(template: JsonTemplate | undefined): template is EachTemplate;
export interface FlowSpec {
    spec_version: 1;
    trigger: Trigger;
    steps: Step[];
}
interface TriggerBase {
    methods?: Array<'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE'>;
    response?: TriggerResponse;
    on_quota_exceeded?: 'hold' | 'reject' | 'overage';
    hold_expiry_days?: number;
    /** Requests where this condition is false run nothing and don't count. */
    filter?: LiquidCondition;
    /** Rules for request body fields, by dot path. */
    validate?: Record<string, FieldRule>;
}
export interface FieldRule {
    required?: boolean;
    type?: 'string' | 'number' | 'boolean' | 'file';
    /** `type: file` only: allowed content types or extensions, as in an HTML accept attribute, such as image/*, application/pdf, .docx. */
    accept?: string[];
    format?: 'email' | 'url' | 'phone';
    min_length?: number;
    max_length?: number;
    pattern?: string;
    in?: Array<string | number | boolean>;
    message?: string;
    /** The rule applies only when this condition is true. */
    when?: LiquidCondition;
}
export interface HttpTrigger extends TriggerBase {
    type: 'http';
    allowed_origins?: string[];
    /** Requests without a valid signature are answered 401 and run nothing. */
    verify?: SignatureCheck;
}
export type SignatureScheme = 'woocommerce' | 'shopify' | 'github' | 'stripe' | 'webflow' | 'wordpress' | 'hmac';
export interface SignatureCheck {
    scheme: SignatureScheme;
    /** A signing secret credential. */
    credential: string;
    /** The `hmac` scheme only: where the signature is and how it is written. */
    header?: string;
    algorithm?: 'sha1' | 'sha256' | 'sha512';
    encoding?: 'hex' | 'base64';
    prefix?: string;
}
export interface FormTrigger extends TriggerBase {
    type: 'form';
    allowed_origins?: string[];
    redirect?: {
        success?: LiquidTemplate;
        error?: LiquidTemplate;
    };
    honeypot?: string;
    /** Requests without a valid S2A Shield token are refused and run nothing. */
    shield?: true;
    /** Requests without a valid Cloudflare Turnstile token are refused and run nothing. */
    turnstile?: TurnstileCheck;
}
export interface TurnstileCheck {
    /** A signing secret credential holding the site's Turnstile secret key. */
    credential: string;
}
export type Trigger = HttpTrigger | FormTrigger;
export interface TriggerResponse {
    mode: 'async' | 'sync';
    status?: number;
    headers?: Record<string, LiquidTemplate>;
    body?: JsonTemplate;
    timeout_ms?: number;
    /** sync GET requests only: answer the same query from a copy for this many seconds. */
    cache_seconds?: number;
}
export type RetryOn = '5xx' | '4xx' | '429' | 'network';
export interface RetryPolicy {
    max_attempts?: number;
    backoff?: 'exponential' | 'fixed';
    delay_ms?: number;
    on?: RetryOn[];
}
export type OnFailure = 'stop' | 'continue' | `goto:${string}`;
interface StepBase {
    id: string;
    name?: string;
    when?: LiquidCondition;
    retry?: RetryPolicy;
    on_failure?: OnFailure;
}
export interface HttpStep extends StepBase {
    type: 'http';
    preset?: string | null;
    request: HttpRequestSpec;
    success?: {
        status?: string[];
    };
    timeout_ms?: number;
}
export interface HttpRequestSpec {
    method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'HEAD';
    url: LiquidTemplate;
    query?: Record<string, LiquidTemplate>;
    headers?: Record<string, LiquidTemplate>;
    auth?: {
        credential: string;
    };
    body_format?: 'json' | 'form' | 'multipart' | 'raw';
    array_format?: 'indices' | 'brackets' | 'repeat';
    body?: JsonTemplate;
    body_template?: LiquidTemplate;
}
export interface EmailStep extends StepBase {
    type: 'email';
    to: LiquidTemplate[];
    cc?: LiquidTemplate[];
    bcc?: LiquidTemplate[];
    reply_to?: LiquidTemplate;
    subject: LiquidTemplate;
    text?: LiquidTemplate;
    html?: LiquidTemplate;
}
export type Step = HttpStep | EmailStep;
export {};
