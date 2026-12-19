import { createContext, useContext, useState, type ReactNode } from 'react'
import { GuideBadges, GuideToc, GuideHeader, GuideLicenseFooter } from '@/components/guide/guide-layout'
import { Input } from '@/components/ui/input'
import { Link } from 'react-router-dom'

const tocItems = [
  { id: 'part1', label: 'Part 1: Japanese & TPS Origin Terms' },
  { id: 'part2', label: 'Part 2: Lean & Western Terms' },
  { id: 'part3', label: 'Part 3: Application-Specific Terms' },
]

const GlossarySearchContext = createContext('')

function nodeText(node: ReactNode): string {
  if (node == null || typeof node === 'boolean') return ''
  if (typeof node === 'string' || typeof node === 'number') return String(node)
  if (Array.isArray(node)) return node.map(nodeText).join(' ')
  if (typeof node === 'object' && 'props' in node) {
    const el = node as { props?: { children?: ReactNode } }
    return nodeText(el.props?.children)
  }
  return ''
}

function Term({ id, term, kana, meaning, children }: {
  id?: string
  term: string
  kana?: string
  meaning?: string
  children: React.ReactNode
}) {
  const query = useContext(GlossarySearchContext).trim().toLowerCase()
  const hay = `${term} ${kana ?? ''} ${meaning ?? ''} ${nodeText(children)}`.toLowerCase()
  if (query && !hay.includes(query)) return null
  return (
    <div id={id} data-term={term} className="py-4 border-b border-border/40 last:border-0">
      <h4 className="text-base font-semibold text-foreground">
        {term}{kana && <span className="ml-2 text-foreground font-normal">({kana})</span>}
      </h4>
      {meaning && <p className="text-xs italic text-foreground mt-0.5 mb-1">{meaning}</p>}
      <p className="text-sm text-foreground leading-relaxed">{children}</p>
    </div>
  )
}

function PartHeading({ id, label, sub, part }: { id: string; label: string; sub: string; part: number }) {
  return (
    <div id={id} className="mt-14 mb-4">
      <div className="bg-primary/10 border-l-4 border-primary rounded-r-md px-4 py-3">
        <span className="inline-block bg-primary text-primary-foreground text-[10px] font-bold uppercase tracking-widest px-2 py-0.5 rounded mb-2">
          Part {part} / 3
        </span>
        <h2 className="text-xl font-bold text-foreground">{label}</h2>
        <p className="text-xs font-normal text-foreground mt-0.5">{sub}</p>
      </div>
    </div>
  )
}

