'use client'

import { getDictionary, type Locale } from '@/lib/i18n'

export default function AboutHero({ locale = 'en' }: { locale?: Locale }) {
  const t = getDictionary(locale).about.hero

  return (
    <section
      id="hero"
      className="relative flex w-full justify-center overflow-hidden bg-noprob-bg px-6 pt-[100px] pb-16 min-[810px]:py-24"
    >
      <div className="relative z-10 mx-auto flex w-full max-w-[800px] flex-col items-center text-center">
        {/* Trust line */}
        <div className="mb-6 flex flex-col items-center gap-1">
          <p className="font-sans text-[12px] font-medium leading-[1.4em] tracking-[-0.04em] text-noprob-dark">
            {t.trustLabel}
          </p>
        </div>

        {/* Heading */}
        <h1 className="text-np-hero text-noprob-text">
          {t.h1pre}<em className="font-serif italic font-normal">{t.h1em}</em>
        </h1>

        {/* Description */}
        <div className="mt-8 flex flex-col gap-6">
          <p className="font-sans text-[18px] font-medium leading-[1.4em] tracking-[-0.02em] text-noprob-text">
            {t.body1}
          </p>
          <p className="font-sans text-[18px] font-medium leading-[1.4em] tracking-[-0.02em] text-noprob-text">
            {t.body2}
          </p>
        </div>
      </div>
    </section>
  )
}
