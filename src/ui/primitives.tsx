import {
  Component,
  useEffect,
  useId,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  BookOpen,
  ArrowUpRight,
  Sun,
  Moon,
  X,
  Minus,
  Plus,
  Maximize,
  FileText,
} from 'lucide-react';
import { citationLabel } from '../retrieval';
import type { Chunk, Visual } from '../types';
export function Brand() {
  return (
    <a href="/" className="brand">
      <span className="brand-icon">
        <BookOpen size={20} strokeWidth={1.7} />
      </span>
      <span>
        SlideForge<span className="brand-period">.</span>
      </span>
    </a>
  );
}
export function ThemeToggle({
  theme,
  toggle,
  full = false,
}: {
  theme: string;
  toggle: () => void;
  full?: boolean;
}) {
  return (
    <button
      className={full ? 'theme-toggle theme-full' : 'theme-toggle'}
      onClick={toggle}
      aria-label={
        theme === 'dark'
          ? 'Switch to Atelier Light'
          : 'Switch to Midnight Library'
      }
      title={
        theme === 'dark'
          ? 'Switch to Atelier Light'
          : 'Switch to Midnight Library'
      }
    >
      {theme === 'dark' ? <Moon size={15} /> : <Sun size={16} />}
      <span>
        {theme === 'dark'
          ? full
            ? 'Midnight Library'
            : 'Midnight'
          : full
            ? 'Atelier Light'
            : 'Atelier'}
      </span>
    </button>
  );
}
export function IndexTabs({
  items,
  value,
  onChange,
}: {
  items: string[];
  value: string;
  onChange: (value: string) => void;
}) {
  return (
    <div className="index-tabs" role="group" aria-label="View">
      {items.map((item) => (
        <button
          key={item}
          aria-pressed={item === value}
          className={item === value ? 'active' : ''}
          onClick={() => onChange(item)}
        >
          {item}
        </button>
      ))}
    </div>
  );
}
export function CitationPill({
  chunk,
  onClick,
  active = false,
}: {
  chunk: Chunk;
  onClick: () => void;
  active?: boolean;
}) {
  return (
    <button
      className={'citation' + (active ? ' selected' : '')}
      title={chunk.fileName}
      onClick={onClick}
    >
      [{citationLabel(chunk)}] <ArrowUpRight size={11} />
    </button>
  );
}
export function MasteryMeter({
  value,
  label = 'Topic mastery',
}: {
  value: number;
  label?: string;
}) {
  return (
    <div className="meter">
      <div>
        <span>{label}</span>
        <b>{value}%</b>
      </div>
      <progress value={value} max={100} aria-label={label} />
    </div>
  );
}
export function SourceInspectorDrawer({
  chunk,
  close,
  quiz,
}: {
  chunk: Chunk;
  close: () => void;
  quiz: () => void;
}) {
  const closeRef = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    closeRef.current?.focus();
    const dismiss = (event: KeyboardEvent) => {
      if (event.key === 'Escape') close();
    };
    window.addEventListener('keydown', dismiss);
    return () => window.removeEventListener('keydown', dismiss);
  }, [chunk.id, close]);
  return (
    <aside className="inspector" aria-label="Source Inspector">
      <header>
        <span className="eyebrow">Source Inspector</span>
        <button
          ref={closeRef}
          className="icon-btn"
          onClick={close}
          aria-label="Close Source Inspector"
        >
          <X size={18} />
        </button>
      </header>
      <div className="inspector-body">
        <div className="source-meta">
          <FileText size={16} />
          {chunk.fileName}
        </div>
        <span className="unit">{citationLabel(chunk)}</span>
        <h2>{chunk.heading}</h2>
        <p className="eyebrow">Extracted excerpt</p>
        <blockquote>{chunk.text}</blockquote>
        <button className="btn primary" onClick={quiz}>
          Quiz me on this{' '}
          {['pdf', 'txt', 'md'].includes(chunk.sourceType) ? 'source' : 'slide'}{' '}
          <ArrowUpRight size={15} />
        </button>
      </div>
    </aside>
  );
}
class RenderBoundary extends Component<
  { children: ReactNode },
  { broken: boolean }
