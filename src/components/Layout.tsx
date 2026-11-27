import React, { useState } from 'react';
import { Menu, X } from 'lucide-react';
import type { AppRoute } from '../types/app';

interface LayoutProps {
  currentRoute: AppRoute;
  onNavigate: (route: AppRoute) => void;
  children: React.ReactNode;
}

const PRIMARY_NAV: Array<{ label: string; route: AppRoute }> = [
  { label: 'About', route: '/about' },
  { label: 'Eligibility', route: '/eligibility' },
  { label: 'How It Works', route: '/how-it-works' },
  { label: 'FAQ', route: '/faq' },
];

export function Layout({ currentRoute, onNavigate, children }: LayoutProps) {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const handleNavClick = (e: React.MouseEvent, route: AppRoute) => {
    e.preventDefault();
    setMobileMenuOpen(false);
    onNavigate(route);
  };

  return (
    <div className="min-h-screen flex flex-col bg-white text-[#0E1A14]">
      {/* Top Bar: 3-Zone Contract [Wordmark] — [4-5 single-line nav links] — [1 primary CTA] */}
      <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-[#DDE7E1]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-4 md:gap-8">
          {/* Zone 1: Single-line Wordmark */}
          <a
            href="/"
            onClick={(e) => handleNavClick(e, '/')}
            className="font-display text-lg sm:text-xl font-bold tracking-tight text-[#0A6838] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0A6838]"
          >
            HELPMORE GLOBAL
          </a>

          {/* Zone 2: Desktop Navigation Links */}
          <nav
            aria-label="Primary navigation"
            className="hidden md:flex items-center gap-6 text-sm font-medium text-[#4A5D52]"
          >
            {PRIMARY_NAV.map((item) => {
              const active = currentRoute === item.route;
              return (
                <a
                  key={item.route}
                  href={item.route}
                  onClick={(e) => handleNavClick(e, item.route)}
                  className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors duration-150 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0A6838] ${
                    active
                      ? 'text-[#0A6838] border-[#0A6838] font-semibold'
                      : 'border-transparent hover:text-[#0E1A14] hover:border-[#DDE7E1]'
                  }`}
                >
                  {item.label}
                </a>
              );
            })}
          </nav>

          {/* Zone 3: Single Primary Action + Mobile Menu Trigger */}
          <div className="flex items-center gap-2 shrink-0">
            <a
              href="/register"
              onClick={(e) => handleNavClick(e, '/register')}
              className="inline-flex items-center justify-center min-h-[40px] px-4 py-2 text-sm font-semibold text-white bg-[#0A6838] hover:bg-[#07502B] rounded-lg transition-colors duration-150 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0A6838]"
            >
              Apply Now
            </a>

            <button
              type="button"
              onClick={() => setMobileMenuOpen((prev) => !prev)}
              aria-expanded={mobileMenuOpen}
              aria-label={mobileMenuOpen ? 'Close navigation menu' : 'Open navigation menu'}
              className="md:hidden min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border border-[#DDE7E1] text-[#0E1A14] hover:bg-[#F2F7F4] transition-colors"
            >
              {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
            </button>
          </div>
        </div>

        {/* Mobile Drawer Navigation */}
        {mobileMenuOpen && (
          <nav
            aria-label="Mobile navigation"
            className="md:hidden border-t border-[#DDE7E1] bg-white px-4 py-3 space-y-1"
          >
            <a
              href="/"
              onClick={(e) => handleNavClick(e, '/')}
              className={`flex items-center min-h-[44px] px-3 rounded-lg text-sm font-medium ${
                currentRoute === '/'
                  ? 'bg-[#E8F5EE] text-[#0A6838] font-semibold'
                  : 'text-[#2B3C33] hover:bg-[#F2F7F4]'
              }`}
            >
              Home
            </a>
            {PRIMARY_NAV.map((item) => {
              const active = currentRoute === item.route;
              return (
                <a
                  key={item.route}
                  href={item.route}
                  onClick={(e) => handleNavClick(e, item.route)}
                  className={`flex items-center min-h-[44px] px-3 rounded-lg text-sm font-medium ${
                    active
                      ? 'bg-[#E8F5EE] text-[#0A6838] font-semibold'
                      : 'text-[#2B3C33] hover:bg-[#F2F7F4]'
                  }`}
                >
                  {item.label}
                </a>
              );
            })}
            <a
              href="/privacy"
              onClick={(e) => handleNavClick(e, '/privacy')}
              className="flex items-center min-h-[44px] px-3 rounded-lg text-sm font-medium text-[#4A5D52] hover:bg-[#F2F7F4]"
            >
              Privacy Policy
            </a>
            <a
              href="/terms"
              onClick={(e) => handleNavClick(e, '/terms')}
              className="flex items-center min-h-[44px] px-3 rounded-lg text-sm font-medium text-[#4A5D52] hover:bg-[#F2F7F4]"
            >
              Terms of Service
            </a>
          </nav>
        )}
      </header>

      {/* Main Content */}
      <main className="flex-1">{children}</main>

      {/* Quiet Editorial Footer */}
      <footer className="border-t border-[#DDE7E1] bg-[#F8FAF9]">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 sm:py-12">
          <div className="grid grid-cols-1 md:grid-cols-12 gap-8 pb-8 border-b border-[#DDE7E1]">
            <div className="md:col-span-5 space-y-3">
              <p className="font-display text-lg font-bold text-[#0A6838]">HELPMORE GLOBAL</p>
              <p className="text-sm text-[#4A5D52] max-w-md leading-relaxed">
                A Nigerian student empowerment initiative providing verified tertiary students
                equal-odds access to apply for a study laptop or ₦175,000 educational grant.
                Application is completely free.
              </p>
            </div>

            <div className="md:col-span-3 space-y-2">
              <p className="text-xs font-semibold text-[#0E1A14]">Program</p>
              <ul className="space-y-1.5 text-sm text-[#4A5D52]">
                <li>
                  <a href="/about" onClick={(e) => handleNavClick(e, '/about')} className="hover:text-[#0A6838]">
                    About the Initiative
                  </a>
                </li>
                <li>
                  <a href="/eligibility" onClick={(e) => handleNavClick(e, '/eligibility')} className="hover:text-[#0A6838]">
                    Eligibility Requirements
                  </a>
                </li>
                <li>
                  <a href="/how-it-works" onClick={(e) => handleNavClick(e, '/how-it-works')} className="hover:text-[#0A6838]">
                    How Selection Works
                  </a>
                </li>
                <li>
                  <a href="/register" onClick={(e) => handleNavClick(e, '/register')} className="hover:text-[#0A6838]">
                    Student Registration
                  </a>
                </li>
              </ul>
            </div>

            <div className="md:col-span-4 space-y-2">
              <p className="text-xs font-semibold text-[#0E1A14]">Governance & Legal</p>
              <ul className="space-y-1.5 text-sm text-[#4A5D52]">
                <li>
                  <a href="/faq" onClick={(e) => handleNavClick(e, '/faq')} className="hover:text-[#0A6838]">
                    Frequently Asked Questions
                  </a>
                </li>
                <li>
                  <a href="/privacy" onClick={(e) => handleNavClick(e, '/privacy')} className="hover:text-[#0A6838]">
                    Privacy Policy
                  </a>
                </li>
                <li>
                  <a href="/terms" onClick={(e) => handleNavClick(e, '/terms')} className="hover:text-[#0A6838]">
                    Terms of Service
                  </a>
                </li>
              </ul>
            </div>
          </div>

          <div className="pt-6 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs text-[#4A5D52]">
            <p>© {new Date().getFullYear()} HELPMORE GLOBAL. All rights reserved.</p>
            <p>Zero application fee · Equal random selection odds · Voluntary sharing</p>
          </div>
        </div>
      </footer>
    </div>
  );
}
