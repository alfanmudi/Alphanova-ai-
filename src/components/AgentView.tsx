import { useCallback, useEffect, useRef, useState } from 'react';
import {
  Bot,
  CheckCircle2,
  Loader2,
  Mic,
  Play,
  ShieldAlert,
  Sparkles,
  XCircle,
} from 'lucide-react';
import type { ActiveView, AuthUser, Language } from '../types/chat';
import { matchVoiceCommand, startVoiceDictation } from '../utils/voiceCommands';
import { LanguageSelector } from './LanguageSelector';

interface AgentStep {
  id: string;
  action: string;
  label: string;
  requiresConfirmation: boolean;
  params: Record<string, unknown>;
}

interface AgentPlan {
  goal: string;
  summary: string;
  steps: AgentStep[];
}

interface AgentStepResult {
  id: string;
  action: string;
  label: string;
  ok: boolean;
  detail: string;
  navigateTo?: 'social' | 'image-studio';
}

interface AgentRunSummary {
  id: string;
  goal: string;
  status: string;
  createdAt: number;
  results: AgentStepResult[];
}

interface AgentViewProps {
  language: Language;
  authUser: AuthUser | null;
  authToken: string | null;
  onLanguageChange: (lang: Language) => void;
  onNavigate: (view: ActiveView) => void;
  onOpenAuth: () => void;
}

