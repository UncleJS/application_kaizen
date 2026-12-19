import {
  GuideBadges,
  GuideToc,
  GuideHeader, GuideLicenseFooter,
  ReadingTime,
  Callout,
  ThinkingPattern,
  BackToTop,
  type TocItem,
} from '@/components/guide/guide-layout'
import { Link, useParams } from 'react-router-dom'

// ─── Section registry ────────────────────────────────────────────────────────

const SECTIONS: Record<string, { title: string; section: number; readingTime: number }> = {
  'overview':           { title: 'Introduction to the Toyota Production System', section: 1,  readingTime: 12 },
  'two-pillars':        { title: 'The Two Pillars: Just-In-Time and Jidoka',      section: 2,  readingTime: 10 },
  'kaizen':             { title: 'Kaizen: The Philosophy of Continuous Improvement', section: 3, readingTime: 11 },
  'three-ms':           { title: 'The Three Ms: Muda, Muri, and Mura',            section: 4,  readingTime: 13 },
  'vsm':                { title: 'Value Stream Mapping',                           section: 5,  readingTime: 11 },
  'five-s':             { title: '5S: Workplace Organisation',                     section: 6,  readingTime: 9  },
  'a3':                 { title: 'A3 Problem Solving',                             section: 7,  readingTime: 10 },
  'standard-work':      { title: 'Standard Work and Visual Management',            section: 8,  readingTime: 10 },
  'kpis':               { title: 'KPIs and Measurement for Lean',                  section: 9,  readingTime: 10 },
  'putting-it-together':{ title: 'Putting It Together: Running a Kaizen Event',    section: 10, readingTime: 12 },
}

const SLUGS = Object.keys(SECTIONS)

// ─── Prev / Next nav ─────────────────────────────────────────────────────────

function SectionNav({ id }: { id: string }) {
  const idx  = SLUGS.indexOf(id)
  const prev = idx > 0            ? SLUGS[idx - 1] : null
  const next = idx < SLUGS.length - 1 ? SLUGS[idx + 1] : null
  return (
    <nav className="mt-12 flex justify-between gap-4">
      {prev ? (
        <Link to={`/guide/${prev}`}
          className="flex-1 block p-4 rounded-lg border border-border bg-card hover:border-primary transition-colors text-left">
          <span className="text-xs text-foreground">← Previous</span>
          <p className="font-medium mt-1 text-sm">Section {SECTIONS[prev].section}: {SECTIONS[prev].title}</p>
        </Link>
      ) : <div className="flex-1" />}
      {next ? (
        <Link to={`/guide/${next}`}
          className="flex-1 block p-4 rounded-lg border border-border bg-card hover:border-primary transition-colors text-right">
          <span className="text-xs text-foreground">Next →</span>
          <p className="font-medium mt-1 text-sm">Section {SECTIONS[next].section}: {SECTIONS[next].title}</p>
        </Link>
      ) : <div className="flex-1" />}
    </nav>
  )
}

// ─── Section content components ───────────────────────────────────────────────

function Section1() {
  const toc: TocItem[] = [
    { id: 'origins',         label: 'Origins and Context' },
    { id: 'minds',           label: 'The Minds Behind the System' },
    { id: 'core-insight',    label: 'The Core Insight' },
    { id: 'philosophy',      label: 'TPS as Philosophy, Not Toolkit' },
    { id: 'why-fail',        label: 'Why Western Lean Implementations Fail' },
    { id: 'two-pillars',     label: 'The Two Pillars as a Framework' },
    { id: 'principles',      label: 'Key Principles' },
    { id: 'mistakes',        label: 'Common Mistakes' },
    { id: 'in-app',          label: 'In the Application' },
    { id: 'reading',         label: 'Further Reading' },
  ]
  return (
    <>
      <GuideToc items={toc} />
      <div className="prose prose-invert max-w-none space-y-6">
        <h2 id="origins">Origins and Context</h2>
        <p>The Toyota Production System did not emerge from abundance. It was born from scarcity.</p>
        <p>In the years following the Second World War, Japan faced a near-total absence of the resources that had made American mass production possible. There was no capital for large inventories. There was no demand for the high-volume, standardised output that Ford and General Motors had optimised for. The domestic market was small, fragmented, and demanded variety. Raw materials were expensive and scarce. Equipment had to last. There was no margin for error.</p>
        <p>Toyota&apos;s founding family faced a choice: attempt to copy American mass production — a model that required enormous upfront investment and favoured scale above all else — or develop something new from the constraints they faced. They chose the latter, and what they built over the next three decades became one of the most studied and most consistently misunderstood management systems in the history of industry.</p>
        <p>What Toyota discovered, through decades of incremental experiment on the factory floor, was that constraint itself was generative. The inability to hold inventory forced them to understand demand. The inability to afford defects forced them to understand quality. The inability to waste labour forced them to understand flow. Each constraint removed a comfortable buffer that had previously hidden a problem. Without the buffer, the problem became visible. Once visible, it could be solved.</p>
        <p>This is the foundational logic of TPS: <strong>do not manage around problems — make them visible so they can be eliminated</strong>.</p>
        <BackToTop />

        <h2 id="minds">The Minds Behind the System</h2>
        <p><strong>Taiichi Ohno</strong> was a Toyota production manager who spent decades designing and refining what would become TPS. Ohno was famously impatient with explanation divorced from observation. He would take engineers to the factory floor and draw a chalk circle on the ground. He would tell them to stand in it and watch what was happening — not what they thought was happening, not what the reports said was happening, but what they could actually see with their own eyes. His operating principle was that understanding comes from direct observation of reality, not from reports, meetings, or theories. He called this <em>genchi genbutsu</em> — go and see.</p>
        <p>Ohno&apos;s great contribution was the identification and systematic elimination of waste. But more important than the list itself was the discipline he instilled: the habit of looking at every activity and asking, &quot;does this add value for the customer?&quot; If not, it is waste, and waste is a management problem, not a worker problem.</p>
        <p><strong>Eiji Toyoda</strong>, as executive vice president and later president of Toyota, provided the organisational and cultural context in which Ohno&apos;s ideas could be developed and sustained over decades. The Toyota Production System was not a project or a programme. It was a decades-long practice, embedded in how Toyota hired, trained, promoted, and managed.</p>
        <p>The pairing of Ohno&apos;s operational rigour with Toyota&apos;s cultural patience is the reason TPS worked. The ideas themselves were not secret. Toyota shared them openly, published them, allowed competitors to tour their factories. Most competitors looked, thought they understood, went home, and implemented the tools without the culture. The results were predictably disappointing.</p>
        <BackToTop />

        <h2 id="core-insight">The Core Insight</h2>
        <p>Toyota&apos;s core insight can be stated simply: <strong>most of what most organisations do, most of the time, does not add value for the customer</strong>.</p>
        <p>Toyota estimated that in a typical production process, only five to ten percent of elapsed time actually adds value from the customer&apos;s perspective. The rest is waiting, moving, inspecting, correcting, storing, or managing. In knowledge work and services, the ratio is often worse.</p>
        <p>The implication is both confronting and liberating. It is confronting because it suggests that most organisations are operating at a tiny fraction of their potential efficiency — not because their people are lazy or incompetent, but because their systems are saturated with accumulated waste. It is liberating because it means that the opportunity for improvement is enormous, and that most of it does not require additional resources — it requires removing what is in the way.</p>
        <BackToTop />

        <h2 id="philosophy">TPS as Philosophy, Not Toolkit</h2>
        <p>The most persistent misunderstanding of TPS — and of the lean movement that grew from it in the West — is treating it as a collection of tools. Kanban boards. 5S programmes. Value stream maps. Kaizen events. Andon cords. These are all real and useful. They are also completely insufficient on their own.</p>
        <p>Each tool in TPS is an expression of an underlying thinking pattern. The kanban card is not a scheduling tool — it is a physical materialisation of the principle that nothing should be produced without a signal from downstream demand. The 5S programme is not a cleaning exercise — it is a physical discipline that makes abnormalities immediately visible.</p>
        <p>The thinking pattern that underlies all of TPS is this: <strong>problems are not obstacles to work — they are the work</strong>. The job of every person in a TPS organisation is not just to do their work but to improve the system within which they do it.</p>
        <BackToTop />

        <h2 id="why-fail">Why Western Lean Implementations Fail</h2>
        <p>The history of lean implementation in Western manufacturing, services, and healthcare is largely a history of disappointment. Studies consistently find that the majority of lean programmes fail to sustain their initial gains.</p>
        <p>The honest answer is cultural, not technical. TPS works because Toyota built a management system that treats every problem as a learning opportunity rather than a failure to be hidden. This requires a specific kind of psychological safety: the confidence to stop, surface a problem, and ask for help without fear of blame.</p>
        <p>Most organisations, when they attempt lean, import the visible practices without importing the management behaviours that make those practices functional. They run kaizen events but do not follow up on the actions. They draw value stream maps but do not act on what the maps reveal. They implement pull systems but override them when production pressure builds.</p>
        <BackToTop />

        <h2 id="two-pillars">The Two Pillars as a Framework</h2>
        <p>TPS rests on two structural pillars, each of which addresses a different aspect of the core problem.</p>
        <p><strong>Just-In-Time</strong> addresses the problem of overproduction and the inventory that results from it. It says: make only what is needed, when it is needed, in the amount needed.</p>
        <p><strong>Jidoka</strong> addresses the problem of defects and the systems that allow them to propagate. It says: do not pass a defect to the next process. Stop the line. Fix the problem. Understand why it happened.</p>
        <p>Together, these two pillars create a system that has almost no tolerance for hidden problems. This is uncomfortable. It is also extraordinarily effective, because it forces continuous improvement.</p>
        <BackToTop />

        <h2 id="principles">Key Principles</h2>
        <Callout variant="principles">
          <ul className="list-disc pl-4 space-y-1">
            <li>TPS emerged from constraint — scarcity forced Toyota to see what abundance had hidden.</li>
            <li>The core insight: only 5–10% of work adds customer value; the rest is accumulated waste.</li>
            <li>TPS is a management philosophy, not a toolkit — copying the tools without the culture produces cosmetic lean.</li>
            <li>Problems are not obstacles to work; they are the work. Visible problems are opportunities.</li>
            <li>Just-In-Time and Jidoka are structural — they make problems impossible to ignore.</li>
          </ul>
        </Callout>
        <BackToTop />

        <h2 id="mistakes">Common Mistakes</h2>
        <Callout variant="mistakes">
          <ul className="list-disc pl-4 space-y-1">
            <li><strong>Implementing tools without thinking</strong>: kanban boards, 5S, and kaizen events without the underlying discipline produce the appearance of lean.</li>
            <li><strong>Treating lean as a project</strong>: TPS is a permanent management system, not a time-bounded initiative.</li>
            <li><strong>Blaming people for system problems</strong>: most waste is designed into the system, not created by the people in it.</li>
            <li><strong>Skipping the culture work</strong>: psychological safety, leadership behaviour, and long time horizons are prerequisites.</li>
            <li><strong>Partial implementation</strong>: a pull system overridden under pressure is not a pull system.</li>
          </ul>
        </Callout>
        <BackToTop />

        <h2 id="in-app">In the Application</h2>
        <Callout variant="app">
          <ul className="list-disc pl-4 space-y-1">
            <li>The <strong>item tracker</strong> exists because problems must be visible and owned — not managed in email.</li>
            <li>The <strong>audit log</strong> exists because every change must be traceable.</li>
            <li>The <strong>assigned_to requirement</strong> exists because accountability without a name is not accountability.</li>
            <li>The <strong>status lifecycle</strong> exists because work should move through defined states.</li>
            <li>The <strong>benefit measurement</strong> exists because improvement without measurement is indistinguishable from activity: each benefit records a baseline, a target, and the actual value.</li>
          </ul>
        </Callout>
        <BackToTop />

        <h2 id="reading">Further Reading</h2>
        <Callout variant="reading">
          <ul className="list-disc pl-4 space-y-1">
            <li>Taiichi Ohno — <em>Toyota Production System: Beyond Large-Scale Production</em> (1978)</li>
            <li>James Womack &amp; Daniel Jones — <em>The Machine That Changed the World</em> (1990)</li>
            <li>James Womack &amp; Daniel Jones — <em>Lean Thinking</em> (1996)</li>
            <li>Jeffrey Liker — <em>The Toyota Way</em> (2004)</li>
            <li>Steven Spear — <em>The High-Velocity Edge</em> (2009)</li>
            <li>John Shook — <em>Managing to Learn</em> (2008)</li>
          </ul>
        </Callout>
        <BackToTop />
      </div>
    </>
  )
}

