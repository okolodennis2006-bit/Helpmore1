import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Laptop,
  Loader2,
  RefreshCw,
  ShieldCheck,
  Wallet,
} from 'lucide-react';
import {
  ACADEMIC_LEVELS,
  NIGERIAN_INSTITUTIONS_SAMPLE,
  NIGERIAN_STATES,
  SUPPORT_CHOICES,
  normalizeNigerianPhone,
  type SupportChoice,
} from '../lib/nigerianData';
import type { AppRoute, ConfirmedApplicantReceipt } from '../types/app';

interface RegistrationPageProps {
  onNavigate: (route: AppRoute) => void;
  onSuccess: (receipt: ConfirmedApplicantReceipt) => void;
}

interface ChallengeState {
  question: string;
  token: string;
  turnstileSiteKey: string | null;
}

interface FormValues {
  fullName: string;
  school: string;
  matricNo: string;
  course: string;
  level: string;
  phone: string;
  whatsapp: string;
  state: string;
  choice: SupportChoice | '';
  reason: string;
  challengeAnswer: string;
  acceptedTerms: boolean;
  website: string; // honeypot
}

const INITIAL_FORM: FormValues = {
  fullName: '',
  school: '',
  matricNo: '',
  course: '',
  level: '',
  phone: '',
  whatsapp: '',
  state: '',
  choice: '',
  reason: '',
  challengeAnswer: '',
  acceptedTerms: false,
  website: '',
};

declare global {
  interface Window {
    turnstile?: {
      render: (
        container: HTMLElement,
        options: {
          sitekey: string;
          callback: (token: string) => void;
          'expired-callback': () => void;
        }
      ) => string;
      reset: (widgetId: string) => void;
    };
  }
}

