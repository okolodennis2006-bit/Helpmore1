import crypto from 'node:crypto';
import type {
  ApplicantRecord,
  ApplicantStats,
  AuditLogEntry,
  SelectionBatch,
} from '../src/types/app.ts';
import type { SupportChoice } from '../src/lib/nigerianData.ts';
import {
  ACADEMIC_LEVELS,
  NIGERIAN_STATES,
  SUPPORT_CHOICES,
  isValidUuid,
  normalizeNigerianPhone,
} from '../src/lib/nigerianData.ts';

export interface StoredApplicant extends ApplicantRecord {
  phone_normalized: string;
  whatsapp_normalized: string;
  idempotency_key: string;
}

export interface StoreSnapshot {
  applicants: StoredApplicant[];
  batches: SelectionBatch[];
  auditLogs: AuditLogEntry[];
}

export interface RawRegistrationBody {
  fullName?: unknown;
  school?: unknown;
  matricNo?: unknown;
  course?: unknown;
  level?: unknown;
  phone?: unknown;
  whatsapp?: unknown;
  state?: unknown;
  choice?: unknown;
  reason?: unknown;
  idempotencyKey?: unknown;
  website?: unknown;
}

export interface ValidatedRegistrationInput {
  fullName: string;
  school: string;
  matricNo: string | null;
  course: string;
  level: string;
  phone: string;
  whatsapp: string;
  phoneNormalized: string;
  whatsappNormalized: string;
  state: string;
  choice: SupportChoice;
  reason: string;
  idempotencyKey: string;
}

export function createEmptyStore(): StoreSnapshot {
  return {
    applicants: [],
    batches: [],
    auditLogs: [],
  };
}

export function normalizeStoreSnapshot(raw: unknown): StoreSnapshot {
  if (!raw || typeof raw !== 'object') {
    return createEmptyStore();
  }
  const obj = raw as Partial<StoreSnapshot>;
  return {
    applicants: Array.isArray(obj.applicants) ? obj.applicants : [],
    batches: Array.isArray(obj.batches) ? obj.batches : [],
    auditLogs: Array.isArray(obj.auditLogs) ? obj.auditLogs : [],
  };
}

export function generateApplicationRef(): string {
  const alphabet = '23456789ABCDEFGHJKLMNPQRSTUVWXYZ';
  const bytes = crypto.randomBytes(8);
  let code = '';
  for (let i = 0; i < 8; i++) {
    code += alphabet[bytes[i] % alphabet.length];
  }
  return `HMG-2026-${code}`;
}

export function sanitizeSearchTerm(raw: string): string {
  return raw.replace(/[^a-zA-Z0-9\s\-+]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 80);
}