> {
  state = { broken: false };
  static getDerivedStateFromError() {
    return { broken: true };
  }
  render() {
    return this.state.broken ? (
      <p className="notice">
        The visual could not render. Open the source spec to inspect it.
      </p>
    ) : (
      this.props.children
    );
  }
}
let renderQueue = Promise.resolve();
function Mermaid({ spec, theme }: { spec: string; theme: string }) {
  const id = useId().replace(/[^a-z0-9_]/gi, '');
  const [svg, setSvg] = useState(''),
    [error, setError] = useState(false);
  useEffect(() => {
    let live = true;
    setSvg('');
    setError(false);
    renderQueue = renderQueue
      .then(async () => {
        if (!live) return;
        const { default: mermaid } = await import('mermaid');
        const dark = theme === 'dark';
        mermaid.initialize({
          startOnLoad: false,
          securityLevel: 'strict',
          theme: 'base',
          htmlLabels: false,
          suppressErrorRendering: true,
          themeVariables: {
            background: dark ? '#181A18' : '#FCFBF8',
            primaryColor: dark ? '#222522' : '#F3F0E7',
            primaryTextColor: dark ? '#ECE8DF' : '#18181B',
            primaryBorderColor: dark ? '#5899AD' : '#1F4E5F',
            lineColor: dark ? '#5899AD' : '#1F4E5F',
            secondaryColor: dark ? '#242E2D' : '#E7EEE9',
            tertiaryColor: dark ? '#30312B' : '#F0EBDF',
            edgeLabelBackground: dark ? '#222522' : '#F7F4EE',
            textColor: dark ? '#ECE8DF' : '#18181B',
            fontFamily: 'Plus Jakarta Sans Variable, sans-serif',
            fontSize: '13px',
          },
        });
        await mermaid.parse(spec);
        if (live) {
          const result = await mermaid.render('diagram-' + id, spec);
          if (live) setSvg(result.svg);
        }
      })
      .catch(() => {
        if (live) setError(true);
      });
    return () => {
      live = false;
    };
  }, [id, spec, theme]);
  return error ? (
    <p className="notice">
      The diagram syntax could not render. Open the source spec to inspect it.
    </p>
  ) : svg ? (
    <div className="mermaid-render" dangerouslySetInnerHTML={{ __html: svg }} />
  ) : (
    <p className="eyebrow loading">Rendering diagram…</p>
  );
}
function Chart({ visual }: { visual: Extract<Visual, { kind: 'chart' }> }) {
  const magnitude = Math.max(
    1,
    ...visual.spec.map((item) => Math.abs(item.value)),
  );
  const signed = visual.spec.some((item) => item.value < 0);
  const total = visual.spec.reduce((sum, item) => sum + item.value, 0);
  let rotation = 0;
  return (
    <div className={'chart ' + visual.chart}>
      {visual.chart === 'pie' && (
        <svg viewBox="0 0 42 42" role="img" aria-label="Pie chart">
          <circle
            cx="21"
            cy="21"
            r="15.9155"
            fill="none"
            stroke="var(--line)"
            strokeWidth="8"
          />
          {visual.spec.map((item, index) => {
            const part = (item.value / total) * 100,
              offset = 25 - rotation;
            rotation += part;
            return (
              <circle
                key={item.label}
                cx="21"
                cy="21"
                r="15.9155"
                fill="none"
                stroke={`var(--chart-${index % 5})`}
                strokeWidth="8"
                strokeDasharray={`${part} ${100 - part}`}
                strokeDashoffset={offset}
              >
                <title>
                  {item.label}: {item.value}
                </title>
              </circle>
            );
          })}
        </svg>
      )}
      <dl>
        {visual.spec.map((item, index) => (
          <div key={item.label}>
            <dt>
              {visual.chart === 'pie' && (
                <i style={{ background: `var(--chart-${index % 5})` }} />
              )}
              {item.label}
            </dt>
            {visual.chart !== 'pie' && (
              <dd className={'chart-track' + (signed ? ' signed' : '')}>
                <i
                  style={{
                    width:
                      ((signed ? 50 : 100) * Math.abs(item.value)) / magnitude +
                      '%',
                    left:
                      (signed
                        ? 50 + Math.min(0, (50 * item.value) / magnitude)
                        : 0) + '%',
                  }}
                />
              </dd>
            )}
            <dd>{item.value}</dd>
          </div>
        ))}
      </dl>
    </div>
  );
}
export function BlueprintCanvas({
  visual,
  theme,
  compact = false,
}: {
  visual: Visual;
  theme: string;
  compact?: boolean;
}) {
  const [raw, setRaw] = useState(false),
    [zoom, setZoom] = useState(1),
    [pan, setPan] = useState({ x: 0, y: 0 });
  const drag = useRef<{ x: number; y: number } | null>(null);
  const spec =
    typeof visual.spec === 'string'
      ? visual.spec
      : JSON.stringify(visual.spec, null, 2);
  return (
    <div className={'blueprint' + (compact ? ' compact' : '')}>
      <div className="blueprint-tools">
        <span className="eyebrow">
          {visual.kind === 'mermaid'
            ? 'Mermaid diagram'
            : visual.chart + ' chart'}
        </span>
        <button className="subtle" onClick={() => setRaw(!raw)}>
          {raw ? 'View rendering' : 'View source spec'}
        </button>
      </div>
      {raw ? (
        <pre tabIndex={0}>{spec}</pre>
      ) : (
        <div
          className="diagram-window"
          onPointerDown={(event) => {
            if (event.button !== 0) return;
            event.currentTarget.setPointerCapture(event.pointerId);
            drag.current = {
              x: event.clientX - pan.x,
              y: event.clientY - pan.y,
            };
          }}
          onPointerMove={(event) => {
            if (drag.current)
              setPan({
                x: event.clientX - drag.current.x,
                y: event.clientY - drag.current.y,
              });
          }}
          onPointerUp={() => {
            drag.current = null;
          }}
          onPointerCancel={() => {
            drag.current = null;
          }}
        >
          <div
            className="diagram-art"
            style={{
              transform: `translate(${pan.x}px,${pan.y}px) scale(${zoom})`,
            }}
          >
            <RenderBoundary key={spec}>
              {visual.kind === 'mermaid' ? (
                <Mermaid spec={visual.spec} theme={theme} />
              ) : (
                <Chart visual={visual} />
              )}
            </RenderBoundary>
          </div>
        </div>
      )}
      {!raw && (
        <div className="blueprint-controls">
          <button
            className="icon-btn"
            onClick={() => setZoom(Math.max(0.5, zoom - 0.25))}
            aria-label="Zoom out"
          >
            <Minus size={15} />
          </button>
          <span>{Math.round(zoom * 100)}%</span>
          <button
            className="icon-btn"
            onClick={() => setZoom(Math.min(3, zoom + 0.25))}
            aria-label="Zoom in"
          >
            <Plus size={15} />
          </button>
          <button
            className="icon-btn"
            onClick={() => {
              setZoom(1);
              setPan({ x: 0, y: 0 });
            }}
            aria-label="Reset view"
          >
            <Maximize size={13} />
          </button>
        </div>
      )}
    </div>
  );
}
