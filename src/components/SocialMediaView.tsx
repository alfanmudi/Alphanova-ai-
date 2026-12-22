import { useCallback, useEffect, useState } from 'react';
import {
  BarChart3,
  Check,
  CheckCircle2,
  Copy,
  ExternalLink,
  Info,
  Loader2,
  MessageCircle,
  Send,
  Share2,
  ShieldCheck,
  Sparkles,
  Trash2,
  Unplug,
} from 'lucide-react';
import type { AuthUser, Language } from '../types/chat';
import { LanguageSelector } from './LanguageSelector';
import { SocialCommentScanner } from './SocialCommentScanner';

type SocialPlatformId = 'facebook' | 'instagram' | 'tiktok' | 'youtube' | 'whatsapp';
type SocialTab = 'overview' | 'scanner' | 'posts' | 'whatsapp' | 'analytics' | 'replies';

interface PlatformStatus {
  platform: SocialPlatformId;
  apiConfigured: boolean;
  connected: boolean;
  mode: 'live' | 'demo_manual';
  accountLabel: string | null;
  missingEnvVars: string[];
  approvalNote: { en: string; sw: string };
  analytics: {
    isDemo: boolean;
    followers: number;
    views: number;
    likes: number;
    comments: number;
    engagementRate: number;
  };
}

interface SocialPost {
  id: string;
  platform: SocialPlatformId;
  title: string;
  caption: string;
  hashtags: string;
  scheduledFor: string | null;
  status: string;
  approved: boolean;
  publishNote: string | null;
  updatedAt: number;
}

interface WhatsAppInquiry {
  id: string;
  customerName: string;
  phoneNumber: string;
  message: string;
  category: string;
  status: string;
  draftReply: string | null;
  waLink: string | null;
  updatedAt: number;
}

interface SocialMediaViewProps {
  language: Language;
  authUser: AuthUser | null;
  authToken: string | null;
  onLanguageChange: (lang: Language) => void;
  onOpenAuth: () => void;
}

const PLATFORM_LABELS: Record<SocialPlatformId, string> = {
  facebook: 'Facebook',
  instagram: 'Instagram',
  tiktok: 'TikTok',
  youtube: 'YouTube',
  whatsapp: 'WhatsApp Business',
};

