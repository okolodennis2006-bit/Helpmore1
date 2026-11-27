import React, { useState } from 'react';
import { Check, CheckCircle2, Copy, Share2, ShieldCheck } from 'lucide-react';
import type { AppRoute, ConfirmedApplicantReceipt } from '../types/app';

interface RegistrationSuccessPageProps {
  receipt: ConfirmedApplicantReceipt | null;
  onNavigate: (route: AppRoute) => void;
}

export function RegistrationSuccessPage({ receipt, onNavigate }: RegistrationSuccessPageProps) {
  const [copied, setCopied] = useState(false);
  const [shareFeedback, setShareFeedback] = useState<string | null>(null);

  if (!receipt) {
    return (
      <div className="max-w-xl mx-auto px-4 sm:px-6 py-16 text-center space-y-4">
        <h1 className="font-display text-2xl font-bold text-[#0E1A14]">
          No Confirmed Registration Receipt Found
        </h1>
        <p className="text-sm text-[#4A5D52]">
          A confirmation receipt is only issued immediately after your application is saved to our
          database.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('/register')}
          className="inline-flex items-center justify-center min-h-[44px] px-5 py-2.5 rounded-xl bg-[#0A6838] text-white text-sm font-semibold hover:bg-[#07502B]"
        >
          Go to Registration Form
        </button>
      </div>
    );
  }

  const shareUrl = typeof window !== 'undefined' ? `${window.location.origin}/` : '';
  const shareMessage = `I just registered for the free HELPMORE GLOBAL Nigerian Student Empowerment portal (Laptop or ₦175,000 Grant). Eligible tertiary students can apply here: ${shareUrl}`;
  const encodedText = encodeURIComponent(shareMessage);
  const encodedUrl = encodeURIComponent(shareUrl);

  const whatsappHref = `https://wa.me/?text=${encodedText}`;
  const facebookHref = `https://www.facebook.com/sharer/sharer.php?u=${encodedUrl}`;
  const telegramHref = `https://t.me/share/url?url=${encodedUrl}&text=${encodeURIComponent(
    'Apply for HELPMORE GLOBAL Nigerian Student Empowerment (Laptop or ₦175,000 Grant).'
  )}`;

  const handleCopyLink = async () => {
    try {
      await navigator.clipboard.writeText(shareUrl);
      setCopied(true);
      setShareFeedback('Portal link copied to clipboard.');
      setTimeout(() => setCopied(false), 2500);
    } catch {
      setShareFeedback('Copy failed. Please copy the address directly from your browser bar.');
    }
  };

  const handleNativeShare = async () => {
    if (typeof navigator !== 'undefined' && typeof navigator.share === 'function') {
      try {
        await navigator.share({
          title: 'HELPMORE GLOBAL — Student Empowerment',
          text: 'Free application for Nigerian tertiary students (Laptop or ₦175,000 Grant).',
          url: shareUrl,
        });
        setShareFeedback('Shared via your device share sheet.');
      } catch {
        // User cancelled native share sheet
      }
    } else {
      await handleCopyLink();
    }
  };

  return (
    <div className="max-w-3xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-16 space-y-8">
      {/* Confirmed Success Banner */}
      <div className="p-6 sm:p-8 rounded-2xl border border-[#0A6838]/30 bg-[#F2F7F4] space-y-5">
        <div className="flex items-start gap-3">
          <CheckCircle2 className="w-7 h-7 text-[#0A6838] shrink-0 mt-0.5" />
          <div className="space-y-1">
            <p className="text-xs font-semibold text-[#0A6838]">Database Insertion Confirmed</p>
            <h1 className="font-display text-2xl sm:text-3xl font-bold text-[#0E1A14]">
              Registration Successful
            </h1>
            <p className="text-sm text-[#2B3C33]">
              Your application has been saved and placed on the{' '}
              <strong className="font-semibold text-[#0E1A14]">Pending Waitlist</strong> for the
              1,000-recipient random selection pool.
            </p>
          </div>
        </div>

        {/* Receipt Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-4 border-t border-[#DDE7E1] bg-white rounded-xl p-5">
          <div>
            <p className="text-xs text-[#4A5D52]">Application Reference</p>
            <p className="font-mono text-lg font-medium text-[#0A6838] tabular-nums mt-0.5">
              {receipt.application_ref}
            </p>
          </div>

          <div>
            <p className="text-xs text-[#4A5D52]">Waitlist Status</p>
            <p className="text-sm font-semibold text-[#B45309] mt-1">
              Pending Waitlist · Eligible Pool
            </p>
          </div>

          <div>
            <p className="text-xs text-[#4A5D52]">Applicant Name</p>
            <p className="text-sm font-medium text-[#0E1A14] mt-0.5">{receipt.full_name}</p>
          </div>

          <div>
            <p className="text-xs text-[#4A5D52]">Selected Track</p>
            <p className="text-sm font-medium text-[#0E1A14] mt-0.5">{receipt.choice}</p>
          </div>

          <div className="sm:col-span-2">
            <p className="text-xs text-[#4A5D52]">Institution</p>
            <p className="text-sm font-medium text-[#0E1A14] mt-0.5">{receipt.school}</p>
          </div>
        </div>

        <p className="text-xs text-[#4A5D52]">
          Save or screenshot your Application Reference (<span className="font-mono">{receipt.application_ref}</span>).
          Do not submit a second application.
        </p>
      </div>

      {/* Voluntary Sharing Section */}
      <div className="p-6 sm:p-8 rounded-2xl border border-[#DDE7E1] bg-white space-y-5">
        <div className="space-y-1.5">
          <h2 className="font-display text-lg font-bold text-[#0E1A14]">
            Voluntary Sharing with Fellow Students
          </h2>
          <p className="text-sm text-[#4A5D52]">
            If you know other Nigerian tertiary students who may benefit, you can share the portal
            link below.
          </p>
        </div>

        <div className="p-3.5 rounded-xl bg-[#F8FAF9] border border-[#DDE7E1] flex items-start gap-2.5 text-xs sm:text-sm text-[#0E1A14]">
          <ShieldCheck className="w-4 h-4 text-[#0A6838] shrink-0 mt-0.5" />
          <p>
            <strong>Fairness Notice:</strong> Sharing is completely voluntary and{' '}
            <strong>never affects your random selection chances</strong>. Every eligible pending
            applicant has identical odds.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          <a
            href={whatsappHref}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[44px] px-4 py-2.5 rounded-xl border border-[#DDE7E1] bg-white hover:bg-[#F2F7F4] text-sm font-medium text-[#0E1A14] inline-flex items-center justify-center gap-2 transition-colors"
          >
            <span>Share on WhatsApp</span>
          </a>

          <a
            href={facebookHref}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[44px] px-4 py-2.5 rounded-xl border border-[#DDE7E1] bg-white hover:bg-[#F2F7F4] text-sm font-medium text-[#0E1A14] inline-flex items-center justify-center gap-2 transition-colors"
          >
            <span>Share on Facebook</span>
          </a>

          <a
            href={telegramHref}
            target="_blank"
            rel="noopener noreferrer"
            className="min-h-[44px] px-4 py-2.5 rounded-xl border border-[#DDE7E1] bg-white hover:bg-[#F2F7F4] text-sm font-medium text-[#0E1A14] inline-flex items-center justify-center gap-2 transition-colors"
          >
            <span>Share on Telegram</span>
          </a>

          <button
            type="button"
            onClick={() => void handleNativeShare()}
            className="min-h-[44px] px-4 py-2.5 rounded-xl border border-[#DDE7E1] bg-white hover:bg-[#F2F7F4] text-sm font-medium text-[#0E1A14] inline-flex items-center justify-center gap-2 transition-colors"
          >
            <Share2 className="w-4 h-4 text-[#0A6838]" />
            <span>Device Share</span>
          </button>

          <button
            type="button"
            onClick={() => void handleCopyLink()}
            className="min-h-[44px] px-4 py-2.5 rounded-xl bg-[#0A6838] hover:bg-[#07502B] text-white text-sm font-medium inline-flex items-center justify-center gap-2 transition-colors sm:col-span-2 lg:col-span-2"
          >
            {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
            <span>{copied ? 'Link Copied' : 'Copy Registration Link'}</span>
          </button>
        </div>

        {shareFeedback && <p className="text-xs text-[#0A6838]">{shareFeedback}</p>}
      </div>

      <div className="flex justify-center">
        <button
          type="button"
          onClick={() => onNavigate('/')}
          className="min-h-[44px] px-5 py-2.5 rounded-xl border border-[#DDE7E1] text-sm font-medium text-[#0E1A14] hover:bg-[#F8FAF9]"
        >
          Return to Home
        </button>
      </div>
    </div>
  );
}
