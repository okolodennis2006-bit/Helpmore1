import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, ChevronDown, ChevronUp, Shield, XCircle } from 'lucide-react';
import type { AppRoute } from '../types/app';

interface InfoPageProps {
  onNavigate: (route: AppRoute) => void;
}

function PageHeader({
  kicker,
  title,
  description,
}: {
  kicker: string;
  title: string;
  description: string;
}) {
  return (
    <div className="border-b border-[#DDE7E1] bg-[#F8FAF9]">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-3">
        <p className="text-xs font-semibold text-[#0A6838]">{kicker}</p>
        <h1
          className="font-display text-3xl sm:text-4xl font-bold tracking-tight text-[#0E1A14]"
          style={{ textWrap: 'balance' }}
        >
          {title}
        </h1>
        <p className="text-base text-[#4A5D52] leading-relaxed max-w-2xl">{description}</p>
      </div>
    </div>
  );
}

export function AboutPage({ onNavigate }: InfoPageProps) {
  const [imgFailed, setImgFailed] = useState(false);

  return (
    <div>
      <PageHeader
        kicker="About HELPMORE GLOBAL"
        title="Built for fair, verifiable student support across Nigeria."
        description="HELPMORE GLOBAL provides a structured, fee-free registration and random selection portal for Nigerian tertiary students seeking either a study laptop or a ₦175,000 educational grant."
      />

      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-10">
        <div className="grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
          <div className="md:col-span-6 space-y-4 text-sm sm:text-base text-[#2B3C33] leading-relaxed">
            <h2 className="font-display text-xl sm:text-2xl font-bold text-[#0E1A14]">
              Why this portal exists
            </h2>
            <p>
              Across universities, polytechnics, and colleges of education in Nigeria, reliable
              computing access and direct academic funding remain critical barriers to completing
              research, practical coursework, and final-year projects.
            </p>
            <p>
              HELPMORE GLOBAL operates a single-entry waitlist portal designed to accept
              nationwide applications cleanly, validate eligibility before selection, and pick
              exactly 1,000 eligible pending applicants through a locked database transaction—not
              manual favouritism or referral pyramids.
            </p>
          </div>

          <div className="md:col-span-6">
            <div className="rounded-2xl overflow-hidden border border-[#DDE7E1] bg-[#F2F7F4] aspect-[4/3]">
              {!imgFailed ? (
                <img
                  src="/src/assets/images/about_campus_study_1795773458624.jpg"
                  alt="Nigerian student researching on a laptop in a sunlit library"
                  referrerPolicy="no-referrer"
                  onError={() => setImgFailed(true)}
                  className="w-full h-full object-cover"
                />
              ) : (
                <div className="w-full h-full flex items-center justify-center p-6 text-center text-sm text-[#4A5D52]">
                  HELPMORE GLOBAL Nigerian Student Initiative
                </div>
              )}
            </div>
          </div>
        </div>

        <div className="border-t border-[#DDE7E1] pt-8 grid grid-cols-1 sm:grid-cols-3 gap-6">
          <div className="space-y-2">
            <h3 className="font-display text-base font-semibold text-[#0E1A14]">
              Zero Fees or Levies
            </h3>
            <p className="text-sm text-[#4A5D52] leading-relaxed">
              Submitting an application is strictly free. Any request for registration,
              processing, or clearance fees is unauthorized.
            </p>
          </div>
          <div className="space-y-2">
            <h3 className="font-display text-base font-semibold text-[#0E1A14]">
              Auditable Random Draw
            </h3>
            <p className="text-sm text-[#4A5D52] leading-relaxed">
              Selection runs inside an authenticated, transaction-locked PostgreSQL function with
              batch audit logs and repeat-selection protection.
            </p>
          </div>
          <div className="space-y-2">
            <h3 className="font-display text-base font-semibold text-[#0E1A14]">
              Protected Student Data
            </h3>
            <p className="text-sm text-[#4A5D52] leading-relaxed">
              Public users can only insert their own application. Student records are restricted by
              Row Level Security to authorized administrators.
            </p>
          </div>
        </div>

        <div className="pt-2">
          <button
            type="button"
            onClick={() => onNavigate('/register')}
            className="inline-flex items-center gap-2 min-h-[48px] px-6 py-3 rounded-xl bg-[#0A6838] hover:bg-[#07502B] text-white font-semibold text-sm transition-colors"
          >
            <span>Proceed to Registration</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

export function EligibilityPage({ onNavigate }: InfoPageProps) {
  return (
    <div>
      <PageHeader
        kicker="Eligibility Guidelines"
        title="Who qualifies for HELPMORE GLOBAL student support."
        description="Every applicant is checked against these baseline rules prior to entering the random selection pool of 1,000 recipients."
      />

      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-10">
        <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
          <div className="p-6 rounded-2xl border border-[#DDE7E1] bg-white space-y-4">
            <h2 className="font-display text-lg font-bold text-[#0E1A14] flex items-center gap-2">
              <CheckCircle2 className="w-5 h-5 text-[#0A6838]" />
              <span>Eligible to Apply</span>
            </h2>
            <ul className="space-y-3 text-sm text-[#2B3C33] leading-relaxed">
              <li>1. Currently enrolled in an accredited Nigerian University, Polytechnic, or College of Education.</li>
              <li>2. Studying in any valid level (100L–600L, ND 1–2, HND 1–2, NCE 1–3, or Postgraduate).</li>
              <li>3. Possess an active, reachable Nigerian mobile phone number and WhatsApp contact.</li>
              <li>4. Reside or study within any of the 36 Nigerian states or FCT Abuja.</li>
              <li>5. Provide a genuine, clear statement of academic need (minimum 30 characters).</li>
              <li>6. Submit only one application per student for one support track (Laptop or ₦175,000 Grant).</li>
            </ul>
          </div>

          <div className="p-6 rounded-2xl border border-[#DDE7E1] bg-[#F8FAF9] space-y-4">
            <h2 className="font-display text-lg font-bold text-[#0E1A14] flex items-center gap-2">
              <XCircle className="w-5 h-5 text-[#B91C1C]" />
              <span>Disqualification Grounds</span>
            </h2>
            <ul className="space-y-3 text-sm text-[#2B3C33] leading-relaxed">
              <li>1. Duplicate applications submitted with the same phone number or WhatsApp number.</li>
              <li>2. Automated bot submissions, spam entries, or falsified institutional records.</li>
              <li>3. Incomplete or gibberish reason statements that do not explain academic need.</li>
              <li>4. Unreachable or invalid Nigerian telephone numbers.</li>
              <li>5. Attempting to apply on behalf of multiple fictitious identities.</li>
            </ul>
          </div>
        </div>

        <div className="p-6 rounded-2xl border border-[#DDE7E1] bg-[#F2F7F4] space-y-2">
          <h3 className="font-display text-base font-semibold text-[#0E1A14]">
            Note on Matriculation Numbers
          </h3>
          <p className="text-sm text-[#2B3C33] leading-relaxed">
            Newly admitted 100 Level or ND 1 / NCE 1 students awaiting official matriculation numbers
            may leave the Matric Number field blank. If you already have an assigned matric number,
            please include it to assist institutional verification if selected.
          </p>
        </div>

        <div>
          <button
            type="button"
            onClick={() => onNavigate('/register')}
            className="inline-flex items-center gap-2 min-h-[48px] px-6 py-3 rounded-xl bg-[#0A6838] hover:bg-[#07502B] text-white font-semibold text-sm transition-colors"
          >
            <span>I Meet These Criteria — Register</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

export function HowItWorksPage({ onNavigate }: InfoPageProps) {
  const steps = [
    {
      num: '01',
      title: 'Single-Entry Form Submission',
      body: 'You complete all required academic and contact fields, solve the quick human-verification check, and submit once. Our server normalizes your Nigerian phone numbers and assigns an idempotency guard so double-clicks cannot create duplicate records.',
    },
    {
      num: '02',
      title: 'Database Insertion & Waitlist Reference',
      body: 'Only after PostgreSQL confirms the row has been saved with status "pending" does the portal display Registration Successful and your unique Application Reference (for example, HMG-2026-XXXXXXXX).',
    },
    {
      num: '03',
      title: 'Voluntary Sharing (Zero Odds Impact)',
      body: 'After confirmation, you may optionally share the portal link with fellow Nigerian students via WhatsApp, Facebook, Telegram, or Copy Link. Sharing is strictly voluntary and has zero mathematical effect on random selection.',
    },
    {
      num: '04',
      title: 'Eligibility Validation & 1,000-Recipient Random Draw',
      body: 'Authorized administrators verify eligibility and execute a server-side transactional database function protected by an exclusive advisory lock. Exactly 1,000 eligible pending applicants are selected uniformly at random, recorded in an immutable audit log, and blocked from repeat selection.',
    },
  ];

  return (
    <div>
      <PageHeader
        kicker="Selection Protocol"
        title="How HELPMORE GLOBAL processes and selects 1,000 recipients."
        description="Every step from application submission to random selection is built to prevent duplicates, protect student privacy, and eliminate manual manipulation."
      />

      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-8">
        <div className="space-y-4">
          {steps.map((step) => (
            <div
              key={step.num}
              className="p-6 rounded-2xl border border-[#DDE7E1] bg-white flex flex-col sm:flex-row gap-4 sm:gap-6"
            >
              <div className="font-mono text-sm font-medium text-[#0A6838] tabular-nums shrink-0">
                Step {step.num}
              </div>
              <div className="space-y-1.5">
                <h2 className="font-display text-lg font-bold text-[#0E1A14]">{step.title}</h2>
                <p className="text-sm text-[#4A5D52] leading-relaxed">{step.body}</p>
              </div>
            </div>
          ))}
        </div>

        <div className="pt-2">
          <button
            type="button"
            onClick={() => onNavigate('/register')}
            className="inline-flex items-center gap-2 min-h-[48px] px-6 py-3 rounded-xl bg-[#0A6838] hover:bg-[#07502B] text-white font-semibold text-sm transition-colors"
          >
            <span>Start Your Application</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

const FAQ_ITEMS = [
  {
    q: 'Does it cost any money to register for HELPMORE GLOBAL?',
    a: 'No. Application is 100% free. Do not pay anyone claiming to fast-track your application, sell slots, or process disbursement fees.',
  },
  {
    q: 'Does sharing the link on WhatsApp or Facebook increase my chances?',
    a: 'No. Sharing after registration is completely voluntary. Every eligible pending applicant in the database receives an equal, uniform probability during the server-side random selection of 1,000 recipients.',
  },
  {
    q: 'Can I apply without a Matriculation Number?',
    a: 'Yes. The Matric Number field is optional so freshly admitted students awaiting matriculation can still apply. All other fields are mandatory.',
  },
  {
    q: 'Can I apply for both a Laptop and the ₦175,000 Grant?',
    a: 'No. Each applicant must choose one track—either Laptop or ₦175,000 Grant—and duplicate registrations using the same phone or WhatsApp number are blocked.',
  },
  {
    q: 'How will I know my registration actually succeeded?',
    a: 'The portal only displays Registration Successful after your application has been confirmed saved in the PostgreSQL database, accompanied by your unique application_ref and Confirmed Pending Waitlist status.',
  },
  {
    q: 'Who can view my phone number and personal details?',
    a: 'Database Row Level Security (RLS) restricts public access to INSERT only. Only authenticated, verified HELPMORE GLOBAL administrators can query applicant records for eligibility review, random selection, and recipient outreach.',
  },
];

export function FaqPage({ onNavigate }: InfoPageProps) {
  const [openIndex, setOpenIndex] = useState<number | null>(0);

  return (
    <div>
      <PageHeader
        kicker="Frequently Asked Questions"
        title="Clear answers about registration, fairness, and data security."
        description="Everything Nigerian tertiary students need to know before submitting an application."
      />

      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-6">
        <div className="divide-y divide-[#DDE7E1] border border-[#DDE7E1] rounded-2xl bg-white overflow-hidden">
          {FAQ_ITEMS.map((item, idx) => {
            const isOpen = openIndex === idx;
            return (
              <div key={item.q}>
                <button
                  type="button"
                  onClick={() => setOpenIndex(isOpen ? null : idx)}
                  aria-expanded={isOpen}
                  className="w-full min-h-[56px] px-5 py-4 text-left flex items-center justify-between gap-4 hover:bg-[#F8FAF9] transition-colors"
                >
                  <span className="font-display text-sm sm:text-base font-semibold text-[#0E1A14]">
                    {item.q}
                  </span>
                  {isOpen ? (
                    <ChevronUp className="w-4 h-4 text-[#0A6838] shrink-0" />
                  ) : (
                    <ChevronDown className="w-4 h-4 text-[#4A5D52] shrink-0" />
                  )}
                </button>
                {isOpen && (
                  <div className="px-5 pb-5 text-sm text-[#4A5D52] leading-relaxed">
                    {item.a}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="pt-2">
          <button
            type="button"
            onClick={() => onNavigate('/register')}
            className="inline-flex items-center gap-2 min-h-[48px] px-6 py-3 rounded-xl bg-[#0A6838] hover:bg-[#07502B] text-white font-semibold text-sm transition-colors"
          >
            <span>Go to Registration Form</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}

export function PrivacyPage({ onNavigate }: InfoPageProps) {
  return (
    <div>
      <PageHeader
        kicker="Privacy Policy"
        title="How HELPMORE GLOBAL collects, stores, and protects student data."
        description="Aligned with Nigerian Data Protection Act (NDPA) principles of purpose limitation, data minimization, and access control."
      />

      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-8 text-sm sm:text-base text-[#2B3C33] leading-relaxed">
        <section className="space-y-2">
          <h2 className="font-display text-lg font-bold text-[#0E1A14] flex items-center gap-2">
            <Shield className="w-4 h-4 text-[#0A6838]" />
            <span>1. Information We Collect</span>
          </h2>
          <p>
            When you submit the registration form, we collect your Full Name, School, optional
            Matric Number, Course, Academic Level, Phone Number, WhatsApp Number, State, Support
            Choice (Laptop or ₦175,000 Grant), and Statement of Need.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-lg font-bold text-[#0E1A14]">
            2. Purpose of Processing
          </h2>
          <p>
            Your information is used strictly to verify applicant eligibility, prevent duplicate
            entries, conduct the random selection of 1,000 recipients, and contact selected
            recipients. We never sell or rent applicant data to third-party marketers.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-lg font-bold text-[#0E1A14]">
            3. Technical Access Controls
          </h2>
          <p>
            Applicant records are stored in PostgreSQL with Row Level Security (RLS) enabled.
            Public browser sessions are restricted to inserting new applications only and cannot
            read, query, or modify existing student records. Only authenticated, authorized
            administrators may review records or trigger selection draws, and all privileged actions
            are written to an audit log.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-lg font-bold text-[#0E1A14]">
            4. Data Retention & Correction
          </h2>
          <p>
            Applicant records are retained only for the duration of the program cycle and audit
            verification period, after which non-selected records may be purged or anonymized.
          </p>
        </section>

        <div className="pt-2">
          <button
            type="button"
            onClick={() => onNavigate('/terms')}
            className="text-sm font-semibold text-[#0A6838] hover:underline"
          >
            Read Terms of Service →
          </button>
        </div>
      </div>
    </div>
  );
}

export function TermsPage({ onNavigate }: InfoPageProps) {
  return (
    <div>
      <PageHeader
        kicker="Terms of Service"
        title="Program participation terms and selection rules."
        description="By submitting an application to HELPMORE GLOBAL, you agree to the rules governing fairness, accuracy, and selection."
      />

      <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-14 space-y-8 text-sm sm:text-base text-[#2B3C33] leading-relaxed">
        <section className="space-y-2">
          <h2 className="font-display text-lg font-bold text-[#0E1A14]">
            1. Truthful Representation
          </h2>
          <p>
            You confirm that all academic and contact details submitted are accurate and belong to
            you. Selected recipients may be required to present institutional verification (such as
            a valid student ID or admission letter) before support fulfillment.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-lg font-bold text-[#0E1A14]">
            2. One Entry Per Applicant
          </h2>
          <p>
            Submitting multiple applications using different phone numbers, aliases, or automated
            scripts violates these terms and results in disqualification across all associated
            entries.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-lg font-bold text-[#0E1A14]">
            3. Random Selection & No Guarantee of Award
          </h2>
          <p>
            Receiving an application reference confirms placement on the Pending Waitlist only.
            Support is awarded to exactly 1,000 eligible pending applicants per selection batch
            through a random database draw. Voluntary sharing of the website never increases or
            decreases selection probability.
          </p>
        </section>

        <section className="space-y-2">
          <h2 className="font-display text-lg font-bold text-[#0E1A14]">
            4. Zero Application Fee
          </h2>
          <p>
            HELPMORE GLOBAL charges no registration or processing fee. Any third party soliciting
            payment in exchange for selection is acting fraudulently.
          </p>
        </section>

        <div className="pt-2">
          <button
            type="button"
            onClick={() => onNavigate('/register')}
            className="inline-flex items-center gap-2 min-h-[48px] px-6 py-3 rounded-xl bg-[#0A6838] hover:bg-[#07502B] text-white font-semibold text-sm transition-colors"
          >
            <span>Accept & Proceed to Registration</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      </div>
    </div>
  );
}
