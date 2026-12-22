import { useCallback, useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Bug,
  CheckCircle2,
  ChevronDown,
  HelpCircle,
  LifeBuoy,
  Loader2,
  MessageSquare,
  Search,
  Send,
} from 'lucide-react';
import type { AuthUser, Language, SupportCategory, SupportTicketRecord } from '../types/chat';

interface SupportViewProps {
  language: Language;
  authUser: AuthUser | null;
  authToken: string | null;
}

interface FaqItem {
  id: string;
  q: { en: string; sw: string };
  a: { en: string; sw: string };
}

const FAQS: FaqItem[] = [
  {
    id: 'plans',
    q: {
      en: 'What is the difference between Free and Premium?',
      sw: 'Kuna tofauti gani kati ya Free na Premium?',
    },
    a: {
      en: 'Free accounts receive 25 AI messages and 3 AI image generations per day. Premium (TZS 5,000/month) unlocks 250 AI messages/day, 30 AI image generations/day, image editing features, and a Premium badge.',
      sw: 'Akaunti ya Bure (Free) inapata ujumbe 25 wa AI na picha 3 kwa siku. Premium (TZS 5,000/mwezi) inafungua ujumbe 250/siku, picha 30/siku, uhariri wa picha, na beji ya Premium.',
    },
  },
  {
    id: 'halopesa',
    q: {
      en: 'How does HaloPesa payment work?',
      sw: 'Malipo ya HaloPesa yanafanyaje kazi?',
    },
    a: {
      en: 'Payments use the platform owner’s ordinary HaloPesa account (no Lipa Namba is used). After submitting your phone number and transaction reference ID, Premium is activated for 30 days only after payment verification — never automatically or faked.',
      sw: 'Malipo hutumia akaunti ya kawaida ya HaloPesa ya mmiliki (hakuna Lipa Namba). Baada ya kutuma namba yako na kumbukumbu ya muamala, Premium inawashwa kwa siku 30 baada ya uthibitisho halisi tu.',
    },
  },
  {
    id: 'images',
    q: {
      en: 'Why do photorealistic DSLR images and AI video show a paid key notice?',
      sw: 'Kwa nini picha halisi (DSLR) na video ya AI zinaonyesha taarifa ya paid key?',
    },
    a: {
      en: 'Photorealistic image generation and generative AI video require a paid cloud AI service key, which is currently disabled. Free text-free illustration styles, photo editing tools, and silent WebM motion clips work without a paid key.',
      sw: 'Picha halisi za DSLR na video ya AI zinahitaji huduma ya AI ya kulipia ambayo imezimwa kwa sasa. Mitindo ya bure ya michoro bila maandishi, uhariri wa picha, na Motion Clip za WebM vinafanya kazi bure.',
    },
  },
  {
    id: 'referrals',
    q: {
      en: 'How do referral rewards work?',
      sw: 'Zawadi za mialiko (Referrals) zinafanyaje kazi?',
    },
    a: {
      en: 'Share your unique ALPHA-XXXXXX code from the Referrals page. When a friend applies it, the request enters admin review. Once approved to prevent abuse, +2 image credits are added to your account.',
      sw: 'Shiriki msimbo wako wa kipekee (ALPHA-XXXXXX) kwenye ukurasa wa Mialiko. Rafiki akiutumia, ombi linakaguliwa ili kuzuia udanganyifu kisha +2 credits zinaongezwa.',
    },
  },
  {
    id: 'avatar',
    q: {
      en: 'How do I use Voice Mode and the full-screen AI Avatar?',
      sw: 'Ninatumiaje Hali ya Sauti na AI Avatar ya skrini kamili?',
    },
    a: {
      en: 'Open the side menu and choose Voice Mode or AI Avatar. You can speak in Swahili or English, switch male/female appearance, and trigger expressions such as smile, laugh, or surprise with natural commands.',
      sw: 'Fungua menyu ya pembeni chagua Hali ya Sauti au AI Avatar. Unaweza kuzungumza Kiswahili au Kiingereza, kubadili muonekano, na kutoa maelekezo ya tabasamu, kicheko au mshangao.',
    },
  },
  {
    id: 'security',
    q: {
      en: 'How is my account and API data protected?',
      sw: 'Taarifa zangu na API keys vinalindwaje?',
    },
    a: {
      en: 'All AI keys stay strictly on the backend server via environment variables. Database queries are parameterized, backups exclude password hashes and server secrets, and sensitive endpoints enforce authentication and rate limits.',
      sw: 'Funguo zote za API zinahifadhiwa kwenye seva pekee. Hifadhidata inalindwa, nakala rudufu (backups) hazijumuishi nywila wala siri za seva, na kurasa muhimu zina uthibitisho na ukomo wa maombi.',
    },
  },
];

