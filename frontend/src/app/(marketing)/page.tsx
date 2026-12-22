import type { CSSProperties } from 'react';
import Link from 'next/link';
import { ThemeToggle } from '@/components/ui/ThemeToggle';
import {
  Activity,
  ArrowRight,
  ArrowUpRight,
  BellRing,
  Check,
  ChevronDown,
  Download,
  FileCode2,
  GitBranch,
  LayoutDashboard,
  ShieldCheck,
  Webhook,
} from 'lucide-react';

const delay = (ms: number) => ({ '--ds-delay': `${ms}ms` }) as CSSProperties;

const container = 'mx-auto w-full max-w-7xl px-5 sm:px-8 lg:px-10';

const navLinks = [
  { label: 'Product', href: '#product' },
  { label: 'Platform', href: '#platform' },
  { label: 'Features', href: '#features' },
  { label: 'How it works', href: '#how' },
  { label: 'FAQ', href: '#faq' },
];

const previewStats = [
  { label: 'Events tracked', value: '25.5M' },
  { label: 'Avg quality score', value: '93.8%' },
  { label: 'Anomalies detected', value: '42' },
  { label: 'Active alerts', value: '5' },
];

const previewSources = [
  { name: 'clickstream-web', value: '18.3M', width: 100 },
  { name: 'orders-stream', value: '4.8M', width: 26 },
  { name: 'payments-cdc', value: '1.2M', width: 7 },
];

const bigFeatures = [
  {
    icon: ShieldCheck,
    title: 'Quality scoring',
    copy: 'Every batch is scored across six dimensions, so you can see exactly where quality slips.',
    tone: 'bg-sand',
    chips: ['Accuracy', 'Completeness', 'Consistency', 'Timeliness', 'Validity', 'Uniqueness'],
  },
  {
    icon: Activity,
    title: 'Anomaly detection',
    copy: 'Volume drops, null spikes, late arrivals, and duplicate bursts surface as they happen.',
    tone: 'bg-lemon',
    chips: ['Volume drop', 'Null spike', 'Late arrival', 'Duplicates'],
  },
];

const compactFeatures = [
  {
    icon: FileCode2,
    title: 'Schema evolution',
    copy: 'See added fields, removed fields, and type changes on a clean timeline.',
  },
  {
    icon: BellRing,
    title: 'Alert triage',
    copy: 'Filter alerts by severity and status. Resolve them in one click.',
  },
  {
    icon: GitBranch,
    title: 'Pipeline inventory',
    copy: 'Track every source, its status, event count, and latest quality score.',
  },
  {
    icon: Webhook,
    title: 'API ingestion',
    copy: 'Send events with one HTTP call, or batch up to 100 at a time.',
  },
];

const platformPoints = [
  'Top sources ranked by event volume',
  'Six-dimension quality score for every pipeline',
  'Alert triage with one-click resolve',
];

const steps = [
  {
    number: '01',
    title: 'Ingest',
    copy: 'Events flow in from streams, databases, files, and APIs.',
  },
  {
    number: '02',
    title: 'Score',
    copy: 'Each pipeline gets a quality score across six dimensions.',
  },
  {
    number: '03',
    title: 'Alert',
    copy: 'Anomalies surface as alerts your team can triage and resolve.',
  },
];

const faqs = [
  {
    question: 'What is DataSonar?',
    answer:
      'DataSonar is a pipeline observability console. It watches your data sources and shows volume, quality, anomalies, and schema changes on one screen.',
  },
  {
    question: 'How is the quality score calculated?',
    answer:
      'Each pipeline gets a score from six dimensions: accuracy, completeness, consistency, timeliness, validity, and uniqueness. The overview shows the average across pipelines.',
  },
  {
    question: 'What counts as an anomaly?',
    answer:
      'Sudden changes such as volume drops, null spikes, late arrivals, duplicate bursts, and schema drift. Each detected anomaly appears as an alert.',
  },
  {
    question: 'What can I do on the Anomalies page?',
    answer:
      'Filter alerts by status and severity, open the related pipeline, and mark an alert as resolved.',
  },
  {
    question: 'Does the console use live data?',
    answer:
      'Yes. The console reads live data from the DataSonar API. The preview on this page shows example figures.',
  },
];