export function SocialMediaView({
  language,
  authUser,
  authToken,
  onLanguageChange,
  onOpenAuth,
}: SocialMediaViewProps) {
  const isSw = language === 'sw';
  const [tab, setTab] = useState<SocialTab>('overview');
  const [platforms, setPlatforms] = useState<PlatformStatus[]>([]);
  const [posts, setPosts] = useState<SocialPost[]>([]);
  const [inquiries, setInquiries] = useState<WhatsAppInquiry[]>([]);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);

  // Post creator state
  const [postPlatform, setPostPlatform] = useState<SocialPlatformId>('instagram');
  const [postTopic, setPostTopic] = useState('');
  const [postTitle, setPostTitle] = useState('');
  const [postCaption, setPostCaption] = useState('');
  const [postHashtags, setPostHashtags] = useState('');
  const [postSchedule, setPostSchedule] = useState('');
  const [generatingPost, setGeneratingPost] = useState(false);
  const [savingPost, setSavingPost] = useState(false);

  // WhatsApp Business state
  const [waMode, setWaMode] = useState<'reply' | 'promo'>('reply');
  const [waCustomer, setWaCustomer] = useState('');
  const [waPhone, setWaPhone] = useState('');
  const [waMessage, setWaMessage] = useState('');
  const [waDraft, setWaDraft] = useState('');
  const [waLink, setWaLink] = useState<string | null>(null);
  const [draftingWa, setDraftingWa] = useState(false);
  const [savingWa, setSavingWa] = useState(false);

  // Replies & Analytics report state
  const [replyPlatform, setReplyPlatform] = useState<SocialPlatformId>('instagram');
  const [customerComment, setCustomerComment] = useState('');
  const [replySuggestions, setReplySuggestions] = useState<string | null>(null);
  const [generatingReply, setGeneratingReply] = useState(false);
  const [reportText, setReportText] = useState<string | null>(null);
  const [generatingReport, setGeneratingReport] = useState(false);

  const loadStatus = useCallback(async () => {
    try {
      const headers: Record<string, string> = {};
      if (authToken) headers.Authorization = `Bearer ${authToken}`;
      const res = await fetch('/api/social/status', { headers });
      if (!res.ok) return;
      const data = (await res.json()) as { platforms?: PlatformStatus[] };
      if (Array.isArray(data.platforms)) setPlatforms(data.platforms);
    } catch {
      // Keep UI responsive offline
    }
  }, [authToken]);

  const loadPostsAndInquiries = useCallback(async () => {
    if (!authToken) {
      setPosts([]);
      setInquiries([]);
      return;
    }
    const headers = { Authorization: `Bearer ${authToken}` };
    try {
      const [pRes, wRes] = await Promise.all([
        fetch('/api/social/posts', { headers }),
        fetch('/api/whatsapp/inquiries', { headers }),
      ]);
      if (pRes.ok) {
        const pd = (await pRes.json()) as { posts?: SocialPost[] };
        if (Array.isArray(pd.posts)) setPosts(pd.posts);
      }
      if (wRes.ok) {
        const wd = (await wRes.json()) as { inquiries?: WhatsAppInquiry[] };
        if (Array.isArray(wd.inquiries)) setInquiries(wd.inquiries);
      }
    } catch {
      // Keep UI stable
    }
  }, [authToken]);

  useEffect(() => {
    void loadStatus();
    void loadPostsAndInquiries();
  }, [loadStatus, loadPostsAndInquiries]);

  const copyText = async (id: string, text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(id);
      window.setTimeout(() => setCopiedId(null), 1800);
    } catch {
      // Clipboard unavailable
    }
  };

  const handleDisconnect = async (platform: SocialPlatformId) => {
    if (!authToken) {
      onOpenAuth();
      return;
    }
    setError(null);
    const res = await fetch('/api/social/disconnect', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
      body: JSON.stringify({ platform }),
    });
    if (res.ok) {
      setStatusNotice(
        isSw
          ? `Akaunti ya ${PLATFORM_LABELS[platform]} imetenganishwa.`
          : `${PLATFORM_LABELS[platform]} account disconnected.`
      );
      void loadStatus();
    }
  };

  const handleGeneratePost = async () => {
    if (!postTopic.trim()) return;
    setGeneratingPost(true);
    setError(null);
    try {
      const res = await fetch('/api/social/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          platform: postPlatform,
          topic: postTopic.trim(),
          mode: 'post',
          language,
        }),
      });
      const data = (await res.json()) as {
        title?: string;
        caption?: string;
        hashtags?: string;
        error?: string;
      };
      if (!res.ok) {
        setError(data.error || (isSw ? 'Imeshindwa kutengeneza maudhui.' : 'Generation failed.'));
        return;
      }
      if (data.title) setPostTitle(data.title);
      if (data.caption) setPostCaption(data.caption);
      if (data.hashtags) setPostHashtags(data.hashtags);
    } finally {
      setGeneratingPost(false);
    }
  };

  const handleSavePost = async () => {
    if (!authToken) {
      onOpenAuth();
      return;
    }
    if (!postCaption.trim()) return;
    setSavingPost(true);
    setError(null);
    try {
      const res = await fetch('/api/social/posts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({
          platform: postPlatform,
          title: postTitle.trim() || postTopic.trim(),
          caption: postCaption.trim(),
          hashtags: postHashtags.trim(),
          scheduledFor: postSchedule || undefined,
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) {
        setError(data.error || 'Could not save post.');
        return;
      }
      setPostTitle('');
      setPostCaption('');
      setPostHashtags('');
      setPostSchedule('');
      setStatusNotice(
        isSw
          ? 'Rasimu imehifadhiwa. Haitachapishwa hadi utakapobonyeza Idhinisha.'
          : 'Draft saved. It will never publish until you explicitly approve it.'
      );
      void loadPostsAndInquiries();
    } finally {
      setSavingPost(false);
    }
  };

  const handleApprovePost = async (postId: string) => {
    if (!authToken) return;
    const res = await fetch(`/api/social/posts/${encodeURIComponent(postId)}/approve`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
      body: JSON.stringify({ approved: true, language }),
    });
    if (res.ok) {
      const data = (await res.json()) as { publishNote?: string };
      setStatusNotice(data.publishNote || null);
      void loadPostsAndInquiries();
    }
  };

  const handleDeletePost = async (postId: string) => {
    if (!authToken) return;
    await fetch(`/api/social/posts/${encodeURIComponent(postId)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    void loadPostsAndInquiries();
  };

  const handleDraftWhatsApp = async () => {
    if (!waMessage.trim()) return;
    setDraftingWa(true);
    setError(null);
    try {
      const res = await fetch('/api/whatsapp/draft', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          mode: waMode,
          customerName: waCustomer.trim(),
          phoneNumber: waPhone.trim(),
          message: waMessage.trim(),
          language,
        }),
      });
      const data = (await res.json()) as { draft?: string; waLink?: string | null; error?: string };
      if (!res.ok) {
        setError(data.error || 'Could not draft message.');
        return;
      }
      setWaDraft(data.draft || '');
      setWaLink(data.waLink || null);
    } finally {
      setDraftingWa(false);
    }
  };

  const handleSaveInquiry = async () => {
    if (!authToken) {
      onOpenAuth();
      return;
    }
    if (!waCustomer.trim() || !waMessage.trim()) {
      setError(
        isSw ? 'Weka jina la mteja na ujumbe wake.' : 'Enter customer name and message.'
      );
      return;
    }
    setSavingWa(true);
    setError(null);
    try {
      const res = await fetch('/api/whatsapp/inquiries', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${authToken}` },
        body: JSON.stringify({
          customerName: waCustomer.trim(),
          phoneNumber: waPhone.trim(),
          message: waMessage.trim(),
          category: waMode === 'promo' ? 'promo' : 'general',
          draftReply: waDraft.trim() || undefined,
        }),
      });
      if (res.ok) {
        setWaCustomer('');
        setWaPhone('');
        setWaMessage('');
        setWaDraft('');
        setWaLink(null);
        setStatusNotice(
          isSw ? 'Ombi la mteja limehifadhiwa.' : 'Customer inquiry saved.'
        );
        void loadPostsAndInquiries();
      }
    } finally {
      setSavingWa(false);
    }
  };

  const handleDeleteInquiry = async (id: string) => {
    if (!authToken) return;
    await fetch(`/api/whatsapp/inquiries/${encodeURIComponent(id)}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${authToken}` },
    });
    void loadPostsAndInquiries();
  };

  const handleGenerateReply = async () => {
    if (!customerComment.trim()) return;
    setGeneratingReply(true);
    setError(null);
    try {
      const res = await fetch('/api/social/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          platform: replyPlatform,
          topic: customerComment.trim(),
          mode: 'reply',
          language,
        }),
      });
      const data = (await res.json()) as { text?: string; error?: string };
      if (!res.ok) {
        setError(data.error || 'Could not generate replies.');
        return;
      }
      setReplySuggestions(data.text || null);
    } finally {
      setGeneratingReply(false);
    }
  };

  const handleGenerateReport = async (platform: SocialPlatformId) => {
    setGeneratingReport(true);
    setError(null);
    try {
      const res = await fetch('/api/social/generate', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ platform, mode: 'report', language }),
      });
      const data = (await res.json()) as { text?: string; error?: string };
      if (!res.ok) {
        setError(data.error || 'Could not generate report.');
        return;
      }
      setReportText(data.text || null);
    } finally {
      setGeneratingReport(false);
    }
  };

  const tabs: Array<{ id: SocialTab; label: string }> = [
    { id: 'overview', label: isSw ? 'Akaunti' : 'Accounts' },
    { id: 'scanner', label: isSw ? 'Scan Comments' : 'Comment Scanner' },
    { id: 'posts', label: isSw ? 'Posts & Ratiba' : 'Posts & Schedule' },
    { id: 'whatsapp', label: 'WhatsApp Business' },
    { id: 'analytics', label: isSw ? 'Takwimu (Demo)' : 'Analytics (Demo)' },
    { id: 'replies', label: isSw ? 'Majibu ya AI' : 'Reply Assistant' },
  ];

  return (
    <div className="flex-1 overflow-y-auto bg-[#071024] text-white">
      <div className="max-w-6xl mx-auto px-4 sm:px-6 py-5 sm:py-7 space-y-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-white/12 pb-4">
          <div className="space-y-1">
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight flex items-center gap-2.5">
              <Share2 className="w-6 h-6 text-sky-300 shrink-0" aria-hidden="true" />
              <span>{isSw ? 'Usimamizi wa Mitandao' : 'Social Media Manager'}</span>
            </h1>
            <p className="text-sm text-slate-300">
              {isSw
                ? 'Facebook, Instagram, TikTok, YouTube na WhatsApp Business — idhini rasmi pekee, bila kuomba nenosiri.'
                : 'Facebook, Instagram, TikTok, YouTube & WhatsApp Business — official OAuth only, never passwords.'}
            </p>
          </div>
          <LanguageSelector language={language} onChange={onLanguageChange} compact />
        </div>

        {/* Security & Honesty Notice */}
        <div className="rounded-xl bg-[#0D1A36] border border-amber-400/30 px-4 py-3 flex items-start gap-2.5 text-xs text-amber-100">
          <ShieldCheck className="w-4 h-4 text-amber-300 shrink-0 mt-0.5" aria-hidden="true" />
          <p className="leading-relaxed">
            {isSw
              ? 'ALPHANOVA AI haiombi wala kuhifadhi nenosiri la mitandao yako. Huduma ambazo hazijawekewa API keys rasmi zinaonyeshwa wazi kama "Manual / Demo Mode" na takwimu za mfano zimewekewa alama ya DEMO.'
              : 'ALPHANOVA AI never asks for or stores social media passwords. Platforms without official OAuth API keys run honestly in Manual / Demo Mode, with sample analytics clearly labeled DEMO.'}
          </p>
        </div>

        {/* Tabs */}
        <div className="flex flex-wrap gap-2">
          {tabs.map((item) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setTab(item.id)}
              className={`min-h-[40px] px-4 rounded-xl text-xs sm:text-sm font-semibold border transition-colors ${
                tab === item.id
                  ? 'bg-white text-[#071024] border-white'
                  : 'bg-[#0D1A36] text-slate-200 border-white/12 hover:bg-white/10'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>

        {statusNotice && (
          <div className="rounded-xl bg-emerald-950/60 border border-emerald-400/35 px-4 py-3 text-xs sm:text-sm text-emerald-100 flex items-center gap-2">
            <CheckCircle2 className="w-4 h-4 text-emerald-300 shrink-0" />
            <span>{statusNotice}</span>
          </div>
        )}
        {error && (
          <div className="rounded-xl bg-red-950/70 border border-red-400/40 px-4 py-3 text-xs sm:text-sm text-red-100">
            {error}
          </div>
        )}

        {/* OVERVIEW / ACCOUNTS */}
        {tab === 'overview' && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {platforms.map((p) => (
              <div
                key={p.platform}
                className="rounded-2xl border border-white/15 bg-[#0B1730] p-4 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <h2 className="font-display text-base font-bold text-white">
                      {PLATFORM_LABELS[p.platform]}
                    </h2>
                    <span
                      className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${
                        p.connected
                          ? 'bg-emerald-950/70 text-emerald-200 border-emerald-400/40'
                          : 'bg-slate-800/80 text-amber-200 border-amber-400/30'
                      }`}
                    >
                      {p.connected
                        ? isSw
                          ? 'IMEUNGANISHWA'
                          : 'CONNECTED'
                        : isSw
                        ? 'MANUAL / DEMO'
                        : 'MANUAL / DEMO'}
                    </span>
                  </div>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    {isSw ? p.approvalNote.sw : p.approvalNote.en}
                  </p>
                  {!p.apiConfigured && p.missingEnvVars.length > 0 && (
                    <p className="text-[11px] text-slate-400 font-mono">
                      {isSw ? 'Inahitaji env: ' : 'Needs env: '}
                      {p.missingEnvVars.join(', ')}
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-white/10">
                  <span className="text-xs text-slate-400">
                    {p.connected
                      ? p.accountLabel || 'OAuth Active'
                      : isSw
                      ? 'API haijaunganishwa'
                      : 'API not configured'}
                  </span>
                  <button
                    type="button"
                    onClick={() => void handleDisconnect(p.platform)}
                    className="min-h-[34px] px-3 rounded-lg border border-white/15 bg-[#071024] hover:bg-white/10 text-xs font-semibold inline-flex items-center gap-1.5 text-slate-200"
                  >
                    <Unplug className="w-3.5 h-3.5" />
                    <span>{isSw ? 'Tenganisha' : 'Disconnect'}</span>
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}

        {/* COMMENT SCANNER */}
        {tab === 'scanner' && <SocialCommentScanner language={language} />}

        {/* POSTS & SCHEDULE */}
        {tab === 'posts' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-5 rounded-2xl border border-white/15 bg-[#0B1730] p-4 sm:p-5 space-y-4 h-fit">
              <h2 className="font-display text-lg font-bold">
                {isSw ? 'Andaa Post Mpya' : 'Create & Schedule Post'}
              </h2>
              <div className="space-y-3">
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-300">
                    {isSw ? 'Jukwaa' : 'Platform'}
                  </span>
                  <select
                    value={postPlatform}
                    onChange={(e) => setPostPlatform(e.target.value as SocialPlatformId)}
                    className="w-full min-h-[40px] px-3 rounded-xl bg-[#071024] border border-white/15 text-sm text-white"
                  >
                    {(['facebook', 'instagram', 'tiktok', 'youtube', 'whatsapp'] as SocialPlatformId[]).map(
                      (pid) => (
                        <option key={pid} value={pid}>
                          {PLATFORM_LABELS[pid]}
                        </option>
                      )
                    )}
                  </select>
                </label>

                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-300">
                    {isSw ? 'Mada ya Post (AI iandike)' : 'Topic for AI Caption & Hashtags'}
                  </span>
                  <div className="flex gap-2">
                    <input
                      type="text"
                      value={postTopic}
                      onChange={(e) => setPostTopic(e.target.value)}
                      placeholder={
                        isSw
                          ? 'Mfano: Tangazo la punguzo la wikiendi'
                          : 'e.g., Weekend sale announcement'
                      }
                      className="flex-1 min-h-[40px] px-3 rounded-xl bg-[#071024] border border-white/15 text-sm text-white placeholder-slate-500"
                    />
                    <button
                      type="button"
                      disabled={generatingPost || !postTopic.trim()}
                      onClick={() => void handleGeneratePost()}
                      className="min-h-[40px] px-3 rounded-xl bg-white text-[#071024] hover:bg-slate-100 disabled:opacity-50 text-xs font-semibold inline-flex items-center gap-1.5 shrink-0"
                    >
                      {generatingPost ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                      <span>{isSw ? 'Andika' : 'Write'}</span>
                    </button>
                  </div>
                </label>

                <input
                  type="text"
                  value={postTitle}
                  onChange={(e) => setPostTitle(e.target.value)}
                  placeholder={isSw ? 'Kichwa kifupi' : 'Short title'}
                  className="w-full min-h-[40px] px-3 rounded-xl bg-[#071024] border border-white/15 text-sm text-white placeholder-slate-500"
                />
                <textarea
                  rows={4}
                  value={postCaption}
                  onChange={(e) => setPostCaption(e.target.value)}
                  placeholder={isSw ? 'Maelezo (Caption)...' : 'Caption...'}
                  className="w-full p-3 rounded-xl bg-[#071024] border border-white/15 text-sm text-white placeholder-slate-500 resize-none"
                />
                <input
                  type="text"
                  value={postHashtags}
                  onChange={(e) => setPostHashtags(e.target.value)}
                  placeholder="#ALPHANOVAAI #Business"
                  className="w-full min-h-[40px] px-3 rounded-xl bg-[#071024] border border-white/15 text-sm text-white placeholder-slate-500"
                />
                <label className="block space-y-1">
                  <span className="text-xs font-semibold text-slate-300">
                    {isSw ? 'Tarehe/Saa ya Ratiba (hiari)' : 'Schedule Date/Time (optional)'}
                  </span>
                  <input
                    type="datetime-local"
                    value={postSchedule}
                    onChange={(e) => setPostSchedule(e.target.value)}
                    className="w-full min-h-[40px] px-3 rounded-xl bg-[#071024] border border-white/15 text-sm text-white"
                  />
                </label>
                <button
                  type="button"
                  disabled={savingPost || !postCaption.trim()}
                  onClick={() => void handleSavePost()}
                  className="w-full min-h-[42px] rounded-xl bg-white text-[#071024] hover:bg-slate-100 disabled:opacity-50 text-sm font-semibold inline-flex items-center justify-center gap-2"
                >
                  {savingPost ? <Loader2 className="w-4 h-4 animate-spin" /> : <Send className="w-4 h-4" />}
                  <span>
                    {authUser
                      ? isSw
                        ? 'Hifadhi kama Rasimu'
                        : 'Save Draft (Approval Required)'
                      : isSw
                      ? 'Ingia Kuhifadhi Rasimu'
                      : 'Sign In to Save Draft'}
                  </span>
                </button>
              </div>
            </div>

            <div className="lg:col-span-7 space-y-3">
              <h2 className="font-display text-lg font-bold">
                {isSw ? 'Foleni ya Posts Zako' : 'Draft & Scheduled Queue'} ({posts.length})
              </h2>
              {!authUser ? (
                <div className="rounded-2xl border border-white/12 bg-[#0D1A36] p-6 text-center space-y-3">
                  <p className="text-sm text-slate-300">
                    {isSw
                      ? 'Ingia kwenye akaunti yako kuhifadhi na kuidhinisha posts.'
                      : 'Sign in to save, schedule, and approve posts.'}
                  </p>
                  <button
                    type="button"
                    onClick={onOpenAuth}
                    className="min-h-[40px] px-5 rounded-xl bg-white text-[#071024] text-sm font-semibold"
                  >
                    {isSw ? 'Ingia / Jisajili' : 'Sign In / Register'}
                  </button>
                </div>
              ) : posts.length === 0 ? (
                <p className="text-sm text-slate-400 rounded-2xl border border-white/10 bg-[#0B1730] p-6">
                  {isSw ? 'Hakuna posts bado. Andaa ya kwanza kushoto.' : 'No drafts yet. Create one on the left.'}
                </p>
              ) : (
                posts.map((post) => (
                  <div
                    key={post.id}
                    className="rounded-2xl border border-white/15 bg-[#0B1730] p-4 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-xs font-semibold text-sky-300">
                          {PLATFORM_LABELS[post.platform]}
                        </span>
                        <span className="text-sm font-bold text-white truncate">{post.title}</span>
                      </div>
                      <span
                        className={`text-[11px] font-semibold px-2 py-0.5 rounded border ${
                          post.approved
                            ? 'bg-emerald-950/70 text-emerald-200 border-emerald-400/35'
                            : 'bg-amber-950/70 text-amber-200 border-amber-400/35'
                        }`}
                      >
                        {post.approved
                          ? post.status === 'queued_manual'
                            ? isSw
                              ? 'IMEIDHINISHWA (MANUAL)'
                              : 'APPROVED (MANUAL)'
                            : isSw
                            ? 'IMEIDHINISHWA'
                            : 'APPROVED'
                          : isSw
                          ? 'RASIMU (INASUBIRI IDHINI)'
                          : 'DRAFT (NEEDS APPROVAL)'}
                      </span>
                    </div>
                    <p className="text-sm text-slate-200 whitespace-pre-wrap leading-relaxed">
                      {post.caption}
                    </p>
                    {post.hashtags && <p className="text-xs text-sky-300">{post.hashtags}</p>}
                    {post.publishNote && (
                      <p className="text-xs text-amber-200 bg-amber-950/40 border border-amber-400/20 rounded-lg px-3 py-2">
                        {post.publishNote}
                      </p>
                    )}
                    <div className="flex flex-wrap items-center gap-2 pt-2 border-t border-white/10">
                      {!post.approved && (
                        <button
                          type="button"
                          onClick={() => void handleApprovePost(post.id)}
                          className="min-h-[34px] px-3 rounded-lg bg-emerald-500 text-[#071024] hover:bg-emerald-400 text-xs font-semibold inline-flex items-center gap-1.5"
                        >
                          <CheckCircle2 className="w-3.5 h-3.5" />
                          <span>{isSw ? 'Idhinisha Post' : 'Approve Post'}</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          void copyText(post.id, `${post.caption}\n\n${post.hashtags}`.trim())
                        }
                        className="min-h-[34px] px-3 rounded-lg border border-white/15 bg-[#071024] hover:bg-white/10 text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        {copiedId === post.id ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
                        <span>{isSw ? 'Nakili (Manual)' : 'Copy to Post'}</span>
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeletePost(post.id)}
                        className="min-h-[34px] px-2.5 rounded-lg border border-red-400/25 text-red-300 hover:bg-red-950/60 text-xs inline-flex items-center gap-1 ml-auto"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* WHATSAPP BUSINESS */}
        {tab === 'whatsapp' && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-5 rounded-2xl border border-white/15 bg-[#0B1730] p-4 sm:p-5 space-y-4 h-fit">
              <div className="flex items-center gap-2">
                <MessageCircle className="w-5 h-5 text-emerald-300" />
                <h2 className="font-display text-lg font-bold">WhatsApp Business</h2>
              </div>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setWaMode('reply')}
                  className={`min-h-[36px] rounded-xl text-xs font-semibold border ${
                    waMode === 'reply'
                      ? 'bg-white text-[#071024] border-white'
                      : 'bg-[#071024] text-slate-300 border-white/15'
                  }`}
                >
                  {isSw ? 'Jibu Mteja' : 'Customer Reply'}
                </button>
                <button
                  type="button"
                  onClick={() => setWaMode('promo')}
                  className={`min-h-[36px] rounded-xl text-xs font-semibold border ${
                    waMode === 'promo'
                      ? 'bg-white text-[#071024] border-white'
                      : 'bg-[#071024] text-slate-300 border-white/15'
                  }`}
                >
                  {isSw ? 'Ujumbe wa Ofa' : 'Promo Message'}
                </button>
              </div>
              <input
                type="text"
                value={waCustomer}
                onChange={(e) => setWaCustomer(e.target.value)}
                placeholder={isSw ? 'Jina la mteja' : 'Customer name'}
                className="w-full min-h-[40px] px-3 rounded-xl bg-[#071024] border border-white/15 text-sm text-white placeholder-slate-500"
              />
              <input
                type="tel"
                value={waPhone}
                onChange={(e) => setWaPhone(e.target.value)}
                placeholder={isSw ? 'Namba (mf. 2557XXXXXXXX)' : 'Phone (e.g. 2557XXXXXXXX)'}
                className="w-full min-h-[40px] px-3 rounded-xl bg-[#071024] border border-white/15 text-sm text-white placeholder-slate-500"
              />
              <textarea
                rows={3}
                value={waMessage}
                onChange={(e) => setWaMessage(e.target.value)}
                placeholder={
                  waMode === 'promo'
                    ? isSw
                      ? 'Elezea ofa au bidhaa...'
                      : 'Describe offer or product...'
                    : isSw
                    ? 'Bandika ujumbe wa mteja...'
                    : 'Paste customer inquiry...'
                }
                className="w-full p-3 rounded-xl bg-[#071024] border border-white/15 text-sm text-white placeholder-slate-500 resize-none"
              />
              <button
                type="button"
                disabled={draftingWa || !waMessage.trim()}
                onClick={() => void handleDraftWhatsApp()}
                className="w-full min-h-[40px] rounded-xl bg-emerald-500 text-[#071024] hover:bg-emerald-400 disabled:opacity-50 text-sm font-semibold inline-flex items-center justify-center gap-2"
              >
                {draftingWa ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
                <span>{isSw ? 'Andaa Rasimu ya AI' : 'Draft Message with AI'}</span>
              </button>

              {waDraft && (
                <div className="space-y-2.5 pt-2 border-t border-white/10">
                  <textarea
                    rows={4}
                    value={waDraft}
                    onChange={(e) => setWaDraft(e.target.value)}
                    className="w-full p-3 rounded-xl bg-[#071024] border border-emerald-400/35 text-sm text-white resize-none"
                  />
                  <div className="flex flex-wrap gap-2">
                    <button
                      type="button"
                      onClick={() => void copyText('wa_draft', waDraft)}
                      className="min-h-[36px] px-3 rounded-lg border border-white/15 bg-[#071024] text-xs font-semibold inline-flex items-center gap-1.5"
                    >
                      {copiedId === 'wa_draft' ? <Check className="w-3.5 h-3.5 text-emerald-300" /> : <Copy className="w-3.5 h-3.5" />}
                      <span>{isSw ? 'Nakili' : 'Copy'}</span>
                    </button>
                    {waLink && (
                      <a
                        href={waLink}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="min-h-[36px] px-3 rounded-lg bg-emerald-500 text-[#071024] text-xs font-semibold inline-flex items-center gap-1.5"
                      >
                        <ExternalLink className="w-3.5 h-3.5" />
                        <span>{isSw ? 'Fungua WhatsApp' : 'Open WhatsApp'}</span>
                      </a>
                    )}
                    <button
                      type="button"
                      disabled={savingWa}
                      onClick={() => void handleSaveInquiry()}
                      className="min-h-[36px] px-3 rounded-lg bg-white text-[#071024] text-xs font-semibold"
                    >
                      {isSw ? 'Hifadhi' : 'Save Inquiry'}
                    </button>
                  </div>
                </div>
              )}
              <p className="text-[11px] text-slate-400 leading-relaxed">
                {isSw
                  ? 'Hatutumi ujumbe kiotomatiki bila ruhusa rasmi ya WhatsApp Cloud API.'
                  : 'Messages are never auto-sent without verified WhatsApp Cloud API credentials.'}
              </p>
            </div>

            <div className="lg:col-span-7 space-y-3">
              <h2 className="font-display text-lg font-bold">
                {isSw ? 'Maswali ya Wateja' : 'Customer Inquiries'} ({inquiries.length})
              </h2>
              {inquiries.length === 0 ? (
                <p className="text-sm text-slate-400 rounded-2xl border border-white/10 bg-[#0B1730] p-6">
                  {isSw
                    ? 'Hakuna maswali yaliyohifadhiwa bado.'
                    : 'No saved inquiries yet.'}
                </p>
              ) : (
                inquiries.map((inq) => (
                  <div
                    key={inq.id}
                    className="rounded-2xl border border-white/15 bg-[#0B1730] p-4 space-y-2.5"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-white">{inq.customerName}</p>
                        {inq.phoneNumber && (
                          <p className="text-xs text-slate-400 tabular-nums">{inq.phoneNumber}</p>
                        )}
                      </div>
                      <button
                        type="button"
                        onClick={() => void handleDeleteInquiry(inq.id)}
                        className="p-2 rounded-lg text-red-300 hover:bg-red-950/60"
                      >
                        <Trash2 className="w-4 h-4" />
                      </button>
                    </div>
                    <p className="text-xs text-slate-300">{inq.message}</p>
                    {inq.draftReply && (
                      <div className="rounded-lg bg-[#071024] border border-white/10 p-3 space-y-2">
                        <p className="text-xs text-emerald-100 whitespace-pre-wrap">{inq.draftReply}</p>
                        <div className="flex gap-2">
                          <button
                            type="button"
                            onClick={() => void copyText(inq.id, inq.draftReply!)}
                            className="text-xs text-sky-300 font-semibold inline-flex items-center gap-1"
                          >
                            <Copy className="w-3 h-3" />
                            <span>{copiedId === inq.id ? (isSw ? 'Imenakiliwa' : 'Copied') : isSw ? 'Nakili' : 'Copy'}</span>
                          </button>
                          {inq.waLink && (
                            <a
                              href={inq.waLink}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="text-xs text-emerald-300 font-semibold inline-flex items-center gap-1"
                            >
                              <ExternalLink className="w-3 h-3" />
                              <span>{isSw ? 'Tuma kwa WhatsApp' : 'Send via WhatsApp'}</span>
                            </a>
                          )}
                        </div>
                      </div>
                    )}
                  </div>
                ))
              )}
            </div>
          </div>
        )}

        {/* ANALYTICS (DEMO) */}
        {tab === 'analytics' && (
          <div className="space-y-4">
            <div className="rounded-xl bg-amber-950/50 border border-amber-400/35 px-4 py-2.5 flex items-center gap-2 text-xs text-amber-100">
              <Info className="w-4 h-4 text-amber-300 shrink-0" />
              <span>
                {isSw
                  ? 'DATA YA MFANO (DEMO): Takwimu hizi ni za majaribio pekee hadi API rasmi ziunganishwe.'
                  : 'DEMO / SAMPLE DATA: These figures are sample previews until official platform APIs are connected.'}
              </span>
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {platforms.map((p) => (
                <div
                  key={p.platform}
                  className="rounded-2xl border border-white/15 bg-[#0B1730] p-4 space-y-3"
                >
                  <div className="flex items-center justify-between">
                    <h3 className="font-display font-bold text-white">
                      {PLATFORM_LABELS[p.platform]}
                    </h3>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-amber-500/20 text-amber-200 border border-amber-400/30">
                      DEMO
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="rounded-lg bg-[#071024] p-2.5">
                      <p className="text-slate-400">{isSw ? 'Wafuasi' : 'Followers'}</p>
                      <p className="font-bold text-base tabular-nums text-white">
                        {p.analytics.followers.toLocaleString()}
                      </p>
                    </div>
                    <div className="rounded-lg bg-[#071024] p-2.5">
                      <p className="text-slate-400">Views</p>
                      <p className="font-bold text-base tabular-nums text-white">
                        {p.analytics.views.toLocaleString()}
                      </p>
                    </div>
                    <div className="rounded-lg bg-[#071024] p-2.5">
                      <p className="text-slate-400">Likes</p>
                      <p className="font-bold text-base tabular-nums text-white">
                        {p.analytics.likes.toLocaleString()}
                      </p>
                    </div>
                    <div className="rounded-lg bg-[#071024] p-2.5">
                      <p className="text-slate-400">Comments</p>
                      <p className="font-bold text-base tabular-nums text-white">
                        {p.analytics.comments.toLocaleString()}
                      </p>
                    </div>
                  </div>
                  <button
                    type="button"
                    disabled={generatingReport}
                    onClick={() => void handleGenerateReport(p.platform)}
                    className="w-full min-h-[36px] rounded-xl bg-white/10 hover:bg-white/20 text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                  >
                    <BarChart3 className="w-3.5 h-3.5 text-sky-300" />
                    <span>{isSw ? 'Tengeneza Ripoti ya AI' : 'Generate AI Report'}</span>
                  </button>
                </div>
              ))}
            </div>
            {reportText && (
              <div className="rounded-2xl border border-sky-400/25 bg-[#0D1A36] p-4 space-y-2">
                <p className="text-xs font-semibold text-sky-300">
                  {isSw ? 'Ripoti ya Utendaji (Data ya Mfano)' : 'Performance Report (Sample Data)'}
                </p>
                <p className="text-sm text-slate-200 whitespace-pre-wrap leading-relaxed">
                  {reportText}
                </p>
              </div>
            )}
          </div>
        )}

        {/* REPLY ASSISTANT */}
        {tab === 'replies' && (
          <div className="max-w-2xl rounded-2xl border border-white/15 bg-[#0B1730] p-5 space-y-4">
            <h2 className="font-display text-lg font-bold">
              {isSw ? 'Msaidizi wa Kujibu Comments' : 'Comment & Message Reply Assistant'}
            </h2>
            <select
              value={replyPlatform}
              onChange={(e) => setReplyPlatform(e.target.value as SocialPlatformId)}
              className="w-full min-h-[40px] px-3 rounded-xl bg-[#071024] border border-white/15 text-sm text-white"
            >
              {(['facebook', 'instagram', 'tiktok', 'youtube', 'whatsapp'] as SocialPlatformId[]).map(
                (pid) => (
                  <option key={pid} value={pid}>
                    {PLATFORM_LABELS[pid]}
                  </option>
                )
              )}
            </select>
            <textarea
              rows={3}
              value={customerComment}
              onChange={(e) => setCustomerComment(e.target.value)}
              placeholder={
                isSw
                  ? 'Bandika maoni au swali la mteja...'
                  : 'Paste customer comment or DM...'
              }
              className="w-full p-3 rounded-xl bg-[#071024] border border-white/15 text-sm text-white placeholder-slate-500 resize-none"
            />
            <button
              type="button"
              disabled={generatingReply || !customerComment.trim()}
              onClick={() => void handleGenerateReply()}
              className="min-h-[42px] px-5 rounded-xl bg-white text-[#071024] hover:bg-slate-100 disabled:opacity-50 text-sm font-semibold inline-flex items-center gap-2"
            >
              {generatingReply ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              <span>{isSw ? 'Andaa Majibu (2)' : 'Suggest 2 Replies'}</span>
            </button>
            {replySuggestions && (
              <div className="rounded-xl bg-[#071024] border border-white/12 p-4 space-y-2">
                <p className="text-sm text-slate-200 whitespace-pre-wrap leading-relaxed">
                  {replySuggestions}
                </p>
                <button
                  type="button"
                  onClick={() => void copyText('reply_sug', replySuggestions)}
                  className="text-xs text-sky-300 font-semibold inline-flex items-center gap-1"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>{copiedId === 'reply_sug' ? (isSw ? 'Imenakiliwa' : 'Copied') : isSw ? 'Nakili' : 'Copy'}</span>
                </button>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
