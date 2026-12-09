import { useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowDownRight,
  ArrowRight,
  ArrowUpRight,
  BookOpen,
  Check,
  FileText,
  GitFork,
  ListChecks,
  Upload,
  Layers,
  PanelRight,
} from 'lucide-react';
import { sampleSubject, processDiagram } from '../seed';
import { citationLabel } from '../retrieval';
import type { Source } from '../types';
import {
  BlueprintCanvas,
  Brand,
  CitationPill,
  IndexTabs,
  MasteryMeter,
  ThemeToggle,
} from './primitives';
const sampleSource = sampleSubject().sources[0];
const sample = sampleSource.chunks[0];
const map = {
  kind: 'mermaid',
  spec: processDiagram,
  citations: [sample],
} as const;
const mapVisual = { ...map, citations: [sample] };
const options = ['New', 'Ready', 'Waiting', 'Terminated'];
function SampleQuestion() {
  const [choice, setChoice] = useState(''),
    [graded, setGraded] = useState(false);
  return (
    <div className="sample-question">
      <span className="eyebrow">Multiple choice</span>
      <h3>Which state does a process enter after its I/O completes?</h3>
      <div className="sample-options">
        {options.map((option, index) => (
          <button
            key={option}
            className={choice === option ? 'chosen' : ''}
            aria-pressed={choice === option}
            onClick={() => {
              setChoice(option);
              setGraded(false);
            }}
          >
            <kbd>{index + 1}</kbd>
            {option}
          </button>
        ))}
      </div>
      <button
        className="btn primary small"
        onClick={() => setGraded(true)}
        disabled={!choice || graded}
      >
        Check answer <ArrowRight size={14} />
      </button>
      {graded && (
        <p className={choice === 'Ready' ? 'correct' : 'wrong'}>
          {choice === 'Ready' ? 'Correct. ' : ''}After I/O completes, the
          process moves from Waiting to Ready. [Slide 14]
        </p>
      )}
      <MasteryMeter
        value={graded && choice === 'Ready' ? 100 : 0}
        label="Process states mastery"
      />
    </div>
  );
}
function IngestPreview() {
  const fileInput = useRef<HTMLInputElement>(null);
  const [source, setSource] = useState<Source>(sampleSource),
    [expanded, setExpanded] = useState(''),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  async function preview(file?: File) {
    if (!file || busy) return;
    setBusy(true);
    setError('');
    try {
      const data = new FormData();
      data.append('file', file);
      const response = await fetch('/api/preview-source', {
        method: 'POST',
        body: data,
      });
      const result = await response.json();
      if (!response.ok) throw new Error(result.error);
      setSource(result);
      setExpanded(result.chunks[0]?.id || '');
    } catch (issue) {
      setError((issue as Error).message);
    } finally {
      setBusy(false);
    }
  }
  const shown = source === sampleSource ? [sample] : source.chunks;
  return (
    <div className="workflow-ingest">
      <div
        className="drop-preview"
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault();
          void preview(event.dataTransfer.files[0]);
        }}
      >
        <Upload size={22} />
        <h3>Bring your lecture material.</h3>
        <p>Drop a file or choose one to preview its extracted text.</p>
        <input
          className="visually-hidden"
          tabIndex={-1}
          aria-label="Choose a file to preview"
          ref={fileInput}
          type="file"
          accept=".pdf,.ppt,.pptx,.md,.txt"
          onChange={(event) => {
            void preview(event.target.files?.[0]);
            event.target.value = '';
          }}
        />
        <button
          className="btn outline small"
          disabled={busy}
          onClick={() => fileInput.current?.click()}
        >
          {busy ? 'Extracting text…' : 'Preview a file'} <Upload size={14} />
        </button>
      </div>
      {error && (
        <p className="notice wrong" role="alert">
          {error}
        </p>
      )}
      {shown.map((chunk) => (
        <div key={chunk.id}>
          <button
            className="parsed-preview"
            aria-expanded={expanded === chunk.id}
            onClick={() => setExpanded(expanded === chunk.id ? '' : chunk.id)}
          >
            <FileText size={18} />
            <span>
              <strong>{source.name}</strong>
              <span className="eyebrow">
                {source.type.toUpperCase()} · {citationLabel(chunk)} ·{' '}
                {chunk.heading}
              </span>
            </span>
          </button>
          {expanded === chunk.id && (
            <blockquote className="parsed-text">{chunk.text}</blockquote>
          )}
        </div>
      ))}
    </div>
  );
}
const features = [
  {
    number: '01',
    title: 'Slide-Level Fidelity',
    text: 'A summary can flatten a whole deck. Here, slide titles, speaker notes, and exact excerpts stay linked to their citations.',
    icon: FileText,
  },
  {
    number: '02',
    title: 'Deterministic Visuals',
    text: 'Generated images can distort labels and relationships. Render flowcharts, state diagrams, and charts from structured source data.',
    icon: GitFork,
  },
  {
    number: '03',
    title: 'Mastery-Driven Drills',
    text: 'A static quiz ends at the score. Track accuracy by topic and use it to drill the concepts that need more practice.',
    icon: ListChecks,
  },
];
export default function Landing({
  theme,
  toggle,
}: {
  theme: string;
  toggle: () => void;
}) {
  const [tab, setTab] = useState('Explanation'),
    [workflow, setWorkflow] = useState('Ingest'),
    [highlight, setHighlight] = useState(0);
  return (
    <>
      <header className="mast">
        <div className="wrap mast-inner">
          <div className="mast-brand">
            <Brand />
            <span className="edition">Study Workbench · v1.0</span>
          </div>
          <nav aria-label="Landing sections">
            <a href="#how-it-works">How It Works</a>
            <a href="#visual-engine" onClick={() => setWorkflow('Visualize')}>
              Visual Engine
            </a>
            <a href="#exam-mode" onClick={() => setWorkflow('Examine')}>
              Exam Mode
            </a>
          </nav>
          <div className="mast-actions">
            <ThemeToggle theme={theme} toggle={toggle} />
            <a href="/app" className="btn primary">
              Open Workbench <ArrowRight size={16} />
            </a>
          </div>
        </div>
      </header>
      <main>
        <section className="hero wrap">
          <div className="hero-copy">
            <div className="eyebrow hero-kicker">
              <span /> Source-grounded exam preparation
            </div>
            <h1>
              Turn messy lecture
              <br className="wide-break" /> decks into{' '}
              <em>
                verifiable
                <br className="wide-break" /> understanding.
              </em>
            </h1>
            <p>
              Turn your PDFs, slides, and notes into clear explanations, precise
              diagrams, and practice questions. Every answer leads back to the
              page or slide it came from.
            </p>
            <div className="hero-actions">
              <a href="/app?new=1" className="btn primary">
                Start a Subject Workspace <ArrowRight size={16} />
              </a>
              <a href="/app?sample=os" className="btn outline">
                Try Sample OS Deck <ArrowUpRight size={15} />
              </a>
            </div>
            <div className="hero-note">
              <FileText size={14} /> PDF <span /> PPTX <span /> MARKDOWN{' '}
              <span /> TEXT
            </div>
          </div>
          <div className="specimen">
            <div className="specimen-caption">
              <span>
                <i /> Live specimen
              </span>
              <span>
                OS / 201 <ArrowDownRight size={14} />
              </span>
            </div>
            <div className="specimen-shell">
              <div className="specimen-title">
                <div className="specimen-icon">
                  <Layers size={17} />
                </div>
                <div>
                  <strong>Operating Systems</strong>
                  <span>Process management · Sample deck</span>
                </div>
                <span className="specimen-slide">SLIDE 14</span>
              </div>
              <IndexTabs
                items={['Explanation', 'Diagram', 'Sample Question']}
                value={tab}
                onChange={setTab}
              />
              {tab === 'Explanation' ? (
                <div className="specimen-content">
                  <div
                    className={
                      'mini-source' + (highlight ? ' highlighted' : '')
                    }
                    id="specimen-source"
                  >
                    <div className="eyebrow">
                      <PanelRight size={13} /> Source excerpt
                    </div>
                    <div className="mini-paper">
                      <span className="eyebrow">Slide 14</span>
                      <h3>Process states</h3>
                      <p>
                        {highlight === 1 ? (
                          <mark>
                            The scheduler dispatches a Ready process to Running.
                          </mark>
                        ) : (
                          <>
                            When I/O completes, the process moves from{' '}
                            <mark>Waiting to Ready.</mark>
                          </>
                        )}
                      </p>
                    </div>
                    <span className="mini-filename">
                      OS 201 · Process Management.pptx
                    </span>
                  </div>
                  <article className="mini-explanation">
                    <div className="eyebrow">Study note</div>
                    <h2>The process lifecycle</h2>
                    <p>The scheduler dispatches a Ready process to Running.</p>
                    <CitationPill
                      chunk={sample}
                      active={highlight === 1}
                      onClick={() => setHighlight(highlight === 1 ? 0 : 1)}
                    />
                    <p>
                      A running process waits while it needs I/O. When I/O
                      completes, it becomes Ready again.
                    </p>
                    <CitationPill
                      chunk={sample}
                      active={highlight === 2}
                      onClick={() => setHighlight(highlight === 2 ? 0 : 2)}
                    />
                  </article>
                </div>
              ) : tab === 'Diagram' ? (
                <BlueprintCanvas visual={mapVisual} theme={theme} compact />
              ) : (
                <SampleQuestion />
              )}
              <div className="specimen-foot">
                <span>
                  <Check size={13} /> Linked to source
                </span>
                <a href="/app?sample=os">
                  Inspect in workbench <ArrowUpRight size={13} />
                </a>
              </div>
            </div>
          </div>
        </section>
        <section className="features wrap" aria-labelledby="gaps-heading">
          <div className="section-line">
            <h2 id="gaps-heading" className="eyebrow">
              The three gaps
            </h2>
            <ArrowDown size={15} />
          </div>
          <div className="feature-grid">
            {features.map(({ number, title, text, icon: Icon }) => (
              <article key={title}>
                <div className="feature-index">
                  <span>{number}</span>
                  <Icon size={22} strokeWidth={1.45} />
                </div>
                <h3>{title}</h3>
                <p>{text}</p>
              </article>
            ))}
          </div>
        </section>
        <section className="workflow wrap" id="how-it-works">
          <div className="workflow-intro">
            <span className="eyebrow">How it works</span>
            <h2>
              From lecture material
              <br /> to exam practice.
            </h2>
            <p>
              Follow a slide from the source file through to a question you can
              answer.
            </p>
            <a className="text-link" href="/app?sample=os">
              Open the sample workspace <ArrowUpRight size={15} />
            </a>
          </div>
          <div className="walkthrough" id="visual-engine">
            <span id="exam-mode" />
            <IndexTabs
              items={['Ingest', 'Visualize', 'Examine']}
              value={workflow}
              onChange={setWorkflow}
            />
            {workflow === 'Ingest' ? (
              <IngestPreview />
            ) : workflow === 'Visualize' ? (
              <BlueprintCanvas visual={mapVisual} theme={theme} compact />
            ) : (
              <SampleQuestion />
            )}
          </div>
        </section>
      </main>
      <footer className="colophon">
        <div className="wrap footer-inner">
          <div>
            <Brand />
            <p>SlideForge Study</p>
          </div>
          <div className="shortcuts">
            <span>
              <kbd>⌘ K</kbd> Search slides
            </span>
            <span>
              <kbd>1–4</kbd> Answer in exam mode
            </span>
          </div>
          <div className="footer-links">
            <a href="/app?new=1">Blank subject</a>
            <a href="/app?sample=os">Sample deck</a>
            <ThemeToggle theme={theme} toggle={toggle} />
          </div>
        </div>
      </footer>
    </>
  );
}
