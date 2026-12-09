import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from 'react';
import {
  ArrowRight,
  ArrowUp,
  ArrowUpRight,
  BookOpen,
  ChevronDown,
  FileText,
  FolderOpen,
  GitFork,
  ListChecks,
  PanelLeft,
  Plus,
  Search,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  Chunk,
  DiagramKind,
  Difficulty,
  Format,
  PublicQuestion,
  Subject,
  Visual,
} from '../types';
import type { Explanation } from '../provider';
import { citationLabel } from '../retrieval';
import {
  BlueprintCanvas,
  Brand,
  CitationPill,
  IndexTabs,
  MasteryMeter,
  SourceInspectorDrawer,
  ThemeToggle,
} from './primitives';
const modes = ['Explain & Ask', 'Visual Maps', 'Exam Simulator'];
const visualFormats: Record<DiagramKind, string> = {
  flowchart: 'Flowchart',
  sequenceDiagram: 'Sequence diagram',
  'stateDiagram-v2': 'State diagram',
  mindmap: 'Mind map',
  bar: 'Bar chart',
  pie: 'Pie chart',
  comparison: 'Comparison chart',
};
const formatOptions: Format[] = [
  'Multiple Choice',
  'Short Answer',
  'Concept/Error Check',
];
const difficultyOptions: Difficulty[] = [
  'Foundational',
  'Intermediate',
  'Advanced',
];
interface Feedback {
  correct: boolean;
  answer: string;
  rubric: string;
  score: number;
  delta: number;
  citation: Chunk;
}

async function api<T>(path: string, method = 'GET', body?: object): Promise<T> {
  const form = body instanceof FormData;
  const response = await fetch('/api' + path, {
    method,
    headers: body && !form ? { 'Content-Type': 'application/json' } : undefined,
    body: form ? body : body ? JSON.stringify(body) : undefined,
  });
  if (!response.ok) {
    const issue = await response
      .json()
      .catch(() => ({ error: 'The request could not complete.' }));
    throw new Error(issue.error);
  }
  return response.status === 204 ? (undefined as T) : response.json();
}

