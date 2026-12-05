/**
 * The typed DMN model. This is the shape that `parseDmn` returns, that the workbench edits,
 * and that `serializeDmn` writes back as DMN 1.6 XML.
 *
 * Rules of the model:
 * - It is plain data (JSON-like objects and arrays), so it can be cloned, diffed and sent over the wire.
 * - Things the engine does not understand are kept as raw XML (`XmlElement`) and written back unchanged.
 */
import type { XmlElement } from './xml';

export type DmnVersion = '1.1' | '1.2' | '1.3' | '1.4' | '1.5' | '1.6';

/** Fields that every named DMN element has. */
export interface DmnElementBase {
  id: string;
  name: string;
  label?: string;
  description?: string;
  /** Raw `<extensionElements>` block, kept and written back unchanged. */
  extensionElements?: XmlElement;
  /** Attributes the engine does not know (for example vendor attributes with a prefix). */
  otherAttributes?: Record<string, string>;
  /** Child elements the engine does not know, kept and written back unchanged. */
  extra?: XmlElement[];
}

export interface DmnModel {
  id: string;
  name: string;
  namespace: string;
  /** The DMN version of the file that was read. New models use '1.6'. */
  sourceVersion: DmnVersion;
  description?: string;
  exporter?: string;
  exporterVersion?: string;
  expressionLanguage?: string;
  typeLanguage?: string;
  /** Extra `xmlns:prefix` declarations from the root element (vendor namespaces). */
  namespaces: Record<string, string>;
  imports: DmnImport[];
  itemDefinitions: ItemDefinition[];
  /** Decisions, input data, BKMs, decision services and knowledge sources, in file order. */
  drgElements: DrgElement[];
  artifacts: Artifact[];
  diagrams: Diagram[];
  /** Children of `<DMNDI>` that are not diagrams (shared styles), written back unchanged. */
  diagramExtra?: XmlElement[];
  extensionElements?: XmlElement;
  otherAttributes?: Record<string, string>;
  /** Unknown child elements of `<definitions>`, written back unchanged. */
  extra?: XmlElement[];
}

export interface DmnImport extends DmnElementBase {
  namespace: string;
  importType: string;
  locationURI?: string;
}

/** A data type. Either a simple type (typeRef), a structure (components) or a function type. */
export interface ItemDefinition extends DmnElementBase {
  typeRef?: string;
  isCollection: boolean;
  /** Unary tests text, for example `"Low", "Medium", "High"` or `>= 18`. */
  allowedValues?: UnaryTestsText;
  /** DMN 1.5+: constraint that applies to the type itself. */
  typeConstraint?: UnaryTestsText;
  components: ItemDefinition[];
  /** Raw `<functionItem>` if present. */
  functionItem?: XmlElement;
}

export interface UnaryTestsText {
  id?: string;
  text: string;
}

export interface InformationItem {
  id?: string;
  name: string;
  typeRef?: string;
  description?: string;
}

export type DrgElement = InputData | Decision | BusinessKnowledgeModel | DecisionService | KnowledgeSource;

export interface InputData extends DmnElementBase {
  kind: 'inputData';
  variable: InformationItem;
}

export interface Decision extends DmnElementBase {
  kind: 'decision';
  question?: string;
  allowedAnswers?: string;
  variable: InformationItem;
  informationRequirements: InformationRequirement[];
  knowledgeRequirements: KnowledgeRequirement[];
  authorityRequirements: AuthorityRequirement[];
  /** The decision logic. Missing in a model that is only a diagram so far. */
  expression?: Expression;
}

export interface BusinessKnowledgeModel extends DmnElementBase {
  kind: 'bkm';
  variable: InformationItem;
  /** The function: parameters and body. */
  encapsulatedLogic?: FunctionDefinition;
  knowledgeRequirements: KnowledgeRequirement[];
  authorityRequirements: AuthorityRequirement[];
}

export interface DecisionService extends DmnElementBase {
  kind: 'decisionService';
  variable: InformationItem;
  /** ids of DRG elements (without '#'). */
  outputDecisions: string[];
  encapsulatedDecisions: string[];
  inputDecisions: string[];
  inputData: string[];
}

export interface KnowledgeSource extends DmnElementBase {
  kind: 'knowledgeSource';
  type?: string;
  locationURI?: string;
  authorityRequirements: AuthorityRequirement[];
}

/** A solid arrow: a decision reads an input or another decision. Exactly one target is set. */
export interface InformationRequirement {
  id?: string;
  /** id of an input data element (without '#'). */
  requiredInput?: string;
  /** id of a decision (without '#'). */
  requiredDecision?: string;
}