function Section2() {
  const toc: TocItem[] = [
    { id: 'architecture',   label: 'The Architecture of the TPS House' },
    { id: 'jit',            label: 'Just-In-Time: The First Pillar' },
    { id: 'jidoka',         label: 'Jidoka: The Second Pillar' },
    { id: 'together',       label: 'How the Two Pillars Work Together' },
    { id: 'thinking',       label: 'Thinking Patterns' },
    { id: 'mistakes',       label: 'Common Mistakes' },
    { id: 'in-app',         label: 'In the Application' },
    { id: 'reading',        label: 'Further Reading' },
  ]
  return (
    <>
      <GuideToc items={toc} />
      <div className="prose prose-invert max-w-none space-y-6">
        <h2 id="architecture">The Architecture of the TPS House</h2>
        <p>The Toyota Production System is often depicted as a house — deliberately so. The two pillars of that house are <strong>Just-In-Time (JIT)</strong> and <strong>Jidoka</strong>. They are structurally distinct but mutually dependent. JIT governs the <em>flow of work</em>. Jidoka governs the <em>quality of work</em>. Together they create a production system that is simultaneously efficient and self-correcting.</p>
        <BackToTop />

        <h2 id="jit">Just-In-Time: The First Pillar</h2>
        <p>JIT is not primarily about inventory reduction. It is about <em>exposing the problems that inventory was hiding</em>. Inventory is like water in a river: when the water level is high, the rocks beneath are hidden. JIT lowers the water level — and the rocks are your problems.</p>
        <p>Ohno described JIT as having three core elements: <strong>takt time</strong> (the rhythm of production aligned to customer demand), <strong>continuous flow</strong> (one piece at a time, no batching), and <strong>pull system</strong> (work triggered by downstream demand, not upstream schedules).</p>
        <p>In a <strong>push</strong> system, work is scheduled in advance based on a forecast. In a <strong>pull</strong> system, the final customer&apos;s actual demand triggers the replenishment signal — nothing is produced without an authorising signal from downstream. <strong>Kanban</strong> is the most tangible pull tool: a card that specifies what is needed, how many, where it comes from, and where it goes.</p>
        <p><strong>Takt time</strong> = Available production time ÷ Customer demand. It is not a target to optimise — it is an external constraint imposed by the customer. It re-orients attention from &quot;how many can we make?&quot; to &quot;how many does the customer need right now?&quot;</p>
        <BackToTop />

        <h2 id="jidoka">Jidoka: The Second Pillar</h2>
        <p><strong>Jidoka</strong> (autonomation) means machines — and people — detect abnormalities and stop rather than continuing to produce defects. It operates through four steps: <strong>Detect</strong> → <strong>Stop</strong> → <strong>Fix</strong> → <strong>Investigate</strong>. The first two contain the problem; the last two use it as a learning event.</p>
        <p>The <strong>andon</strong> system is the mechanism by which workers signal problems. When an andon cord is pulled, a light illuminates, a team leader responds, and if the problem cannot be resolved before the next station, the line stops. Critically, in Toyota, not stopping when you see a problem is the career-limiting move — not stopping it.</p>
        <p><strong>Poka-yoke</strong> (mistake-proofing) designs processes so errors are impossible or immediately obvious. Prevention poka-yoke (making the wrong action impossible) is always preferable to detection poka-yoke (stopping you when you make an error).</p>
        <BackToTop />

        <h2 id="together">How the Two Pillars Work Together</h2>
        <p>JIT creates the conditions under which Jidoka becomes essential: with minimal inventory and single-piece flow, a single defect immediately stops the entire production line. Jidoka makes JIT safe: without the ability to stop and fix at source, reduced inventory creates a brittle system. Together they create a system that is both efficient and resilient — problems are caught quickly, investigated thoroughly, and permanently eliminated.</p>
        <ThinkingPattern>
          When you see a problem, ask two questions simultaneously: <em>what should have stopped this from happening?</em> (Jidoka) and <em>what inventory was masking this problem?</em> (JIT). These two lenses together reveal far more than either applied alone.
        </ThinkingPattern>
        <BackToTop />


        <h2 id="thinking">Thinking Patterns</h2>
        <ul className="list-disc pl-6 space-y-2">
          <li>On JIT: Before asking &quot;how do we reduce inventory?&quot; ask &quot;what problems is this inventory hiding?&quot; Inventory reduction without problem-solving creates fragility, not efficiency.</li>
          <li>On JIT: Takt time is a constraint, not a target. It is the voice of the customer translated into production tempo. When your cycle times don&apos;t match takt, that is a design problem, not a performance problem.</li>
          <li>On JIT: A pull system is not just a scheduling technique — it is a discipline that makes overproduction visible. Overproduction is the most dangerous waste because it compounds all other wastes.</li>
          <li>On Jidoka: Every defect that passes to the next process is a theft — it steals the downstream operator&apos;s time and skill on work that has already failed. Jidoka is fundamentally an act of respect.</li>
          <li>On Jidoka: Stopping to fix a problem is never a delay — it is the fastest path to sustainable production.</li>
          <li>On Jidoka: Poka-yoke is not a sign of distrust. It is an acknowledgement that human attention is a finite, precious resource that should be directed at judgement, not at vigilance.</li>
        </ul>
        <BackToTop />

        <h2 id="mistakes">Common Mistakes</h2>
        <Callout variant="mistakes">
          <ul className="list-disc pl-4 space-y-1">
            <li><strong>Implementing JIT without process stability first.</strong> JIT requires reliable processes. Build stability before you reduce buffers.</li>
            <li><strong>Treating kanban as a software feature.</strong> Pull discipline must be respected — otherwise it is a push system with kanban aesthetics.</li>
            <li><strong>Using andon data as a performance metric.</strong> If workers are penalised for stopping the line, they stop pulling the cord. Andon rates should be celebrated.</li>
            <li><strong>Stopping at Step 3 of Jidoka.</strong> Teams that detect, stop, and fix — but never investigate root cause — never improve.</li>
          </ul>
        </Callout>
        <BackToTop />

        <h2 id="in-app">In the Application</h2>
        <Callout variant="app">
          <ul className="list-disc pl-4 space-y-1">
            <li><strong>Waste Observations module</strong> — log muda by waste type (including overproduction) and area, give each an owner and status, and link it to the item that will fix it.</li>
            <li><strong>Items / Issues tracker</strong> — every problem represents a Jidoka event. The status workflow moves it from submission through review and countermeasure to verification; an item can only be closed once verified.</li>
            <li><strong>KPI Dashboard</strong> — deteriorating KPIs are andon signals at the process level.</li>
          </ul>
        </Callout>
        <BackToTop />

        <h2 id="reading">Further Reading</h2>
        <Callout variant="reading">
          <ul className="list-disc pl-4 space-y-1">
            <li>Taiichi Ohno — <em>Toyota Production System</em> (1978)</li>
            <li>Shigeo Shingo — <em>Zero Quality Control</em> (1986)</li>
            <li>James Womack &amp; Daniel Jones — <em>Lean Thinking</em> (1996)</li>
            <li>Jeffrey Liker — <em>The Toyota Way</em> (2004)</li>
            <li>Mike Rother — <em>Toyota Kata</em> (2010)</li>
          </ul>
        </Callout>
        <BackToTop />
      </div>
    </>
  )
}