const footerColumns = [
  {
    title: 'Console',
    links: [
      { label: 'Overview', href: '/overview' },
      { label: 'Pipelines', href: '/pipelines' },
      { label: 'Anomalies', href: '/anomalies' },
    ],
  },
  {
    title: 'Explore',
    links: [
      { label: 'Product', href: '#product' },
      { label: 'Features', href: '#features' },
      { label: 'How it works', href: '#how' },
      { label: 'FAQ', href: '#faq' },
    ],
  },
];

function SonarMark({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" fill="none" className={className} aria-hidden="true">
      <circle cx="6.5" cy="12" r="2" fill="currentColor" />
      <path d="M11 8.5a5 5 0 0 1 0 7" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
      <path d="M14.8 6a8.6 8.6 0 0 1 0 12" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" />
    </svg>
  );
}

function SonarScope() {
  return (
    <div className="relative mx-auto aspect-square w-full max-w-[520px] overflow-hidden rounded-[28px] bg-surface">
      <span className="absolute left-5 top-5 font-mono text-[11px] text-ink-muted">Signal map</span>
      <span className="absolute bottom-5 right-5 font-mono text-[11px] text-ink-muted">
        Prod-Cluster-01
      </span>

      <svg
        viewBox="0 0 480 480"
        className="h-full w-full"
        role="img"
        aria-label="Sonar scope with pulsing echo rings and live pipeline signals"
      >
        <g fill="none" stroke="var(--color-line)">
          <circle cx="240" cy="240" r="70" />
          <circle cx="240" cy="240" r="120" />
          <circle cx="240" cy="240" r="170" />
          <circle cx="240" cy="240" r="216" />
          <line x1="24" y1="240" x2="456" y2="240" />
          <line x1="240" y1="24" x2="240" y2="456" />
        </g>

        <circle className="sonar-ping" cx="240" cy="240" r="120" fill="none" stroke="var(--color-accent)" strokeWidth="1" />
        <circle
          className="sonar-ping"
          cx="240"
          cy="240"
          r="170"
          fill="none"
          stroke="var(--color-accent)"
          strokeWidth="1"
          style={{ '--ds-delay': '1200ms' } as CSSProperties}
        />
        <circle
          className="sonar-ping"
          cx="240"
          cy="240"
          r="216"
          fill="none"
          stroke="var(--color-accent)"
          strokeWidth="1"
          style={{ '--ds-delay': '2400ms' } as CSSProperties}
        />

        <g className="sonar-sweep">
          <line x1="240" y1="240" x2="240" y2="28" stroke="var(--color-accent)" strokeOpacity="0.5" strokeWidth="1" />
        </g>

        <g>
          <circle cx="322" cy="172" r="5" fill="var(--color-ok)" />
          <circle cx="322" cy="172" r="10" fill="none" stroke="var(--color-ok)" strokeOpacity="0.35" />
          <text x="338" y="176" fill="var(--color-ink-secondary)" fontSize="11" fontFamily="var(--font-mono)">
            orders-stream
          </text>
        </g>
        <g>
          <circle cx="150" cy="300" r="5" fill="var(--color-warn)" />
          <circle cx="150" cy="300" r="10" fill="none" stroke="var(--color-warn)" strokeOpacity="0.35" />
          <text x="58" y="326" fill="var(--color-ink-secondary)" fontSize="11" fontFamily="var(--font-mono)">
            payments-cdc
          </text>
        </g>
        <g>
          <circle cx="300" cy="340" r="5" fill="var(--color-crit)" />
          <circle cx="300" cy="340" r="10" fill="none" stroke="var(--color-crit)" strokeOpacity="0.35" />
          <text x="242" y="368" fill="var(--color-ink-secondary)" fontSize="11" fontFamily="var(--font-mono)">
            inventory-sync
          </text>
        </g>

        <circle cx="240" cy="240" r="6" fill="var(--color-accent)" />
      </svg>
    </div>
  );
}