export function RegistrationPage({ onNavigate, onSuccess }: RegistrationPageProps) {
  const [form, setForm] = useState<FormValues>(INITIAL_FORM);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [challenge, setChallenge] = useState<ChallengeState | null>(null);
  const [challengeLoading, setChallengeLoading] = useState(true);
  const [turnstileToken, setTurnstileToken] = useState<string>('');
  const [dbReady, setDbReady] = useState<boolean | null>(null);
  const [schemaIssue, setSchemaIssue] = useState<string | null>(null);
  const turnstileContainerRef = useRef<HTMLDivElement | null>(null);
  const turnstileWidgetIdRef = useRef<string | null>(null);

  // Per-attempt UUID idempotency key to prevent duplicate insertions on retries
  const [idempotencyKey, setIdempotencyKey] = useState<string>(() => crypto.randomUUID());

  const loadHealthAndChallenge = useCallback(async () => {
    setChallengeLoading(true);
    try {
      const [healthRes, chalRes] = await Promise.all([
        fetch('/api/health'),
        fetch('/api/challenge'),
      ]);
      if (healthRes.ok) {
        const health = (await healthRes.json()) as {
          supabaseConfigured?: boolean;
          schemaReady?: boolean;
          schemaIssue?: string | null;
        };
        setDbReady(Boolean(health.supabaseConfigured));
        setSchemaIssue(health.schemaIssue ?? null);
      }
      if (chalRes.ok) {
        const data = (await chalRes.json()) as ChallengeState;
        setChallenge(data);
      }
    } catch {
      // Handled smoothly on submit if unreachable
    } finally {
      setChallengeLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadHealthAndChallenge();
  }, [loadHealthAndChallenge]);

  // Optional Cloudflare Turnstile widget mounting if configured in environment
  useEffect(() => {
    if (!challenge?.turnstileSiteKey || !turnstileContainerRef.current) return;
    const sitekey = challenge.turnstileSiteKey;

    const mountWidget = () => {
      if (!window.turnstile || !turnstileContainerRef.current) return;
      if (turnstileWidgetIdRef.current) return;
      turnstileWidgetIdRef.current = window.turnstile.render(turnstileContainerRef.current, {
        sitekey,
        callback: (token: string) => setTurnstileToken(token),
        'expired-callback': () => setTurnstileToken(''),
      });
    };

    if (window.turnstile) {
      mountWidget();
      return;
    }

    const script = document.createElement('script');
    script.src = 'https://challenges.cloudflare.com/turnstile/v0/api.js?render=explicit';
    script.async = true;
    script.defer = true;
    script.onload = mountWidget;
    document.head.appendChild(script);
  }, [challenge?.turnstileSiteKey]);

  const reasonLength = useMemo(() => form.reason.trim().length, [form.reason]);

  const updateField = <K extends keyof FormValues>(key: K, value: FormValues[K]) => {
    setForm((prev) => ({ ...prev, [key]: value }));
    setFieldErrors((prev) => {
      if (!prev[key]) return prev;
      const copy = { ...prev };
      delete copy[key];
      return copy;
    });
    setSubmitError(null);
  };

  const validateClient = (): Record<string, string> => {
    const errors: Record<string, string> = {};
    if (form.fullName.trim().length < 3) {
      errors.fullName = 'Enter your full legal name (minimum 3 characters).';
    }
    if (form.school.trim().length < 3) {
      errors.school = 'Enter the name of your Nigerian tertiary institution.';
    }
    if (form.matricNo.trim().length > 60) {
      errors.matricNo = 'Matric number must be 60 characters or fewer.';
    }
    if (form.course.trim().length < 2) {
      errors.course = 'Enter your course of study.';
    }
    if (!form.level) {
      errors.level = 'Select your current academic level.';
    }
    if (!normalizeNigerianPhone(form.phone)) {
      errors.phone = 'Enter a valid Nigerian mobile number (e.g., 0803 123 4567).';
    }
    if (!normalizeNigerianPhone(form.whatsapp)) {
      errors.whatsapp = 'Enter a valid Nigerian WhatsApp number (e.g., 0803 123 4567).';
    }
    if (!form.state) {
      errors.state = 'Select your Nigerian state or FCT Abuja.';
    }
    if (!form.choice || !(SUPPORT_CHOICES as readonly string[]).includes(form.choice)) {
      errors.choice = 'Select either Laptop or ₦175,000 Grant.';
    }
    if (reasonLength < 30 || reasonLength > 1500) {
      errors.reason = 'Explain your academic need in 30 to 1,500 characters.';
    }
    if (challenge?.turnstileSiteKey) {
      if (!turnstileToken) {
        errors.challengeAnswer = 'Complete the security verification widget.';
      }
    } else if (!form.challengeAnswer.trim()) {
      errors.challengeAnswer = 'Answer the human verification question.';
    }
    if (!form.acceptedTerms) {
      errors.acceptedTerms = 'You must confirm your details are accurate and accept the Terms.';
    }
    return errors;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return;

    const clientErrors = validateClient();
    if (Object.keys(clientErrors).length > 0) {
      setFieldErrors(clientErrors);
      setSubmitError('Please fix the highlighted fields before submitting.');
      return;
    }

    setIsSubmitting(true);
    setSubmitError(null);

    try {
      const response = await fetch('/api/register', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          fullName: form.fullName.trim(),
          school: form.school.trim(),
          matricNo: form.matricNo.trim(),
          course: form.course.trim(),
          level: form.level,
          phone: form.phone.trim(),
          whatsapp: form.whatsapp.trim(),
          state: form.state,
          choice: form.choice,
          reason: form.reason.trim(),
          idempotencyKey,
          challengeToken: challenge?.token ?? '',
          challengeAnswer: form.challengeAnswer.trim(),
          turnstileToken,
          website: form.website,
        }),
      });

      const payload = (await response.json()) as {
        confirmed?: boolean;
        error?: string;
        code?: string;
        fieldErrors?: Record<string, string>;
        applicant?: ConfirmedApplicantReceipt;
      };

      if (!response.ok || !payload.confirmed || !payload.applicant) {
        if (payload.fieldErrors) {
          setFieldErrors(payload.fieldErrors);
        }
        if (payload.code === 'CHALLENGE_FAILED') {
          setForm((prev) => ({ ...prev, challengeAnswer: '' }));
          void loadHealthAndChallenge();
        }
        if (payload.code === 'DUPLICATE_APPLICANT') {
          // Rotate idempotency key only if user changes contact info
          setIdempotencyKey(crypto.randomUUID());
        }
        setSubmitError(payload.error || 'Submission could not be completed. Please try again.');
        return;
      }

      // Confirmed database insertion succeeded
      onSuccess(payload.applicant);
    } catch {
      setSubmitError(
        'Network error while contacting the registration server. Your previous key is preserved so you can safely retry without creating duplicates.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div>
      <div className="border-b border-[#DDE7E1] bg-[#F8FAF9]">
        <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12 space-y-2">
          <p className="text-xs font-semibold text-[#0A6838]">Official Student Registration</p>
          <h1
            className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-[#0E1A14]"
            style={{ textWrap: 'balance' }}
          >
            Apply for HELPMORE GLOBAL Support
          </h1>
          <p className="text-sm sm:text-base text-[#4A5D52]">
            Free single-entry application for Nigerian tertiary students. Fields marked with * are
            required.
          </p>
        </div>
      </div>

      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-12">
        {(dbReady === false || schemaIssue) && (
          <div
            role="status"
            className="mb-6 p-4 rounded-xl border border-[#F59E0B]/40 bg-[#FEF3C7] text-[#92400E] text-sm flex items-start gap-3"
          >
            <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
            <div className="space-y-1">
              <p className="font-semibold">
                {dbReady === false
                  ? 'Supabase Credentials Pending Configuration'
                  : 'Supabase Database Setup Needs Attention'}
              </p>
              <p>
                {dbReady === false
                  ? 'Database persistence is not connected yet. Form validation is active, and submissions require SUPABASE_URL and SUPABASE_SERVICE_ROLE_KEY before saving real registrations.'
                  : schemaIssue}
              </p>
            </div>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate className="space-y-6">
          {/* Honeypot field hidden from human users */}
          <div className="hidden" aria-hidden="true">
            <label htmlFor="website">Website</label>
            <input
              id="website"
              name="website"
              type="text"
              tabIndex={-1}
              autoComplete="off"
              value={form.website}
              onChange={(e) => updateField('website', e.target.value)}
            />
          </div>

          <div className="p-5 sm:p-8 rounded-2xl border border-[#DDE7E1] bg-white space-y-6">
            <div>
              <h2 className="font-display text-lg font-bold text-[#0E1A14]">
                01. Student & Academic Details
              </h2>
              <p className="text-xs text-[#4A5D52] mt-0.5">
                Enter your details exactly as shown on your school records.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div className="sm:col-span-2">
                <label htmlFor="fullName" className="block text-sm font-medium text-[#0E1A14] mb-1.5">
                  Full Name *
                </label>
                <input
                  id="fullName"
                  type="text"
                  required
                  autoComplete="name"
                  placeholder="e.g., Adebayo Chidinma Musa"
                  value={form.fullName}
                  onChange={(e) => updateField('fullName', e.target.value)}
                  className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#0A6838]/25 focus:border-[#0A6838] ${
                    fieldErrors.fullName ? 'border-[#B91C1C]' : 'border-[#DDE7E1]'
                  }`}
                />
                {fieldErrors.fullName && (
                  <p className="mt-1 text-xs text-[#B91C1C]">{fieldErrors.fullName}</p>
                )}
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="school" className="block text-sm font-medium text-[#0E1A14] mb-1.5">
                  School / Institution *
                </label>
                <input
                  id="school"
                  type="text"
                  required
                  list="nigerian-institutions"
                  placeholder="Start typing or enter your University, Polytechnic, or College"
                  value={form.school}
                  onChange={(e) => updateField('school', e.target.value)}
                  className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#0A6838]/25 focus:border-[#0A6838] ${
                    fieldErrors.school ? 'border-[#B91C1C]' : 'border-[#DDE7E1]'
                  }`}
                />
                <datalist id="nigerian-institutions">
                  {NIGERIAN_INSTITUTIONS_SAMPLE.map((inst) => (
                    <option key={inst} value={inst} />
                  ))}
                </datalist>
                {fieldErrors.school && (
                  <p className="mt-1 text-xs text-[#B91C1C]">{fieldErrors.school}</p>
                )}
              </div>

              <div>
                <label htmlFor="matricNo" className="block text-sm font-medium text-[#0E1A14] mb-1.5">
                  Matric Number <span className="text-xs font-normal text-[#4A5D52]">(Optional)</span>
                </label>
                <input
                  id="matricNo"
                  type="text"
                  placeholder="e.g., CSC/2023/0412"
                  value={form.matricNo}
                  onChange={(e) => updateField('matricNo', e.target.value)}
                  className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#0A6838]/25 focus:border-[#0A6838] ${
                    fieldErrors.matricNo ? 'border-[#B91C1C]' : 'border-[#DDE7E1]'
                  }`}
                />
                {fieldErrors.matricNo && (
                  <p className="mt-1 text-xs text-[#B91C1C]">{fieldErrors.matricNo}</p>
                )}
              </div>

              <div>
                <label htmlFor="level" className="block text-sm font-medium text-[#0E1A14] mb-1.5">
                  Academic Level *
                </label>
                <select
                  id="level"
                  required
                  value={form.level}
                  onChange={(e) => updateField('level', e.target.value)}
                  className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#0A6838]/25 focus:border-[#0A6838] ${
                    fieldErrors.level ? 'border-[#B91C1C]' : 'border-[#DDE7E1]'
                  }`}
                >
                  <option value="">Select level</option>
                  {ACADEMIC_LEVELS.map((lvl) => (
                    <option key={lvl} value={lvl}>
                      {lvl}
                    </option>
                  ))}
                </select>
                {fieldErrors.level && (
                  <p className="mt-1 text-xs text-[#B91C1C]">{fieldErrors.level}</p>
                )}
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="course" className="block text-sm font-medium text-[#0E1A14] mb-1.5">
                  Course of Study *
                </label>
                <input
                  id="course"
                  type="text"
                  required
                  placeholder="e.g., Computer Science, Civil Engineering, Nursing"
                  value={form.course}
                  onChange={(e) => updateField('course', e.target.value)}
                  className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#0A6838]/25 focus:border-[#0A6838] ${
                    fieldErrors.course ? 'border-[#B91C1C]' : 'border-[#DDE7E1]'
                  }`}
                />
                {fieldErrors.course && (
                  <p className="mt-1 text-xs text-[#B91C1C]">{fieldErrors.course}</p>
                )}
              </div>
            </div>
          </div>

          <div className="p-5 sm:p-8 rounded-2xl border border-[#DDE7E1] bg-white space-y-6">
            <div>
              <h2 className="font-display text-lg font-bold text-[#0E1A14]">
                02. Contact & Location
              </h2>
              <p className="text-xs text-[#4A5D52] mt-0.5">
                Valid Nigerian mobile numbers are used to prevent duplicate entries and notify
                selected recipients.
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-5">
              <div>
                <label htmlFor="phone" className="block text-sm font-medium text-[#0E1A14] mb-1.5">
                  Phone Number *
                </label>
                <input
                  id="phone"
                  type="tel"
                  required
                  autoComplete="tel"
                  placeholder="0803 123 4567"
                  value={form.phone}
                  onChange={(e) => updateField('phone', e.target.value)}
                  className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#0A6838]/25 focus:border-[#0A6838] ${
                    fieldErrors.phone ? 'border-[#B91C1C]' : 'border-[#DDE7E1]'
                  }`}
                />
                {fieldErrors.phone && (
                  <p className="mt-1 text-xs text-[#B91C1C]">{fieldErrors.phone}</p>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between mb-1.5">
                  <label htmlFor="whatsapp" className="block text-sm font-medium text-[#0E1A14]">
                    WhatsApp Number *
                  </label>
                  <button
                    type="button"
                    onClick={() => updateField('whatsapp', form.phone)}
                    className="text-xs font-medium text-[#0A6838] hover:underline"
                  >
                    Same as phone
                  </button>
                </div>
                <input
                  id="whatsapp"
                  type="tel"
                  required
                  placeholder="0803 123 4567"
                  value={form.whatsapp}
                  onChange={(e) => updateField('whatsapp', e.target.value)}
                  className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#0A6838]/25 focus:border-[#0A6838] ${
                    fieldErrors.whatsapp ? 'border-[#B91C1C]' : 'border-[#DDE7E1]'
                  }`}
                />
                {fieldErrors.whatsapp && (
                  <p className="mt-1 text-xs text-[#B91C1C]">{fieldErrors.whatsapp}</p>
                )}
              </div>

              <div className="sm:col-span-2">
                <label htmlFor="state" className="block text-sm font-medium text-[#0E1A14] mb-1.5">
                  State *
                </label>
                <select
                  id="state"
                  required
                  value={form.state}
                  onChange={(e) => updateField('state', e.target.value)}
                  className={`w-full min-h-[44px] px-3.5 py-2.5 rounded-xl border text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#0A6838]/25 focus:border-[#0A6838] ${
                    fieldErrors.state ? 'border-[#B91C1C]' : 'border-[#DDE7E1]'
                  }`}
                >
                  <option value="">Select Nigerian state or FCT</option>
                  {NIGERIAN_STATES.map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
                {fieldErrors.state && (
                  <p className="mt-1 text-xs text-[#B91C1C]">{fieldErrors.state}</p>
                )}
              </div>
            </div>
          </div>

          <div className="p-5 sm:p-8 rounded-2xl border border-[#DDE7E1] bg-white space-y-6">
            <div>
              <h2 className="font-display text-lg font-bold text-[#0E1A14]">
                03. Support Choice & Statement of Need
              </h2>
              <p className="text-xs text-[#4A5D52] mt-0.5">
                Select one option and explain clearly how this support helps your studies.
              </p>
            </div>

            <div>
              <span className="block text-sm font-medium text-[#0E1A14] mb-2">
                Support Choice *
              </span>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <button
                  type="button"
                  onClick={() => updateField('choice', 'Laptop')}
                  aria-pressed={form.choice === 'Laptop'}
                  className={`min-h-[76px] p-4 rounded-xl border text-left flex items-start gap-3 transition-colors ${
                    form.choice === 'Laptop'
                      ? 'border-[#0A6838] bg-[#E8F5EE] text-[#0E1A14]'
                      : 'border-[#DDE7E1] bg-white hover:bg-[#F8FAF9] text-[#0E1A14]'
                  }`}
                >
                  <div
                    className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                      form.choice === 'Laptop'
                        ? 'bg-[#0A6838] text-white'
                        : 'bg-[#F2F7F4] text-[#0A6838]'
                    }`}
                  >
                    <Laptop className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="font-display text-sm font-bold">Laptop</p>
                    <p className="text-xs text-[#4A5D52] mt-0.5">
                      Study computing device for coursework & research
                    </p>
                  </div>
                </button>

                <button
                  type="button"
                  onClick={() => updateField('choice', '₦175,000 Grant')}
                  aria-pressed={form.choice === '₦175,000 Grant'}
                  className={`min-h-[76px] p-4 rounded-xl border text-left flex items-start gap-3 transition-colors ${
                    form.choice === '₦175,000 Grant'
                      ? 'border-[#0A6838] bg-[#E8F5EE] text-[#0E1A14]'
                      : 'border-[#DDE7E1] bg-white hover:bg-[#F8FAF9] text-[#0E1A14]'
                  }`}
                >
                  <div
                    className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
                      form.choice === '₦175,000 Grant'
                        ? 'bg-[#0A6838] text-white'
                        : 'bg-[#F2F7F4] text-[#0A6838]'
                    }`}
                  >
                    <Wallet className="w-5 h-5" />
                  </div>
                  <div>
                    <p className="font-display text-sm font-bold">₦175,000 Grant</p>
                    <p className="text-xs text-[#4A5D52] mt-0.5">
                      Educational cash grant for tuition & materials
                    </p>
                  </div>
                </button>
              </div>
              {fieldErrors.choice && (
                <p className="mt-1.5 text-xs text-[#B91C1C]">{fieldErrors.choice}</p>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label htmlFor="reason" className="block text-sm font-medium text-[#0E1A14]">
                  Reason for Applying *
                </label>
                <span className="font-mono text-xs text-[#4A5D52] tabular-nums">
                  {reasonLength} / 1500
                </span>
              </div>
              <textarea
                id="reason"
                required
                rows={4}
                maxLength={1500}
                placeholder="Describe your current academic needs and how a Laptop or ₦175,000 Grant would support your studies (minimum 30 characters)."
                value={form.reason}
                onChange={(e) => updateField('reason', e.target.value)}
                className={`w-full px-3.5 py-3 rounded-xl border text-sm bg-white focus:outline-none focus:ring-2 focus:ring-[#0A6838]/25 focus:border-[#0A6838] ${
                  fieldErrors.reason ? 'border-[#B91C1C]' : 'border-[#DDE7E1]'
                }`}
              />
              {fieldErrors.reason && (
                <p className="mt-1 text-xs text-[#B91C1C]">{fieldErrors.reason}</p>
              )}
            </div>

            {/* Human Verification / Abuse Protection */}
            <div className="p-4 rounded-xl border border-[#DDE7E1] bg-[#F8FAF9] space-y-3">
              <div className="flex items-center justify-between">
                <span className="text-xs font-semibold text-[#0E1A14] flex items-center gap-1.5">
                  <ShieldCheck className="w-4 h-4 text-[#0A6838]" />
                  <span>Abuse Protection Check</span>
                </span>
                {!challenge?.turnstileSiteKey && (
                  <button
                    type="button"
                    onClick={() => void loadHealthAndChallenge()}
                    className="inline-flex items-center gap-1 text-xs font-medium text-[#0A6838] hover:underline"
                  >
                    <RefreshCw className="w-3.5 h-3.5" />
                    <span>New question</span>
                  </button>
                )}
              </div>

              {challenge?.turnstileSiteKey ? (
                <div ref={turnstileContainerRef} />
              ) : (
                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                  <label
                    htmlFor="challengeAnswer"
                    className="text-sm font-medium text-[#0E1A14] min-w-[140px]"
                  >
                    {challengeLoading
                      ? 'Loading check...'
                      : challenge?.question || 'Verification unavailable'}
                  </label>
                  <input
                    id="challengeAnswer"
                    type="text"
                    inputMode="numeric"
                    required
                    placeholder="Enter answer"
                    value={form.challengeAnswer}
                    onChange={(e) => updateField('challengeAnswer', e.target.value)}
                    className="w-full sm:w-40 min-h-[44px] px-3 py-2 rounded-lg border border-[#DDE7E1] bg-white text-sm font-mono tabular-nums focus:outline-none focus:ring-2 focus:ring-[#0A6838]/25 focus:border-[#0A6838]"
                  />
                </div>
              )}
              {fieldErrors.challengeAnswer && (
                <p className="text-xs text-[#B91C1C]">{fieldErrors.challengeAnswer}</p>
              )}
            </div>

            {/* Terms Confirmation */}
            <div>
              <label className="flex items-start gap-3 cursor-pointer">
                <input
                  type="checkbox"
                  checked={form.acceptedTerms}
                  onChange={(e) => updateField('acceptedTerms', e.target.checked)}
                  className="mt-1 w-5 h-5 rounded border-[#DDE7E1] text-[#0A6838] focus:ring-[#0A6838]"
                />
                <span className="text-xs sm:text-sm text-[#2B3C33] leading-relaxed">
                  I confirm that I am a Nigerian tertiary student, this is my only application,
                  and I agree to the{' '}
                  <button
                    type="button"
                    onClick={() => onNavigate('/terms')}
                    className="text-[#0A6838] font-medium hover:underline"
                  >
                    Terms of Service
                  </button>{' '}
                  and{' '}
                  <button
                    type="button"
                    onClick={() => onNavigate('/privacy')}
                    className="text-[#0A6838] font-medium hover:underline"
                  >
                    Privacy Policy
                  </button>
                  .
                </span>
              </label>
              {fieldErrors.acceptedTerms && (
                <p className="mt-1 text-xs text-[#B91C1C]">{fieldErrors.acceptedTerms}</p>
              )}
            </div>
          </div>

          {submitError && (
            <div
              role="alert"
              className="p-4 rounded-xl border border-[#B91C1C]/30 bg-[#FEE2E2] text-[#991B1B] text-sm flex items-start gap-3"
            >
              <AlertCircle className="w-5 h-5 shrink-0 mt-0.5" />
              <p>{submitError}</p>
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <p className="text-xs text-[#4A5D52] flex items-center gap-1.5">
              <CheckCircle2 className="w-4 h-4 text-[#0A6838] shrink-0" />
              <span>Success is confirmed only after verified database insertion.</span>
            </p>

            <button
              type="submit"
              disabled={isSubmitting}
              className="inline-flex items-center justify-center gap-2 min-h-[48px] px-7 py-3 rounded-xl bg-[#0A6838] hover:bg-[#07502B] disabled:opacity-60 disabled:cursor-not-allowed text-white font-semibold text-sm sm:text-base transition-colors whitespace-nowrap"
            >
              {isSubmitting ? (
                <>
                  <Loader2 className="w-4 h-4 animate-spin" />
                  <span>Saving Application...</span>
                </>
              ) : (
                <span>Submit Application</span>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