function Section3() {
  const toc: TocItem[] = [
    { id: 'meaning',     label: 'What Kaizen Actually Means' },
    { id: 'origins',     label: 'The Origins of Kaizen' },
    { id: 'philosophy',  label: 'Kaizen as Philosophy, Not Programme' },
    { id: 'pdca',        label: 'The PDCA Cycle' },
    { id: 'types',       label: 'Types of Kaizen' },
    { id: 'respect',     label: 'Kaizen and Respect for People' },
    { id: 'knowledge-work', label: 'Kaizen in Knowledge Work' },
    { id: 'culture',     label: 'Building a Kaizen Culture' },
    { id: 'thinking',    label: 'Thinking Patterns' },
    { id: 'mistakes',    label: 'Common Mistakes' },
    { id: 'in-app',      label: 'In the Application' },
    { id: 'reading',     label: 'Further Reading' },
  ]
  return (
    <>
      <GuideToc items={toc} />
      <div className="prose prose-invert max-w-none space-y-6">
        <h2 id="meaning">What Kaizen Actually Means</h2>
        <p>Kaizen (改善) is a Japanese compound: <em>kai</em> (改) meaning change or reform, and <em>zen</em> (善) meaning good. Literally: <em>change for the better</em>. &quot;Continuous improvement&quot; is a process descriptor. &quot;Change for the better&quot; is a values statement. Kaizen is a philosophy before it is a methodology.</p>
        <BackToTop />

        <h2 id="origins">The Origins of Kaizen</h2>
        <p>The systematic practice of kaizen emerged in the post-war reconstruction period, significantly influenced by W. Edwards Deming and Joseph Juran, who were invited to Japan in the late 1940s and 1950s. What distinguished Toyota&apos;s implementation was the <em>democratisation</em> of improvement: it became everyone&apos;s daily work, not just management&apos;s programme. Toyota&apos;s suggestion system produced hundreds of thousands of improvement ideas per year from frontline workers.</p>
        <BackToTop />

        <h2 id="philosophy">Kaizen as Philosophy, Not Programme</h2>
        <p>The most common failure mode: treating kaizen as a programme rather than a philosophy. A programme has a launch date, a budget, and an end. A philosophy permeates everything — how managers frame problems, how team leaders run meetings, how workers respond when something goes wrong.</p>
        <p>The diagnostic question: <em>what happens to improvement activity when there is pressure on output?</em> In a programme organisation, improvement stops when pressure is on. In a kaizen philosophy organisation, the pressure becomes the trigger for improvement.</p>
        <BackToTop />

        <h2 id="pdca">The PDCA Cycle: The Engine of Kaizen</h2>
        <p>Plan-Do-Check-Act is the scientific method applied to process improvement. Every improvement, whether a daily suggestion or a week-long event, should follow this cycle.</p>
        <ul className="list-disc pl-6 space-y-2">
          <li><strong>Plan</strong>: define the problem precisely, gather data, identify countermeasures, select one to test. Frame it as an experiment — a failed experiment is information, not a mistake.</li>
          <li><strong>Do</strong>: implement on a small scale. Generate evidence, not a fait accompli.</li>
          <li><strong>Check</strong>: compare results to predictions. Did the countermeasure work as expected? The most frequently skipped step — without it, activity does not convert to learning.</li>
          <li><strong>Act</strong>: standardise if successful; return to Plan with new information if not.</li>
        </ul>
        <ThinkingPattern>
          PDCA is not a linear sequence you run once — it is a spiral. Each cycle should end at a higher level of understanding than it started. An organisation running many small PDCA cycles simultaneously, at every level, is learning faster than its competitors.
        </ThinkingPattern>
        <BackToTop />

        <h2 id="types">Types of Kaizen</h2>
        <p><strong>Daily Kaizen</strong> — small improvements made by frontline workers as part of their normal work. Modest individually; transformative when compounded over years. Requires standard work (baseline) and psychological safety (freedom to propose changes).</p>
        <p><strong>Kaizen Events</strong> — time-boxed, cross-functional efforts (3–5 days) to make significant improvements in a specific process. Compresses the PDCA cycle into days rather than months. Limitation: events can become substitutes for daily kaizen rather than complements.</p>
        <p><strong>Kaikaku</strong> — radical, breakthrough change driven by senior leadership. Where kaizen moves in small steps, kaikaku jumps. Kaikaku establishes a new baseline; kaizen then improves from it continuously.</p>
        <BackToTop />

        <h2 id="respect">Kaizen and Respect for People</h2>
        <p>Kaizen and respect for people are not separate pillars — they are the same pillar from two angles. Respect for people means treating people as <em>intelligent problem-solvers</em> rather than <em>units of productive capacity</em>. The practical implication: improvement ideas should come from the people doing the work, not from consultants observing the work. The person doing the job has observational access that no external expert can replicate.</p>
        <BackToTop />

        <h2 id="knowledge-work">Kaizen in Knowledge Work and Services</h2>
        <p>Kaizen was developed in manufacturing, but its principles apply wherever there is a repeatable process. Key adaptations needed:</p>
        <ul className="list-disc pl-6 space-y-2">
          <li><strong>Visibility</strong>: knowledge work is invisible by default — making it visible through kanban boards, work queues, and cycle time measurement is a prerequisite for improvement.</li>
          <li><strong>Defining &quot;defects&quot;</strong>: in knowledge work, defects are often invisible until they reach a downstream step. Define what &quot;wrong output&quot; looks like before you can detect and stop it.</li>
          <li><strong>Standard work</strong>: knowledge workers often resist standard work, but it is a documented best practice that makes the current best method explicit so it can be improved. Without a standard there is no baseline — and without a baseline there is no kaizen.</li>
        </ul>
        <BackToTop />

        <h2 id="culture">Building a Kaizen Culture</h2>
        <p>The behaviours that build a kaizen culture:</p>
        <ul className="list-disc pl-6 space-y-2">
          <li><strong>Go to the gemba.</strong> Leaders who manage from meeting rooms lose touch with actual problems. Regular gemba walks — learning visits, not inspections — are the single most important leadership behaviour.</li>
          <li><strong>Ask questions, don&apos;t give answers.</strong> Develop the worker&apos;s problem-solving ability rather than solving the immediate problem yourself.</li>
          <li><strong>Make improvements visible.</strong> Celebrate small improvements publicly. Post before-and-after evidence.</li>
          <li><strong>Protect the time.</strong> Organisations that say they value improvement but never protect time for it communicate clearly — through actions — that they do not.</li>
        </ul>
        <BackToTop />

        <h2 id="thinking">Thinking Patterns</h2>
        <ul className="list-disc pl-6 space-y-2">
          <li>The opposite of kaizen is not stagnation — it is entropy. Without active improvement, processes degrade. Kaizen is not optional; it is the cost of maintaining a process at its current level.</li>
          <li>A problem without a countermeasure is not a problem — it is a complaint. Every time a problem is identified, the question should immediately follow: what are we going to do about it, and by when?</li>
          <li>Small improvements done consistently beat large improvements done occasionally. The compound effect of daily kaizen over years is larger than the step-change of a major transformation programme.</li>
          <li>Hansei (反省) — honest self-reflection on what went wrong — is the precondition for kaizen. Blame and kaizen are incompatible.</li>
        </ul>
        <BackToTop />

        <h2 id="mistakes">Common Mistakes</h2>
        <Callout variant="mistakes">
          <ul className="list-disc pl-4 space-y-1">
            <li><strong>Kaizen as cost-cutting programme.</strong> Workers become defensive when improvement is framed as a cost-reduction initiative — they see it as a threat to their jobs.</li>
            <li><strong>Skipping the Check step.</strong> Plans are made, changes implemented, the team moves on. Three months later, no one can confirm whether the change worked.</li>
            <li><strong>Improvement without standard work.</strong> Gains made during a kaizen event will erode within weeks if there is no baseline to improve from.</li>
            <li><strong>Confusing kaizen events with a kaizen culture.</strong> Running an event and calling it &quot;our kaizen programme&quot; is a category error.</li>
          </ul>
        </Callout>
        <BackToTop />

        <h2 id="in-app">In the Application</h2>
        <Callout variant="app">
          <ul className="list-disc pl-4 space-y-1">
            <li><strong>Items / Issues tracker</strong> — every improvement idea is a kaizen opportunity. The workflow mirrors PDCA: submission → review → acceptance → in progress → verification → closure.</li>
            <li><strong>Kaizen Event Tracker</strong> — log and manage events with an owner, team, area, dates, status, and linked improvement items. Record before/after measurements as KPI entries.</li>
            <li><strong>KPI Dashboard</strong> — the Check phase: are improvements actually moving the metrics?</li>
          </ul>
        </Callout>
        <BackToTop />

        <h2 id="reading">Further Reading</h2>
        <Callout variant="reading">
          <ul className="list-disc pl-4 space-y-1">
            <li>Masaaki Imai — <em>Kaizen: The Key to Japan&apos;s Competitive Success</em> (1986)</li>
            <li>Masaaki Imai — <em>Gemba Kaizen</em> (1997)</li>
            <li>W. Edwards Deming — <em>Out of the Crisis</em> (1982)</li>
            <li>Mike Rother — <em>Toyota Kata</em> (2010)</li>
            <li>Steven Spear — <em>The High-Velocity Edge</em> (2009)</li>
          </ul>
        </Callout>
        <BackToTop />
      </div>
    </>
  )
}

