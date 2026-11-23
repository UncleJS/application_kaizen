import { GuideBadges, GuideToc, GuideHeader, GuideLicenseFooter, ReadingTime } from '@/components/guide/guide-layout'
import { Link } from 'react-router-dom'

const tocItems = [
  { id: 'overview',           label: '1. Introduction to Toyota Production System' },
  { id: 'two-pillars',        label: '2. The Two Pillars: JIT & Jidoka' },
  { id: 'kaizen',             label: '3. Kaizen: The Philosophy' },
  { id: 'three-ms',           label: '4. The Three Ms: Muda, Muri, Mura' },
  { id: 'vsm',                label: '5. Value Stream Mapping' },
  { id: 'five-s',             label: '6. 5S: Workplace Organisation' },
  { id: 'a3',                 label: '7. A3 Problem Solving' },
  { id: 'standard-work',      label: '8. Standard Work & Visual Management' },
  { id: 'kpis',               label: '9. KPIs and Measurement for Lean' },
  { id: 'putting-it-together', label: '10. Putting It Together: Running a Kaizen Event' },
]

export default function GuidePage() {
  return (
    <main className="max-w-4xl mx-auto px-6 py-12">
      <GuideHeader>
        <Link to="/dashboard" className="text-xs text-foreground hover:text-primary">
          ← Dashboard
        </Link>
      </GuideHeader>
      <GuideBadges _section="index" />
      <h1 className="text-4xl font-bold mb-2">Toyota Production System & Kaizen</h1>
      <p className="text-foreground text-lg mb-6">
        A complete guide to understanding and applying TPS principles — and the tools in this application to put them into practice.
      </p>
      <ReadingTime minutes={3} />
      <GuideToc items={tocItems} basePath="/guide" />

      <section className="prose prose-invert max-w-none space-y-6">
        <p>
          This guide is designed for any organisation — manufacturing, services, or knowledge work —
          that wants to build a genuine culture of continuous improvement. It does not assume a
          factory floor. The principles of the Toyota Production System apply wherever work is done:
          wherever there are processes, there is waste; wherever there is waste, there is opportunity.
        </p>
        <p>
          The guide is organised in the order that understanding builds. Start with the system itself,
          then understand its two structural pillars, then the philosophy of kaizen that animates both.
          From there, each subsequent section introduces a practice or tool that makes the philosophy
          concrete and measurable.
        </p>
        <p>
          Each section is paired with a module in this application. The guide tells you how to think;
          the application gives you the structure to act, track, and prove that your improvements are real.
        </p>

        <h2 className="text-2xl font-semibold mt-10">How to use this guide</h2>
        <p>
          Read the sections in order if you are new to TPS. If you are already familiar, use the
          table of contents to jump to the section most relevant to your current work. Each section
          ends with a <strong>Thinking Pattern</strong> — a single sentence that captures the mental
          model you should carry with you.
        </p>
        <p>
          The guide is also available as exportable MDX files in the <code>docs/</code> directory of
          this repository, licensed under CC BY-SA 4.0. You are free to share, adapt, and build on it
          for any purpose, including commercially, provided you attribute and share alike.
        </p>
      </section>

      <nav className="mt-12 grid grid-cols-1 sm:grid-cols-2 gap-4">
        {tocItems.map((item, i) => (
          <a
            key={item.id}
            href={`/guide/${item.id}`}
            className="block p-4 rounded-lg border border-border bg-card hover:border-primary transition-colors"
          >
            <span className="text-xs text-foreground">Section {i + 1}</span>
            <p className="font-medium mt-1">{item.label.replace(/^\d+\.\s/, '')}</p>
          </a>
        ))}
      </nav>

      <GuideLicenseFooter />
    </main>
  )
}
