import React from 'react';

export type NavSection = 'library' | 'studio' | 'labs' | 'progress';

interface HeaderProps {
  onNavigate: (section: NavSection) => void;
  onUploadAction: () => void;
  activeView: 'library' | 'workspace' | 'progress';
}

export const Header: React.FC<HeaderProps> = ({
  onNavigate,
  onUploadAction,
  activeView,
}) => {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white/95 backdrop-blur-sm">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-3.5">
        {/* Zone 1: Single text element wordmark */}
        <button
          type="button"
          onClick={() => onNavigate('library')}
          className="font-display text-lg font-bold tracking-tight text-slate-900 whitespace-nowrap shrink-0 hover:text-blue-700 transition-colors focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-blue-700 cursor-pointer"
        >
          FolioCourse
        </button>

        {/* Zone 2: Clean single-line text nav links */}
        <nav
          aria-label="Primary Navigation"
          className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-600"
        >
          <button
            type="button"
            onClick={() => onNavigate('studio')}
            className="whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent hover:border-slate-300 hover:text-slate-900 transition-colors cursor-pointer"
          >
            PDF Studio
          </button>
          <button
            type="button"
            onClick={() => onNavigate('library')}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
              activeView === 'library'
                ? 'border-blue-700 text-slate-900 font-semibold'
                : 'border-transparent hover:border-slate-300 hover:text-slate-900'
            }`}
          >
            Course Library
          </button>
          <button
            type="button"
            onClick={() => onNavigate('labs')}
            className="whitespace-nowrap shrink-0 py-1 border-b-2 border-transparent hover:border-slate-300 hover:text-slate-900 transition-colors cursor-pointer"
          >
            Interactive Labs
          </button>
          <button
            type="button"
            onClick={() => onNavigate('progress')}
            className={`whitespace-nowrap shrink-0 py-1 border-b-2 transition-colors cursor-pointer ${
              activeView === 'progress'
                ? 'border-blue-700 text-slate-900 font-semibold'
                : 'border-transparent hover:border-slate-300 hover:text-slate-900'
            }`}
          >
            Progress
          </button>
        </nav>

        {/* Zone 3: Single primary CTA */}
        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onUploadAction}
            className="rounded-lg bg-blue-700 px-4 py-2 text-xs font-semibold text-white hover:bg-blue-800 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-700 cursor-pointer"
          >
            Upload PDF
          </button>
        </div>
      </div>
    </header>
  );
};