export function escapeCsvCell(value: unknown): string {
  const str = value == null ? '' : String(value);
  const needsFormulaGuard = /^[=+\-@\t\r]/.test(str);
  const guarded = needsFormulaGuard ? `'${str}` : str;
  if (/[",\n\r]/.test(guarded)) {
    return `"${guarded.replace(/"/g, '""')}"`;
  }
  return guarded;
}

export function validateRegistrationPayload(
  body: Record<string, unknown>
):
  | { ok: true; input: ValidatedRegistrationInput }
  | { ok: false; error: string; fieldErrors?: Record<string, string> } {
  if (typeof body.website === 'string' && body.website.trim().length > 0) {
    return { ok: false, error: 'Automated submission rejected.' };
  }

  const fullName = typeof body.fullName === 'string' ? body.fullName.trim() : '';
  const school = typeof body.school === 'string' ? body.school.trim() : '';
  const matricNoRaw = typeof body.matricNo === 'string' ? body.matricNo.trim() : '';
  const course = typeof body.course === 'string' ? body.course.trim() : '';
  const level = typeof body.level === 'string' ? body.level.trim() : '';
  const phoneRaw = typeof body.phone === 'string' ? body.phone.trim() : '';
  const whatsappRaw = typeof body.whatsapp === 'string' ? body.whatsapp.trim() : '';
  const state = typeof body.state === 'string' ? body.state.trim() : '';
  const choice = typeof body.choice === 'string' ? body.choice.trim() : '';
  const reason = typeof body.reason === 'string' ? body.reason.trim() : '';
  const idempotencyKey =
    typeof body.idempotencyKey === 'string' ? body.idempotencyKey.trim() : '';

  const fieldErrors: Record<string, string> = {};
  if (fullName.length < 3 || fullName.length > 160) {
    fieldErrors.fullName = 'Enter your full legal name (3–160 characters).';
  }
  if (school.length < 3 || school.length > 200) {
    fieldErrors.school = 'Enter your Nigerian tertiary institution name.';
  }
  if (matricNoRaw.length > 60) {
    fieldErrors.matricNo = 'Matric number cannot exceed 60 characters.';
  }
  if (course.length < 2 || course.length > 160) {
    fieldErrors.course = 'Enter your course of study.';
  }
  if (!(ACADEMIC_LEVELS as readonly string[]).includes(level)) {
    fieldErrors.level = 'Select a valid academic level.';
  }
  const phoneNormalized = normalizeNigerianPhone(phoneRaw);
  if (!phoneNormalized) {
    fieldErrors.phone = 'Enter a valid Nigerian phone number (e.g. 0803 123 4567).';
  }
  const whatsappNormalized = normalizeNigerianPhone(whatsappRaw);
  if (!whatsappNormalized) {
    fieldErrors.whatsapp = 'Enter a valid Nigerian WhatsApp number (e.g. 0803 123 4567).';
  }
  if (!(NIGERIAN_STATES as readonly string[]).includes(state)) {
    fieldErrors.state = 'Select a valid Nigerian state or FCT Abuja.';
  }
  if (!(SUPPORT_CHOICES as readonly string[]).includes(choice)) {
    fieldErrors.choice = 'Select either Laptop or ₦175,000 Grant.';
  }
  if (reason.length < 30 || reason.length > 1500) {
    fieldErrors.reason = 'Explain your academic need in 30 to 1,500 characters.';
  }
  if (!isValidUuid(idempotencyKey)) {
    fieldErrors.idempotencyKey = 'Invalid submission token. Please reload the form.';
  }

  if (Object.keys(fieldErrors).length > 0 || !phoneNormalized || !whatsappNormalized) {
    return {
      ok: false,
      error: 'Please correct the highlighted form fields.',
      fieldErrors,
    };
  }

  return {
    ok: true,
    input: {
      fullName,
      school,
      matricNo: matricNoRaw.length > 0 ? matricNoRaw : null,
      course,
      level,
      phone: phoneRaw,
      whatsapp: whatsappRaw,
      phoneNormalized,
      whatsappNormalized,
      state,
      choice: choice as SupportChoice,
      reason,
      idempotencyKey,
    },
  };
}

export function toPublicReceipt(record: StoredApplicant) {
  return {
    application_ref: record.application_ref,
    full_name: record.full_name,
    school: record.school,
    choice: record.choice,
    status: record.status,
    created_at: record.created_at,
  };
}

export function toAdminApplicant(record: StoredApplicant): ApplicantRecord {
  return {
    id: record.id,
    application_ref: record.application_ref,
    full_name: record.full_name,
    school: record.school,
    matric_no: record.matric_no,
    course: record.course,
    level: record.level,
    phone: record.phone,
    whatsapp: record.whatsapp,
    state: record.state,
    choice: record.choice,
    reason: record.reason,
    status: record.status,
    created_at: record.created_at,
    selected_at: record.selected_at,
    selection_batch_id: record.selection_batch_id,
    disqualification_reason: record.disqualification_reason,
  };
}

export function insertApplicantIntoStore(
  snapshot: StoreSnapshot,
  input: ValidatedRegistrationInput
):
  | { status: 200 | 201; confirmed: true; idempotentReplay: boolean; applicant: ReturnType<typeof toPublicReceipt> }
  | { status: 409; confirmed: false; error: string; code: string } {
  const existingIdempotent = snapshot.applicants.find(
    (a) => a.idempotency_key === input.idempotencyKey
  );
  if (existingIdempotent) {
    return {
      status: 200,
      confirmed: true,
      idempotentReplay: true,
      applicant: toPublicReceipt(existingIdempotent),
    };
  }

  const duplicatePhone = snapshot.applicants.find(
    (a) =>
      a.phone_normalized === input.phoneNormalized ||
      a.whatsapp_normalized === input.whatsappNormalized
  );
  if (duplicatePhone) {
    return {
      status: 409,
      confirmed: false,
      error:
        'An application using this phone number or WhatsApp number is already registered. Only one submission per student is permitted.',
      code: 'DUPLICATE_APPLICANT',
    };
  }

  let applicationRef = generateApplicationRef();
  const usedRefs = new Set(snapshot.applicants.map((a) => a.application_ref));
  while (usedRefs.has(applicationRef)) {
    applicationRef = generateApplicationRef();
  }

  const newRecord: StoredApplicant = {
    id: crypto.randomUUID(),
    application_ref: applicationRef,
    full_name: input.fullName,
    school: input.school,
    matric_no: input.matricNo,
    course: input.course,
    level: input.level,
    phone: input.phone,
    whatsapp: input.whatsapp,
    phone_normalized: input.phoneNormalized,
    whatsapp_normalized: input.whatsappNormalized,
    state: input.state,
    choice: input.choice,
    reason: input.reason,
    status: 'pending',
    created_at: new Date().toISOString(),
    selected_at: null,
    selection_batch_id: null,
    disqualification_reason: null,
    idempotency_key: input.idempotencyKey,
  };

  snapshot.applicants.push(newRecord);

  return {
    status: 201,
    confirmed: true,
    idempotentReplay: false,
    applicant: toPublicReceipt(newRecord),
  };
}

export function computeStats(snapshot: StoreSnapshot): ApplicantStats {
  let pending = 0;
  let selected = 0;
  let disqualified = 0;
  let laptopTotal = 0;
  let grantTotal = 0;
  let laptopSelected = 0;
  let grantSelected = 0;

  for (const a of snapshot.applicants) {
    if (a.status === 'pending') pending++;
    else if (a.status === 'selected') selected++;
    else if (a.status === 'disqualified') disqualified++;

    if (a.choice === 'Laptop') {
      laptopTotal++;
      if (a.status === 'selected') laptopSelected++;
    } else if (a.choice === '₦175,000 Grant') {
      grantTotal++;
      if (a.status === 'selected') grantSelected++;
    }
  }

  return {
    total: snapshot.applicants.length,
    pending,
    selected,
    disqualified,
    laptop_total: laptopTotal,
    grant_total: grantTotal,
    laptop_selected: laptopSelected,
    grant_selected: grantSelected,
  };
}

export function queryApplicants(
  snapshot: StoreSnapshot,
  params: {
    page: number;
    pageSize: number;
    status: string;
    choice: string;
    state: string;
    search: string;
  }
): { items: ApplicantRecord[]; totalCount: number; page: number; pageSize: number } {
  const searchLower = sanitizeSearchTerm(params.search).toLowerCase();

  const filtered = snapshot.applicants.filter((a) => {
    if (
      (params.status === 'pending' ||
        params.status === 'selected' ||
        params.status === 'disqualified') &&
      a.status !== params.status
    ) {
      return false;
    }
    if ((SUPPORT_CHOICES as readonly string[]).includes(params.choice) && a.choice !== params.choice) {
      return false;
    }
    if ((NIGERIAN_STATES as readonly string[]).includes(params.state) && a.state !== params.state) {
      return false;
    }
    if (searchLower.length >= 2) {
      const matches =
        a.application_ref.toLowerCase().includes(searchLower) ||
        a.full_name.toLowerCase().includes(searchLower) ||
        a.school.toLowerCase().includes(searchLower);
      if (!matches) return false;
    }
    return true;
  });

  filtered.sort((a, b) => {
    const tDiff = b.created_at.localeCompare(a.created_at);
    return tDiff !== 0 ? tDiff : b.id.localeCompare(a.id);
  });

  const from = (params.page - 1) * params.pageSize;
  const paged = filtered.slice(from, from + params.pageSize).map(toAdminApplicant);

  return {
    items: paged,
    totalCount: filtered.length,
    page: params.page,
    pageSize: params.pageSize,
  };
}

export function getApplicantById(snapshot: StoreSnapshot, id: string): ApplicantRecord | null {
  const found = snapshot.applicants.find((a) => a.id === id);
  return found ? toAdminApplicant(found) : null;
}

export function updateApplicantStatusInStore(
  snapshot: StoreSnapshot,
  params: {
    id: string;
    nextStatus: string | undefined;
    reason: string;
    actorId: string;
    actorEmail: string;
  }
):
  | { status: 200; applicant: ApplicantRecord }
  | { status: 400 | 404 | 409; error: string } {
  if (params.nextStatus !== 'disqualified' && params.nextStatus !== 'pending') {
    return {
      status: 400,
      error:
        'Admins may only mark ineligible records as disqualified or restore pending status. Selection must occur via the 1,000-recipient random draw.',
    };
  }
  if (params.nextStatus === 'disqualified' && params.reason.length < 5) {
    return { status: 400, error: 'Provide a clear reason for disqualification.' };
  }

  const record = snapshot.applicants.find((a) => a.id === params.id);
  if (!record) {
    return { status: 404, error: 'Applicant not found.' };
  }
  if (record.status === 'selected') {
    return {
      status: 409,
      error: 'Selected applicants cannot have their status reverted here to preserve draw integrity.',
    };
  }

  record.status = params.nextStatus;
  record.disqualification_reason = params.nextStatus === 'disqualified' ? params.reason : null;

  snapshot.auditLogs.unshift({
    id: crypto.randomUUID(),
    actor_id: params.actorId,
    actor_email: params.actorEmail,
    action:
      params.nextStatus === 'disqualified'
        ? 'APPLICANT_DISQUALIFIED'
        : 'APPLICANT_RESTORED_PENDING',
    metadata: {
      applicant_id: record.id,
      application_ref: record.application_ref,
      reason: params.reason || null,
    },
    created_at: new Date().toISOString(),
  });

  return { status: 200, applicant: toAdminApplicant(record) };
}

export function runRandomSelectionInStore(
  snapshot: StoreSnapshot,
  params: {
    cycleCode: string;
    batchName: string;
    notes: string | null;
    actorId: string;
    actorEmail: string;
  }
):
  | {
      status: 200;
      result: {
        batch_id: string;
        cycle_code: string;
        eligible_pool_size: number;
        selected_count: number;
        laptop_selected: number;
        grant_selected: number;
      };
    }
  | { status: 409; error: string } {
  const TARGET_COUNT = 1000;

  if (snapshot.batches.some((b) => b.cycle_code === params.cycleCode)) {
    return {
      status: 409,
      error: `Selection already completed for cycle ${params.cycleCode}. Repeat selection is blocked.`,
    };
  }

  const eligible = snapshot.applicants.filter(
    (a) =>
      a.status === 'pending' &&
      a.selection_batch_id == null &&
      a.selected_at == null &&
      a.full_name.trim().length >= 2 &&
      a.school.trim().length >= 2 &&
      a.course.trim().length >= 2 &&
      a.level.trim().length >= 2 &&
      /^\+234[789][01]\d{8}$/.test(a.phone_normalized) &&
      /^\+234[789][01]\d{8}$/.test(a.whatsapp_normalized) &&
      a.state.trim().length >= 2 &&
      (a.choice === 'Laptop' || a.choice === '₦175,000 Grant') &&
      (a.reason ?? '').trim().length >= 30
  );

  if (eligible.length < TARGET_COUNT) {
    return {
      status: 409,
      error: `Insufficient eligible pending applicants: ${eligible.length} available, ${TARGET_COUNT} required for selection.`,
    };
  }

  // Cryptographically unbiased Fisher-Yates partial shuffle for TARGET_COUNT winners
  const pool = [...eligible];
  for (let i = 0; i < TARGET_COUNT; i++) {
    const j = crypto.randomInt(i, pool.length);
    const tmp = pool[i];
    pool[i] = pool[j];
    pool[j] = tmp;
  }
  const winners = pool.slice(0, TARGET_COUNT);

  const batchId = crypto.randomUUID();
  const now = new Date().toISOString();

  let laptopSelected = 0;
  let grantSelected = 0;
  for (const w of winners) {
    w.status = 'selected';
    w.selection_batch_id = batchId;
    w.selected_at = now;
    if (w.choice === 'Laptop') laptopSelected++;
    else if (w.choice === '₦175,000 Grant') grantSelected++;
  }

  const batch: SelectionBatch = {
    id: batchId,
    cycle_code: params.cycleCode,
    batch_name: params.batchName,
    requested_count: TARGET_COUNT,
    selected_count: TARGET_COUNT,
    executed_by: params.actorId,
    executed_by_email: params.actorEmail,
    notes: params.notes,
    created_at: now,
  };
  snapshot.batches.unshift(batch);

  const result = {
    batch_id: batchId,
    cycle_code: params.cycleCode,
    eligible_pool_size: eligible.length,
    selected_count: TARGET_COUNT,
    laptop_selected: laptopSelected,
    grant_selected: grantSelected,
  };

  snapshot.auditLogs.unshift({
    id: crypto.randomUUID(),
    actor_id: params.actorId,
    actor_email: params.actorEmail,
    action: 'RANDOM_SELECTION_EXECUTED',
    metadata: result,
    created_at: now,
  });

  return { status: 200, result };
}

export function buildCsvExport(
  snapshot: StoreSnapshot,
  params: {
    status: string;
    choice: string;
    state: string;
    actorId: string;
    actorEmail: string;
  }
): string {
  snapshot.auditLogs.unshift({
    id: crypto.randomUUID(),
    actor_id: params.actorId,
    actor_email: params.actorEmail,
    action: 'CSV_EXPORT_REQUESTED',
    metadata: { status: params.status, choice: params.choice, state: params.state },
    created_at: new Date().toISOString(),
  });

  const headers = [
    'Application Ref',
    'Full Name',
    'School',
    'Matric No',
    'Course',
    'Level',
    'Phone',
    'WhatsApp',
    'State',
    'Support Choice',
    'Status',
    'Created At',
    'Selected At',
    'Selection Batch ID',
  ];

  const rows = snapshot.applicants
    .filter((a) => {
      if (
        (params.status === 'pending' ||
          params.status === 'selected' ||
          params.status === 'disqualified') &&
        a.status !== params.status
      ) {
        return false;
      }
      if ((SUPPORT_CHOICES as readonly string[]).includes(params.choice) && a.choice !== params.choice) {
        return false;
      }
      if ((NIGERIAN_STATES as readonly string[]).includes(params.state) && a.state !== params.state) {
        return false;
      }
      return true;
    })
    .sort((a, b) => b.created_at.localeCompare(a.created_at));

  const lines: string[] = [headers.map(escapeCsvCell).join(',')];
  for (const row of rows) {
    lines.push(
      [
        row.application_ref,
        row.full_name,
        row.school,
        row.matric_no ?? '',
        row.course,
        row.level,
        row.phone,
        row.whatsapp,
        row.state,
        row.choice,
        row.status,
        row.created_at,
        row.selected_at ?? '',
        row.selection_batch_id ?? '',
      ]
        .map(escapeCsvCell)
        .join(',')
    );
  }

  return lines.join('\n') + '\n';
}