/** A dashed arrow: a decision or BKM calls a BKM or decision service. */
export interface KnowledgeRequirement {
  id?: string;
  requiredKnowledge: string;
}

export interface AuthorityRequirement {
  id?: string;
  requiredAuthority?: string;
  requiredDecision?: string;
  requiredInput?: string;
}

// ---------------------------------------------------------------- expressions

export type Expression =
  | LiteralExpression
  | DecisionTable
  | FunctionDefinition
  | ContextExpression
  | InvocationExpression
  | ListExpression
  | RelationExpression
  | ConditionalExpression
  | FilterExpression
  | IteratorExpression
  | UnsupportedExpression;

export interface ExpressionBase {
  id?: string;
  typeRef?: string;
  label?: string;
  description?: string;
  /** Raw `<extensionElements>` block of the expression, kept and written back unchanged. */
  extensionElements?: XmlElement;
  /** Vendor attributes of the expression (attributes with a namespace prefix), kept and written back. */
  otherAttributes?: Record<string, string>;
}

/** FEEL text. */
export interface LiteralExpression extends ExpressionBase {
  kind: 'literal';
  text: string;
  expressionLanguage?: string;
}

export type HitPolicy = 'UNIQUE' | 'FIRST' | 'PRIORITY' | 'ANY' | 'COLLECT' | 'RULE ORDER' | 'OUTPUT ORDER';
export type Aggregation = 'SUM' | 'COUNT' | 'MIN' | 'MAX';

export interface DecisionTable extends ExpressionBase {
  kind: 'decisionTable';
  hitPolicy: HitPolicy;
  /** Only with hit policy COLLECT. */
  aggregation?: Aggregation;
  preferredOrientation?: string;
  outputLabel?: string;
  inputs: TableInput[];
  outputs: TableOutput[];
  annotations: TableAnnotation[];
  rules: TableRule[];
}

export interface TableInput {
  id?: string;
  label?: string;
  /** The input expression, for example `Applicant.age`. */
  expression: LiteralExpression;
  /** Allowed input values as unary tests. */
  inputValues?: UnaryTestsText;
}

export interface TableOutput {
  id?: string;
  /** Needed when the table has more than one output. */
  name?: string;
  label?: string;
  typeRef?: string;
  /** Allowed output values. Their order is the priority for PRIORITY and OUTPUT ORDER. */
  outputValues?: UnaryTestsText;
  defaultOutputEntry?: LiteralExpression;
}

export interface TableAnnotation {
  name: string;
}

export interface TableRule {
  id?: string;
  description?: string;
  /** One unary tests cell for each table input. `-` or empty means "any value". */
  inputEntries: RuleCell[];
  /** One FEEL expression cell for each table output. */
  outputEntries: RuleCell[];
  /** One text for each table annotation column. */
  annotationEntries: string[];
}

export interface RuleCell {
  id?: string;
  text: string;
  description?: string;
}

export interface FunctionDefinition extends ExpressionBase {
  kind: 'function';
  /** 'FEEL' (default), 'Java' or 'PMML'. Only FEEL is evaluated. */
  functionKind?: string;
  parameters: InformationItem[];
  body?: Expression;
}

export interface ContextExpression extends ExpressionBase {
  kind: 'context';
  /** An entry without a variable is the result entry (must be last). */
  entries: { id?: string; variable?: InformationItem; expression?: Expression }[];
}

export interface InvocationExpression extends ExpressionBase {
  kind: 'invocation';
  /** The function to call, normally a literal expression with the BKM name. */
  callee?: Expression;
  bindings: { parameter: InformationItem; expression?: Expression }[];
}

export interface ListExpression extends ExpressionBase {
  kind: 'list';
  items: Expression[];
}

export interface RelationExpression extends ExpressionBase {
  kind: 'relation';
  columns: InformationItem[];
  rows: { id?: string; cells: Expression[] }[];
}

/** One box of a boxed conditional, filter or loop. It holds any expression, as a context entry does. */
export interface BoxedPart {
  id?: string;
  /** Only the box `in` of a filter or a loop can have a type in the file. */
  typeRef?: string;
  expression?: Expression;
}

/** Boxed `if`: the box `if` gives true or false, and then the box `then` or the box `else` gives the result. */
export interface ConditionalExpression extends ExpressionBase {
  kind: 'conditional';
  if: BoxedPart;
  then: BoxedPart;
  else: BoxedPart;
}