function Section4() {
  const toc: TocItem[] = [
    { id: 'why-three',   label: 'Why Three Ms, Not One' },
    { id: 'muda',        label: 'Muda: The Eight Wastes' },
    { id: 'muri',        label: 'Muri: Overburden' },
    { id: 'mura',        label: 'Mura: Unevenness' },
    { id: 'connected',   label: 'The Three Ms Are Interconnected' },
    { id: 'thinking',    label: 'Thinking Patterns' },
    { id: 'mistakes',    label: 'Common Mistakes' },
    { id: 'in-app',      label: 'In the Application' },
    { id: 'reading',     label: 'Further Reading' },
  ]
  return (
    <>
      <GuideToc items={toc} />
      <div className="prose prose-invert max-w-none space-y-6">
        <h2 id="why-three">Why Three Ms, Not One</h2>
        <p>Lean thinking is often summarised as &quot;eliminate waste.&quot; This is technically correct and practically incomplete. Waste (muda) is often a symptom rather than a root cause. Overburden (muri) causes defects. Unevenness (mura) causes overburden. Fix the muda without fixing the muri and mura that generates it, and the waste will return.</p>
        <ThinkingPattern>
          When you see muda, ask: is this caused by muri (overburden) or mura (unevenness)? The countermeasure will be completely different depending on the answer.
        </ThinkingPattern>
        <BackToTop />

        <h2 id="muda">Muda: The Eight Wastes</h2>
        <p>Muda (無駄) refers to any activity that consumes resources without adding value for the customer. The eight wastes — <strong>DOWNTIME</strong>:</p>
        <ul className="list-disc pl-6 space-y-2">
          <li><strong>Defects</strong> — outputs that fail to meet specification. A defect detected at source costs ~1 unit of effort; at the customer, it costs orders of magnitude more.</li>
          <li><strong>Overproduction</strong> — Ohno called this the <em>worst</em> waste because it generates all other wastes and masks quality problems.</li>
          <li><strong>Waiting</strong> — idle time because the next step is not ready. The waste easiest to measure and hardest to acknowledge.</li>
          <li><strong>Non-utilised talent</strong> — not involving workers in problem-solving. In knowledge work, often the largest waste of all.</li>
          <li><strong>Transportation</strong> — unnecessary movement of materials. Often a symptom of poor process layout.</li>
          <li><strong>Inventory</strong> — material or information sitting idle. Also delays feedback: a defect in inventory for two weeks means a two-week feedback loop.</li>
          <li><strong>Motion</strong> — unnecessary movement of people. Most amenable to 5S and ergonomic improvement.</li>
          <li><strong>Extra processing</strong> — doing more work than the customer requires. Hardest to eliminate because it is often invisible.</li>
        </ul>
        <p>Not all muda is equally eliminable. <strong>Type 1 Muda</strong> is non-value-adding but currently necessary (e.g. inspection while processes are unreliable). <strong>Type 2 Muda</strong> is pure waste eliminable immediately. Start with Type 2.</p>
        <BackToTop />

        <h2 id="muri">Muri: Overburden</h2>
        <p>Muri (無理) means demanding more from a person, machine, or process than it can sustainably deliver. In people: excessive hours, contradictory objectives, too many concurrent projects. In equipment: running above designed capacity, deferring maintenance.</p>
        <p>Critically, muri is almost always a <em>system</em> problem. A manager who responds to overburden by asking workers to &quot;work smarter&quot; has misdiagnosed a system problem as an individual problem. The countermeasure is system redesign: realistic scheduling, adequate resourcing, maintenance windows.</p>
        <BackToTop />

        <h2 id="mura">Mura: Unevenness</h2>
        <p>Mura (斑) means variation in demand, workflow, or quality that creates peaks and troughs — overloading the system at some points and leaving it idle at others. Mura is the structural cause underlying much muda and muri.</p>
        <p><strong>Heijunka</strong> (production smoothing) is the primary countermeasure — deliberately smoothing schedules to even out demand over time. In knowledge work, mura appears as end-of-period spikes, batch approvals, and meeting-heavy schedules that fragment work time.</p>
        <BackToTop />

        <h2 id="connected">The Three Ms Are Interconnected</h2>
        <p>A common pattern: <strong>Mura (demand spikes)</strong> → <strong>Muri (overburden)</strong> → <strong>Muda (defects, rework, delays)</strong>. Attacking muda alone without addressing the mura that drives it is a losing battle.</p>
        <p>The diagnostic sequence: identify muda → trace to muri → trace to mura → countermeasure the root.</p>
        <BackToTop />

        <h2 id="thinking">Thinking Patterns</h2>
        <ul className="list-disc pl-6 space-y-2">
          <li>Value-added vs non-value-added: every activity is either adding value or not. Ask this question ruthlessly about every step. The answer is often surprising.</li>
          <li>The ratio test: in most non-lean processes, less than 5% of total lead time is value-adding. The improvement opportunity is enormous.</li>
          <li>Muda as information: every waste event is a signal that something in the system is not working as designed. Do not just fix the waste — read the signal.</li>
          <li>The human cost of mura: unevenness is not just an operations problem. Workers in high-mura environments experience chronic stress, uncertainty, and loss of professional pride.</li>
        </ul>
        <BackToTop />

        <h2 id="mistakes">Common Mistakes</h2>
        <Callout variant="mistakes">
          <ul className="list-disc pl-4 space-y-1">
            <li><strong>Hunting muda without addressing mura.</strong> Waste will return if the unevenness driving it is not fixed.</li>
            <li><strong>Treating overproduction as safe.</strong> &quot;Made extra, just in case&quot; hides schedule risk behind inventory risk.</li>
            <li><strong>Ignoring non-utilised talent.</strong> In knowledge work, often the largest waste of all.</li>
            <li><strong>Treating muri as a motivational problem.</strong> &quot;Push harder&quot; is the wrong response to overburden.</li>
          </ul>
        </Callout>
        <BackToTop />

        <h2 id="in-app">In the Application</h2>
        <Callout variant="app">
          <ul className="list-disc pl-4 space-y-1">
            <li><strong>Waste Observations module</strong> — catalogue all eight DOWNTIME waste types with Three M classification.</li>
            <li><strong>Items / Issues tracker</strong> — the RCA module, linked to an item, traces issues to root causes, often revealing muri or mura as the driver.</li>
            <li><strong>KPI Dashboard</strong> — growing lead time is a mura/muri signal; declining first-pass yield is a muda signal.</li>
          </ul>
        </Callout>
        <BackToTop />

        <h2 id="reading">Further Reading</h2>
        <Callout variant="reading">
          <ul className="list-disc pl-4 space-y-1">
            <li>Taiichi Ohno — <em>Toyota Production System</em> (1978)</li>
            <li>James Womack &amp; Daniel Jones — <em>Lean Thinking</em> (1996)</li>
            <li>Jeffrey Liker — <em>The Toyota Way</em> (2004)</li>
            <li>Pascal Dennis — <em>Lean Production Simplified</em> (2007)</li>
          </ul>
        </Callout>
        <BackToTop />
      </div>
    </>
  )
}

