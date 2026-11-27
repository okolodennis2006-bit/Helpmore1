export type AppRoute =
  | '/'
  | '/about'
  | '/eligibility'
  | '/how-it-works'
  | '/register'
  | '/register/success'
  | '/faq'
  | '/privacy'
  | '/terms'
  | '/admin';

export interface ConfirmedApplicantReceipt {
  application_ref: string;
  full_name: string;
  school: string;
  choice: 'Laptop' | '₦175,000 Grant';
  status: 'pending';
  created_at: string;
}

export interface ApplicantRecord {
  id: string;
  application_ref: string;
  full_name: string;
  school: string;
  matric_no: string | null;
  course: string;
  level: string;
  phone: string;
  whatsapp: string;
  state: string;
  choice: 'Laptop' | '₦175,000 Grant';
  reason?: string;
  status: 'pending' | 'selected' | 'disqualified';
  created_at: string;
  selected_at: string | null;
  selection_batch_id: string | null;
  disqualification_reason?: string | null;
}

export interface ApplicantStats {
  total: number;
  pending: number;
  selected: number;
  disqualified: number;
  laptop_total: number;
  grant_total: number;
  laptop_selected: number;
  grant_selected: number;
}

export interface SelectionBatch {
  id: string;
  cycle_code: string;
  batch_name: string;
  requested_count: number;
  selected_count: number;
  executed_by: string;
  executed_by_email: string;
  notes: string | null;
  created_at: string;
}

export interface AuditLogEntry {
  id: string;
  actor_id: string;
  actor_email: string;
  action: string;
  metadata: Record<string, unknown>;
  created_at: string;
}