export function AgentView({
  language,
  authUser,
  authToken,
  onLanguageChange,
  onNavigate,
  onOpenAuth,
}: AgentViewProps) {
  const isSw = language === 'sw';
  const [goal, setGoal] = useState('');
  const [planning, setPlanning] = useState(false);
  const [executing, setExecuting] = useState(false);
  const [plan, setPlan] = useState<AgentPlan | null>(null);
  const [results, setResults] = useState<AgentStepResult[] | null>(null);
  const [runs, setRuns] = useState<AgentRunSummary[]>([]);
  const [dictating, setDictating] = useState(false);
  const [voiceNote, setVoiceNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const stopRef = useRef<(() => void) | null>(null);

  const loadRuns = useCallback(async () => {
    if (!authToken) {
      setRuns([]);
      return;
    }
    try {
      const res = await fetch('/api/agent/runs', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (!res.ok) return;
      const data = (await res.json()) as { runs?: AgentRunSummary[] };
      if (Array.isArray(data.runs)) setRuns(data.runs);
    } catch {
      // Ignore offline error
    }
  }, [authToken]);

  useEffect(() => {
    void loadRuns();
  }, [loadRuns]);

  useEffect(() => {
    return () => stopRef.current?.();
  }, []);

  const handlePlan = async () => {
    const cleaned = goal.trim();
    if (!cleaned) return;
    setPlanning(true);
    setError(null);
    setResults(null);
    setPlan(null);
    try {
      const res = await fetch('/api/agent/plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ goal: cleaned, language }),
      });
      const data = (await res.json()) as { plan?: AgentPlan; error?: string };
      if (!res.ok || !data.plan) {
        setError(data.error || (isSw ? 'Imeshindwa kupanga kazi.' : 'Could not build plan.'));
        return;
      }
      setPlan(data.plan);
    } catch {
      setError(isSw ? 'Tatizo la mtandao.' : 'Network error.');
    } finally {
      setPlanning(false);
    }
  };

  const handleConfirmExecute = async () => {
    if (!plan) return;
    if (!authToken || !authUser) {
      onOpenAuth();
      return;
    }
    setExecuting(true);
    setError(null);
    try {
      const res = await fetch('/api/agent/execute', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${authToken}`,
        },
        body: JSON.stringify({
          confirmed: true,
          goal: plan.goal,
          language,
          steps: plan.steps,
        }),
      });
      const data = (await res.json()) as { results?: AgentStepResult[]; error?: string };
      if (!res.ok) {
        setError(data.error || (isSw ? 'Imeshindwa kutekeleza.' : 'Execution failed.'));
        return;
      }
      setResults(data.results || []);
      void loadRuns();
    } catch {
      setError(isSw ? 'Tatizo la mtandao.' : 'Network error.');
    } finally {
      setExecuting(false);
    }
  };

  const toggleDictation = () => {
    if (dictating) {
      stopRef.current?.();
      setDictating(false);
      return;
    }
    setVoiceNote(null);
    setDictating(true);
    const stop = startVoiceDictation({
      language,
      onResult: (text) => {
        const cmd = matchVoiceCommand(text, language);
        if (cmd?.type === 'navigate') {
          setVoiceNote(cmd.label);
          onNavigate(cmd.view);
          return;
        }
        setGoal((prev) => (prev ? `${prev} ${text}` : text));
      },
      onError: (msg) => setError(msg),
      onEnd: () => setDictating(false),
    });
    stopRef.current = stop;
    if (!stop) setDictating(false);
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[#071024] text-white">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 py-5 sm:py-7 space-y-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/12 pb-4">
          <div className="space-y-1">
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight flex items-center gap-2.5">
              <Bot className="w-6 h-6 text-sky-300 shrink-0" aria-hidden="true" />
              <span>{isSw ? 'Wakala wa AI (Agent)' : 'AI Agent Planner'}</span>
            </h1>
            <p className="text-sm text-slate-300">
              {isSw
                ? 'Huelewa maagizo, hupanga hatua, huomba idhini yako, na kutoa ripoti ya kweli.'
                : 'Understands goals, plans steps, asks confirmation before acting, and reports results honestly.'}
            </p>
          </div>
          <LanguageSelector language={language} onChange={onLanguageChange} compact />
        </div>

        {/* Input box */}
        <div className="rounded-2xl border border-white/15 bg-[#0B1730] p-4 sm:p-5 space-y-3">
          <textarea
            rows={3}
            value={goal}
            onChange={(e) => setGoal(e.target.value)}
            placeholder={
              isSw
                ? 'Mfano: "Niandalie post ya Instagram kuhusu huduma mpya na ujumbe wa ofa wa WhatsApp"'
                : 'e.g., "Prepare an Instagram post for our weekend offer and a WhatsApp promo draft"'
            }
            className="w-full p-3 rounded-xl bg-[#071024] border border-white/15 text-sm text-white placeholder-slate-400 resize-none focus:outline-none focus:border-sky-300"
          />
          <div className="flex flex-wrap items-center justify-between gap-2">
            <button
              type="button"
              onClick={toggleDictation}
              className={`min-h-[40px] px-3.5 rounded-xl border text-xs font-semibold inline-flex items-center gap-1.5 ${
                dictating
                  ? 'bg-red-600 border-red-400 text-white'
                  : 'bg-[#071024] border-white/15 text-slate-200 hover:bg-white/10'
              }`}
            >
              <Mic className="w-4 h-4" />
              <span>{dictating ? (isSw ? 'Inasikiliza...' : 'Listening...') : isSw ? 'Amri ya Sauti' : 'Voice Command'}</span>
            </button>
            <button
              type="button"
              disabled={planning || !goal.trim()}
              onClick={() => void handlePlan()}
              className="min-h-[42px] px-5 rounded-xl bg-white text-[#071024] hover:bg-slate-100 disabled:opacity-50 text-sm font-semibold inline-flex items-center gap-2"
            >
              {planning ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              <span>{isSw ? 'Panga Kazi' : 'Create Plan'}</span>
            </button>
          </div>
          {voiceNote && <p className="text-xs text-emerald-300">{voiceNote}</p>}
          {error && <p className="text-xs text-red-300">{error}</p>}
        </div>

        {/* Plan Review & Explicit Confirmation */}
        {plan && (
          <div className="rounded-2xl border border-sky-400/30 bg-[#0D1A36] p-4 sm:p-5 space-y-4">
            <div className="space-y-1">
              <div className="flex items-center gap-2 text-xs font-semibold text-amber-200">
                <ShieldAlert className="w-4 h-4 text-amber-300" />
                <span>
                  {isSw ? 'Inasubiri Uthibitisho Wako' : 'Waiting for Your Confirmation'}
                </span>
              </div>
              <p className="text-sm text-white font-medium">{plan.summary}</p>
            </div>
            <div className="space-y-2">
              {plan.steps.map((step, i) => (
                <div
                  key={step.id}
                  className="rounded-xl bg-[#071024] border border-white/10 px-3.5 py-2.5 flex items-center gap-3 text-sm"
                >
                  <span className="w-6 h-6 rounded-full bg-white/10 text-sky-300 text-xs font-bold flex items-center justify-center shrink-0">
                    {i + 1}
                  </span>
                  <span className="text-slate-200">{step.label}</span>
                </div>
              ))}
            </div>
            <div className="flex flex-wrap items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setPlan(null)}
                className="min-h-[40px] px-4 rounded-xl border border-white/15 bg-[#071024] text-xs font-semibold text-slate-300"
              >
                {isSw ? 'Ghairi' : 'Cancel'}
              </button>
              <button
                type="button"
                disabled={executing}
                onClick={() => void handleConfirmExecute()}
                className="min-h-[40px] px-5 rounded-xl bg-emerald-500 text-[#071024] hover:bg-emerald-400 disabled:opacity-50 text-xs sm:text-sm font-semibold inline-flex items-center gap-2"
              >
                {executing ? <Loader2 className="w-4 h-4 animate-spin" /> : <Play className="w-4 h-4" />}
                <span>
                  {authUser
                    ? isSw
                      ? 'Thibitisha & Tekeleza'
                      : 'Approve & Execute'
                    : isSw
                    ? 'Ingia Kutekeleza'
                    : 'Sign In to Execute'}
                </span>
              </button>
            </div>
          </div>
        )}

        {/* Results */}
        {results && (
          <div className="rounded-2xl border border-white/15 bg-[#0B1730] p-4 sm:p-5 space-y-3">
            <h2 className="font-display text-base font-bold">
              {isSw ? 'Matokeo ya Utekelezaji' : 'Execution Report'}
            </h2>
            {results.map((r) => (
              <div
                key={r.id}
                className={`rounded-xl border px-3.5 py-3 flex items-start justify-between gap-3 ${
                  r.ok
                    ? 'bg-emerald-950/40 border-emerald-400/30'
                    : 'bg-red-950/40 border-red-400/30'
                }`}
              >
                <div className="flex items-start gap-2.5">
                  {r.ok ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
                  ) : (
                    <XCircle className="w-4 h-4 text-red-300 shrink-0 mt-0.5" />
                  )}
                  <div className="space-y-0.5">
                    <p className="text-sm font-semibold text-white">{r.label}</p>
                    <p className="text-xs text-slate-200">{r.detail}</p>
                  </div>
                </div>
                {r.navigateTo && (
                  <button
                    type="button"
                    onClick={() => onNavigate(r.navigateTo!)}
                    className="shrink-0 min-h-[32px] px-3 rounded-lg bg-white text-[#071024] text-xs font-semibold"
                  >
                    {isSw ? 'Fungua' : 'Open'}
                  </button>
                )}
              </div>
            ))}
          </div>
        )}

        {/* Recent runs */}
        {runs.length > 0 && (
          <div className="space-y-2.5">
            <h2 className="font-display text-base font-bold text-slate-200">
              {isSw ? 'Kazi za Hivi Karibuni' : 'Recent Agent Runs'}
            </h2>
            {runs.slice(0, 5).map((run) => (
              <div
                key={run.id}
                className="rounded-xl border border-white/10 bg-[#0B1730] px-4 py-3 flex items-center justify-between gap-3 text-xs"
              >
                <span className="text-slate-200 truncate">{run.goal}</span>
                <span className="uppercase font-semibold text-sky-300 shrink-0">{run.status}</span>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}
