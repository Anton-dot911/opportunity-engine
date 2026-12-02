import { useCallback, useEffect, useState } from 'react';

type LearningInsight = {
  insightId: string;
  kind: 'success_factor' | 'failure_factor';
  statement: string;
  category: string;
  status: 'pending' | 'accepted' | 'rejected';
  evaluation: {
    sampleSize: number;
    opportunityCount: number;
    evaluableSampleSize: number;
    inconclusiveCount: number;
    outcomeCounts: { confirmed: number; notConfirmed: number; inconclusive: number };
    confirmedRate: number | null;
    wilson95: { lower: number; upper: number; confidenceLevel: number; method: string } | null;
    uncertaintyLabel: string;
    outcomeBasis: string;
  };
  evidenceStrength: { band: string; supportCount: number; independentOpportunityCount: number; basis: string };
};
type Review = { id: string; previous_status: string; new_status: string; reviewed_by: string | null; reviewed_at: string };
type Analysis = { classified: LearningInsight[]; limitations: string[] };

const statusLabels: Record<string, string> = { pending: 'Очікує перевірки', accepted: 'Прийнято', rejected: 'Відхилено' };
const uncertaintyLabels: Record<string, string> = { high: 'Висока', moderate: 'Помірна', lower: 'Нижча', not_estimable: 'Не оцінюється' };

export function LearningWorkspace() {
  const [analysis, setAnalysis] = useState<Analysis | null>(null);
  const [reviews, setReviews] = useState<Record<string, Review[]>>({});
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  const load = useCallback(async () => {
    const response = await fetch('/api/learning/analysis');
    if (!response.ok) throw new Error('Не вдалося завантажити оцінку Learning Insights.');
    setAnalysis((await response.json()) as Analysis);
  }, []);

  useEffect(() => { void load().catch((error: unknown) => setMessage(error instanceof Error ? error.message : 'Помилка завантаження.')); }, [load]);

  async function generate() {
    setBusy(true); setMessage('');
    try {
      const response = await fetch('/api/learning/insights/generate', { method: 'POST' });
      if (!response.ok) throw new Error('Не вдалося сформувати Learning Insights.');
      const result = await response.json() as { scannedExperimentFeedback: number; qualifyingPatterns: number };
      await load();
      setMessage(`Перевірено записів експериментів: ${result.scannedExperimentFeedback}. Кандидатів: ${result.qualifyingPatterns}.`);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Помилка генерації.');
    } finally { setBusy(false); }
  }

  async function review(insightId: string, status: 'accepted' | 'rejected') {
    setBusy(true); setMessage('');
    try {
      const response = await fetch('/api/learning/insights/' + insightId + '/review', {
        method: 'PATCH', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ status }),
      });
      if (!response.ok) throw new Error('Не вдалося зберегти рішення оператора.');
      await load();
      if (expandedId === insightId) await loadReviews(insightId);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Помилка перевірки.');
    } finally { setBusy(false); }
  }

  async function loadReviews(insightId: string) {
    try {
      const response = await fetch('/api/learning/insights/' + insightId + '/reviews');
      if (!response.ok) throw new Error('Не вдалося завантажити історію перевірок.');
      const entries = await response.json() as Review[];
      setReviews((current) => ({ ...current, [insightId]: entries }));
    } catch (error) {
      setMessage(error instanceof Error ? error.message : 'Помилка історії.');
    }
  }

  function toggleReviews(insightId: string) {
    if (expandedId === insightId) { setExpandedId(null); return; }
    setExpandedId(insightId);
    void loadReviews(insightId);
  }

  return (
    <section className="workspace learning-workspace">
      <div className="section-heading">
        <div><p className="eyebrow">EVIDENCE-BASED LEARNING</p><h2>Learning Insights</h2></div>
        <button type="button" onClick={() => void generate()} disabled={busy}>{busy ? 'Обробка…' : 'Оновити з результатів експериментів'}</button>
      </div>
      <p className="muted learning-intro">Показуються повторювані фактори з результатів завершених експериментів. Оцінка описова: вона не доводить причинно-наслідковий зв’язок і не змінює рейтинг чи статус можливостей.</p>
      {message && <p className="feedback" role="status">{message}</p>}
      {!analysis || analysis.classified.length === 0
        ? <p className="empty-state">Поки немає кандидатів. Для формування інсайту потрібен один і той самий фактор щонайменше у двох різних можливостях із завершеними експериментами.</p>
        : <div className="learning-list">{analysis.classified.map((item) => (
          <article className="learning-card" key={item.insightId}>
            <div className="learning-card-heading">
              <div><span className="learning-kind">{item.kind === 'success_factor' ? 'Фактор успіху' : 'Фактор невдачі'} · {item.category}</span><h3>{item.statement}</h3></div>
              <span className={'experiment-status ' + item.status}>{statusLabels[item.status]}</span>
            </div>
            <div className="learning-metrics">
              <span><strong>{item.evaluation.sampleSize}</strong> результатів експериментів</span>
              <span><strong>{item.evaluation.opportunityCount}</strong> різних можливостей</span>
              <span><strong>{item.evaluation.inconclusiveCount}</strong> непереконливих</span>
              <span><strong>{uncertaintyLabels[item.evaluation.uncertaintyLabel] ?? item.evaluation.uncertaintyLabel}</strong> невизначеність</span>
            </div>
            <p className="learning-copy">Підтверджено: {item.evaluation.outcomeCounts.confirmed} · Не підтверджено: {item.evaluation.outcomeCounts.notConfirmed} · Непереконливо: {item.evaluation.outcomeCounts.inconclusive}</p>
            <p className="learning-copy">Частка підтвердження серед оцінюваних результатів: {item.evaluation.confirmedRate === null ? 'недостатньо даних' : (item.evaluation.confirmedRate * 100).toFixed(1) + '%'}</p>
            {item.evaluation.wilson95 && <p className="learning-copy">95% інтервал Wilson: {(item.evaluation.wilson95.lower * 100).toFixed(1)}–{(item.evaluation.wilson95.upper * 100).toFixed(1)}%.</p>}
            <p className="learning-note">Основа: {item.evaluation.outcomeBasis === 'completed_operator_recorded_experiment_results' ? 'зафіксовані результати завершених експериментів' : 'немає підтвердженого зв’язку з результатами експериментів'}. Інтервал описує вибірку, а не вплив фактора.</p>
            <div className="learning-actions">
              <button type="button" onClick={() => void review(item.insightId, 'accepted')} disabled={busy || item.status === 'accepted'}>Прийняти</button>
              <button type="button" className="secondary" onClick={() => void review(item.insightId, 'rejected')} disabled={busy || item.status === 'rejected'}>Відхилити</button>
              <button type="button" className="secondary" onClick={() => toggleReviews(item.insightId)}>Історія перевірок</button>
            </div>
            {expandedId === item.insightId && <div className="learning-reviews"><strong>Історія рішень</strong>{(reviews[item.insightId] ?? []).length === 0 ? <span>Історія відсутня.</span> : (reviews[item.insightId] ?? []).map((entry) => <span key={entry.id}>{statusLabels[entry.previous_status] ?? entry.previous_status} → {statusLabels[entry.new_status] ?? entry.new_status} · {new Date(entry.reviewed_at).toLocaleString()}</span>)}</div>}
          </article>
        ))}</div>}
      <div className="learning-limitations"><strong>Обмеження оцінки</strong>{(analysis?.limitations ?? []).map((limitation) => <span key={limitation}>{limitation}</span>)}</div>
    </section>
  );
}
