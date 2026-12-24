// Định nghĩa dùng chung cho web và api. Mọi loại phiếu đều biểu diễn bằng các kiểu này.
export type Role = 'admin' | 'lead' | 'qc' | 'mer';
export type Tone = 'ok' | 'bad' | 'warn' | 'neutral';
export interface Option { value: string; label: string; tone?: Tone }

export const STATIC_TYPES = ['heading', 'paragraph', 'guide', 'divider'] as const;
export const CONTAINER_TYPES = ['section', 'group', 'tabs', 'tab'] as const;
export const GRID_TYPES = ['table', 'checklist', 'repeat'] as const;
export const INPUT_TYPES = [
  'text', 'textarea', 'number', 'decimal', 'date', 'time', 'datetime', 'select', 'multiselect', 'radio', 'checkbox',
  'yesno', 'passfail', 'photo', 'camera', 'photoGroup', 'signature', 'calc', 'conclusion', 'reference',
] as const;
export const PHOTO_TYPES = ['photo', 'camera', 'photoGroup'] as const;
export const CHOICE_TYPES = ['select', 'multiselect', 'radio', 'checkbox', 'passfail', 'conclusion'] as const;
export type CompType = (typeof STATIC_TYPES)[number] | (typeof CONTAINER_TYPES)[number] | (typeof GRID_TYPES)[number] | (typeof INPUT_TYPES)[number];

export type AggFn = 'SUM' | 'AVG' | 'MIN' | 'MAX' | 'COUNT' | 'COUNTIF' | 'SUMIF' | 'RATE';
export type Operand =
  | { kind: 'field'; ref: string }
  | { kind: 'row'; ref: string }
  | { kind: 'agg'; fn: AggFn; table: string; col: string; where?: string; sumCol?: string }
  | { kind: 'context'; ref: string }
  | { kind: 'const'; value: string | number | boolean }
  | { kind: 'expr'; expr: string };
export type Cmp = 'eq' | 'ne' | 'gt' | 'gte' | 'lt' | 'lte' | 'between' | 'outside' | 'in' | 'contains' | 'empty' | 'notempty';
export interface Cond { left: Operand; cmp: Cmp; right?: Operand; right2?: Operand }
export interface CondGroup { op: 'and' | 'or'; items: (Cond | CondGroup)[] }

export type Action =
  | { type: 'setValue'; target: string; value: Operand }
  | { type: 'require'; target: string; message?: string }
  | { type: 'requirePhoto'; target: string; min: number; message?: string }
  | { type: 'show' | 'hide'; target: string }
  | { type: 'error' | 'warn'; target?: string; message: string }
  | { type: 'blockSubmit'; message: string }
  | { type: 'proposeNcr'; severity: 'critical' | 'major' | 'minor'; title: string }
  | { type: 'notifyLead'; message: string };
export interface Rule { id: string; name: string; enabled: boolean; table?: string | null; when: CondGroup; then: Action[]; else: Action[] }

export interface Validation { expr: string; message: string; level?: 'error' | 'warn' }
export interface FixedRow { id: string; cells: Record<string, any> }
export interface Component {
  id: string; key: string; type: CompType; label: string; help?: string; text?: string;
  width?: number; unit?: string; required?: boolean; default?: any; min?: number | null; max?: number | null; decimals?: number | null;
  minPhotos?: number; maxPhotos?: number; options?: Option[]; catalog?: string; source?: string; readonly?: boolean;
  refType?: 'po' | 'product' | 'factory' | 'user' | 'catalog';
  viewRoles?: Role[]; editRoles?: Role[]; visibleWhen?: CondGroup | null; requiredWhen?: CondGroup | null;
  formula?: string; validations?: Validation[]; children?: Component[];
  columns?: Component[]; fixedRows?: FixedRow[]; rowSource?: 'none' | 'fixed' | 'poLines'; allowAdd?: boolean;
  minRows?: number; maxRows?: number; totals?: Record<string, 'sum' | 'avg' | 'min' | 'max' | 'count' | ''>;
  internal?: boolean; display?: 'auto' | 'table' | 'cards'; collapsed?: boolean;
}
export interface FormSchema { schemaVersion: 1; components: Component[] }

export interface ApprovalLevel { id: string; name: string; approver: { type: 'role' | 'user' | 'creator'; value?: string }; condition?: CondGroup | null }
export interface Workflow {
  levels: ApprovalLevel[];
  requireExceptionIfOpenNcr: boolean;
  ncrMode: 'suggest' | 'onSubmit' | 'onApprove';
  approveCondition?: CondGroup | null;
  onApproved: { type: 'notify'; roles: Role[]; condition?: CondGroup | null }[];
}
export interface Definition { form: FormSchema; rules: Rule[]; workflow: Workflow }

export interface PhotoValue { id: string; caption?: string; takenAt?: string; by?: string }
export interface SignatureValue { id: string; name: string; at: string }
export type RowValue = { _id: string; [col: string]: any };
export type Answers = Record<string, any>;

export interface CatalogItem { value: string; label: string; upTo?: number | null; tone?: Tone; extra?: any }
export interface Context {
  po: Record<string, any>; pos: Record<string, any>[]; lines: Record<string, any>[];
  inspection: Record<string, any>; user: Record<string, any>; catalogs: Record<string, CatalogItem[]>;
}

export interface Issue { level: 'error' | 'warn'; kind: 'required' | 'invalid' | 'rule' | 'block'; field?: string; row?: string; col?: string; message: string }
export interface NcrProposal { ruleId: string; severity: 'critical' | 'major' | 'minor'; title: string; row?: string }
export interface Evaluation {
  values: Answers;
  hidden: Set<string>;             // id trường, hoặc "bang.cot#dong"
  required: Set<string>;
  issues: Issue[]; ncr: NcrProposal[]; alerts: string[];
  result: string | null;
  progress: { done: number; total: number };
}

export interface ReportBlock { id: string; type: 'logo' | 'text' | 'fields' | 'table' | 'photos' | 'conclusion' | 'signatures' | 'ncr' | 'approvals' | 'divider' | 'spacer' | 'pageBreak'; [k: string]: any }
export interface ReportLayout {
  page: { size: 'A4' | 'A3'; orientation: 'portrait' | 'landscape'; margin: number };
  header: ReportBlock[]; body: ReportBlock[]; footer: ReportBlock[];
}