function formatDateTime(ts: number, isSw: boolean): string {
  try {
    return new Date(ts).toLocaleString(isSw ? 'sw-TZ' : 'en-GB', {
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return new Date(ts).toISOString().slice(0, 16).replace('T', ' ');
  }
}

export function SupportView({ language, authUser, authToken }: SupportViewProps) {
  const isSw = language === 'sw';
  const [faqSearch, setFaqSearch] = useState('');
  const [openFaqId, setOpenFaqId] = useState<string | null>('plans');

  const [category, setCategory] = useState<SupportCategory>('support');
  const [email, setEmail] = useState(authUser?.email ?? '');
  const [name, setName] = useState(authUser?.fullName ?? '');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submitSuccess, setSubmitSuccess] = useState<string | null>(null);

  const [tickets, setTickets] = useState<SupportTicketRecord[]>([]);
  const [loadingTickets, setLoadingTickets] = useState(false);

  useEffect(() => {
    if (authUser?.email) setEmail(authUser.email);
    if (authUser?.fullName) setName(authUser.fullName);
  }, [authUser]);

  const loadMyTickets = useCallback(async () => {
    if (!authToken) {
      setTickets([]);
      return;
    }
    setLoadingTickets(true);
    try {
      const res = await fetch('/api/support/my-tickets', {
        headers: { Authorization: `Bearer ${authToken}` },
      });
      if (!res.ok) return;
      const json = (await res.json()) as { tickets?: SupportTicketRecord[] };
      setTickets(json.tickets ?? []);
    } finally {
      setLoadingTickets(false);
    }
  }, [authToken]);

  useEffect(() => {
    void loadMyTickets();
  }, [loadMyTickets]);

  const filteredFaqs = useMemo(() => {
    const q = faqSearch.trim().toLowerCase();
    if (!q) return FAQS;
    return FAQS.filter(
      (f) =>
        f.q.en.toLowerCase().includes(q) ||
        f.q.sw.toLowerCase().includes(q) ||
        f.a.en.toLowerCase().includes(q) ||
        f.a.sw.toLowerCase().includes(q)
    );
  }, [faqSearch]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setSubmitError(null);
    setSubmitSuccess(null);
    setSubmitting(true);

    try {
      const headers: Record<string, string> = { 'Content-Type': 'application/json' };
      if (authToken) headers.Authorization = `Bearer ${authToken}`;

      const res = await fetch('/api/support/tickets', {
        method: 'POST',
        headers,
        body: JSON.stringify({
          email: email.trim(),
          name: name.trim(),
          category,
          subject: subject.trim(),
          message: message.trim(),
        }),
      });
      const json = (await res.json()) as {
        ok?: boolean;
        ticket?: SupportTicketRecord;
        error?: string;
      };
      if (!res.ok) {
        throw new Error(json.error || (isSw ? 'Imeshindwa kutuma ujumbe.' : 'Could not submit ticket.'));
      }
      setSubject('');
      setMessage('');
      setSubmitSuccess(
        isSw
          ? `Ombi lako (${json.ticket?.id ?? ''}) limepokelewa. Timu ya msaada itakujibu kupitia akaunti/barua pepe yako.`
          : `Ticket ${json.ticket?.id ?? ''} submitted. Our support team will reply shortly.`
      );
      if (authToken) {
        await loadMyTickets();
      }
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : isSw ? 'Hitilafu imetokea.' : 'An error occurred.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto bg-[#071024] text-white">
      <div className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-10 space-y-6">
        {/* Header */}
        <div className="space-y-2 border-b border-white/12 pb-6">
          <div className="inline-flex items-center gap-2 text-xs font-semibold text-[#19BFA5]">
            <LifeBuoy className="w-4 h-4" aria-hidden="true" />
            <span>{isSw ? 'Kituo cha Msaada' : 'Help Center & Support'}</span>
          </div>
          <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
            {isSw ? 'Tunawezaje kukusaidia leo?' : 'How can we help you today?'}
          </h1>
          <p className="text-sm text-slate-300 max-w-2xl leading-relaxed">
            {isSw
              ? 'Soma maswali yanayoulizwa mara kwa mara, wasiliana na timu ya msaada, au ripoti tatizo la kiufundi.'
              : 'Browse frequently asked questions, contact support, or report a technical problem directly.'}
          </p>
        </div>

        {/* FAQ Section */}
        <section className="rounded-2xl bg-[#0B1730] border border-white/12 p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <h2 className="font-display text-base font-bold text-white flex items-center gap-2">
              <HelpCircle className="w-4 h-4 text-[#3978F6]" aria-hidden="true" />
              <span>{isSw ? 'Maswali Yanayoulizwa Mara kwa Mara (FAQ)' : 'Frequently Asked Questions'}</span>
            </h2>
            <div className="relative sm:w-64">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="search"
                value={faqSearch}
                onChange={(e) => setFaqSearch(e.target.value)}
                placeholder={isSw ? 'Tafuta mada...' : 'Search FAQ...'}
                aria-label={isSw ? 'Tafuta FAQ' : 'Search FAQ'}
                className="w-full min-h-[36px] pl-8 pr-3 rounded-lg bg-[#071024] border border-white/15 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-[#3978F6]"
              />
            </div>
          </div>

          <div className="divide-y divide-white/10">
            {filteredFaqs.map((faq) => {
              const expanded = openFaqId === faq.id;
              return (
                <div key={faq.id} className="py-2.5">
                  <button
                    type="button"
                    aria-expanded={expanded}
                    onClick={() => setOpenFaqId(expanded ? null : faq.id)}
                    className="w-full text-left py-1.5 flex items-center justify-between gap-3 text-sm font-semibold text-white hover:text-sky-200 transition-colors"
                  >
                    <span>{isSw ? faq.q.sw : faq.q.en}</span>
                    <ChevronDown
                      className={`w-4 h-4 text-slate-400 shrink-0 transition-transform ${
                        expanded ? 'rotate-180' : ''
                      }`}
                    />
                  </button>
                  {expanded && (
                    <p className="pt-1.5 pb-1 text-xs sm:text-sm text-slate-300 leading-relaxed">
                      {isSw ? faq.a.sw : faq.a.en}
                    </p>
                  )}
                </div>
              );
            })}
            {filteredFaqs.length === 0 && (
              <p className="py-4 text-xs text-slate-400 text-center">
                {isSw ? 'Hakuna swali lililolingana na utafutaji wako.' : 'No FAQ items matched your search.'}
              </p>
            )}
          </div>
        </section>

        {/* Contact Support / Report Bug Form */}
        <section className="rounded-2xl bg-[#0B1730] border border-white/12 p-5 sm:p-6 space-y-4">
          <div className="flex items-center gap-2">
            <Bug className="w-4 h-4 text-amber-300" aria-hidden="true" />
            <h2 className="font-display text-base font-bold text-white">
              {isSw ? 'Wasiliana Nasi / Ripoti Tatizo' : 'Contact Support / Report a Problem'}
            </h2>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1">
                <label htmlFor="sup-name" className="block text-xs font-medium text-slate-300">
                  {isSw ? 'Jina lako' : 'Your name'}
                </label>
                <input
                  id="sup-name"
                  type="text"
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder={isSw ? 'Jina kamili' : 'Full name'}
                  className="w-full min-h-[40px] px-3 rounded-xl bg-[#071024] border border-white/15 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-[#3978F6]"
                />
              </div>
              <div className="space-y-1">
                <label htmlFor="sup-email" className="block text-xs font-medium text-slate-300">
                  {isSw ? 'Barua pepe *' : 'Email address *'}
                </label>
                <input
                  id="sup-email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full min-h-[40px] px-3 rounded-xl bg-[#071024] border border-white/15 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-[#3978F6]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div className="space-y-1">
                <label htmlFor="sup-cat" className="block text-xs font-medium text-slate-300">
                  {isSw ? 'Aina ya ombi' : 'Category'}
                </label>
                <select
                  id="sup-cat"
                  value={category}
                  onChange={(e) => setCategory(e.target.value as SupportCategory)}
                  className="w-full min-h-[40px] px-3 rounded-xl bg-[#071024] border border-white/15 text-xs text-white focus:outline-none focus:border-[#3978F6]"
                >
                  <option value="support">{isSw ? 'Msaada wa Jumla' : 'General Support'}</option>
                  <option value="bug">{isSw ? 'Ripoti Tatizo la Kiufundi' : 'Report Technical Bug'}</option>
                  <option value="billing">{isSw ? 'Malipo / HaloPesa / Premium' : 'Billing / HaloPesa / Premium'}</option>
                  <option value="feature">{isSw ? 'Pendekezo la Kipengele' : 'Feature Request'}</option>
                </select>
              </div>
              <div className="space-y-1">
                <label htmlFor="sup-subject" className="block text-xs font-medium text-slate-300">
                  {isSw ? 'Kichwa cha ujumbe *' : 'Subject *'}
                </label>
                <input
                  id="sup-subject"
                  type="text"
                  required
                  minLength={3}
                  value={subject}
                  onChange={(e) => setSubject(e.target.value)}
                  placeholder={isSw ? 'Muhtasari mfupi wa tatizo' : 'Brief summary of your issue'}
                  className="w-full min-h-[40px] px-3 rounded-xl bg-[#071024] border border-white/15 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-[#3978F6]"
                />
              </div>
            </div>

            <div className="space-y-1">
              <label htmlFor="sup-message" className="block text-xs font-medium text-slate-300">
                {isSw ? 'Maelezo kamili *' : 'Details *'}
              </label>
              <textarea
                id="sup-message"
                required
                minLength={10}
                rows={4}
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                placeholder={
                  isSw
                    ? 'Eleza tatizo au swali lako kwa undani...'
                    : 'Describe your question or the exact issue you experienced...'
                }
                className="w-full p-3 rounded-xl bg-[#071024] border border-white/15 text-xs text-white placeholder-slate-500 focus:outline-none focus:border-[#3978F6]"
              />
            </div>

            {submitError && (
              <div
                role="alert"
                className="rounded-xl bg-red-950/70 border border-red-400/40 px-3.5 py-2.5 text-xs text-red-100 flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 text-red-300 shrink-0 mt-0.5" />
                <span>{submitError}</span>
              </div>
            )}

            {submitSuccess && (
              <div
                role="status"
                className="rounded-xl bg-emerald-950/70 border border-emerald-400/40 px-3.5 py-2.5 text-xs text-emerald-100 flex items-start gap-2"
              >
                <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0 mt-0.5" />
                <span>{submitSuccess}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={submitting}
              className="min-h-[44px] px-5 rounded-xl alphanova-gradient hover:opacity-95 disabled:opacity-60 text-white text-xs font-bold inline-flex items-center gap-2"
            >
              {submitting ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
              <span>{isSw ? 'Tuma Ombi la Msaada' : 'Submit Support Request'}</span>
            </button>
          </form>
        </section>

        {/* Signed-in User Ticket History */}
        {authToken && (
          <section className="rounded-2xl bg-[#0B1730] border border-white/12 p-5 sm:p-6 space-y-4">
            <h2 className="font-display text-base font-bold text-white flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-[#8B5CF6]" aria-hidden="true" />
              <span>{isSw ? 'Maombi Yangu ya Msaada' : 'My Support Tickets'}</span>
            </h2>

            {loadingTickets && tickets.length === 0 ? (
              <p className="text-xs text-slate-400">{isSw ? 'Inapakia...' : 'Loading...'}</p>
            ) : tickets.length === 0 ? (
              <p className="text-xs text-slate-400">
                {isSw ? 'Bado hujatuma maombi yoyote.' : 'You have not submitted any tickets yet.'}
              </p>
            ) : (
              <div className="space-y-3">
                {tickets.map((t) => {
                  const statusClass =
                    t.status === 'resolved'
                      ? 'bg-emerald-500/20 border-emerald-400/40 text-emerald-300'
                      : t.status === 'in_progress'
                      ? 'bg-sky-500/20 border-sky-400/40 text-sky-200'
                      : 'bg-amber-500/20 border-amber-400/40 text-amber-200';
                  return (
                    <div
                      key={t.id}
                      className="p-4 rounded-xl bg-[#071024] border border-white/12 space-y-2 text-xs"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="min-w-0">
                          <span className="font-mono text-[10px] text-slate-400 mr-2">{t.id}</span>
                          <span className="font-semibold text-white">{t.subject}</span>
                        </div>
                        <span className={`px-2 py-0.5 rounded-full border text-[10px] font-semibold uppercase ${statusClass}`}>
                          {t.status.replace('_', ' ')}
                        </span>
                      </div>
                      <p className="text-slate-300 whitespace-pre-wrap leading-relaxed">{t.message}</p>
                      <p className="text-[10px] text-slate-500 font-mono">
                        {t.category.toUpperCase()} · {formatDateTime(t.createdAt, isSw)}
                      </p>
                      {t.adminReply && (
                        <div className="mt-2 pt-2.5 border-t border-white/10 rounded-lg bg-[#0E1E40] p-3 space-y-1">
                          <p className="text-[10px] font-bold uppercase tracking-wider text-emerald-300">
                            {isSw ? 'Jibu la Timu ya Msaada' : 'Support Team Reply'}
                          </p>
                          <p className="text-slate-100 whitespace-pre-wrap leading-relaxed">{t.adminReply}</p>
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </section>
        )}
      </div>
    </div>
  );
}