function ConsolePreview() {
  return (
    <div className="overflow-hidden rounded-[26px] border border-ink/10 bg-surface p-2 shadow-[0_30px_80px_-40px_rgba(29,30,32,0.4)]">
      <div className="flex overflow-hidden rounded-[20px] border border-line bg-canvas">
        <div className="hidden w-44 shrink-0 border-r border-line bg-surface p-3 sm:block">
          <div className="flex items-center gap-2 px-2 py-1.5">
            <SonarMark className="h-4 w-4 text-accent" />
            <span className="text-xs font-semibold text-ink">DataSonar</span>
          </div>
          <div className="mt-4 space-y-1">
            <span className="flex h-7 items-center gap-2 rounded-full bg-raised px-2.5 text-[11px] font-medium text-ink">
              <LayoutDashboard className="h-3.5 w-3.5 text-accent" aria-hidden="true" />
              Overview
            </span>
            <span className="flex h-7 items-center gap-2 px-2.5 text-[11px] text-ink-secondary">
              <GitBranch className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
              Pipelines
            </span>
            <span className="flex h-7 items-center gap-2 px-2.5 text-[11px] text-ink-secondary">
              <BellRing className="h-3.5 w-3.5 text-ink-muted" aria-hidden="true" />
              Anomalies
            </span>
          </div>
        </div>

        <div className="min-w-0 flex-1">
          <div className="flex h-11 items-center justify-between border-b border-line bg-surface px-4">
            <span className="rounded-full border border-line bg-canvas px-2.5 py-1 font-mono text-[10px] text-ink-secondary">
              Prod-Cluster-01
            </span>
            <span className="inline-flex items-center gap-1.5 text-[10px] text-ink-muted">
              <span className="h-1.5 w-1.5 rounded-full bg-ok" aria-hidden="true" />
              Live
            </span>
          </div>

          <div className="p-4 sm:p-5">
            <p className="text-sm font-semibold tracking-[-0.01em] text-ink">Overview</p>
            <p className="mt-0.5 text-[11px] text-ink-muted">
              Pipeline health and data quality over the last 24 hours
            </p>

            <div className="mt-4 grid grid-cols-2 gap-2.5 lg:grid-cols-4">
              {previewStats.map((stat) => (
                <div key={stat.label} className="rounded-xl bg-surface p-3">
                  <p className="text-[10px] text-ink-secondary">{stat.label}</p>
                  <p className="mt-1.5 font-mono text-lg leading-none text-ink tabular-nums">
                    {stat.value}
                  </p>
                </div>
              ))}
            </div>

            <div className="mt-2.5 rounded-xl bg-surface p-3.5">
              <div className="flex items-center justify-between gap-3">
                <p className="text-[11px] font-medium text-ink">System volume</p>
                <span className="inline-flex items-center gap-3 text-[10px] text-ink-muted">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-0.5 w-3 rounded-full bg-accent" aria-hidden="true" />
                    Volume
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-1.5 w-1.5 rounded-full bg-crit" aria-hidden="true" />
                    Anomaly
                  </span>
                </span>
              </div>
              <svg
                viewBox="0 0 640 130"
                preserveAspectRatio="none"
                className="mt-3 h-24 w-full"
                role="img"
                aria-label="Volume chart with one anomaly spike"
              >
                <g stroke="var(--color-line)">
                  <line x1="0" y1="16" x2="640" y2="16" />
                  <line x1="0" y1="70" x2="640" y2="70" />
                  <line x1="0" y1="118" x2="640" y2="118" />
                </g>
                <polyline
                  className="chart-line"
                  points="0,96 40,92 80,88 120,90 160,84 200,86 240,82 280,88 320,84 360,80 400,86 440,58 466,14 492,78 522,86 560,82 600,88 640,84"
                  fill="none"
                  stroke="var(--color-accent)"
                  strokeWidth="1.75"
                  strokeLinejoin="round"
                  strokeLinecap="round"
                  vectorEffect="non-scaling-stroke"
                />
                <circle cx="466" cy="14" r="8" fill="none" stroke="var(--color-crit)" strokeOpacity="0.35" />
                <circle cx="466" cy="14" r="3.5" fill="var(--color-crit)" />
              </svg>
            </div>

            <div className="mt-2.5 grid grid-cols-1 gap-2.5 sm:grid-cols-2">
              <div className="rounded-xl bg-surface p-3.5">
                <p className="text-[11px] font-medium text-ink">Events by source</p>
                <div className="mt-3 space-y-2.5">
                  {previewSources.map((source, index) => (
                    <div
                      key={source.name}
                      className="grid grid-cols-[minmax(0,1fr)_44px] items-center gap-2"
                    >
                      <div className="min-w-0">
                        <p className="truncate text-[10px] text-ink-secondary">{source.name}</p>
                        <div className="mt-1 h-1 w-full overflow-hidden rounded-full bg-overlay">
                          <div
                            className="motion-bar h-full rounded-full bg-accent"
                            style={{ width: `${source.width}%`, ...delay(200 + index * 80) }}
                          />
                        </div>
                      </div>
                      <span className="text-right font-mono text-[10px] text-ink-muted tabular-nums">
                        {source.value}
                      </span>
                    </div>
                  ))}
                </div>
              </div>

              <div className="rounded-xl bg-surface p-3.5">
                <p className="text-[11px] font-medium text-ink">Quality trend</p>
                <svg
                  viewBox="0 0 300 70"
                  preserveAspectRatio="none"
                  className="mt-3 h-[62px] w-full"
                  role="img"
                  aria-label="Quality trend line"
                >
                  <line x1="0" y1="60" x2="300" y2="60" stroke="var(--color-line)" />
                  <polyline
                    className="chart-line chart-line-delayed"
                    points="0,44 30,41 60,37 90,35 120,31 150,34 180,27 210,33 232,18 252,37 280,29 300,26"
                    fill="none"
                    stroke="var(--color-accent)"
                    strokeWidth="1.75"
                    strokeLinejoin="round"
                    strokeLinecap="round"
                    vectorEffect="non-scaling-stroke"
                  />
                </svg>
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

export default function LandingPage() {
  return (
    <div className="min-h-screen bg-canvas">
      <header className="sticky top-0 z-30 border-b border-line bg-canvas/85 backdrop-blur-md">
        <div className={`${container} flex h-[72px] items-center justify-between gap-4`}>
          <Link href="/" className="flex items-center gap-2.5 rounded-full">
            <SonarMark className="h-7 w-7 text-accent" />
            <span className="text-[19px] font-semibold leading-none tracking-[-0.02em] text-ink">
              DataSonar
            </span>
          </Link>

          <nav
            className="hidden items-center gap-7 text-sm text-ink-secondary md:flex"
            aria-label="Landing"
          >
            {navLinks.map((link) => (
              <a key={link.href} href={link.href} className="transition-colors hover:text-ink">
                {link.label}
              </a>
            ))}
          </nav>

          <div className="flex items-center gap-2">
            <ThemeToggle />
            <Link
              href="/overview"
              className="inline-flex h-10 items-center gap-2 rounded-full bg-accent px-4 text-sm font-medium text-white transition-colors hover:bg-accent-strong active:scale-[0.98] sm:px-5"
            >
              Open console
              <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </div>
      </header>

      <main>
        <section id="product" className={`${container} scroll-mt-24 pb-16 pt-16 sm:pt-24 lg:pb-24`}>
          <div className="mx-auto max-w-4xl text-center">
            <h1
              className="motion-rise text-[44px] font-semibold leading-[1.02] tracking-[-0.045em] text-ink sm:text-6xl lg:text-[78px]"
              style={delay(60)}
            >
              Watch every pipeline.
              <br />
              <span className="font-serif font-normal italic tracking-[-0.02em] text-accent">
                Catch every anomaly.
              </span>
            </h1>

            <p
              className="motion-rise mx-auto mt-6 max-w-xl text-base leading-relaxed text-ink-secondary sm:text-lg"
              style={delay(120)}
            >
              DataSonar scores data quality, detects anomalies, and alerts your team before bad
              data reaches production.
            </p>

            <div className="motion-rise mt-9 flex flex-wrap items-center justify-center gap-3" style={delay(180)}>
              <Link
                href="/overview"
                className="inline-flex h-12 items-center gap-2 rounded-full bg-accent px-6 text-sm font-medium text-white transition-colors hover:bg-accent-strong active:scale-[0.98]"
              >
                Open console
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </Link>
              <Link
                href="/pipelines"
                className="inline-flex h-12 items-center gap-2 rounded-full border border-ink/15 bg-surface px-6 text-sm font-medium text-ink transition-colors hover:border-ink/30 active:scale-[0.98]"
              >
                Explore pipelines
              </Link>
              <a
                href="/downloads/DataSonar-Local.zip"
                download
                className="inline-flex h-12 items-center gap-2 rounded-full border border-ink/15 bg-surface px-6 text-sm font-medium text-ink transition-colors hover:border-ink/30 active:scale-[0.98]"
              >
                Download local app
                <Download className="h-4 w-4" aria-hidden="true" />
              </a>
              <a
                href="/downloads/DataSonar-Setup-1.0.0.exe"
                download
                className="inline-flex h-12 items-center gap-2 rounded-full border border-ink/15 bg-surface px-6 text-sm font-medium text-ink transition-colors hover:border-ink/30 active:scale-[0.98]"
              >
                Windows installer (.exe)
                <Download className="h-4 w-4" aria-hidden="true" />
              </a>
            </div>

            <p className="motion-rise mt-8 text-sm text-ink-muted" style={delay(240)}>
              Quality scoring, anomaly detection, and schema tracking in one calm console.
            </p>
          </div>

          <div className="motion-rise mx-auto mt-14 max-w-6xl rounded-[36px] bg-sand p-3 sm:mt-16 sm:p-5 lg:p-7" style={delay(160)}>
            <ConsolePreview />
          </div>
        </section>

        <section className={`${container} pb-16 lg:pb-24`}>
          <div className="motion-rise rounded-[36px] bg-panel px-6 py-12 text-panel-ink ring-1 ring-inset ring-line sm:px-12 sm:py-16">
            <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
              <div>
                <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-lime">Inside the console</p>
                <h2 className="mt-3 max-w-lg text-3xl font-semibold tracking-[-0.03em] text-panel-ink sm:text-4xl">
                  A look inside the console.
                </h2>
              </div>
              <p className="max-w-xs text-sm leading-relaxed text-panel-ink/60">
                Example figures from the preview above. Your own pipelines fill these cards.
              </p>
            </div>
            <dl className="mt-10 grid grid-cols-2 gap-x-6 gap-y-10 lg:grid-cols-4">
              {previewStats.map((stat) => (
                <div key={stat.label} className="border-t border-panel-ink/15 pt-5">
                  <dd className="text-4xl font-semibold leading-none tracking-[-0.04em] text-panel-ink tabular-nums sm:text-5xl">
                    {stat.value}
                  </dd>
                  <dt className="mt-3 font-mono text-[11px] uppercase tracking-[0.12em] text-panel-ink/55">
                    {stat.label}
                  </dt>
                </div>
              ))}
            </dl>
          </div>
        </section>

        <section id="platform" className={`${container} scroll-mt-24 pb-16 lg:pb-24`}>
          <div className="grid items-center gap-10 lg:grid-cols-2 lg:gap-16">
            <div className="motion-rise">
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-accent">Signal map</p>
              <h2 className="mt-4 text-3xl font-semibold leading-[1.05] tracking-[-0.035em] text-ink sm:text-5xl">
                See the whole stream at a glance.
              </h2>
              <p className="mt-5 max-w-md text-base leading-relaxed text-ink-secondary">
                DataSonar turns pipeline noise into one calm view. Volume, quality, schema, and
                alerts stay on one screen so the signal is easy to read.
              </p>
              <ul className="mt-8 space-y-3.5">
                {platformPoints.map((point) => (
                  <li key={point} className="flex items-start gap-3 text-sm text-ink">
                    <span className="mt-0.5 flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-accent-soft text-accent">
                      <Check className="h-3 w-3" aria-hidden="true" />
                    </span>
                    {point}
                  </li>
                ))}
              </ul>
              <Link
                href="/pipelines"
                className="mt-9 inline-flex h-11 items-center gap-2 rounded-full border border-ink/15 bg-surface px-5 text-sm font-medium text-ink transition-colors hover:border-ink/30 active:scale-[0.98]"
              >
                Explore pipelines
                <ArrowUpRight className="h-4 w-4" aria-hidden="true" />
              </Link>
            </div>

            <div className="motion-rise rounded-[36px] bg-sage p-3 sm:p-6" style={delay(80)}>
              <SonarScope />
            </div>
          </div>
        </section>

        <section id="features" className={`${container} scroll-mt-24 pb-16 lg:pb-24`}>
          <div className="motion-rise max-w-2xl">
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-accent">Features</p>
            <h2 className="mt-4 text-3xl font-semibold leading-[1.05] tracking-[-0.035em] text-ink sm:text-5xl">
              Everything you need to trust your data.
            </h2>
            <p className="mt-4 max-w-lg text-base leading-relaxed text-ink-secondary">
              One tool for quality, anomalies, schema changes, and alerts. Nothing extra, so the
              signal stays clear.
            </p>
          </div>

          <div className="mt-12 grid gap-4 lg:grid-cols-3">
            {bigFeatures.map((feature, index) => {
              const Icon = feature.icon;
              return (
                <article
                  key={feature.title}
                  className={`motion-rise flex flex-col rounded-[32px] p-7 sm:p-9 ${feature.tone} ${
                    index === 0 ? 'lg:col-span-2' : ''
                  }`}
                  style={delay(index * 80)}
                >
                  <span className="flex h-11 w-11 items-center justify-center rounded-full border border-ink/10 bg-surface text-ink">
                    <Icon className="h-5 w-5" aria-hidden="true" />
                  </span>
                  <h3 className="mt-6 text-2xl font-semibold tracking-[-0.025em] text-ink">
                    {feature.title}
                  </h3>
                  <p className="mt-2 max-w-md text-sm leading-relaxed text-ink-secondary">
                    {feature.copy}
                  </p>
                  <div className="mt-auto flex flex-wrap gap-2 pt-8">
                    {feature.chips.map((chip) => (
                      <span
                        key={chip}
                        className="rounded-full border border-ink/10 bg-surface/70 px-3 py-1 text-xs text-ink-secondary"
                      >
                        {chip}
                      </span>
                    ))}
                  </div>
                </article>
              );
            })}
          </div>

          <div className="mt-4 grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {compactFeatures.map((feature, index) => {
              const Icon = feature.icon;
              return (
                <article
                  key={feature.title}
                  className="motion-rise rounded-[28px] border border-line bg-surface p-6 shadow-sm"
                  style={delay(160 + index * 60)}
                >
                  <Icon className="h-5 w-5 text-accent" aria-hidden="true" />
                  <h3 className="mt-4 text-base font-semibold text-ink">{feature.title}</h3>
                  <p className="mt-1.5 text-sm leading-relaxed text-ink-secondary">{feature.copy}</p>
                </article>
              );
            })}
          </div>
        </section>

        <section id="how" className={`${container} scroll-mt-24 pb-16 lg:pb-24`}>
          <div className="motion-rise max-w-2xl">
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-accent">How it works</p>
            <h2 className="mt-4 text-3xl font-semibold leading-[1.05] tracking-[-0.035em] text-ink sm:text-5xl">
              From event to answer.
            </h2>
          </div>

          <ol className="mt-12 grid gap-4 md:grid-cols-3">
            {steps.map((step, index) => (
              <li
                key={step.number}
                className="motion-rise rounded-[32px] border border-line bg-surface p-8 shadow-sm"
                style={delay(index * 80)}
              >
                <span className="font-serif text-5xl italic leading-none text-accent">{step.number}</span>
                <h3 className="mt-6 text-2xl font-semibold tracking-[-0.025em] text-ink">{step.title}</h3>
                <p className="mt-2 max-w-xs text-sm leading-relaxed text-ink-secondary">{step.copy}</p>
              </li>
            ))}
          </ol>
        </section>

        <section id="faq" className={`${container} scroll-mt-24 pb-16 lg:pb-24`}>
          <div className="grid gap-10 lg:grid-cols-[0.8fr_1.2fr] lg:gap-16">
            <div className="motion-rise">
              <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-accent">FAQ</p>
              <h2 className="mt-4 text-3xl font-semibold leading-[1.05] tracking-[-0.035em] text-ink sm:text-5xl">
                Questions, answered.
              </h2>
              <p className="mt-4 max-w-sm text-base leading-relaxed text-ink-secondary">
                Everything you need to know before you open the console.
              </p>
            </div>

            <div className="motion-rise border-t border-ink/15" style={delay(80)}>
              {faqs.map((faq) => (
                <details key={faq.question} className="group border-b border-ink/15 py-5">
                  <summary className="flex cursor-pointer list-none items-center justify-between gap-4 text-left text-lg font-medium tracking-[-0.01em] text-ink [&::-webkit-details-marker]:hidden">
                    {faq.question}
                    <ChevronDown
                      className="h-5 w-5 shrink-0 text-ink-muted transition-transform group-open:rotate-180"
                      aria-hidden="true"
                    />
                  </summary>
                  <p className="mt-3 max-w-2xl text-base leading-relaxed text-ink-secondary">
                    {faq.answer}
                  </p>
                </details>
              ))}
            </div>
          </div>
        </section>

        <section className={`${container} pb-16 lg:pb-24`}>
          <div className="motion-rise rounded-[36px] bg-panel px-6 py-16 text-center text-panel-ink ring-1 ring-inset ring-line sm:px-12 sm:py-24">
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-lime">Ready when you are</p>
            <h2 className="mx-auto mt-4 max-w-2xl text-4xl font-semibold leading-[1.02] tracking-[-0.04em] text-panel-ink sm:text-6xl">
              Start watching your pipelines.
            </h2>
            <p className="mx-auto mt-5 max-w-md text-base leading-relaxed text-panel-ink/65">
              Open the console and see the current state of every source in your cluster.
            </p>
            <Link
              href="/overview"
              className="mt-9 inline-flex h-12 items-center gap-2 rounded-full bg-accent px-7 text-sm font-medium text-white transition-colors hover:bg-accent-strong active:scale-[0.98]"
            >
              Open console
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </Link>
          </div>
        </section>
      </main>

      <footer className="border-t border-line bg-canvas">
        <div className={`${container} grid gap-10 py-14 sm:grid-cols-2 lg:grid-cols-[1.6fr_1fr_1fr]`}>
          <div>
            <Link href="/" className="flex items-center gap-2.5 rounded-full">
              <SonarMark className="h-6 w-6 text-accent" />
              <span className="text-base font-semibold text-ink">DataSonar</span>
            </Link>
            <p className="mt-4 max-w-xs text-sm leading-relaxed text-ink-secondary">
              Watch every pipeline. Catch every anomaly. Quality scores, anomaly alerts, and schema
              tracking in one calm console.
            </p>
          </div>

          {footerColumns.map((column) => (
            <div key={column.title}>
              <p className="text-sm font-semibold text-ink">{column.title}</p>
              <ul className="mt-4 space-y-2.5">
                {column.links.map((link) => (
                  <li key={link.href}>
                    {link.href.startsWith('#') ? (
                      <a
                        href={link.href}
                        className="text-sm text-ink-secondary transition-colors hover:text-ink"
                      >
                        {link.label}
                      </a>
                    ) : (
                      <Link
                        href={link.href}
                        className="text-sm text-ink-secondary transition-colors hover:text-ink"
                      >
                        {link.label}
                      </Link>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className={`${container} flex flex-col gap-3 border-t border-line py-6 text-xs text-ink-muted sm:flex-row sm:items-center sm:justify-between`}>
          <p>&copy; 2026 DataSonar</p>
          <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
            <a
              href="/downloads/DataSonar-Local.zip"
              download
              className="inline-flex items-center gap-1.5 transition-colors hover:text-ink"
            >
              Download local app (needs Docker)
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
            <a
              href="/downloads/DataSonar-Setup-1.0.0.exe"
              download
              className="inline-flex items-center gap-1.5 transition-colors hover:text-ink"
            >
              Windows installer (.exe)
              <Download className="h-3.5 w-3.5" aria-hidden="true" />
            </a>
          </div>
          <p className="font-mono uppercase tracking-[0.12em]">Pipeline observability</p>
        </div>
      </footer>
    </div>
  );
}
