import { FormEvent, useCallback, useEffect, useState } from 'react';
import { ExperimentWorkspace } from './ExperimentWorkspace.js';
import { LearningWorkspace } from './LearningWorkspace.js';

type Health = { status: 'ok'; service: string; timestamp: string };
type SourceType = 'url' | 'rss' | 'atom' | 'upload' | 'api';
type Source = {
  id: string;
  name: string;
  type: SourceType;
  locator: string;
  enabled: boolean;
  createdAt: string;
  pollingIntervalSeconds: number | null;
  nextPollAt: string | null;
};

const sourceTypes: { value: SourceType; label: string }[] = [
  { value: 'rss', label: 'RSS feed' },
  { value: 'atom', label: 'Atom feed' },
  { value: 'url', label: 'Web page URL' },
  { value: 'api', label: 'API endpoint' },
];

const scheduleOptions = [{ value: '', label: 'Лише вручну' }, { value: '900', label: 'Кожні 15 хвилин' }, { value: '3600', label: 'Щогодини' }, { value: '21600', label: 'Кожні 6 годин' }, { value: '86400', label: 'Щодня' }];

export function App() {
  const [health, setHealth] = useState<Health | null>(null);
  const [apiError, setApiError] = useState(false);
  const [sources, setSources] = useState<Source[]>([]);
  const [name, setName] = useState('');
  const [type, setType] = useState<SourceType>('rss');
  const [locator, setLocator] = useState('');
  const [pollingIntervalSeconds, setPollingIntervalSeconds] = useState('');
  const [runsBySource, setRunsBySource] = useState<Record<string, Array<{ id: string; status: string; itemsSeen: number; itemsCreated: number; errorSummary: string | null; metadata: Record<string, unknown> }>>>({});
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [ingestingId, setIngestingId] = useState<string | null>(null);
  const [manualUrl, setManualUrl] = useState('');
  const [manualName, setManualName] = useState('');
  const [manualBusy, setManualBusy] = useState(false);
  const [uploadBusy, setUploadBusy] = useState(false);

  const loadSources = useCallback(async () => {
    try {
      const response = await fetch('/api/sources');
      if (!response.ok) throw new Error('Не вдалося отримати перелік джерел.');
      setSources((await response.json()) as Source[]);
    } catch {
      setMessage('База даних недоступна. Перевірте PostgreSQL та виконайте міграції.');
    }
  }, []);

  useEffect(() => {
    fetch('/api/health')
      .then((response) => {
        if (!response.ok) throw new Error('API request failed');
        return response.json() as Promise<Health>;
      })
      .then(setHealth)
      .catch(() => setApiError(true));
    void loadSources();
  }, [loadSources]);

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSaving(true);
    setMessage('');
    try {
      const response = await fetch('/api/sources', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name, type, locator, pollingIntervalSeconds: pollingIntervalSeconds ? Number(pollingIntervalSeconds) : null }),
      });
      const result = (await response.json()) as { error?: string };
      if (!response.ok) {
        if (result.error === 'SOURCE_ALREADY_EXISTS') {
          throw new Error('Таке джерело вже зареєстроване.');
        }
        if (result.error === 'VALIDATION_ERROR') {
          throw new Error('Перевірте назву, тип та адресу джерела.');
        }
        throw new Error('Не вдалося зберегти джерело. Перевірте підключення до БД.');
      }
      setName('');
      setLocator('');
      setPollingIntervalSeconds('');
      setMessage('Джерело успішно зареєстровано.');
      await loadSources();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Невідома помилка.');
    } finally {
      setSaving(false);
    }
  }


  async function loadRuns(sourceId: string) {
    try { const response = await fetch('/api/sources/' + sourceId + '/runs?limit=5'); if (!response.ok) throw new Error('Не вдалося завантажити історію збору.'); const runs = await response.json() as Array<{ id: string; status: string; itemsSeen: number; itemsCreated: number; errorSummary: string | null; metadata: Record<string, unknown> }>; setRunsBySource((current) => ({ ...current, [sourceId]: runs })); }
    catch (error) { setMessage(error instanceof Error ? error.message : 'Помилка історії збору.'); }
  }

  async function handleManualUrl(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setManualBusy(true);
    setMessage('');
    try {
      const response = await fetch('/api/ingestion/url', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ name: manualName || manualUrl, url: manualUrl }),
      });
      const result = (await response.json()) as { error?: string; reason?: string; duplicate?: boolean; documentId?: string };
      if (!response.ok) throw new Error(result.reason ?? result.error ?? 'Не вдалося додати URL.');
      const processResponse = await fetch('/api/documents/process', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ limit: 1, documentId: result.documentId }),
      });
      if (!processResponse.ok) throw new Error('URL зареєстровано, але обробку документів не вдалося запустити.');
      const processed = (await processResponse.json()) as { processed?: number; failed?: number };
      const signalResponse = await fetch('/api/signals/extract', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ limit: 1, documentId: result.documentId }) });
      const signals = signalResponse.ok ? (await signalResponse.json()) as { signalsCreated?: number } : {};
      setMessage((result.duplicate ? 'URL вже був зареєстрований. ' : 'URL додано. ') + 'ID документа: ' + (result.documentId ?? '—') + '. Оброблено: ' + (processed.processed ?? 0) + ', сигналів-кандидатів: ' + (signals.signalsCreated ?? 0) + '.');
      setManualUrl('');
      setManualName('');
      await loadSources();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Помилка додавання URL.');
    } finally {
      setManualBusy(false);
    }
  }

  async function handleFileUpload(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    const input = form.elements.namedItem('documentFile') as HTMLInputElement | null;
    const file = input?.files?.[0];
    if (!file) return;
    setUploadBusy(true);
    setMessage('');
    try {
      const content = await file.text();
      const response = await fetch('/api/ingestion/upload', {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: file.name, fileName: file.name,
          mimeType: file.type || (file.name.toLowerCase().endsWith('.md') ? 'text/markdown' : 'text/plain'),
          content,
        }),
      });
      const result = (await response.json()) as { error?: string; duplicate?: boolean; documentId?: string };
      if (!response.ok) throw new Error(result.error ?? 'Не вдалося завантажити документ.');
      const signalResponse = await fetch('/api/signals/extract', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ limit: 10 }) });
      const signals = signalResponse.ok ? (await signalResponse.json()) as { signalsCreated?: number } : {};
      setMessage((result.duplicate ? 'Документ вже існує. ' : 'Документ збережено. ') + 'ID документа: ' + (result.documentId ?? '—') + '. Сигналів-кандидатів: ' + (signals.signalsCreated ?? 0) + '.');
      form.reset();
      await loadSources();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Помилка завантаження документа.');
    } finally {
      setUploadBusy(false);
    }
  }

  async function handleIngest(source: Source) {
    setIngestingId(source.id);
    setMessage('');
    try {
      const response = await fetch('/api/sources/' + source.id + '/ingest', { method: 'POST' });
      const result = (await response.json()) as {
        itemsSeen?: number;
        itemsCreated?: number;
        reason?: string;
        error?: string;
      };
      if (!response.ok) {
        throw new Error(result.reason ?? result.error ?? 'Не вдалося отримати RSS/Atom стрічку.');
      }
      setMessage('Збір завершено: отримано ' + (result.itemsSeen ?? 0) + ', нових документів ' + (result.itemsCreated ?? 0) + '.');
      await loadRuns(source.id);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Помилка збору джерела.');
    } finally {
      setIngestingId(null);
    }
  }

  return (
    <main className="shell">
      <header className="topbar">
        <div className="brand-mark">OE</div>
        <span>OPPORTUNITY ENGINE</span>
        <span className="version">FOUNDATION · 0.1.0</span>
      </header>

      <section className="hero">
        <p className="eyebrow">ECONOMIC OPPORTUNITY INTELLIGENCE</p>
        <h1>Знаходити дисбаланси.<br /><span>Перетворювати їх на можливості.</span></h1>
        <p className="lead">
          Система для виявлення економічних дисбалансів, формування гіпотез,
          перевірки доказів та оцінки потенціалу прибутку.
        </p>
        <div className="pipeline" aria-label="Основний процес">
          {['Зміна', 'Дисбаланс', 'Можливість', 'Валідація', 'Прибуток'].map((item, index) => (
            <div className="pipeline-step" key={item}>
              <span>{String(index + 1).padStart(2, '0')}</span><strong>{item}</strong>
            </div>
          ))}
        </div>
      </section>

      <section className="status-card">
        <div>
          <p className="eyebrow">SYSTEM STATUS</p>
          <h2>Foundation environment</h2>
          <p className="muted">Реєстрація джерел інформації та збереження в PostgreSQL.</p>
        </div>
        <div className={health ? 'status online' : 'status offline'}>
          <i />{health ? 'API ONLINE' : apiError ? 'API OFFLINE' : 'CHECKING API'}
        </div>
      </section>

      <section className="workspace">
        <div className="section-heading">
          <div><p className="eyebrow">DISCOVERY INPUT</p><h2>Джерела інформації</h2></div>
          <span className="count">{sources.length} зареєстровано</span>
        </div>
        <form className="source-form" onSubmit={handleSubmit}>
          <label>Назва джерела<input value={name} onChange={(event) => setName(event.target.value)} placeholder="Наприклад, галузеві новини" required maxLength={160} /></label>
          <label>Тип<select value={type} onChange={(event) => { const nextType = event.target.value as SourceType; setType(nextType); if (nextType !== 'rss' && nextType !== 'atom') setPollingIntervalSeconds(''); }}>{sourceTypes.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
          <label className="locator-field">URL / ідентифікатор<input value={locator} onChange={(event) => setLocator(event.target.value)} placeholder="https://example.com/feed.xml" required maxLength={2048} /></label>
          <label>Автоматичний збір<select value={pollingIntervalSeconds} onChange={(event) => setPollingIntervalSeconds(event.target.value)} disabled={!['rss', 'atom'].includes(type)}>{scheduleOptions.map((item) => <option key={item.value} value={item.value}>{item.label}</option>)}</select></label>
          <button type="submit" disabled={saving || !health}>{saving ? 'Збереження…' : 'Додати джерело'}</button>
        </form>
        <div className="manual-ingestion">
          <div className="manual-ingestion-heading">
            <p className="eyebrow">MANUAL INTAKE</p>
            <h3>Додати матеріал до спільного сховища</h3>
            <p className="muted">URL обробляється через безпечне завантаження та Readability. Файли TXT/MD зберігаються як нормалізований текст.</p>
          </div>
          <form className="manual-url-form" onSubmit={handleManualUrl}>
            <label>Назва (необов’язково)<input value={manualName} onChange={(event) => setManualName(event.target.value)} maxLength={160} placeholder="Назва матеріалу" /></label>
            <label>URL сторінки<input type="url" required value={manualUrl} onChange={(event) => setManualUrl(event.target.value)} maxLength={2048} placeholder="https://example.com/article" /></label>
            <button type="submit" disabled={!health || manualBusy}>{manualBusy ? 'Обробка…' : 'Додати URL'}</button>
          </form>
          <form className="manual-upload-form" onSubmit={handleFileUpload}>
            <label>Документ (.txt або .md)<input name="documentFile" type="file" accept=".txt,.md,.markdown,text/plain,text/markdown" required /></label>
            <button type="submit" disabled={!health || uploadBusy}>{uploadBusy ? 'Завантаження…' : 'Завантажити файл'}</button>
            <span className="muted">Ліміт: 100 000 символів. PDF та інші формати поки не підтримуються.</span>
          </form>
        </div>
        {message && <p className="feedback" role="status">{message}</p>}
        <div className="source-list">
          {sources.length === 0 ? (
            <p className="empty-state">Джерел поки немає. Додайте перше джерело для майбутнього збору інформації.</p>
          ) : sources.map((source) => (
            <article className="source-row" key={source.id}>
              <div className="source-icon">{source.type.toUpperCase().slice(0, 3)}</div>
              <div className="source-details"><strong>{source.name}</strong><span>{source.locator}</span><small>{source.pollingIntervalSeconds ? 'Автозбір: ' + (source.pollingIntervalSeconds >= 3600 ? source.pollingIntervalSeconds / 3600 + ' год.' : source.pollingIntervalSeconds / 60 + ' хв.') : 'Лише ручний збір'}</small></div>
              <span className={source.enabled ? 'source-state enabled' : 'source-state'}>{source.enabled ? 'Увімкнено' : 'Вимкнено'}</span>
              {(source.type === 'rss' || source.type === 'atom') && <button type="button" onClick={() => void handleIngest(source)} disabled={!health || !source.enabled || ingestingId !== null}>{ingestingId === source.id ? 'Збір…' : 'Зібрати'}</button>}
              {(source.type === 'rss' || source.type === 'atom') && <button type="button" onClick={() => void loadRuns(source.id)}>Історія</button>}
              {runsBySource[source.id] && <div className="source-runs"><strong>Останні запуски</strong>{runsBySource[source.id]?.length === 0 ? <span>Запусків ще немає.</span> : runsBySource[source.id]?.map((run) => <span key={run.id}>{run.status} · {run.metadata.trigger === 'scheduled' ? 'автоматично' : 'вручну'} · {run.itemsSeen} записів / {run.itemsCreated} нових{run.errorSummary ? ' · ' + run.errorSummary : ''}</span>)}</div>}
            </article>
          ))}
        </div>
      </section>
      <ExperimentWorkspace />
      <LearningWorkspace />
      <footer>Opportunity Engine · Operator-assisted by design</footer>
    </main>
  );
}