/** Boxed filter: the items of the list `in` for which `match` is true. In `match`, `item` is the item, and the fields of a context item are names too. */
export interface FilterExpression extends ExpressionBase {
  kind: 'filter';
  in: BoxedPart;
  match: BoxedPart;
}

/**
 * Boxed loop. `for` gives a list with the value of the body for each item of `in`. `some` and `every` give
 * true or false. In the file the body is the element `return` (for) or `satisfies` (some, every).
 */
export interface IteratorExpression extends ExpressionBase {
  kind: 'for' | 'some' | 'every';
  /** The name of one item in the body. Empty means `item`. */
  variable: string;
  in: BoxedPart;
  body: BoxedPart;
}

export type BoxedPartName = 'if' | 'then' | 'else' | 'in' | 'match' | 'body';

/** The boxes of a boxed conditional, filter or loop, in the order of the file. Empty for each other expression. */
export function boxedParts(x: Expression): { name: BoxedPartName; part: BoxedPart }[] {
  switch (x.kind) {
    case 'conditional':
      return [
        { name: 'if', part: x.if },
        { name: 'then', part: x.then },
        { name: 'else', part: x.else },
      ];
    case 'filter':
      return [
        { name: 'in', part: x.in },
        { name: 'match', part: x.match },
      ];
    case 'for':
    case 'some':
    case 'every':
      return [
        { name: 'in', part: x.in },
        { name: 'body', part: x.body },
      ];
    default:
      return [];
  }
}

/** A boxed expression that the engine keeps as it is in the file: a kind that is not known, or a conditional, filter or loop with a shape that the editors do not know. */
export interface UnsupportedExpression extends ExpressionBase {
  kind: 'unsupported';
  /** The XML element name, for example 'conditional'. */
  elementName: string;
  xml: XmlElement;
}

// ---------------------------------------------------------------- artifacts

export type Artifact = TextAnnotation | Association | Group;

export interface TextAnnotation extends DmnElementBase {
  kind: 'textAnnotation';
  text: string;
  textFormat?: string;
}

export interface Association extends DmnElementBase {
  kind: 'association';
  sourceRef: string;
  targetRef: string;
  associationDirection?: string;
}

export interface Group extends DmnElementBase {
  kind: 'group';
}

// ---------------------------------------------------------------- diagram (DMNDI)

export interface Diagram {
  id?: string;
  name?: string;
  size?: { width: number; height: number };
  shapes: DiagramShape[];
  edges: DiagramEdge[];
  /** Other children (for example styles), written back unchanged. */
  extra?: XmlElement[];
  otherAttributes?: Record<string, string>;
}

export interface Bounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface DiagramShape {
  id?: string;
  /** id of the DRG element or artifact that this shape draws. */
  dmnElementRef: string;
  bounds: Bounds;
  isCollapsed?: boolean;
  /** Other children (label, style, decision service divider line), written back unchanged. */
  extra?: XmlElement[];
  otherAttributes?: Record<string, string>;
}

export interface DiagramEdge {
  id?: string;
  /** id of the requirement or association that this edge draws. */
  dmnElementRef: string;
  sourceElement?: string;
  targetElement?: string;
  waypoints: Point[];
  extra?: XmlElement[];
  otherAttributes?: Record<string, string>;
}

// ---------------------------------------------------------------- issues

export type Severity = 'error' | 'warning';

/** A problem found while reading, checking or evaluating a model. Written for people. */
export interface Issue {
  severity: Severity;
  /** Stable machine code, for example 'FEEL_SYNTAX', 'UNKNOWN_NAME', 'HIT_POLICY_UNIQUE'. */
  code: string;
  /** Plain-English text that says what is wrong and where. */
  message: string;
  /** id of the DRG element (decision, BKM, input data) or item definition that has the problem. */
  elementId?: string;
  elementName?: string;
  /** Only for an element of an imported model: the import name (for a nested import `outer.inner`) and the namespace of that model. */
  importName?: string;
  modelNamespace?: string;
  /** Where inside a decision table. Indexes start at 0. */
  cell?: { rule?: number; column?: number; part: 'input' | 'output' | 'inputExpression' | 'defaultOutput' };
  /** For a problem with an input value: the field, for example `Applicant.age` or `Orders[2].amount`. */
  path?: string;
  /** Character range in the FEEL source text (start inclusive, end exclusive). */
  span?: { start: number; end: number };
  /** The FEEL source text the span refers to. */
  source?: string;
}
