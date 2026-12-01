import { FormEvent, useEffect, useState } from 'react';

type Opportunity = { id: string; title: string; status: string };
type Experiment = {
  id: string; title: string; hypothesis: string; method: string;
  success_criteria: string; timebox_days: number; status: string;
  approved_by?: string | null; result_outcome?: string | null;
  result_findings?: string | null; budget_estimate?: string | number | null;
  currency?: string | null;
};
type Template = {
  id: string; label: string; title: string; hypothesis: string;
  method: string; criteria: string; days: number;
};

const templates: Template[] = [
  {
    id: 'demand', label: 'Попит покупців',
    title: 'Перевірка підтвердженого попиту',
    hypothesis: 'Щонайменше три цільові покупці погодяться на конкретну платну пропозицію.',
    method: 'Підготувати одну конкретну пропозицію та представити її щонайменше п’ятьом кваліфікованим потенційним покупцям. Зафіксувати відповіді та наступні кроки.',
    criteria: 'Підтвердження: щонайменше три покупці погодилися на платний пілот або зробили замовлення.',
    days: 14,
  },
  {
    id: 'pricing', label: 'Готовність платити',
    title: 'Перевірка цінової гіпотези',
    hypothesis: 'Цільові покупці приймуть запропоновану ціну за визначений продукт або послугу.',
    method: 'Показати однакову пропозицію релевантним покупцям із чітко визначеною ціною. Фіксувати не загальний інтерес, а готовність перейти до оплати або формального замовлення.',
    criteria: 'Підтвердження: щонайменше два покупці приймають ціну та погоджують наступний комерційний крок.',
    days: 21,
  },
  {
    id: 'feasibility', label: 'Операційна здійсненність',
    title: 'Перевірка операційної моделі',
    hypothesis: 'Запропоновану модель можна виконати в межах заданих витрат і строків.',
    method: 'Провести обмежений ручний тест процесу без автоматизації та зовнішніх зобов’язань. Виміряти фактичні витрати часу, ресурсів і прямі витрати.',
    criteria: 'Підтвердження: тест виконано в межах заздалегідь визначених ресурсів і строків без критичних блокерів.',
    days: 14,
  },
];

async function request<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    ...init,
    headers: { 'Content-Type': 'application/json', ...init?.headers },
  });
  const body = await response.json() as T & { error?: string };
  if (!response.ok) throw new Error(body.error ?? 'Не вдалося виконати запит.');
  return body;
}