export default function Workbench({
  theme,
  toggle,
}: {
  theme: string;
  toggle: () => void;
}) {
  const [subjects, setSubjects] = useState<Subject[]>([]),
    [selected, setSelected] = useState(''),
    [mode, setMode] = useState(modes[0]);
  const [ready, setReady] = useState(false),
    [fold, setFold] = useState(false),
    [create, setCreate] = useState(false),
    [deleting, setDeleting] = useState(false),
    [name, setName] = useState('');
  const [busy, setBusy] = useState(false),
    [error, setError] = useState(''),
    [inspected, setInspected] = useState<Chunk>(),
    [picked, setPicked] = useState<Chunk>();
  const [query, setQuery] = useState(''),
    [explanation, setExplanation] = useState<Explanation>(),
    [asked, setAsked] = useState(''),
    [search, setSearch] = useState(false),
    [filter, setFilter] = useState('');
  const [visual, setVisual] = useState<Visual>(),
    [kind, setKind] = useState<DiagramKind>('stateDiagram-v2'),
    [visualQuery, setVisualQuery] = useState('');
  const [format, setFormat] = useState<Format>('Multiple Choice'),
    [difficulty, setDifficulty] = useState<Difficulty>('Foundational'),
    [questions, setQuestions] = useState<PublicQuestion[]>([]);
  const [position, setPosition] = useState(0),
    [answer, setAnswer] = useState(''),
    [feedback, setFeedback] = useState<Feedback>(),
    [completed, setCompleted] = useState(false),
    [correctCount, setCorrectCount] = useState(0);
  const fileRef = useRef<HTMLInputElement>(null);
  const closeInspector = useCallback(() => setInspected(undefined), []);
  const current = subjects.find((item) => item.id === selected);
  const endpoint = '/subjects/' + selected;
  const chunks = current?.sources.flatMap((file) => file.chunks) || [];
  const topics = [
    ...new Map(chunks.map((chunk) => [chunk.heading, chunk])).values(),
  ];
  const question = questions[position],
    correctTotal = Object.values(current?.mastery || {}).reduce(
      (totals, entry) => ({
        correct: totals.correct + entry.correct,
        total: totals.total + entry.total,
      }),
      { correct: 0, total: 0 },
    );
  const overall = correctTotal.total
    ? Math.round((correctTotal.correct / correctTotal.total) * 100)
    : 0;
  const guarded = async (action: () => Promise<unknown>) => {
    if (busy) return;
    setBusy(true);
    setError('');
    try {
      await action();
    } catch (issue) {
      setError((issue as Error).message);
    } finally {
      setBusy(false);
    }
  };
  function switchTo(id: string) {
    setSelected(id);
    localStorage.setItem('slideforge-subject', id);
    setMode(modes[0]);
    setExplanation(undefined);
    setAsked('');
    setQuery('');
    setInspected(undefined);
    setPicked(undefined);
    setVisual(undefined);
    setVisualQuery('');
    setQuestions([]);
    setFeedback(undefined);
    setCompleted(false);
    setError('');
    setSearch(false);
  }
  useEffect(() => {
    let live = true;
    const params = new URLSearchParams(location.search);
    const initialize = async () => {
      let all = await api<Subject[]>('/subjects');
      if (!live) return;
      let id =
        all.find(
          (item) => item.id === localStorage.getItem('slideforge-subject'),
        )?.id ||
        all[0]?.id ||
        '';
      if (params.get('sample') === 'os') {
        const sample = await api<Subject>('/subjects', 'POST', {
          sample: true,
        });
        all = [...all.filter((item) => item.id !== sample.id), sample];
        id = sample.id;
      }
      if (!live) return;
      setSubjects(all);
      switchTo(id);
      setCreate(params.has('new'));
      if (params.size) history.replaceState(null, '', '/app');
    };
    initialize()
      .catch((issue) => {
        if (live) setError(issue.message);
      })
      .finally(() => {
        if (live) setReady(true);
      });
    return () => {
      live = false;
    };
  }, []);
  async function addSubject(sample: boolean) {
    await guarded(async () => {
      const next = await api<Subject>(
        '/subjects',
        'POST',
        sample ? { sample: true } : { name },
      );
      setSubjects((previous) => [
        ...previous.filter((item) => item.id !== next.id),
        next,
      ]);
      switchTo(next.id);
      setCreate(false);
      setName('');
    });
  }
  function replaceSubject(next: Subject) {
    setSubjects((previous) =>
      previous.map((item) => (item.id === next.id ? next : item)),
    );
  }
  async function upload(files: FileList | null) {
    if (!files?.length || !current) return;
    const data = new FormData();
    Array.from(files).forEach((file) => data.append('files', file));
    await guarded(async () =>
      replaceSubject(await api<Subject>(endpoint + '/upload', 'POST', data)),
    );
  }
  async function explain(value: string, chunk?: Chunk) {
    if (!current || (!value.trim() && !chunk)) return;
    setMode(modes[0]);
    setSearch(false);
    await guarded(async () => {
      const result = await api<Explanation>(endpoint + '/explain', 'POST', {
        query: value,
        sourceId: chunk?.id,
      });
      setPicked(chunk);
      setAsked(value);
      setExplanation(result);
    });
  }
  async function makeVisual(event: FormEvent) {
    event.preventDefault();
    await guarded(async () => {
      setVisual(undefined);
      setVisual(
        await api<Visual>(endpoint + '/visual', 'POST', {
          query: visualQuery,
          kind,
          sourceId: !visualQuery.trim() ? picked?.id : undefined,
        }),
      );
    });
  }
  async function startExam(weak = false, chunk?: Chunk) {
    if (!current) return;
    setMode(modes[2]);
    setInspected(undefined);
    await guarded(async () => {
      const next = await api<PublicQuestion[]>(endpoint + '/exam', 'POST', {
        format,
        difficulty,
        weak,
        sourceId: chunk?.id,
      });
      setQuestions(next);
      setPosition(0);
      setAnswer('');
      setFeedback(undefined);
      setCompleted(false);
      setCorrectCount(0);
    });
  }
  async function submit() {
    if (!question || !answer.trim() || feedback) return;
    await guarded(async () => {
      const result = await api<Feedback>(endpoint + '/grade', 'POST', {
        questionId: question.id,
        response: answer,
      });
      setFeedback(result);
      setCorrectCount((count) => count + Number(result.correct));
      setSubjects(await api<Subject[]>('/subjects'));
    });
  }
  function advance() {
    if (position + 1 === questions.length) {
      setCompleted(true);
      return;
    }
    setPosition(position + 1);
    setFeedback(undefined);
    setAnswer('');
  }
  useEffect(() => {
    const listener = (event: KeyboardEvent) => {
      if ((event.metaKey || event.ctrlKey) && event.key.toLowerCase() === 'k') {
        event.preventDefault();
        setSearch(true);
        return;
      }
      if (event.key === 'Escape') {
        if (search) setSearch(false);
        else if (create) setCreate(false);
        else if (deleting) setDeleting(false);
        return;
      }
      if (
        mode !== modes[2] ||
        !question ||
        completed ||
        search ||
        create ||
        deleting ||
        inspected ||
        busy
      )
        return;
      if (
        event.target instanceof HTMLElement &&
        event.target.closest('input,select,textarea,[contenteditable]')
      )
        return;
      if (
        !feedback &&
        /^[1-4]$/.test(event.key) &&
        question.options[Number(event.key) - 1]
      ) {
        event.preventDefault();
        setAnswer(question.options[Number(event.key) - 1]);
      }
      if (
        event.key === 'Enter' &&
        (!(event.target instanceof HTMLElement) ||
          !event.target.closest('button,a') ||
          event.target.closest('.exam-options'))
      ) {
        event.preventDefault();
        if (feedback) advance();
        else void submit();
      }
    };
    window.addEventListener('keydown', listener);
    return () => window.removeEventListener('keydown', listener);
  });
  return (
    <div
      className={
        'workbench' +
        (fold ? ' rail-folded' : '') +
        (inspected ? ' has-inspector' : '')
      }
    >
      <aside className="rail" aria-label="Subject workspace sidebar">
        <div className="rail-top">
          <Brand />
          <button
            className="icon-btn"
            aria-label="Collapse sidebar"
            onClick={() => setFold(true)}
          >
            <PanelLeft size={17} />
          </button>
        </div>
        <div className="rail-body">
          <div className="rail-label eyebrow">
            Subjects{' '}
            <button
              className="icon-btn"
              onClick={() => setCreate(true)}
              aria-label="New subject"
            >
              <Plus size={16} />
            </button>
          </div>
          <div className="subject-switch">
            <BookOpen size={16} />
            <select
              aria-label="Switch subject"
              value={selected}
              disabled={busy}
              onChange={(event) => switchTo(event.target.value)}
            >
              {!selected && <option value="">Select a subject</option>}
              {subjects.map((subject) => (
                <option key={subject.id} value={subject.id}>
                  {subject.name}
                </option>
              ))}
            </select>
            <ChevronDown size={13} />
          </div>
          {current && (
            <button
              className="subtle delete-link"
              onClick={() => setDeleting(true)}
              disabled={busy}
            >
              <Trash2 size={13} /> Delete subject
            </button>
          )}
          <div className="rail-label eyebrow source-label">
            Source library{' '}
            {current && (
              <button
                className="icon-btn"
                onClick={() => fileRef.current?.click()}
                aria-label="Upload sources"
                disabled={busy}
              >
                <Upload size={15} />
              </button>
            )}
          </div>
          <div className="sources">
            {current?.sources.map((file) => (
              <button
                key={file.id}
                onClick={() => {
                  setInspected(file.chunks[0]);
                }}
                title={file.name}
              >
                <span className="file-badge">{file.type.toUpperCase()}</span>
                <span>
                  <strong>{file.name}</strong>
                  <small>
                    {file.units}{' '}
                    {['ppt', 'pptx'].includes(file.type)
                      ? 'slides'
                      : file.type === 'pdf'
                        ? 'pages'
                        : 'sections'}
                  </small>
                </span>
              </button>
            ))}
            {!current?.sources.length && <p>No sources uploaded.</p>}
          </div>
          {current && (
            <button
              className="rail-upload"
              disabled={busy}
              onClick={() => fileRef.current?.click()}
            >
              <Plus size={15} /> Add study material
            </button>
          )}
        </div>
        <div className="rail-footer">
          <MasteryMeter value={overall} label="Subject mastery" />
          <ThemeToggle theme={theme} toggle={toggle} full />
        </div>
      </aside>
      <div className="stage">
        <header className="stage-top">
          <div>
            {fold && (
              <button
                className="icon-btn"
                aria-label="Expand sidebar"
                onClick={() => setFold(false)}
              >
                <PanelLeft size={18} />
              </button>
            )}
            <a href="/">SlideForge Study</a>
            <span>/</span>
            <span>{current?.name || 'Workbench'}</span>
          </div>
          <button className="search-button" onClick={() => setSearch(true)}>
            <Search size={15} /> <span>Search slides</span>
            <kbd>⌘ K</kbd>
          </button>
        </header>
        <div className="stage-content">
          <input
            ref={fileRef}
            className="visually-hidden"
            aria-label="Upload study files"
            tabIndex={-1}
            type="file"
            multiple
            accept=".pdf,.ppt,.pptx,.md,.txt"
            onChange={(event) => {
              void upload(event.target.files);
              event.target.value = '';
            }}
          />
          <div className="stage-heading">
            <div>
              <span className="eyebrow">Study workbench</span>
              <h1>{current?.name || 'Your study workbench'}</h1>
              {current && (
                <p>
                  {current.sources.length}{' '}
                  {current.sources.length === 1 ? 'source' : 'sources'} ·{' '}
                  {topics.length} {topics.length === 1 ? 'topic' : 'topics'}
                </p>
              )}
            </div>
            {current && (
              <button
                className="btn outline small"
                onClick={() => setCreate(true)}
              >
                <Plus size={15} /> New subject
              </button>
            )}
          </div>
          {current && (
            <IndexTabs
              items={modes}
              value={mode}
              onChange={(next) => {
                setMode(next);
                setError('');
              }}
            />
          )}
          {error && (
            <p className="notice wrong" role="alert">
              {error}
            </p>
          )}
          {!ready ? (
            <p className="eyebrow loading">Opening workbench…</p>
          ) : !current ? (
            <div className="empty-blueprint">
              <FolderOpen size={33} strokeWidth={1.3} />
              <h2>Set out your study material.</h2>
              <p>
                Create a subject to start your own library, or explore a sample
                Operating Systems course.
              </p>
              <div className="hero-actions">
                <button className="btn primary" onClick={() => setCreate(true)}>
                  Create a subject <Plus size={15} />
                </button>
                <button
                  className="btn outline"
                  onClick={() => void addSubject(true)}
                  disabled={busy}
                >
                  Load sample OS deck <ArrowUpRight size={15} />
                </button>
              </div>
            </div>
          ) : !chunks.length ? (
            <div
              className="empty-blueprint"
              onDragOver={(event) => event.preventDefault()}
              onDrop={(event) => {
                event.preventDefault();
                void upload(event.dataTransfer.files);
              }}
            >
              <Upload size={33} strokeWidth={1.3} />
              <h2>Build your source library.</h2>
              <p>
                Drop your PDF, PPTX, PPT, Markdown, or text files here to start
                studying. Each file can be up to 20 MB.
              </p>
              <button
                className="btn primary"
                onClick={() => fileRef.current?.click()}
                disabled={busy}
              >
                {busy ? 'Extracting text…' : 'Choose files'}{' '}
                <Upload size={15} />
              </button>
            </div>
          ) : mode === modes[0] ? (
            <div className="explain-view">
              <form
                className="ask"
                onSubmit={(event) => {
                  event.preventDefault();
                  void explain(query);
                }}
              >
                <label htmlFor="query">Ask your materials</label>
                <div className="ask-box">
                  <input
                    id="query"
                    value={query}
                    maxLength={500}
                    onChange={(event) => setQuery(event.target.value)}
                    placeholder="What would you like to understand?"
                  />
                  <button
                    className="btn primary"
                    disabled={busy || !query.trim()}
                    aria-label="Ask question"
                  >
                    <ArrowUp size={19} />
                  </button>
                </div>
              </form>
              {explanation ? (
                <article className="reading">
                  <span className="eyebrow">Source-grounded explanation</span>
                  <h2>{asked}</h2>
                  {explanation.notice && (
                    <p className="notice">{explanation.notice}</p>
                  )}
                  {explanation.sections.map((section, index) => (
                    <section key={section.citation.id + index}>
                      <h3>{section.heading}</h3>
                      <p>
                        {section.text}{' '}
                        <CitationPill
                          chunk={section.citation}
                          active={inspected?.id === section.citation.id}
                          onClick={() => setInspected(section.citation)}
                        />
                      </p>
                    </section>
                  ))}
                </article>
              ) : (
                <div className="topics">
                  <div className="section-line">
                    <h2 className="eyebrow">Study by topic</h2>
                    <span className="eyebrow">{topics.length} topics</span>
                  </div>
                  {topics.map((chunk) => (
                    <button
                      key={chunk.id}
                      disabled={busy}
                      onClick={() => {
                        setQuery(chunk.heading);
                        void explain(chunk.heading, chunk);
                      }}
                    >
                      <span className="topic-icon">
                        <FileText size={17} />
                      </span>
                      <span>
                        <strong>{chunk.heading}</strong>
                        <small>{chunk.fileName}</small>
                      </span>
                      <span className="topic-location">
                        {citationLabel(chunk)}
                      </span>
                      <ArrowUpRight size={16} />
                    </button>
                  ))}
                </div>
              )}
            </div>
          ) : mode === modes[1] ? (
            <div className="visual-view">
              <form className="studio-form" onSubmit={makeVisual}>
                <label>
                  Topic or chart request
                  <input
                    value={visualQuery}
                    onChange={(event) => setVisualQuery(event.target.value)}
                    placeholder={
                      picked?.heading ||
                      'e.g. Process states or syllabus breakdown'
                    }
                  />
                </label>
                <label>
                  Visual format
                  <select
                    value={kind}
                    onChange={(event) =>
                      setKind(event.target.value as DiagramKind)
                    }
                  >
                    {Object.entries(visualFormats).map(([key, value]) => (
                      <option value={key} key={key}>
                        {value}
                      </option>
                    ))}
                  </select>
                </label>
                <button
                  className="btn primary"
                  disabled={busy || (!picked && !visualQuery.trim())}
                >
                  Render visual <ArrowRight size={15} />
                </button>
              </form>
              {visual ? (
                <>
                  <BlueprintCanvas visual={visual} theme={theme} />
                  <div className="visual-citations">
                    <span className="eyebrow">Source references</span>
                    {visual.citations.map((chunk) => (
                      <CitationPill
                        key={chunk.id}
                        chunk={chunk}
                        onClick={() => setInspected(chunk)}
                      />
                    ))}
                  </div>
                </>
              ) : (
                <div className="empty-blueprint">
                  <GitFork size={32} strokeWidth={1.3} />
                  <h2>Map a topic from your sources.</h2>
                  <p>
                    Try a state diagram for process transitions or a bar chart
                    for a syllabus breakdown.
                  </p>
                </div>
              )}
            </div>
          ) : (
            <div className="exam-view">
              {completed ? (
                <div className="exam-card">
                  <span className="eyebrow">Practice complete</span>
                  <h2>
                    {correctCount} of {questions.length} correct
                  </h2>
                  <MasteryMeter value={overall} label="Subject mastery" />
                  <button
                    className="btn primary"
                    onClick={() => {
                      setQuestions([]);
                      setCompleted(false);
                    }}
                  >
                    Set up another quiz <ArrowRight size={15} />
                  </button>
                </div>
              ) : question ? (
                <div className="exam-card">
                  <div className="exam-top">
                    <span className="eyebrow">
                      Question {position + 1} / {questions.length} ·{' '}
                      {question.difficulty}
                    </span>
                    <button
                      className="subtle"
                      onClick={() => {
                        setQuestions([]);
                        setFeedback(undefined);
                      }}
                    >
                      End practice
                    </button>
                  </div>
                  <h2>{question.prompt}</h2>
                  <form
                    onSubmit={(event) => {
                      event.preventDefault();
                      void submit();
                    }}
                  >
                    {question.options.length ? (
                      <div className="exam-options">
                        {question.options.map((option, index) => (
                          <button
                            type="button"
                            disabled={Boolean(feedback) || busy}
                            aria-pressed={answer === option}
                            className={answer === option ? 'chosen' : ''}
                            key={option}
                            onClick={() => setAnswer(option)}
                          >
                            <kbd>{index + 1}</kbd>
                            {option}
                          </button>
                        ))}
                      </div>
                    ) : (
                      <label className="short-answer">
                        Your answer
                        <input
                          value={answer}
                          disabled={Boolean(feedback) || busy}
                          onChange={(event) => setAnswer(event.target.value)}
                          maxLength={1000}
                        />
                      </label>
                    )}
                    {!feedback && (
                      <div className="answer-action">
                        <button
                          className="btn primary"
                          disabled={!answer.trim() || busy}
                        >
                          Submit answer <ArrowRight size={15} />
                        </button>
                        <span className="eyebrow">Enter to submit</span>
                      </div>
                    )}
                  </form>
                  {feedback && (
                    <div
                      className={
                        'feedback ' + (feedback.correct ? 'correct' : 'wrong')
                      }
                    >
                      <div>
                        <strong>
                          {feedback.correct
                            ? 'Correct'
                            : `Expected answer: ${feedback.answer}`}
                        </strong>
                        <span className="eyebrow">
                          Mastery {feedback.score}% (
                          {feedback.delta >= 0 ? '+' : ''}
                          {feedback.delta} pp)
                        </span>
                      </div>
                      <p>
                        {feedback.rubric}{' '}
                        <CitationPill
                          chunk={feedback.citation}
                          onClick={() => setInspected(feedback.citation)}
                        />
                      </p>
                      <button className="btn outline small" onClick={advance}>
                        {position + 1 === questions.length
                          ? 'View results'
                          : 'Next question'}{' '}
                        <ArrowRight size={15} />
                      </button>
                    </div>
                  )}
                </div>
              ) : (
                <>
                  <div className="exam-card exam-setup">
                    <ListChecks size={26} strokeWidth={1.4} />
                    <h2>Build a practice set.</h2>
                    <p>
                      Choose a question format and difficulty. Each answer comes
                      with a cited rubric.
                    </p>
                    <div className="studio-form">
                      <label>
                        Question type
                        <select
                          value={format}
                          onChange={(event) =>
                            setFormat(event.target.value as Format)
                          }
                        >
                          {formatOptions.map((value) => (
                            <option key={value}>{value}</option>
                          ))}
                        </select>
                      </label>
                      <label>
                        Difficulty
                        <select
                          value={difficulty}
                          onChange={(event) =>
                            setDifficulty(event.target.value as Difficulty)
                          }
                        >
                          {difficultyOptions.map((value) => (
                            <option key={value}>{value}</option>
                          ))}
                        </select>
                      </label>
                    </div>
                    <div className="hero-actions">
                      <button
                        className="btn primary"
                        disabled={busy}
                        onClick={() => void startExam()}
                      >
                        Start practice <ArrowRight size={15} />
                      </button>
                      <button
                        className="btn outline weak"
                        disabled={busy}
                        onClick={() => void startExam(true)}
                      >
                        Weak Topics Drill <ArrowUpRight size={15} />
                      </button>
                    </div>
                  </div>
                  <div className="topic-mastery">
                    {topics.map((chunk) => {
                      const entry = current.mastery[chunk.heading];
                      return (
                        <MasteryMeter
                          key={chunk.id}
                          value={
                            entry?.total
                              ? Math.round((entry.correct / entry.total) * 100)
                              : 0
                          }
                          label={chunk.heading}
                        />
                      );
                    })}
                  </div>
                </>
              )}
            </div>
          )}
        </div>
      </div>
      {inspected && (
        <SourceInspectorDrawer
          chunk={inspected}
          close={closeInspector}
          quiz={() => void startExam(false, inspected)}
        />
      )}
      {create && (
        <div className="overlay" onClick={() => setCreate(false)}>
          <form
            className="dialog"
            role="dialog"
            aria-modal="true"
            aria-label="Create subject"
            onClick={(event) => event.stopPropagation()}
            onSubmit={(event) => {
              event.preventDefault();
              void addSubject(false);
            }}
          >
            <button
              type="button"
              className="icon-btn dialog-close"
              aria-label="Close"
              onClick={() => setCreate(false)}
            >
              <X size={18} />
            </button>
            <span className="eyebrow">New workspace</span>
            <h2>Create a subject</h2>
            <label>
              Subject name
              <input
                autoFocus
                value={name}
                maxLength={80}
                onChange={(event) => setName(event.target.value)}
                placeholder="e.g. Data Structures"
                required
              />
            </label>
            {error && <p className="notice wrong">{error}</p>}
            <button className="btn primary" disabled={busy || !name.trim()}>
              Create subject <ArrowRight size={15} />
            </button>
          </form>
        </div>
      )}
      {deleting && current && (
        <div className="overlay" onClick={() => setDeleting(false)}>
          <section
            className="dialog"
            role="dialog"
            aria-modal="true"
            aria-label="Delete subject"
            onClick={(event) => event.stopPropagation()}
          >
            <h2>Delete {current.name}?</h2>
            <p>
              This removes the subject, extracted sources, and mastery history
              from this workspace.
            </p>
            <div className="hero-actions">
              <button
                className="btn outline"
                onClick={() => setDeleting(false)}
              >
                Cancel
              </button>
              <button
                className="btn danger"
                disabled={busy}
                onClick={() =>
                  void guarded(async () => {
                    await api(endpoint, 'DELETE');
                    const rest = subjects.filter(
                      (item) => item.id !== selected,
                    );
                    setSubjects(rest);
                    switchTo(rest[0]?.id || '');
                    setDeleting(false);
                  })
                }
              >
                Delete subject
              </button>
            </div>
          </section>
        </div>
      )}
      {search && (
        <div className="overlay" onClick={() => setSearch(false)}>
          <section
            className="dialog search-dialog"
            role="dialog"
            aria-modal="true"
            aria-label="Search slides"
            onClick={(event) => event.stopPropagation()}
          >
            <button
              className="icon-btn dialog-close"
              aria-label="Close search"
              onClick={() => setSearch(false)}
            >
              <X size={18} />
            </button>
            <h2>Search slides</h2>
            <input
              autoFocus
              aria-label="Search source text"
              placeholder="Search headings or extracted text"
              value={filter}
              onChange={(event) => setFilter(event.target.value)}
            />
            <div className="search-results">
              {chunks
                .filter((chunk) =>
                  (chunk.heading + ' ' + chunk.text + ' ' + chunk.fileName)
                    .toLowerCase()
                    .includes(filter.toLowerCase()),
                )
                .slice(0, 25)
                .map((chunk) => (
                  <button
                    key={chunk.id}
                    disabled={busy}
                    onClick={() => {
                      setQuery(chunk.heading);
                      void explain(chunk.heading, chunk);
                    }}
                  >
                    <strong>{chunk.heading}</strong>
                    <span>
                      {citationLabel(chunk)} · {chunk.fileName}
                    </span>
                  </button>
                ))}
              {!chunks.some((chunk) =>
                (chunk.heading + ' ' + chunk.text + ' ' + chunk.fileName)
                  .toLowerCase()
                  .includes(filter.toLowerCase()),
              ) && <p>No matching sources.</p>}
            </div>
          </section>
        </div>
      )}
    </div>
  );
}
