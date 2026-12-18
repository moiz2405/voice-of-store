export type Week = {
  week_index: number;
  week_start: string;
  week_end: string;
  labelled_period: string;
};

export type TaxonomyEntry = {
  issue_type: string;
  owner_function: string;
  policy_severity_floor: string;
};

export type Meta = {
  generated_at: string;
  counts: { feedback: number; feedback_total: number; stores: number; weeks: number; flags: number };
  weeks: Week[];
  regions: string[];
  taxonomy: Record<string, TaxonomyEntry>;
  escalation_rule: string;
  limitations: string[];
  precision_statement: {
    actionable_claims: number;
    actionable_precision: number | null;
    actionable_high_critical_claims: number;
    actionable_high_critical_precision: number | null;
  } | null;
  n_flags: number;
};

export type Severity = "low" | "medium" | "high" | "critical";

export type Store = {
  store_id: string;
  store_name: string;
  format: string;
  count: number;
};

export type Quote = {
  feedback_id: string;
  channel: string;
  store_id: string;
  store_name: string;
  issue_type_id?: string;
  severity?: Severity;
  actionable?: number;
  text: string;
};

export type Issue = {
  issue_type_id: string;
  issue_type: string;
  owner_function: string;
  severity: Severity;
  policy_floor: string;
  count: number;
  actionable_count: number;
  actionable_rate: number;
  distinct_texts: number;
  share: number;
  count_prev_week: number;
  trend_ratio: number;
  trend: "up" | "down" | "flat";
  score: number;
  severity_mix: Record<Severity, number>;
  history: number[];
  affected_stores: Store[];
  quotes: Quote[];
};

export type Emerging = {
  store_id: string;
  store_name: string;
  store_format?: string;
  issue_type_id: string;
  issue_type: string;
  owner_function: string;
  confidence: number;
  evidence_feedback_ids: string[];
  evidence_count?: number;
  issue_count?: number;
  store_week_volume?: number;
  local_share?: number;
  chain_share?: number;
  lift?: number;
  prior_2w_count?: number;
};

export type Routing = { owner_function: string; count: number };

export type FlagsStatus = "loading" | "ready" | "error";
export type FlagsEntry = { status: FlagsStatus; flags: FlagRow[]; error?: string };

export type Brief = {
  region: string;
  week: string;
  week_index: number;
  week_start: string;
  week_end: string;
  week_label: string;
  volume: number;
  volume_prev: number;
  actionable_count?: number;
  actionable_share?: number;
  volume_history: number[];
  severity_mix: Record<Severity, number>;
  routing: Routing[];
  top_issues: Issue[];
  emerging: Emerging[];
  hr_only?: Record<
    string,
    { issue_type: string; owner_function: string; count: number; actionable_count: number }
  >;
};

export type FlagRow = {
  as_of_week_start: string;
  store_id: string;
  issue_type_id: string;
  issue_type?: string;
  owner_function?: string;
  confidence: number;
  evidence_feedback_ids: string[];
  region?: string;
  week_index?: number;
  store_name?: string;
  store_format?: string;
  evidence_count?: number;
  issue_count?: number;
  store_week_volume?: number;
  local_share?: number;
  chain_share?: number;
  lift?: number;
  prior_2w_count?: number;
};

export type FeedbackRow = {
  feedback_id: string;
  channel: string;
  created_at: string;
  store_id: string | null;
  rating: number | null;
  text: string;
  text_redacted?: boolean;
  issue_type_id?: string;
  issue_type?: string;
  owner_function?: string;
  severity?: Severity;
  actionable?: number;
};

/** A feedback row listed on the Feedback / Unlocated Feedback pages. */
export type FeedbackListRow = {
  feedback_id: string;
  channel: string;
  created_at: string;
  store_id: string | null;
  store_name: string;
  /** "store_id" when the CSV carried a store id; "text" when located from the statement. */
  located_by: "store_id" | "text";
  region: string;
  week_start: string;
  rating: number | null;
  text: string;
  text_redacted?: boolean;
  issue_type_id: string;
  issue_type: string;
  owner_function: string;
  severity: Severity;
  actionable: number;
};

/** One store in the store directory (`store_master.csv`). */
export type StoreInfo = {
  store_id: string;
  store_name: string;
  city: string;
  state: string;
  region: string;
  format: string;
  size_sqft: number | null;
  avg_weekly_footfall: number | null;
  opened_date: string | null;
};

export type StoreWeekIssue = {
  issue_type_id: string;
  issue_type: string;
  owner_function: string;
  count: number;
  actionable_count: number;
  severity: Severity;
};

export type StoreWeekQuote = {
  feedback_id: string;
  channel: string;
  created_at: string | null;
  rating: number | null;
  severity: Severity;
  actionable: number;
  located_by: "store_id" | "text";
  issue_type_id: string;
  issue_type: string;
  text: string;
  text_redacted: boolean;
};

export type StoreWeek = {
  week_index: number;
  week_start: string;
  week_end: string;
  week_label: string;
  volume: number;
  actionable_count: number;
  severity_mix: Record<Severity, number>;
  issues: StoreWeekIssue[];
  emerging: FlagRow[];
  quotes: StoreWeekQuote[];
};

export type StoreDetail = StoreInfo & {
  totals: {
    volume: number;
    actionable_count: number;
    weeks_active: number;
    flags: number;
    avg_weekly_volume: number;
  };
  weeks: Record<string, StoreWeek>;
};

export type Summary = {
  primary_score: number;
  model?: {
    n_train?: number;
    holdout_metrics?: {
      n_train: number;
      n_test: number;
      issue_macro_f1: number;
      severity_weighted_f1: number;
      severity_floor_weighted_f1: number;
      actionable_f1: number;
      composite: number;
    };
    note?: string;
  };
  classification: {
    n_scored: number;
    issue_macro_f1: number;
    severity_weighted_f1: number;
    actionable_f1: number;
    classification: number;
    precision_statement: {
      actionable_claims: number;
      actionable_precision: number | null;
      actionable_high_critical_claims: number;
      actionable_high_critical_precision: number | null;
    };
  };
  lead: {
    incidents?: Array<{
      incident_id: string;
      issue_type_id: string;
      onset_week_start: string;
      naive_detect_week_start: string;
      our_detect_week_start: string | null;
      lead_weeks: number;
      incident_score: number;
    }>;
    avg_flags_per_week?: number;
    flood_factor?: number;
    lead_score?: number;
    note?: string;
  };
  evidence: {
    n_flags: number;
    n_valid: number;
    flag_precision: number | null;
    n_flags_in_scored_half: number;
    n_valid_in_scored_half: number;
  };
  schema_problems: string[];
  notes: string[];
};