function Section5() {
  const toc: TocItem[] = [
    { id: 'what-is',     label: 'What Is a Value Stream?' },
    { id: 'why-map',     label: 'Why Map It?' },
    { id: 'process',     label: 'The VSM Process' },
    { id: 'metrics',     label: 'Key VSM Metrics' },
    { id: 'symbols',     label: 'VSM Symbols and Notation' },
    { id: 'service',     label: 'VSM in Service and Knowledge Work' },
    { id: 'pitfalls',    label: 'Common Pitfalls' },
    { id: 'thinking',    label: 'Thinking Patterns' },
    { id: 'mistakes',    label: 'Common Mistakes' },
    { id: 'in-app',      label: 'In the Application' },
    { id: 'reading',     label: 'Further Reading' },
  ]
  return (
    <>
      <GuideToc items={toc} />
      <div className="prose prose-invert max-w-none space-y-6">
        <h2 id="what-is">What Is a Value Stream?</h2>
        <p>A value stream is the sequence of all activities — both value-adding and non-value-adding — required to bring a product or service from raw material to the customer. It spans the entire flow, including information flows that schedule and direct the work. A process map describes what happens inside a department; a value stream map describes what happens across the whole system.</p>
        <BackToTop />

        <h2 id="why-map">Why Map It?</h2>
        <p>VSM makes the invisible visible — specifically, waste, delay, and disconnection. Before VSM, organisations typically improve locally, which is often counterproductive at the system level: making one station faster while the bottleneck remains elsewhere simply creates more inventory upstream of the bottleneck. VSM forces a <em>systems view</em>: optimise the whole, not the parts.</p>
        <BackToTop />

        <h2 id="process">The VSM Process</h2>
        <p><strong>1. Define the product family</strong> — map one family of products/services that follow similar process routes. Choose what is most strategically important or representative.</p>
        <p><strong>2. Map the current state</strong> — walk the value stream from customer back to supplier. Observe directly. The map captures process boxes (with cycle time, uptime, operators), inventory triangles (quantities), push arrows or pull loops, information flows, and a timeline showing value-adding vs non-value-adding time. Complete in a single day.</p>
        <p><strong>3. Analyse and identify waste</strong> — look at inventory triangles (biggest flags), cycle times vs takt time (bottlenecks vs overproducers), and the ratio of value-adding to total lead time. In most unmapped processes, value-adding time is less than 5% of total lead time.</p>
        <p><strong>4. Design the future state</strong> — a specific, achievable design targeting 3–12 months. Guided by: What is takt time? Where can we use continuous flow? Where will we use pull? What is the pacemaker process?</p>
        <p><strong>5. Build an implementation plan</strong> — convert the future state into value-stream loops, each the target of a kaizen event or structured project.</p>
        <BackToTop />

        <h2 id="metrics">Key VSM Metrics</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead><tr className="border-b border-border">
              <th className="text-left p-2">Metric</th><th className="text-left p-2">Definition</th>
            </tr></thead>
            <tbody>
              {[
                ['Takt time','Available time ÷ customer demand'],
                ['Cycle time','Time to complete one unit at a given step'],
                ['Lead time','Total elapsed time from start to end'],
                ['Value-adding time','Sum of process cycle times'],
                ['Process efficiency','Value-adding time ÷ total lead time (typically 1–5%)'],
                ['Inventory days','Units in inventory ÷ daily customer demand'],
                ['Uptime','% of scheduled time a process is actually running'],
              ].map(([m,d]) => (
                <tr key={m} className="border-b border-border/50">
                  <td className="p-2 font-medium">{m}</td>
                  <td className="p-2 text-foreground">{d}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <ThinkingPattern>
          Walk before you draw. The physical act of following a product through its entire value stream generates insights that no desk research can replicate. A 3% process efficiency is not embarrassing — it is exciting: 97% improvement potential.
        </ThinkingPattern>
        <BackToTop />

        <h2 id="symbols">VSM Symbols and Notation</h2>
        <p>Standard VSM uses symbols developed by the Lean Enterprise Institute. Consistency matters because VSM is a communication tool — a map drawn with non-standard notation requires explanation every time it is read:</p>
        <ul className="list-disc pl-6 space-y-2">
          <li><strong>Process box</strong> — rectangle representing a process step</li>
          <li><strong>Inventory triangle</strong> — stock between steps</li>
          <li><strong>Push arrow</strong> — pushed or scheduled workflow</li>
          <li><strong>Pull loop</strong> — kanban or pull replenishment</li>
          <li><strong>Supplier / Customer icons</strong> — factory icons at the start and end of the map</li>
          <li><strong>Information flow arrows</strong> — straight arrow for electronic, lightning-bolt for manual</li>
          <li><strong>Kaizen burst</strong> — starburst shape marking an improvement opportunity area</li>
          <li><strong>Production control box</strong> — central scheduling function</li>
        </ul>
        <BackToTop />

        <h2 id="service">VSM in Service and Knowledge Work</h2>
        <p>VSM applies equally to any process with repeatable steps. Adaptations: the &quot;product&quot; is a request, case, or document; &quot;inventory&quot; is work-in-progress (tickets in a queue, emails awaiting response); cycle time must be measured from observation; information flows are often more central than in manufacturing.</p>
        <BackToTop />

        <h2 id="pitfalls">Common Pitfalls</h2>
        <p>The most common pitfall is treating VSM as a documentation project rather than an improvement driver. An organisation with a meticulously documented current state but no future state has produced a very expensive poster.</p>
        <p>A second common pitfall is drawing the map without walking the process. Maps drawn from memory show how the process is <em>supposed</em> to work, not how it <em>actually</em> works. The current state must be observed directly.</p>
        <BackToTop />

        <h2 id="thinking">Thinking Patterns</h2>
        <ul className="list-disc pl-6 space-y-2">
          <li>Walk before you draw. The physical act of following a product through its entire value stream generates insights no desk research can replicate.</li>
          <li>The ratio is the message. When process efficiency is 3%, the correct response is excitement — 97% improvement potential.</li>
          <li>Future state is a hypothesis. It needs to be tested, refined, and updated as implementation reveals unexpected obstacles.</li>
          <li>Map the information flow, not just the material flow. In most processes, the information flow is more broken than the material flow.</li>
        </ul>
        <BackToTop />

        <h2 id="mistakes">Common Mistakes</h2>
        <Callout variant="mistakes">
          <ul className="list-disc pl-4 space-y-1">
            <li><strong>Drawing the map in a meeting room.</strong> VSM must be done on the gemba — walking the actual process.</li>
            <li><strong>Treating VSM as a documentation project.</strong> A meticulously documented current state with no future state is a very expensive poster.</li>
            <li><strong>Mapping too large a scope.</strong> Start with one product family, one end-to-end flow.</li>
            <li><strong>Ignoring information flows.</strong> The scheduling system and demand communication are part of the value stream.</li>
            <li><strong>Treating VSM as a one-time exercise.</strong> Value streams change; map at least annually.</li>
          </ul>
        </Callout>
        <BackToTop />

        <h2 id="in-app">In the Application</h2>
        <Callout variant="app">
          <ul className="list-disc pl-4 space-y-1">
            <li><strong>Canvas-based VSM editor</strong> — built on React Flow with standard notation (process steps, inventory triangles, supplier/customer, kaizen bursts, data boxes, timeline; push, pull, and information-flow arrows). Press <em>Save</em> to keep your changes; the editor shows <em>Unsaved changes</em> until you do.</li>
            <li><strong>Current and future state maps</strong> — each map is tagged as current or future; draw the future state as a separate map and compare the two.</li>
            <li><strong>Node data</strong> — cycle time, lead time, inventory, and operators shown on each node; put other measures (uptime, batch size) in a data box.</li>
            <li><strong>Kaizen bursts</strong> — drawing elements labelled with the item reference or event title they stand for; they are not linked to records.</li>
            <li><strong>Immutable audit trail</strong> — creating, editing, canvas saves, and archiving are recorded.</li>
          </ul>
        </Callout>
        <BackToTop />

        <h2 id="reading">Further Reading</h2>
        <Callout variant="reading">
          <ul className="list-disc pl-4 space-y-1">
            <li>Mike Rother &amp; John Shook — <em>Learning to See</em> (1998) — the canonical VSM text</li>
            <li>James Womack &amp; Daniel Jones — <em>Lean Thinking</em> (1996)</li>
            <li>Karen Martin &amp; Mike Osterling — <em>Value Stream Mapping</em> (2014) — service/knowledge work</li>
          </ul>
        </Callout>
        <BackToTop />
      </div>
    </>
  )
}

function Section6() {
  const toc: TocItem[] = [
    { id: 'what-is',     label: 'What Is 5S?' },
    { id: 'pillars',     label: 'The Five Pillars' },
    { id: 'not-cleaning',label: '5S Is Not Housekeeping' },
    { id: 'visual',      label: 'Visual Management and 5S' },
    { id: 'knowledge',   label: '5S in Knowledge Work' },
    { id: 'auditing',    label: 'Auditing 5S' },
    { id: 'thinking',    label: 'Thinking Patterns' },
    { id: 'mistakes',    label: 'Common Mistakes' },
    { id: 'in-app',      label: 'In the Application' },
    { id: 'reading',     label: 'Further Reading' },
  ]
  return (
    <>
      <GuideToc items={toc} />
      <div className="prose prose-invert max-w-none space-y-6">
        <h2 id="what-is">What Is 5S?</h2>
        <p>5S is a workplace organisation methodology: <strong>Seiri (Sort)</strong>, <strong>Seiton (Set in Order)</strong>, <strong>Seiso (Shine)</strong>, <strong>Seiketsu (Standardise)</strong>, and <strong>Shitsuke (Sustain)</strong>. Its purpose: create a workplace where the normal state is immediately distinguishable from an abnormal state — any deviation visible without inspection. 5S is often described as the foundation of TPS, not one module among many.</p>
        <BackToTop />

        <h2 id="pillars">The Five Pillars</h2>
        <p><strong>Sort (Seiri)</strong> — remove everything not needed for current work. Tool: the red tag. Any item in doubt is tagged and moved to a holding area; unclaimed items are removed after 30 days. Sort is often emotionally difficult — unused items feel like options, but they are inventory waste.</p>
        <p><strong>Set in Order (Seiton)</strong> — arrange remaining items for easy find, use, and return. Tools: shadow boards (missing tools immediately visible), floor marking, labelling, colour coding. Design criterion: most frequently used items closest to point of use.</p>
        <p><strong>Shine (Seiso)</strong> — clean as inspection. When a machine is cleaned, every surface is examined. Oil leaks, loose bolts, worn components are first discovered during Shine. This is preventive maintenance, not cosmetic cleanliness.</p>
        <p><strong>Standardise (Seiketsu)</strong> — convert the first three S&apos;s into ongoing standards: 5S schedules, visual standards (photos of correct state), standard work for maintenance, checklists. Without Seiketsu, the first three S&apos;s decay.</p>
        <p><strong>Sustain (Shitsuke)</strong> — make 5S a habit. Requires regular audits, visible leadership participation, continuous improvement based on audit findings, and recognition. A team that understands <em>why</em> 5S matters will sustain it without being told.</p>
        <BackToTop />

        <h2 id="not-cleaning">5S Is Not Housekeeping</h2>
        <p>5S is a <em>problem-prevention</em> and <em>waste-reduction</em> methodology. It prevents motion waste, prevents defects (equipment deterioration caught early), prevents overproduction (inventory visible and bounded), and enables standard work. A useful test: &quot;what problem does this 5S element solve?&quot; If you cannot answer, the element may be decoration rather than discipline.</p>
        <BackToTop />

        <h2 id="visual">Visual Management and 5S</h2>
        <p>Visual management is the principle that system state should be immediately apparent without investigation. 5S implements it at the workspace level: shadow boards (present vs absent), floor markings (correct vs incorrect location), min/max labels (normal vs abnormal quantity), clean surfaces (operational vs broken).</p>
        <BackToTop />

        <h2 id="knowledge">5S in Knowledge Work and Digital Environments</h2>
        <ul className="list-disc pl-6 space-y-1">
          <li><strong>Sort</strong>: archive/delete digital files no longer needed; clear inboxes.</li>
          <li><strong>Set in Order</strong>: consistent folder structures, naming conventions, pinned frequently-accessed docs.</li>
          <li><strong>Shine</strong>: regular review of data quality — identify and correct incorrect or duplicate records.</li>
          <li><strong>Standardise</strong>: document templates, naming standards, shared style guides.</li>
          <li><strong>Sustain</strong>: regular digital 5S audits, team norms around file organisation.</li>
        </ul>
        <BackToTop />

        <h2 id="auditing">Auditing 5S</h2>
        <p>A 5S audit is a structured, scored assessment against defined standards. Effective auditing: defined criteria for each score at each pillar; regular cadence (monthly minimum); cross-functional auditors (fresh eyes); and — critically — every audit generates specific improvement actions with owners and due dates. An audit that produces a score but no actions is evaluation, not kaizen.</p>
        <BackToTop />

        <h2 id="thinking">Thinking Patterns</h2>
        <ul className="list-disc pl-6 space-y-2">
          <li>The floor tells you the truth. A well-maintained 5S environment communicates the management team&apos;s standards without saying a word.</li>
          <li>Standardise before you improve. You cannot kaizen a workspace that has no standard state. Establish the baseline first.</li>
          <li>Every S must support the work. 5S elements that don&apos;t directly support the work are decoration. Decoration does not sustain.</li>
          <li>Shine is maintenance, not morale. The reason to clean the machine is to find the oil leak before it becomes a failure.</li>
        </ul>
        <BackToTop />

        <h2 id="mistakes">Common Mistakes</h2>
        <Callout variant="mistakes">
          <ul className="list-disc pl-4 space-y-1">
            <li><strong>Running 5S as a one-time blitz.</strong> Without Standardise and Sustain, the first three S&apos;s revert within three months.</li>
            <li><strong>Delegating 5S to facilities rather than teams.</strong> 5S must be owned by the people who work in the space.</li>
            <li><strong>Skipping Sort before Set in Order.</strong> Organising a workspace still containing unnecessary items wastes effort.</li>
            <li><strong>Using 5S audits as punishment.</strong> Low scores should trigger coaching, not discipline.</li>
          </ul>
        </Callout>
        <BackToTop />

        <h2 id="in-app">In the Application</h2>
        <Callout variant="app">
          <ul className="list-disc pl-4 space-y-1">
            <li><strong>Audit templates</strong> — create reusable templates with scored criteria for each of the five pillars, optionally tied to a process area.</li>
            <li><strong>Audit runs</strong> — conduct audits and record a score, note, and optional photo per criterion; the run total is the sum of the scores. A completed run is final.</li>
            <li><strong>Trend chart</strong> — the Stats Dashboard shows the monthly average 5S score across completed runs.</li>
            <li><strong>From finding to improvement</strong> — nothing is created automatically: raise an improvement item yourself for each criterion that scores below your agreed minimum.</li>
          </ul>
        </Callout>
        <BackToTop />

        <h2 id="reading">Further Reading</h2>
        <Callout variant="reading">
          <ul className="list-disc pl-4 space-y-1">
            <li>Hiroyuki Hirano — <em>5 Pillars of the Visual Workplace</em> (1995)</li>
            <li>Gwendolyn Galsworth — <em>Visual Workplace, Visual Thinking</em> (2005)</li>
            <li>Jeffrey Liker — <em>The Toyota Way</em> (2004)</li>
          </ul>
        </Callout>
        <BackToTop />
      </div>
    </>
  )
}

function Section7() {
  const toc: TocItem[] = [
    { id: 'what-is',     label: 'What Is an A3?' },
    { id: 'structure',   label: 'The A3 Structure' },
    { id: 'a3-thinking', label: 'A3 as a Thinking Process' },
    { id: 'types',       label: 'Types of A3' },
    { id: 'a3-pdca',     label: 'A3 and PDCA' },
    { id: 'coaching',    label: 'The Coaching Role' },
    { id: 'thinking',    label: 'Thinking Patterns' },
    { id: 'mistakes',    label: 'Common Mistakes' },
    { id: 'in-app',      label: 'In the Application' },
    { id: 'reading',     label: 'Further Reading' },
  ]
  return (
    <>
      <GuideToc items={toc} />
      <div className="prose prose-invert max-w-none space-y-6">
        <h2 id="what-is">What Is an A3?</h2>
        <p>An A3 is a structured problem-solving format — named for the ISO A3 paper size — that fits everything on a single page. The constraint is deliberate: it forces clarity and concise thinking. The A3 is not primarily a document; it is a <em>thinking process</em> that works through problems from observation of current state through root cause analysis to countermeasure design and results verification.</p>
        <BackToTop />

        <h2 id="structure">The A3 Structure</h2>
        <p>The left side describes current reality; the right side describes intended future reality.</p>
        <ol className="list-decimal pl-6 space-y-2">
          <li><strong>Background and business case</strong> — why does this problem matter? Is it important enough to invest structured problem-solving time in?</li>
          <li><strong>Current condition</strong> — data-driven, visual description based on <em>observation</em>. &quot;First-pass yield is 73%, down from 91% six months ago, with 67% of defects at the assembly step&quot; — not &quot;the process is broken.&quot;</li>
          <li><strong>Problem statement</strong> — precise, measurable gap between current condition and expected standard. Avoid embedded assumptions about cause or solution.</li>
          <li><strong>Target condition</strong> — specific, measurable desired state. Ambitious but achievable within the A3&apos;s timeframe.</li>
          <li><strong>Root cause analysis</strong> — the analytical heart. Tools: <strong>5 Whys</strong> (follow one causal chain until you reach the actionable root), <strong>fishbone diagram</strong> (organise possible causes by category), <strong>data analysis</strong> (stratify by time, location, operator, machine). Show the work — a reader should follow the reasoning.</li>
          <li><strong>Countermeasures</strong> — specific actions addressing the root cause, not symptoms. Each traces back to a specific root cause. Each is testable.</li>
          <li><strong>Implementation plan</strong> — who does what, by when. Without this, the A3 is an analysis document, not an improvement vehicle.</li>
          <li><strong>Follow-up and results</strong> — filled in after implementation. What actually happened? Did the countermeasures achieve the target condition? The most important section, and the most frequently omitted.</li>
        </ol>
        <BackToTop />

        <h2 id="a3-thinking">A3 as a Thinking Process</h2>
        <p>The A3 structure enforces the PDCA cycle: Plan (Sections 1–6) → Do (Section 7) → Check (Section 8) → Act (next iteration). More importantly, it enforces <em>sequential thinking</em>: you cannot write Section 6 convincingly without Section 5; you cannot write Section 5 without Section 2 with real data. The structure prevents jumping to solutions before understanding the problem.</p>
        <ThinkingPattern>
          Section 8 is not optional. An A3 without follow-up results is an intention, not an improvement. The check step converts activity into learning.
        </ThinkingPattern>
        <BackToTop />

        <h2 id="types">Types of A3</h2>
        <p><strong>Problem-solving A3</strong> — the most common type, for addressing a specific problem.</p>
        <p><strong>Proposal A3</strong> — for proposing a significant change or investment. Forces the proposer to make a coherent case on one page.</p>
        <p><strong>Status A3</strong> — for communicating project progress: objectives, current status vs plan, risks, next steps.</p>
        <BackToTop />

        <h2 id="a3-pdca">A3 and PDCA</h2>
        <p>The A3 is the visible manifestation of scientific thinking — hypothesis generation, experiment design, evidence gathering, conclusion drawing, and iteration. The most important habit the A3 builds is checking your own thinking.</p>
        <p>Section 5 forces you to ask: <em>do I actually know what is causing this problem?</em> Section 8 forces you to ask: <em>did my countermeasure actually work?</em> These are questions that most organisations never ask systematically — and the absence of these questions is why problems recur.</p>
        <BackToTop />

        <h2 id="coaching">The Coaching Role</h2>
        <p>In Toyota&apos;s practice, the A3 is a learning conversation between problem-solver and manager. The manager&apos;s role is not to provide answers — it is to ask questions that help the problem-solver see more clearly: &quot;How do you know this is the current condition?&quot;, &quot;What else could explain the data?&quot;, &quot;What would tell you the countermeasure has failed?&quot; This coaching style develops problem-solving capability across the organisation over time.</p>
        <BackToTop />

        <h2 id="thinking">Thinking Patterns</h2>
        <ul className="list-disc pl-6 space-y-2">
          <li>The problem is not the countermeasure. A problem statement describes a gap in reality. Confusing these means you skip root cause analysis and go straight to solutions.</li>
          <li>Data before diagnosis. If you cannot describe the current condition in numbers, you do not yet understand it well enough to diagnose it. Return to the gemba and measure.</li>
          <li>One root cause chain at a time. The 5 Whys works by following a single causal chain to its root. Branching too early produces shallow, untestable hypotheses.</li>
          <li>Section 8 is not optional. An A3 without follow-up results is an intention, not an improvement.</li>
        </ul>
        <BackToTop />

        <h2 id="mistakes">Common Mistakes</h2>
        <Callout variant="mistakes">
          <ul className="list-disc pl-4 space-y-1">
            <li><strong>Writing solutions in the problem statement.</strong> Keep the problem statement in the language of gaps and symptoms.</li>
            <li><strong>Shallow 5 Whys.</strong> Stopping at &quot;the operator made a mistake&quot; instead of continuing to the systemic root cause.</li>
            <li><strong>Too many countermeasures.</strong> An A3 with ten countermeasures is evidence of insufficient root cause analysis. Real root causes are typically one or two.</li>
            <li><strong>No Section 8.</strong> The most common failure. Without results measurement, the A3 is activity management, not learning.</li>
            <li><strong>A3 as reporting, not thinking.</strong> A manager who asks hard questions prevents cosmetic A3s.</li>
          </ul>
        </Callout>
        <BackToTop />

        <h2 id="in-app">In the Application</h2>
        <Callout variant="app">
          <ul className="list-disc pl-4 space-y-1">
            <li><strong>A3 Report Builder</strong> — a text field for each standard section, with a prompt in each, and an optional link to one improvement item.</li>
            <li><strong>RCA alongside the A3</strong> — the 5 Whys chain and fishbone live in the RCA module for the same item; summarise the result in the A3&apos;s Root Cause Summary. The item page lists both.</li>
            <li><strong>Status workflow</strong> — draft, in review, approved, closed. Only a manager or above can move an A3 to approved or closed, and the sign-off records who and when.</li>
            <li><strong>Print / Save PDF</strong> — the A3 view prints through the browser&apos;s print dialog.</li>
            <li><strong>Results discipline</strong> — the app does not block closing an A3 with empty Results; make it a team rule to close only with measured outcomes.</li>
          </ul>
        </Callout>
        <BackToTop />

        <h2 id="reading">Further Reading</h2>
        <Callout variant="reading">
          <ul className="list-disc pl-4 space-y-1">
            <li>John Shook — <em>Managing to Learn</em> (2008)</li>
            <li>Durward Sobek &amp; Art Smalley — <em>Understanding A3 Thinking</em> (2008)</li>
            <li>Mike Rother — <em>Toyota Kata</em> (2010)</li>
            <li>Pascal Dennis — <em>Getting the Right Things Done</em> (2006)</li>
          </ul>
        </Callout>
        <BackToTop />
      </div>
    </>
  )
}

function Section8() {
  const toc: TocItem[] = [
    { id: 'standard-work',   label: 'Standard Work: The Foundation' },
    { id: 'visual-mgmt',     label: 'Visual Management' },
    { id: 'knowledge',       label: 'Standard Work in Knowledge Work' },
    { id: 'thinking',        label: 'Thinking Patterns' },
    { id: 'mistakes',        label: 'Common Mistakes' },
    { id: 'in-app',          label: 'In the Application' },
    { id: 'reading',         label: 'Further Reading' },
  ]
  return (
    <>
      <GuideToc items={toc} />
      <div className="prose prose-invert max-w-none space-y-6">
        <h2 id="standard-work">Standard Work: The Foundation of Improvement</h2>
        <p>Standard work is the documented, agreed-upon best method for performing a task — based on observation and data, maintained at the point of use, and updated whenever a better method is found. It is the foundation on which all improvement rests: you cannot improve a process with no defined standard.</p>
        <p>Standard work is <em>not</em> a procedure manual (which describes policy and compliance) and it is <em>not</em> permanent (it is the current best method, explicitly temporary). Ohno defined standard work as having three components: <strong>takt time</strong> (the rate work must complete to meet demand), <strong>work sequence</strong> (the specific order of tasks), and <strong>standard work-in-process</strong> (minimum WIP needed to complete a cycle without stoppage).</p>
        <p>Standard work is created by <em>observing the current best performer</em> — not by designing an ideal in theory. The resulting documentation is posted at the workstation, visible to the person doing the work, open to challenge by anyone who thinks there is a better way.</p>
        <p>The relationship with kaizen: <strong>standards → improve → new standards → improve</strong>. Each improvement preserved in the standard so gains cannot be lost when the person who made them moves on.</p>
        <BackToTop />

        <h2 id="visual-mgmt">Visual Management</h2>
        <p>Visual management: the status of any system should be immediately apparent to anyone looking at it — without a report, a conversation, or an investigation. Normal conditions should look different from abnormal conditions.</p>
        <p>The hierarchy of visual controls:</p>
        <ol className="list-decimal pl-6 space-y-1">
          <li><strong>Information</strong> — a display communicating data. Requires the viewer to interpret and decide whether to act. Weakest form.</li>
          <li><strong>Warning</strong> — a signal that something is at risk (colour-coded KPI, amber light). Prompts attention.</li>
          <li><strong>Control</strong> — a mechanism that prevents an abnormal action (poka-yoke that stops a machine, a form that cannot submit incomplete). Most reliable — does not depend on the viewer noticing.</li>
        </ol>
        <p>Always prefer higher-level controls. A <strong>daily management board</strong> brings together Safety, Quality, Delivery, Cost, and People metrics for daily stand-up meetings (10–15 minutes), replacing lengthy status meetings.</p>
        <ThinkingPattern>
          Abnormal = information. The purpose of a standard is not compliance — it is to make deviations visible. A deviation from standard work is a kaizen trigger: why is the standard not being followed? Is the standard wrong? Is there a process problem?
        </ThinkingPattern>
        <BackToTop />

        <h2 id="knowledge">Standard Work in Knowledge Work</h2>
        <p>Standard work in knowledge work: the logic is unchanged — define the current best method, document it, use as a baseline for improvement. Common examples: onboarding checklists, meeting formats, decision frameworks, communication templates, code review checklists.</p>
        <p>The resolution for the &quot;creativity vs standardisation&quot; objection: standardise the <em>process</em> (steps, sequence, quality checks) while leaving room for <em>content</em> judgement within the standard process. A standard meeting format does not constrain what decisions are made; it ensures the meeting is structured to produce decisions efficiently.</p>
        <BackToTop />

        <h2 id="thinking">Thinking Patterns</h2>
        <ul className="list-disc pl-6 space-y-2">
          <li>Standard work is descriptive, not prescriptive. It describes the best known method, not an ideal. Based on observation of what actually works, not theoretical design.</li>
          <li>A standard nobody follows is not a standard — it is documentation. Standards not followed are telling you something: investigate rather than mandate.</li>
          <li>Abnormal = information. The purpose of a standard is not compliance — it is to make deviations visible. A deviation from standard work is a kaizen trigger.</li>
          <li>Standardise the improvement before you start the next one. Update the standard work immediately after a successful improvement.</li>
        </ul>
        <BackToTop />

        <h2 id="mistakes">Common Mistakes</h2>
        <Callout variant="mistakes">
          <ul className="list-disc pl-4 space-y-1">
            <li><strong>Writing standard work without observing.</strong> Always time actual cycles from direct observation.</li>
            <li><strong>Standard work as bureaucracy.</strong> It belongs at the workstation, in the hands of the person doing the work — not filed and audited.</li>
            <li><strong>Not updating standards after improvement.</strong> The standard update is the last step of every successful kaizen, not optional.</li>
            <li><strong>Visual management as decoration.</strong> Every element needs a clear owner, update cadence, and connection to decision-making.</li>
            <li><strong>Equating standardisation with rigidity.</strong> Standard work is the current best method — by definition temporary and improvable.</li>
          </ul>
        </Callout>
        <BackToTop />

        <h2 id="in-app">In the Application</h2>
        <Callout variant="app">
          <ul className="list-disc pl-4 space-y-1">
            <li><strong>Items tracker</strong> — a visual management board for the improvement backlog: open, overdue, in review.</li>
            <li><strong>KPI Dashboard</strong> — each KPI&apos;s trend chart against its target line.</li>
            <li><strong>Overview and Stats Dashboards</strong> — my items, overdue actions, team workload, and programme charts such as benefit realisation and the 5S score trend.</li>
            <li><strong>A3 Reports</strong> — the A3 format is itself standard work for problem-solving.</li>
            <li><strong>Audit Templates</strong> — define the 5S standard for each area; visible, scored, and updated as the standard improves.</li>
          </ul>
        </Callout>
        <BackToTop />

        <h2 id="reading">Further Reading</h2>
        <Callout variant="reading">
          <ul className="list-disc pl-4 space-y-1">
            <li>Taiichi Ohno — <em>Toyota Production System</em> (1978)</li>
            <li>Masaaki Imai — <em>Gemba Kaizen</em> (1997)</li>
            <li>Gwendolyn Galsworth — <em>Visual Workplace, Visual Thinking</em> (2005)</li>
            <li>Jeffrey Liker — <em>The Toyota Way</em> (2004)</li>
          </ul>
        </Callout>
        <BackToTop />
      </div>
    </>
  )
}

function Section9() {
  const toc: TocItem[] = [
    { id: 'why',         label: 'Why Measurement Matters' },
    { id: 'kpis',        label: 'The Right KPIs: SQDCP' },
    { id: 'leading',     label: 'Leading vs Lagging Indicators' },
    { id: 'process-vs-outcome', label: 'Process vs Outcome Metrics' },
    { id: 'hoshin',      label: 'Hoshin Kanri' },
    { id: 'danger',      label: 'The Danger of Metric Fixation' },
    { id: 'cadence',     label: 'Measurement Cadence' },
    { id: 'thinking',    label: 'Thinking Patterns' },
    { id: 'mistakes',    label: 'Common Mistakes' },
    { id: 'in-app',      label: 'In the Application' },
    { id: 'reading',     label: 'Further Reading' },
  ]
  return (
    <>
      <GuideToc items={toc} />
      <div className="prose prose-invert max-w-none space-y-6">
        <h2 id="why">Why Measurement Matters in Lean</h2>
        <p>&quot;In God we trust. All others must bring data.&quot; Measurement in lean serves three purposes: establishing the baseline (you cannot improve what you cannot measure), detecting problems (trends show issues before they become crises), and verifying improvement (the Check step of PDCA requires data, not intuition).</p>
        <BackToTop />

        <h2 id="kpis">The Right KPIs: SQDCP</h2>
        <p>Lean organisations measure across five dimensions — <strong>Safety, Quality, Delivery, Cost, People</strong>:</p>
        <ul className="list-disc pl-6 space-y-2">
          <li><strong>Safety</strong>: incident rate, near-miss rate (high reporting is a positive indicator), open safety actions, days since last incident. Safety is always first.</li>
          <li><strong>Quality</strong>: first-pass yield (the gold standard — measures quality at point of production), defects per unit, customer complaints, cost of poor quality.</li>
          <li><strong>Delivery</strong>: on-time delivery, lead time, cycle time, schedule attainment.</li>
          <li><strong>Cost</strong>: OEE (Availability × Performance × Quality; world-class is 85%+), productivity, inventory days, cost per unit.</li>
          <li><strong>People</strong>: kaizen ideas submitted per person per month, ideas implemented rate, training completion, absenteeism, eNPS.</li>
        </ul>
        <BackToTop />

        <h2 id="leading">Leading vs Lagging Indicators</h2>
        <p>A <strong>lagging indicator</strong> measures an outcome already occurred (customer complaints, injury rates). Important, but cannot prevent the outcome it measures. A <strong>leading indicator</strong> measures a condition predicting a future outcome (near-miss rates predict injuries; defect rates at Station 2 predict downstream rework). Effective systems combine both: lagging indicators provide accountability; leading indicators enable intervention.</p>
        <BackToTop />

        <h2 id="process-vs-outcome">Process Metrics vs Outcome Metrics</h2>
        <p>A <strong>process metric</strong> measures whether the process is being followed correctly — standard work adherence, kaizen schedule on track, audits completed. These are largely within the team&apos;s direct control.</p>
        <p>An <strong>outcome metric</strong> measures the result — quality, delivery, cost. Managing exclusively by outcome metrics is reactive: by the time the outcome deteriorates, the problem has already occurred.</p>
        <p>Managing by process metrics is proactive. Toyota focuses management attention on process discipline — if the process is correct and consistently followed, the outcomes will follow. Outcome metrics tell you <em>what</em> happened; process metrics tell you <em>why</em> and enable intervention before the outcome degrades.</p>
        <BackToTop />

        <h2 id="hoshin">Hoshin Kanri: Aligning Metrics to Strategy</h2>
        <p>Hoshin Kanri (方針管理) — &quot;policy deployment&quot; — translates organisational strategy into aligned improvement activity at every level through <strong>catchball</strong>: strategic objectives are proposed by senior leadership, thrown down for team response, thrown back for review, repeated until genuine alignment exists. The result: every team can see how their work connects to the organisation&apos;s direction.</p>
        <BackToTop />

        <h2 id="danger">The Danger of Metric Fixation</h2>
        <p><strong>Goodhart&apos;s Law</strong>: &quot;When a measure becomes a target, it ceases to be a good measure.&quot; Teams measured on &quot;kaizen ideas per month&quot; submit trivial ideas. Factories measured on OEE run low-value work to keep utilisation up. The countermeasure: measure the <em>system</em> — ensure metrics collectively capture overall value stream performance so gaming one is visible in another.</p>
        <BackToTop />

        <h2 id="cadence">Measurement Cadence and Review</h2>
        <div className="overflow-x-auto">
          <table className="w-full text-sm border-collapse">
            <thead><tr className="border-b border-border">
              <th className="text-left p-2">Cadence</th><th className="text-left p-2">Metrics</th>
            </tr></thead>
            <tbody>
              {[
                ['Real-time / shift','Safety incidents, output vs target, line status'],
                ['Daily','First-pass yield, schedule attainment, open andon resolutions'],
                ['Weekly','Lead time trends, OTD, open actions ageing'],
                ['Monthly','Quality trends, cost metrics, kaizen activity rates'],
                ['Quarterly','OEE trends, hoshin progress, strategic KPI review'],
              ].map(([c,m]) => (
                <tr key={c} className="border-b border-border/50">
                  <td className="p-2 font-medium">{c}</td>
                  <td className="p-2 text-foreground">{m}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        <BackToTop />

        <h2 id="thinking">Thinking Patterns</h2>
        <ul className="list-disc pl-6 space-y-2">
          <li>Measure to improve, not to report. Every metric needs a clear owner, defined review cadence, and a process for generating improvement actions when it deviates from target.</li>
          <li>The trend is more important than the number. A FPY of 88% might be fine if it was 82% six months ago; alarming if it was 94%.</li>
          <li>Ask why three times before acting. A metric that moves unexpectedly is a signal requiring interpretation before changing a process.</li>
          <li>Make the measurement simple enough to update. An imperfect metric updated daily is more useful than a perfect metric updated monthly.</li>
        </ul>
        <BackToTop />

        <h2 id="mistakes">Common Mistakes</h2>
        <Callout variant="mistakes">
          <ul className="list-disc pl-4 space-y-1">
            <li><strong>Too many KPIs.</strong> Select 5–8 metrics that most directly reflect value stream health. Review them religiously.</li>
            <li><strong>Reporting metrics upward but not posting for the team.</strong> Post where the team can see them — make performance visible to the people who produce it.</li>
            <li><strong>No target, no context.</strong> Every KPI needs a defined target and displayed trend.</li>
            <li><strong>Gaming the metric.</strong> If it happens, redesign the measurement system — not blame the individuals.</li>
          </ul>
        </Callout>
        <BackToTop />

        <h2 id="in-app">In the Application</h2>
        <Callout variant="app">
          <ul className="list-disc pl-4 space-y-1">
            <li><strong>KPI library</strong> — define KPIs per tenant with unit, baseline, target, direction, owner, and optional area and team. There is no SQDCP category or review cadence field: name the dimension in the KPI and agree the cadence with the team.</li>
            <li><strong>KPI entries</strong> — dated values with an optional note; entries can be corrected or archived, never hard-deleted.</li>
            <li><strong>Trend charts</strong> — recorded values over time with the target as a reference line.</li>
            <li><strong>Benefit realisation tracking</strong> — target vs actual benefit by type, on the Stats Dashboard.</li>
            <li><strong>Hoshin alignment</strong> — KPIs are not linked into a parent/child cascade; use area, team, and naming to show how they support each other.</li>
          </ul>
        </Callout>
        <BackToTop />

        <h2 id="reading">Further Reading</h2>
        <Callout variant="reading">
          <ul className="list-disc pl-4 space-y-1">
            <li>W. Edwards Deming — <em>Out of the Crisis</em> (1982)</li>
            <li>John Seddon — <em>Freedom from Command and Control</em> (2003)</li>
            <li>Eliyahu Goldratt — <em>The Goal</em> (1984)</li>
            <li>Pascal Dennis — <em>Getting the Right Things Done</em> (2006)</li>
          </ul>
        </Callout>
        <BackToTop />
      </div>
    </>
  )
}

function Section10() {
  const toc: TocItem[] = [
    { id: 'format',      label: 'The Kaizen Event Format' },
    { id: 'before',      label: 'Before the Event: Preparation' },
    { id: 'five-days',   label: 'During the Event: The Five Days' },
    { id: 'after',       label: 'After the Event: Sustaining Gains' },
    { id: 'a3-record',   label: 'The A3 as Event Record' },
    { id: 'system',      label: 'Connecting to the Broader System' },
    { id: 'thinking',    label: 'Thinking Patterns' },
    { id: 'mistakes',    label: 'Common Mistakes' },
    { id: 'in-app',      label: 'In the Application' },
    { id: 'reading',     label: 'Further Reading' },
  ]
  return (
    <>
      <GuideToc items={toc} />
      <div className="prose prose-invert max-w-none space-y-6">
        <h2 id="format">The Kaizen Event Format</h2>
        <p>A kaizen event is a focused, time-boxed effort (3–5 days) to make significant improvements in a specific process. It brings together a cross-functional team and concentrates their combined knowledge and energy on a single target. It is the culmination of everything in this guide: JIT, Jidoka, the Three Ms, VSM, 5S, A3 thinking, standard work, and KPI measurement — all applied together.</p>
        <BackToTop />

        <h2 id="before">Before the Event: Preparation</h2>
        <p>The quality of a kaizen event is determined largely by the quality of its preparation.</p>
        <p><strong>Selecting the target</strong>: high impact, observable process, management commitment, and clear scope (&quot;reduce changeover time on Line 3 from 45 to under 20 minutes&quot; — not &quot;improve our entire operation&quot;).</p>
        <p><strong>Forming the team</strong> (4–8 people): team leader (facilitator), 2–3 process operators (non-negotiable — they have the deepest knowledge), 1–2 support functions, and one &quot;fresh eye&quot; with no direct process knowledge (they ask the naive questions).</p>
        <p><strong>Pre-event data collection</strong>: current-state metrics (measured, not estimated), customer requirements, process documentation, problem history, relevant KPIs. A pre-event brief document communicates this before Day 1.</p>
        <BackToTop />

        <h2 id="five-days">During the Event: The Five Days</h2>
        <ul className="list-disc pl-6 space-y-3">
          <li><strong>Day 1 — Observe and Understand.</strong> Entirely dedicated to observation — no solving. Gemba walk: the whole team follows the process end-to-end, timing cycles, counting inventory, interviewing operators. End-of-day: current-state map on the wall, top 3–5 problems identified.</li>
          <li><strong>Day 2 — Analyse and Design.</strong> Root cause analysis of priority problems (5 Whys, fishbone). Future-state design: what changes address the root causes? Prioritised improvement list with owners.</li>
          <li><strong>Day 3 — Implement.</strong> Most energetic day. The standard is &quot;good enough to test&quot; — not perfect, functional enough to try. By end of day: enough changes to run a complete trial.</li>
          <li><strong>Day 4 — Test and Stabilise.</strong> Run the improved process with actual work. Collect results data. Document new standard work before Day 5 — gains not in standard work are gains not yet secured. Document &quot;newspaper items&quot; (post-event commitments) with owners and due dates.</li>
          <li><strong>Day 5 — Report Out and Celebrate.</strong> 30–45 minute presentation covering: problem/scope, current-state findings, root causes, improvements implemented (with before/after photos), results achieved, remaining actions. Then celebrate — kaizen events are hard work.</li>
        </ul>
        <BackToTop />

        <h2 id="after">After the Event: Sustaining the Gains</h2>
        <p>The most common failure mode is what happens after. Sustaining gains requires: a <strong>30-day review</strong> (verify improvements are holding), disciplined <strong>newspaper item follow-up</strong> (tracked until closed), a <strong>standard work audit</strong> (new standard included in 5S checklist), and continued <strong>KPI tracking</strong> at appropriate cadence.</p>
        <BackToTop />

        <h2 id="a3-record">The A3 as Event Record</h2>
        <p>Every kaizen event should produce a completed A3: the problem-solving record (captures the thinking, not just conclusions), the communication artefact (single page telling the complete story), and the organisational learning record (filed so future teams can build on it). An A3 without Section 8 (Follow-Up and Results) is incomplete — the event is not done until results are measured and recorded.</p>
        <BackToTop />

        <h2 id="system">Connecting to the Broader System</h2>
        <p>A kaizen event in isolation produces local improvement. Connected to the broader system, it produces lasting transformation:</p>
        <ul className="list-disc pl-6 space-y-1">
          <li><strong>VSM link</strong>: the target area on the current-state VSM; advance the future-state map; update VSM after the event.</li>
          <li><strong>Hoshin link</strong>: explicit connection to annual strategic improvement priorities.</li>
          <li><strong>Standard work link</strong>: new standard work integrated into the standard work management system — not kept as event documentation.</li>
          <li><strong>KPI link</strong>: improved KPIs tracked in the regular review cycle, not just for the report-out.</li>
        </ul>
        <ThinkingPattern>
          The goal is a better standard, not a perfect event. A kaizen event achieving 60% of its stretch targets with durable standard work is more valuable than one achieving 100% during the week but reverting within a month.
        </ThinkingPattern>
        <BackToTop />

        <h2 id="thinking">Thinking Patterns</h2>
        <ul className="list-disc pl-6 space-y-2">
          <li>Improvement is an experiment, not a commitment. Stay curious and flexible — the process will reveal information that changes the plan.</li>
          <li>The first day is the most important. The quality of observation on Day 1 determines everything that follows.</li>
          <li>Small, fast, reversible changes over large, slow, permanent ones. Especially important on Day 3 when moving equipment before validating.</li>
          <li>Resistance is information. When operators resist a change, they are often telling you something about why the current method exists.</li>
          <li>The goal is a better standard, not a perfect event. 60% of targets with durable standard work is more valuable than 100% that reverts within a month.</li>
        </ul>
        <BackToTop />

        <h2 id="mistakes">Common Mistakes</h2>
        <Callout variant="mistakes">
          <ul className="list-disc pl-4 space-y-1">
            <li><strong>Insufficient preparation.</strong> Events without pre-collected data and clear objectives waste the first day establishing context.</li>
            <li><strong>Partial team participation.</strong> &quot;Available in the afternoons&quot; creates coordination overhead and misses critical observations. Full availability is non-negotiable.</li>
            <li><strong>Solution-first thinking.</strong> Teams arriving with the solution already in mind will find evidence to support their predetermined answer.</li>
            <li><strong>Skipping the report-out.</strong> The report-out converts private team learning into organisational knowledge.</li>
            <li><strong>No follow-up system.</strong> Post-event commitments without a named owner and defined review cadence become a graveyard of good intentions.</li>
            <li><strong>Events as substitutes for culture.</strong> Quarterly events with no daily improvement activity is improvement as a programme, not a culture.</li>
          </ul>
        </Callout>
        <BackToTop />

        <h2 id="in-app">In the Application</h2>
        <Callout variant="app">
          <ul className="list-disc pl-4 space-y-1">
            <li><strong>Kaizen Event Tracker</strong> — record scope, area, team, owner, status, and start and end dates, and link the event&apos;s improvement items. Name team members in the description.</li>
            <li><strong>Measurements</strong> — no built-in pre/post fields: record baseline and results as KPI entries or as benefits on the linked items.</li>
            <li><strong>A3 report</strong> — write an A3 for the event&apos;s main item and complete its Results after the event.</li>
            <li><strong>Newspaper items</strong> — log each commitment as an item or action with an owner and due date, linked to the event; open items show on the Overview Dashboard until closed.</li>
            <li><strong>Past events</strong> — the events list can be searched by title; review past events and their linked items before starting a new one.</li>
          </ul>
        </Callout>
        <BackToTop />

        <h2 id="reading">Further Reading</h2>
        <Callout variant="reading">
          <ul className="list-disc pl-4 space-y-1">
            <li>Masaaki Imai — <em>Gemba Kaizen</em> (1997)</li>
            <li>Jeffrey Liker &amp; David Meier — <em>The Toyota Way Fieldbook</em> (2006)</li>
            <li>Mike Rother &amp; John Shook — <em>Learning to See</em> (1998)</li>
            <li>Pascal Dennis — <em>Lean Production Simplified</em> (2007)</li>
            <li>Art Smalley &amp; Isao Kato — <em>Toyota Kaizen Methods</em> (2011)</li>
          </ul>
        </Callout>
        <BackToTop />
      </div>
    </>
  )
}

// ─── Section renderer map ─────────────────────────────────────────────────────

const CONTENT: Record<string, React.FC> = {
  'overview':            Section1,
  'two-pillars':         Section2,
  'kaizen':              Section3,
  'three-ms':            Section4,
  'vsm':                 Section5,
  'five-s':              Section6,
  'a3':                  Section7,
  'standard-work':       Section8,
  'kpis':                Section9,
  'putting-it-together': Section10,
}

// ─── Page ─────────────────────────────────────────────────────────────────────

export default function GuideSectionPage() {
  const { id = '' } = useParams()
  const meta = SECTIONS[id]
  if (!meta) return <div className="p-12 text-center text-foreground">Guide section not found.</div>

  const Content = CONTENT[id]

  return (
    <main className="max-w-4xl mx-auto px-6 py-12">
      <GuideHeader>
        <Link to="/dashboard" className="text-xs text-foreground hover:text-primary">
          ← Dashboard
        </Link>
        <span className="text-xs text-foreground">/</span>
        <Link to="/guide" className="text-xs text-foreground hover:text-primary">
          Guide
        </Link>
      </GuideHeader>
      <GuideBadges _section={id} />
      <p className="text-xs text-foreground mb-1">Section {meta.section} of 10</p>
      <h1 className="text-4xl font-bold mb-2">{meta.title}</h1>
      <ReadingTime minutes={meta.readingTime} />
      <Content />
      <SectionNav id={id} />
      <GuideLicenseFooter />
    </main>
  )
}
