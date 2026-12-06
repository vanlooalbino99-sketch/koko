'use client';

import { useSearchParams } from 'next/navigation';
import { FlaskConical } from 'lucide-react';
import { exitDemoAction } from '@/app/actions/auth';

type Text = { bannerTitle: string; bannerText: string; bannerReadOnly: string; bannerSignup: string; bannerExit: string };

// Bandeau de la visite de démo, toujours visible : les données sont fictives et rien n'est enregistré.
export function DemoBanner({ text }: { text: Text }) {
  const refused = useSearchParams().get('demo') === 'lecture-seule';
  return (
    <>
      <div aria-hidden="true" className="h-24 sm:hidden" />
      <aside
        role="status"
        className={`fixed inset-x-4 bottom-4 z-50 flex flex-wrap items-center gap-x-3 gap-y-2 rounded-2xl border px-4 py-3 text-[13px] shadow-[0_24px_60px_-20px_rgb(52_87_245/0.45)] backdrop-blur-md sm:left-auto sm:max-w-[560px] ${
          refused ? 'border-[#f6d4bd] bg-[#fff7f1]/95 text-[#7a3412]' : 'border-[#e4dafc] bg-white/95 text-[#17172b]'
        }`}
      >
        <FlaskConical className="size-4 shrink-0 text-[#7138e8]" aria-hidden="true" />
        <p className="min-w-0 flex-1">
          <strong className="font-semibold">{text.bannerTitle}</strong>
          <span className="block text-[12px] text-[#4a4a5e]">{refused ? text.bannerReadOnly : text.bannerText}</span>
        </p>
        <form action={exitDemoAction} className="flex gap-2">
          <button
            name="next"
            value="/signup"
            className="h-8 rounded-lg bg-[linear-gradient(100deg,#3457f5,#7138e8)] px-3 text-[12px] font-semibold text-white shadow-[0_8px_18px_-10px_rgb(52_87_245/0.7)] hover:brightness-110"
          >
            {text.bannerSignup}
          </button>
          <button className="h-8 rounded-lg border border-[#ececf3] bg-white px-3 text-[12px] font-medium hover:bg-[#f8f8fc]">{text.bannerExit}</button>
        </form>
      </aside>
    </>
  );
}
