import React, { useState } from 'react';
import { ArrowRight, CheckCircle2, GraduationCap, Laptop, ShieldCheck, Wallet } from 'lucide-react';
import type { AppRoute } from '../types/app';

interface HomePageProps {
  onNavigate: (route: AppRoute) => void;
}

export function HomePage({ onNavigate }: HomePageProps) {
  const [heroImgFailed, setHeroImgFailed] = useState(false);
  const [trackImgFailed, setTrackImgFailed] = useState(false);

  const handleLink = (e: React.MouseEvent, route: AppRoute) => {
    e.preventDefault();
    onNavigate(route);
  };

  return (
    <div>
      {/* 1. Hero Section */}
      <section className="border-b border-[#DDE7E1] bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-16 lg:py-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center space-y-6">
              <div className="flex flex-wrap items-center gap-2 text-xs font-medium text-[#0A6838]">
                <span>Nigeria Tertiary Student Support</span>
                <span aria-hidden="true">·</span>
                <span>Laptop or ₦175,000 Grant</span>
                <span aria-hidden="true">·</span>
                <span>Free Registration</span>
              </div>

              <h1
                className="font-display font-bold tracking-tight text-[#0E1A14] leading-[1.08]"
                style={{ fontSize: 'clamp(2.25rem, 4vw, 3.6rem)', textWrap: 'balance' }}
              >
                Practical Study Support for Nigerian Tertiary Students.
              </h1>

              <p className="text-base sm:text-lg text-[#4A5D52] leading-relaxed max-w-xl">
                HELPMORE GLOBAL invites verified students in Nigerian universities, polytechnics,
                and colleges of education to apply once for either a study laptop or a ₦175,000
                educational grant. Exactly 1,000 eligible pending applicants are selected through
                an auditable random draw.
              </p>

              <div className="flex flex-col sm:flex-row items-stretch sm:items-center gap-3 pt-1">
                <a
                  href="/register"
                  onClick={(e) => handleLink(e, '/register')}
                  className="inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-3 rounded-xl bg-[#0A6838] hover:bg-[#07502B] text-white font-semibold text-sm sm:text-base transition-colors duration-150 whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A6838]"
                >
                  <span>Start Free Application</span>
                  <ArrowRight className="w-4 h-4 shrink-0" />
                </a>

                <a
                  href="/eligibility"
                  onClick={(e) => handleLink(e, '/eligibility')}
                  className="inline-flex items-center justify-center min-h-[48px] px-5 py-3 rounded-xl border border-[#DDE7E1] bg-white hover:bg-[#F2F7F4] text-[#0E1A14] font-medium text-sm sm:text-base transition-colors duration-150 whitespace-nowrap"
                >
                  Review Eligibility Criteria
                </a>
              </div>

              <p className="text-xs text-[#4A5D52]">
                No application fee · One entry per student · Sharing never alters draw odds
              </p>
            </div>

            <div className="lg:col-span-6">
              <div className="h-full min-h-[260px] sm:min-h-[340px] rounded-2xl overflow-hidden border border-[#DDE7E1] bg-[#F2F7F4]">
                {!heroImgFailed ? (
                  <img
                    src="/src/assets/images/hero_nigerian_students_1795773457534.jpg"
                    alt="Nigerian university students studying together with a laptop on campus"
                    referrerPolicy="no-referrer"
                    onError={() => setHeroImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full min-h-[300px] flex flex-col items-center justify-center p-8 text-center bg-gradient-to-br from-[#F2F7F4] to-[#E8F5EE]">
                    <GraduationCap className="w-12 h-12 text-[#0A6838] mb-3" />
                    <p className="font-display text-lg font-semibold text-[#0E1A14]">
                      HELPMORE GLOBAL Student Support
                    </p>
                    <p className="text-sm text-[#4A5D52] mt-1 max-w-sm">
                      Laptop and ₦175,000 Grant registration for accredited Nigerian tertiary
                      institutions.
                    </p>
                  </div>
                )}
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 2. Key Program Metrics Strip (Honest, verifiable program parameters) */}
      <section className="border-b border-[#DDE7E1] bg-[#F8FAF9]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-6">
            <div>
              <p className="text-xs font-medium text-[#4A5D52]">Cohort Selection Size</p>
              <p className="font-display text-2xl sm:text-3xl font-bold text-[#0E1A14] tabular-nums mt-1">
                1,000
              </p>
              <p className="text-xs text-[#4A5D52] mt-1">Eligible students per draw</p>
            </div>

            <div>
              <p className="text-xs font-medium text-[#4A5D52]">Cash Grant Option</p>
              <p className="font-display text-2xl sm:text-3xl font-bold text-[#0A6838] tabular-nums mt-1">
                ₦175,000
              </p>
              <p className="text-xs text-[#4A5D52] mt-1">Direct study grant track</p>
            </div>

            <div>
              <p className="text-xs font-medium text-[#4A5D52]">Hardware Option</p>
              <p className="font-display text-2xl sm:text-3xl font-bold text-[#0E1A14] mt-1">
                Laptop
              </p>
              <p className="text-xs text-[#4A5D52] mt-1">Academic computing track</p>
            </div>

            <div>
              <p className="text-xs font-medium text-[#4A5D52]">Registration Fee</p>
              <p className="font-display text-2xl sm:text-3xl font-bold text-[#0E1A14] tabular-nums mt-1">
                ₦0
              </p>
              <p className="text-xs text-[#4A5D52] mt-1">Strictly free to apply</p>
            </div>
          </div>
        </div>
      </section>

      {/* 3. Support Tracks Section */}
      <section className="py-12 sm:py-16 lg:py-20 bg-white border-b border-[#DDE7E1]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            <div className="lg:col-span-5">
              <div className="rounded-2xl overflow-hidden border border-[#DDE7E1] bg-[#F2F7F4] aspect-[4/3]">
                {!trackImgFailed ? (
                  <img
                    src="/src/assets/images/grant_support_study_1795773458623.jpg"
                    alt="Laptop and textbooks arranged on a student desk"
                    referrerPolicy="no-referrer"
                    onError={() => setTrackImgFailed(true)}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center p-8 text-center bg-[#F2F7F4]">
                    <Laptop className="w-10 h-10 text-[#0A6838] mb-2" />
                    <p className="text-sm font-medium text-[#0E1A14]">
                      Two Direct Support Tracks
                    </p>
                  </div>
                )}
              </div>
            </div>

            <div className="lg:col-span-7 space-y-6">
              <div>
                <p className="text-xs font-semibold text-[#0A6838]">Two Support Tracks</p>
                <h2
                  className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0E1A14] mt-1"
                  style={{ textWrap: 'balance' }}
                >
                  Choose the support option that fits your current coursework.
                </h2>
                <p className="text-sm sm:text-base text-[#4A5D52] mt-2 leading-relaxed">
                  Each applicant selects one support option during registration. You cannot switch
                  tracks or submit a second form using another phone number.
                </p>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                <div className="p-5 rounded-xl border border-[#DDE7E1] bg-[#F8FAF9] space-y-2.5">
                  <div className="w-9 h-9 rounded-lg bg-[#E8F5EE] text-[#0A6838] flex items-center justify-center">
                    <Laptop className="w-5 h-5" />
                  </div>
                  <h3 className="font-display text-lg font-semibold text-[#0E1A14]">
                    Track A: Study Laptop
                  </h3>
                  <p className="text-sm text-[#4A5D52] leading-relaxed">
                    Designed for students needing reliable computing hardware for research, coding,
                    design, CAD, or thesis writing.
                  </p>
                </div>

                <div className="p-5 rounded-xl border border-[#DDE7E1] bg-[#F8FAF9] space-y-2.5">
                  <div className="w-9 h-9 rounded-lg bg-[#E8F5EE] text-[#0A6838] flex items-center justify-center">
                    <Wallet className="w-5 h-5" />
                  </div>
                  <h3 className="font-display text-lg font-semibold text-[#0E1A14]">
                    Track B: ₦175,000 Grant
                  </h3>
                  <p className="text-sm text-[#4A5D52] leading-relaxed">
                    Intended to offset tuition, laboratory materials, textbooks, examination fees,
                    or essential academic living costs.
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* 4. 4-Step Process Overview */}
      <section className="py-12 sm:py-16 lg:py-20 bg-[#F8FAF9] border-b border-[#DDE7E1]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-10">
            <p className="text-xs font-semibold text-[#0A6838]">Transparent Process</p>
            <h2
              className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0E1A14] mt-1"
              style={{ textWrap: 'balance' }}
            >
              How applications move from submission to random selection.
            </h2>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6">
            <div className="p-5 rounded-xl bg-white border border-[#DDE7E1] space-y-2">
              <p className="font-mono text-xs font-medium text-[#0A6838] tabular-nums">01</p>
              <h3 className="font-display text-base font-semibold text-[#0E1A14]">
                Complete Registration
              </h3>
              <p className="text-sm text-[#4A5D52] leading-relaxed">
                Submit your academic institution, course, level, Nigerian phone and WhatsApp
                numbers, state, support choice, and need statement.
              </p>
            </div>

            <div className="p-5 rounded-xl bg-white border border-[#DDE7E1] space-y-2">
              <p className="font-mono text-xs font-medium text-[#0A6838] tabular-nums">02</p>
              <h3 className="font-display text-base font-semibold text-[#0E1A14]">
                Receive Verified Reference
              </h3>
              <p className="text-sm text-[#4A5D52] leading-relaxed">
                Once confirmed in the PostgreSQL database, you receive a unique application
                reference and Pending Waitlist confirmation.
              </p>
            </div>

            <div className="p-5 rounded-xl bg-white border border-[#DDE7E1] space-y-2">
              <p className="font-mono text-xs font-medium text-[#0A6838] tabular-nums">03</p>
              <h3 className="font-display text-base font-semibold text-[#0E1A14]">
                Eligibility & Deduplication
              </h3>
              <p className="text-sm text-[#4A5D52] leading-relaxed">
                Database constraints enforce one application per phone/WhatsApp number, and records
                are verified for completeness prior to selection.
              </p>
            </div>

            <div className="p-5 rounded-xl bg-white border border-[#DDE7E1] space-y-2">
              <p className="font-mono text-xs font-medium text-[#0A6838] tabular-nums">04</p>
              <h3 className="font-display text-base font-semibold text-[#0E1A14]">
                Auditable 1,000-Student Draw
              </h3>
              <p className="text-sm text-[#4A5D52] leading-relaxed">
                A locked server-side database transaction selects exactly 1,000 eligible pending
                applicants at random with permanent audit logging.
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* 5. Fair Selection Guarantee + Bottom CTA */}
      <section className="py-12 sm:py-16 bg-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8">
          <div className="rounded-2xl border border-[#DDE7E1] bg-[#F2F7F4] p-6 sm:p-10 flex flex-col lg:flex-row lg:items-center justify-between gap-8">
            <div className="space-y-3 max-w-2xl">
              <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#0A6838]">
                <ShieldCheck className="w-4 h-4" />
                <span>Equal-Odds Selection Guarantee</span>
              </div>
              <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-[#0E1A14]">
                Ready to submit your HELPMORE GLOBAL application?
              </h2>
              <ul className="space-y-1.5 text-sm text-[#2B3C33] pt-1">
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#0A6838] shrink-0 mt-0.5" />
                  <span>No payment, processing fee, or referral quota is ever required.</span>
                </li>
                <li className="flex items-start gap-2">
                  <CheckCircle2 className="w-4 h-4 text-[#0A6838] shrink-0 mt-0.5" />
                  <span>
                    Voluntary social sharing after registration has zero effect on random draw
                    probability.
                  </span>
                </li>
              </ul>
            </div>

            <div className="flex flex-col sm:flex-row lg:flex-col gap-3 shrink-0">
              <a
                href="/register"
                onClick={(e) => handleLink(e, '/register')}
                className="inline-flex items-center justify-center gap-2 min-h-[48px] px-6 py-3 rounded-xl bg-[#0A6838] hover:bg-[#07502B] text-white font-semibold text-sm sm:text-base transition-colors whitespace-nowrap"
              >
                <span>Apply for Support</span>
                <ArrowRight className="w-4 h-4" />
              </a>
              <a
                href="/how-it-works"
                onClick={(e) => handleLink(e, '/how-it-works')}
                className="inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 rounded-xl border border-[#DDE7E1] bg-white hover:bg-[#F8FAF9] text-[#0E1A14] text-sm font-medium transition-colors whitespace-nowrap"
              >
                Read Selection Rules
              </a>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}