export default function GlossaryPage() {
  const [query, setQuery] = useState('')
  return (
    <GlossarySearchContext.Provider value={query}>
    <main className="max-w-4xl mx-auto px-6 py-12">
      <GuideHeader>
        <Link to="/dashboard" className="text-xs text-foreground hover:text-primary">← Dashboard</Link>
        <Link to="/guide" className="text-xs text-foreground hover:text-primary">← TPS Guide</Link>
      </GuideHeader>

      <GuideBadges _section="glossary" />
      <h1 className="text-4xl font-bold mb-2">Glossary of TPS, Lean &amp; Kaizen Terms</h1>
      <p className="text-foreground text-lg mb-6">
        Definitions for Japanese TPS origin terms, Western lean vocabulary, and application-specific concepts.
      </p>

      <Input
        value={query}
        onChange={(e) => setQuery(e.target.value)}
        placeholder="Search terms…"
        className="max-w-sm mb-6"
        aria-label="Search glossary"
      />

      <GuideToc items={tocItems} />

      {/* ── Part 1: Japanese Terms ─────────────────────────────────────────── */}
      <PartHeading id="part1" label="Part 1: Japanese and TPS Origin Terms" sub="Alphabetical by romanisation. Kanji included where applicable." part={1} />

      <Term term="Andon" kana="行灯" meaning="Paper lantern / light.">
        Signal system that workers use to alert supervisors of problems. Pulling the andon cord stops the production line, triggering an immediate response rather than allowing defects to pass downstream. The system embeds the principle that stopping to fix a problem is always preferable to continuing with a known defect.
      </Term>

      <Term term="Gemba" kana="現場" meaning="The actual place.">
        Where work happens — the shop floor, the service counter, the operating theatre. Gemba walks are structured leader visits to observe real conditions rather than relying on second-hand reports or dashboards. The discipline of going to gemba is foundational to both TPS and lean management.
      </Term>

      <Term term="Genchi Genbutsu" kana="現地現物" meaning="Go and see.">
        The practice of going directly to the source — the machine, the process, the customer — to observe, understand, and base decisions on first-hand data. Taiichi Ohno required managers to stand in circles on the shop floor until they understood what was in front of them.
      </Term>

      <Term term="Hansei" kana="反省" meaning="Honest self-reflection.">
        A deep and genuine acknowledgement of what went wrong and why, without deflection or blame-shifting. Hansei is a precondition for improvement: without honest reflection on failure, countermeasures address symptoms rather than causes.
      </Term>

      <Term term="Heijunka" kana="平準化" meaning="Production smoothing / load levelling.">
        The practice of spreading production volume and mix evenly over a period rather than processing orders in the sequence received. The primary countermeasure for <em>mura</em> (unevenness), reducing the demand variation that causes downstream <em>muri</em> and <em>muda</em>.
      </Term>

      <Term term="Hoshin Kanri" kana="方針管理" meaning="Policy deployment / direction management.">
        A strategic planning methodology that cascades organisational objectives through every level via structured negotiation (catchball), ensuring every team&apos;s KPIs link to a shared strategic direction. Prevents departmental objectives that optimise locally while degrading system performance.
      </Term>

      <Term term="Jidoka" kana="自働化" meaning="Autonomation — automation with a human touch.">
        The principle that machines and people detect abnormalities and stop work rather than passing defects downstream. The four-step sequence: Detect → Stop → Fix → Investigate. One of the two pillars of TPS.
      </Term>

      <Term term="Kaikaku" kana="改革" meaning="Radical, breakthrough change.">
        Step-change improvement driven by leadership, typically restructuring an entire value stream rather than incrementally improving the current one. Kaikaku establishes a new baseline from which kaizen can continue.
      </Term>

      <Term term="Kaizen" kana="改善" meaning="Change for the better.">
        The philosophy and practice of continuous, incremental improvement at every level of the organisation. Kaizen is not a project; it is a daily habit.
      </Term>

      <Term term="Kanban" kana="看板" meaning="Signboard / visual card.">
        An authorisation signal for production or material replenishment. The practical implementation of pull: nothing is produced without a kanban signal from the downstream process. Often misapplied as a synonym for any task board.
      </Term>

      <Term term="Kata" kana="型" meaning="Form or pattern.">
        A structured way of practising a skill until it becomes unconscious habit. In the Toyota context, the Improvement Kata is a four-step PDCA pattern practised deliberately by coach and learner until scientific thinking becomes automatic.
      </Term>

      <Term term="Muda" kana="無駄" meaning="Waste.">
        Any activity that consumes resources without creating value for the customer. The eight wastes: Defects, Overproduction, Waiting, Non-utilised talent, Transportation, Inventory, Motion, Extra processing (DOWNTIME).
      </Term>

      <Term term="Mura" kana="斑" meaning="Unevenness.">
        Demand or process variation that creates peaks and troughs in workload. Often the upstream cause of both muda and muri: uneven demand forces overproduction at peaks and overburdens people in the process. Heijunka is the primary countermeasure.
      </Term>

      <Term term="Muri" kana="無理" meaning="Overburden.">
        Demanding more than sustainable capacity from people, equipment, or processes. Manifests as injury, equipment breakdown, quality defects under pressure, and burnout. Like mura, often invisible to managers who focus only on muda.
      </Term>

      <Term term="Nemawashi" kana="根回し" meaning="Consensus building.">
        Consulting affected stakeholders informally before a formal decision, building understanding and surfacing objections early. Often mischaracterised as slow; in practice it dramatically accelerates implementation.
      </Term>

      <Term term="Obeya" kana="大部屋" meaning="Big room.">
        A dedicated project or management war room where cross-functional teams work with all relevant information displayed visually. Makes the flow of work, problems, and improvement activity visible at a glance.
      </Term>

      <Term term="Poka-yoke" kana="ポカヨケ" meaning="Mistake-proofing.">
        Designing processes or interfaces so errors are physically impossible or immediately obvious. Shigeo Shingo classified poka-yoke as prevention (the error cannot occur) or detection (caught before the next step). Prevention is always preferred.
      </Term>

      <Term term="Seiri" kana="整理" meaning="Sort. 1st S of 5S.">
        Remove all items from the workspace not needed for current work. Creates the physical and cognitive space for improvement.
      </Term>

      <Term term="Seiton" kana="整頓" meaning="Set in Order. 2nd S of 5S.">
        Assign a defined location to every item, and make that location visually obvious. Standard: any item retrievable and returnable within 30 seconds.
      </Term>

      <Term term="Seiso" kana="清掃" meaning="Shine. 3rd S of 5S.">
        Clean the workspace as inspection — not a cosmetic exercise. Abnormalities (leaks, wear, missing fasteners) are identified and logged during seiso.
      </Term>

      <Term term="Seiketsu" kana="清潔" meaning="Standardise. 4th S of 5S.">
        Convert gains from the first three S&apos;s into documented, visual standards so anyone can maintain the workspace correctly without being told.
      </Term>

      <Term term="Shitsuke" kana="躾" meaning="Sustain. 5th S of 5S.">
        Embed 5S as a cultural habit rather than a compliance requirement. The hardest S: sustained through leader standard work, regular audits, and making deviation immediately visible.
      </Term>

      <Term term="Soikufu" meaning="Suggestion system.">
        Toyota&apos;s structured process for collecting, evaluating, and implementing improvement ideas from frontline employees. Distinguished by high participation rates, rapid response, and emphasis on implementation over analysis.
      </Term>

      <Term term="Takt time" meaning="From German Takt (beat / pulse).">
        Available production time divided by customer demand rate — the heartbeat of a just-in-time system. A customer-imposed constraint, not a target to optimise. Faster than takt = overproduction; slower = waiting.
      </Term>

      <Term term="Yokoten" kana="横展" meaning="Horizontal deployment / best-practice sharing.">
        The deliberate practice of identifying successful improvements in one area and applying them systematically to other areas with similar processes. Improvements left undocumented do not spread.
      </Term>

      {/* ── Part 2: Lean & Western Terms ──────────────────────────────────── */}
      <PartHeading id="part2" label="Part 2: Lean and Western Terms" sub="Alphabetical." part={2} />

      <Term term="5 Whys">
        Ask &quot;why?&quot; following a single causal chain, typically five times, until reaching an actionable root cause. The discipline: follow one chain, not branches, and stop when the answer becomes a system or design issue.
      </Term>

      <Term term="A3">
        Single-page structured problem-solving format named for ISO A3 paper size. Eight sections: Background, Current Condition, Problem Statement, Target Condition, Root Cause Analysis, Countermeasures, Implementation Plan, Results &amp; Follow-up. The single-page constraint forces clarity.
      </Term>

      <Term term="Catchball">
        The iterative negotiation process within Hoshin Kanri. Objectives thrown down by leadership; teams throw back proposed KPIs and targets; iterates until both levels have genuine ownership. Emphasises that alignment requires two-way exchange, not top-down imposition.
      </Term>

      <Term term="Continuous flow">
        Moving one unit at a time through a process without batching or queuing between steps. Exposes every bottleneck, imbalance, and idle moment that batch processing conceals. One of the three elements of JIT alongside takt time and pull.
      </Term>

      <Term term="DOWNTIME">
        Mnemonic for the eight wastes: <strong>D</strong>efects, <strong>O</strong>verproduction, <strong>W</strong>aiting, <strong>N</strong>on-utilised talent, <strong>T</strong>ransportation, <strong>I</strong>nventory, <strong>M</strong>otion, <strong>E</strong>xtra processing. A Western reformulation of Ohno&apos;s original seven wastes with Non-utilised talent added.
      </Term>

      <Term term="Fishbone diagram (Ishikawa)">
        Visual root cause analysis tool. Potential causes organised into branches (People, Method, Machine, Material, Measurement, Environment) flowing into a central spine pointing at the effect. Used to explore the cause landscape before drilling into 5 Whys.
      </Term>

      <Term term="First-pass yield (FPY)">
        Percentage of units completing a process correctly the first time, without rework or repair. Makes the hidden factory visible. A process with 95% FPY across five steps has a system yield of only 77%.
      </Term>

      <Term term="Goodhart's Law">
        &quot;When a measure becomes a target, it ceases to be a good measure.&quot; (Charles Goodhart, 1975.) Once a KPI carries reward or penalty, people optimise the number rather than the underlying performance.
      </Term>

      <Term term="Just-In-Time (JIT)">
        Make only what is needed, when it is needed, in the amount needed. One of the two pillars of TPS. Operationalised through takt time, continuous flow, and pull. JIT without jidoka creates a system with no ability to stop and correct.
      </Term>

      <Term term="Kaizen event">
        A time-boxed (3–5 day) cross-functional improvement effort targeting a specific process. Also called kaizen blitz or rapid improvement event. Arc: pre-work → current-state observation → waste analysis → future-state design → rapid implementation → report-out with newspaper items.
      </Term>

      <Term term="Lead time">
        Total elapsed time from request placed to delivery. Lean reduces lead time by eliminating waiting, batch delays, rework loops, and handoff queues — not by making individual steps faster.
      </Term>

      <Term term="OEE (Overall Equipment Effectiveness)">
        Composite equipment metric: Availability × Performance × Quality. World-class OEE ≥ 85%. Makes three loss categories visible: availability losses, performance losses, and quality losses.
      </Term>

      <Term term="PDCA">
        Plan-Do-Check-Act. The scientific method applied to process improvement, popularised by W. Edwards Deming. The Check step is a genuine comparison of prediction to result, not a confirmation exercise.
      </Term>

      <Term term="Process efficiency">
        Value-adding time ÷ total lead time. Typical unmapped processes: 1–5%. The overwhelming majority of elapsed time is spent waiting, batching, or in rework loops. VSM makes this ratio visible.
      </Term>

      <Term term="Pull system">
        Work triggered by downstream demand; nothing produced without an authorising signal from the consuming process. The opposite of push. Kanban cards are the most common pull signal.
      </Term>

      <Term term="SQDCP">
        Safety, Quality, Delivery, Cost, People — lean performance dimensions in priority order. Safety and Quality are non-negotiable; Cost and Delivery result from getting Safety, Quality, and People right.
      </Term>

      <Term term="Standard work">
        The documented current best method for a task: takt time, work sequence, and standard work-in-process. Not a fixed procedure — the current baseline from which the next improvement departs. Without it, there is no measurable improvement.
      </Term>

      <Term term="TPM (Total Productive Maintenance)">
        Systematic approach to maintaining equipment at designed operating condition through operator ownership, preventive schedules, and root cause elimination of failures. The eight pillars extend from autonomous maintenance through to safety, health, and environment.
      </Term>

      <Term term="Value stream">
        The complete sequence of all activities — value-adding and non-value-adding — required to deliver a product or service. Shifts the unit of analysis from departments to the flow of value, making systemic waste visible that departmental metrics conceal.
      </Term>

      {/* ── Part 3: Application-Specific Terms ────────────────────────────── */}
      <PartHeading id="part3" label="Part 3: Application-Specific Terms" sub="Alphabetical. Terms specific to the Kaizen platform." part={3} />

      <Term term="Actions">
        Tasks linked to an item, each with an assigned owner and due date, listed at /actions. Represent the &quot;Do&quot; phase of PDCA made visible and accountable. An item with no actions is an observation without a commitment.
      </Term>

      <Term term="A3 Report Builder">
        The application module for creating and managing A3 reports: a text field per standard section, an optional link to one improvement item, a status (draft, in review, approved, closed), and a manager sign-off. It does not enforce section order or block closing with empty Results — close an A3 only when Results show measured outcomes.
      </Term>

      <Term term="Audit template">
        A reusable 5S audit definition: criteria, each with a pillar, question, optional guidance, and maximum score, optionally tied to a process area. Configured once and reused across audit runs, enabling comparison over time. Low scores do not create items automatically.
      </Term>

      <Term term="Benefit realisation">
        Tracking of expected versus actual improvement benefit (time saved, defects reduced, cost avoided) per kaizen item. Aggregates on the Stats Dashboard to show cumulative impact across the organisation.
      </Term>

      <Term term="Item">
        The core platform entity. Represents an improvement idea, problem, defect report, or incident. Carries a reference number, type, status, priority, owner, linked process area, team, and a full lifecycle history of state transitions.
      </Term>

      <Term term="Item status lifecycle">
        The defined state machine: <code>draft → submitted → under_review → accepted → in_progress → verified → closed</code>. Side states: <code>rejected</code> (can be resubmitted, or closed for good) and <code>on_hold</code> (resumable). Apart from closing a rejected item, no item is closed without verification.
      </Term>

      <Term term="KPI entry">
        A recorded actual value against a defined KPI at a specific date. Retained indefinitely under the archive-only lifecycle: a wrong entry can be corrected or archived, never hard-deleted. Historical entries form the trend data used to assess performance against targets.
      </Term>

      <Term term="Newspaper item">
        A post-kaizen-event commitment not completed within the event&apos;s timeframe. Named after the practice of publishing incomplete actions publicly so accountability is visible. Logged as an item (or an action on an item) with owner and due date, linked to the originating event; there is no separate newspaper tracker.
      </Term>

      <Term term="Process area">
        An organisational unit within a tenant (e.g. Line 3, Finance, Warehouse), optionally under a parent area. Items and audits are scoped to a process area, enabling area-level performance tracking.
      </Term>

      <Term term="RCA (Root Cause Analysis)">
        Structured analysis linked to an item, capturing method (5 Whys, Fishbone, or other), contributing factors, and the full why-chain from symptom to root cause. Not required by the app before an item moves on — make it a team rule for problems worth a countermeasure.
      </Term>

      <Term term="Super admin">
        Platform role at rank 50. Holds cross-tenant access for platform provisioning. Super admins provision new tenants and can view all tenant data. Not visible within any individual tenant&apos;s user management.
      </Term>

      <Term term="Tenant">
        An isolated organisational unit within the platform. All data is scoped to a <code>tenant_id</code> and inaccessible to other tenants. Provisioned by super admins only; no self-service signup.
      </Term>

      <Term term="VSM map state">
        Maps are tagged as <code>current</code> or <code>future</code>. Current-state documents today&apos;s reality as directly observed at gemba. Future-state documents the improvement target the team is working toward.
      </Term>

      <Term term="Waste observation">
        A logged instance of Muda, Muri, or Mura identified in a process. Categorised by DOWNTIME waste type, linked to a process area and responsible owner, tracked to resolution.
      </Term>

      <GuideLicenseFooter />
    </main>
    </GlossarySearchContext.Provider>
  )
}