export function ExperimentWorkspace() {
  const [opportunities, setOpportunities] = useState<Opportunity[]>([]);
  const [selectedId, setSelectedId] = useState('');
  const [experiments, setExperiments] = useState<Experiment[]>([]);
  const [templateId, setTemplateId] = useState(templates[0]!.id);
  const [title, setTitle] = useState(templates[0]!.title);
  const [hypothesis, setHypothesis] = useState(templates[0]!.hypothesis);
  const [method, setMethod] = useState(templates[0]!.method);
  const [criteria, setCriteria] = useState(templates[0]!.criteria);
  const [days, setDays] = useState(templates[0]!.days);
  const [operator, setOperator] = useState('');
  const [outcome, setOutcome] = useState<'confirmed' | 'not_confirmed' | 'inconclusive'>('inconclusive');
  const [findings, setFindings] = useState('');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState('');
  const [error, setError] = useState('');

  async function loadExperiments(opportunityId: string) {
    if (!opportunityId) { setExperiments([]); return; }
    const rows = await request<Experiment[]>(`/api/opportunities/${opportunityId}/experiments`);
    setExperiments(rows);
  }

  useEffect(() => {
    request<Opportunity[]>('/api/opportunities')
      .then((rows) => {
        setOpportunities(rows);
        if (rows[0]) setSelectedId(rows[0].id);
      })
      .catch((reason: unknown) => setError(reason instanceof Error ? reason.message : 'Не вдалося завантажити можливості.'));
  }, []);

  useEffect(() => {
    if (!selectedId) return;
    loadExperiments(selectedId).catch((reason: unknown) => {
      setError(reason instanceof Error ? reason.message : 'Не вдалося завантажити експерименти.');
    });
  }, [selectedId]);

  function selectTemplate(id: string) {
    const template = templates.find((item) => item.id === id);
    if (!template) return;
    setTemplateId(id);
    setTitle(template.title);
    setHypothesis(template.hypothesis);
    setMethod(template.method);
    setCriteria(template.criteria);
    setDays(template.days);
  }

  async function handleCreate(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!selectedId) return;
    setSaving(true); setError(''); setMessage('');
    try {
      await request(`/api/opportunities/${selectedId}/experiments`, {
        method: 'POST',
        body: JSON.stringify({
          title, hypothesis, method, successCriteria: criteria, timeboxDays: days,
        }),
      });
      setMessage('Чернетку експерименту створено. Вона не запускається автоматично.');
      await loadExperiments(selectedId);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Не вдалося створити експеримент.');
    } finally { setSaving(false); }
  }

  async function transition(id: string, action: 'approve' | 'start') {
    setSaving(true); setError(''); setMessage('');
    try {
      await request(`/api/experiments/${id}/${action}`, {
        method: 'POST',
        body: JSON.stringify(action === 'approve' ? { approvedBy: operator } : {}),
      });
      setMessage(action === 'approve' ? 'Експеримент підтверджено оператором.' : 'Експеримент переведено в роботу.');
      await loadExperiments(selectedId);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Не вдалося змінити стан експерименту.');
    } finally { setSaving(false); }
  }

  async function handleResult(event: FormEvent<HTMLFormElement>, id: string) {
    event.preventDefault();
    setSaving(true); setError(''); setMessage('');
    try {
      await request(`/api/experiments/${id}/results`, {
        method: 'POST',
        body: JSON.stringify({ outcome, findings, recordedBy: operator || undefined }),
      });
      setFindings('');
      setMessage('Результат зафіксовано. Запис незмінний, Feedback створено автоматично.');
      await loadExperiments(selectedId);
    } catch (reason) {
      setError(reason instanceof Error ? reason.message : 'Не вдалося зафіксувати результат.');
    } finally { setSaving(false); }
  }

  return (
    <section className="workspace experiment-workspace">
      <div className="section-heading">
        <div><p className="eyebrow">CONTROLLED VALIDATION</p><h2>Експерименти</h2></div>
        <span className="count">{experiments.length} у вибраній можливості</span>
      </div>
      <p className="muted experiment-intro">
        Експерименти створюються як чернетки. Підтвердження та запуск виконуються оператором окремо.
        Система не витрачає кошти, не контактує з клієнтами й не виконує зовнішніх дій.
      </p>
      {error && <p className="feedback error" role="alert">{error}</p>}
      {message && <p className="feedback" role="status">{message}</p>}
      <div className="experiment-context">
        <label>Можливість
          <select value={selectedId} onChange={(event) => setSelectedId(event.target.value)}>
            <option value="">Оберіть можливість</option>
            {opportunities.map((item) => <option key={item.id} value={item.id}>{item.title} · {item.status}</option>)}
          </select>
        </label>
        <label>Ім’я / ідентифікатор оператора
          <input value={operator} onChange={(event) => setOperator(event.target.value)} placeholder="Вкажіть, хто підтверджує та фіксує результат" maxLength={120} />
        </label>
      </div>
      {opportunities.length === 0 ? (
        <p className="empty-state">Поки немає можливостей. Спочатку сформуйте можливість із підтвердженою економічною логікою.</p>
      ) : (
        <>
          <form className="experiment-form" onSubmit={handleCreate}>
            <div className="section-heading compact-heading"><div><p className="eyebrow">NEW EXPERIMENT</p><h3>Створити чернетку</h3></div></div>
            <label>Шаблон
              <select value={templateId} onChange={(event) => selectTemplate(event.target.value)}>
                {templates.map((item) => <option key={item.id} value={item.id}>{item.label}</option>)}
              </select>
            </label>
            <label>Назва<input value={title} onChange={(event) => setTitle(event.target.value)} required maxLength={160} /></label>
            <label>Гіпотеза<textarea value={hypothesis} onChange={(event) => setHypothesis(event.target.value)} required minLength={10} maxLength={2000} rows={2} /></label>
            <label>Метод перевірки<textarea value={method} onChange={(event) => setMethod(event.target.value)} required minLength={10} maxLength={4000} rows={3} /></label>
            <label>Критерій успіху<textarea value={criteria} onChange={(event) => setCriteria(event.target.value)} required minLength={10} maxLength={2000} rows={2} /></label>
            <label>Тривалість, днів<input type="number" value={days} onChange={(event) => setDays(Number(event.target.value))} min={1} max={365} required /></label>
            <button type="submit" disabled={saving || !selectedId}>{saving ? 'Збереження…' : 'Створити чернетку'}</button>
          </form>
          <div className="experiment-list">
            {experiments.length === 0 ? <p className="empty-state">Для цієї можливості експериментів ще немає.</p> : experiments.map((item) => (
              <article className="experiment-card" key={item.id}>
                <div className="experiment-card-heading">
                  <div><strong>{item.title}</strong><p className="muted">{item.timebox_days} днів · {item.hypothesis}</p></div>
                  <span className={`experiment-status ${item.status}`}>{item.status}</span>
                </div>
                <p className="experiment-copy">{item.method}</p>
                <p className="experiment-criteria"><strong>Критерій:</strong> {item.success_criteria}</p>
                {item.status === 'draft' && <button type="button" onClick={() => void transition(item.id, 'approve')} disabled={saving || !operator.trim()}>Підтвердити як оператор</button>}
                {item.status === 'approved' && <button type="button" onClick={() => void transition(item.id, 'start')} disabled={saving}>Розпочати експеримент</button>}
                {item.status === 'in_progress' && (
                  <form className="result-form" onSubmit={(event) => void handleResult(event, item.id)}>
                    <label>Результат<select value={outcome} onChange={(event) => setOutcome(event.target.value as typeof outcome)}>
                      <option value="confirmed">Підтверджено</option>
                      <option value="not_confirmed">Не підтверджено</option>
                      <option value="inconclusive">Невизначено</option>
                    </select></label>
                    <label>Фактичні висновки<textarea value={findings} onChange={(event) => setFindings(event.target.value)} rows={3} maxLength={10000} placeholder="Що фактично відбулося? Які дані це підтверджують?" /></label>
                    <button type="submit" disabled={saving || !findings.trim()}>Зафіксувати результат</button>
                  </form>
                )}
                {item.status === 'completed' && (
                  <div className="result-summary">
                    <strong>Результат: {item.result_outcome ?? 'зафіксовано'}</strong>
                    {item.result_findings && <p>{item.result_findings}</p>}
                    <span>Пов’язаний Feedback додано до історії можливості.</span>
                  </div>
                )}
                {item.approved_by && <p className="muted operator-note">Підтвердив: {item.approved_by}</p>}
              </article>
            ))}
          </div>
        </>
      )}
    </section>
  );
}
