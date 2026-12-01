'use client';

import React, { useState, useEffect } from 'react';
import { X, Mail, Plus, Trash2, Key, Check, AlertCircle, Info, ExternalLink, ShieldCheck, Sparkles } from 'lucide-react';
import { InboxSource } from '@/types';
import { ChineseCloudIcon } from './ChineseCloudIcon';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
  onRefreshInbox: () => void;
}

export const SettingsModal: React.FC<SettingsModalProps> = ({
  isOpen,
  onClose,
  onRefreshInbox
}) => {
  const [sources, setSources] = useState<InboxSource[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [feedbackMsg, setFeedbackMsg] = useState<{ text: string; isError?: boolean } | null>(null);

  // Active Tab: 'oauth' | 'imap' | 'keys'
  const [activeTab, setActiveTab] = useState<'oauth' | 'imap' | 'keys'>('oauth');

  // OAuth Provider Status
  const [oauthProviders, setOauthProviders] = useState<{
    gmail: { name: string; isConfigured: boolean; clientIdMasked: string };
    outlook: { name: string; isConfigured: boolean; clientIdMasked: string };
  }>({
    gmail: { name: 'Google (Gmail)', isConfigured: false, clientIdMasked: '' },
    outlook: { name: 'Microsoft (Outlook)', isConfigured: false, clientIdMasked: '' }
  });

  // Client ID / Secret Config Form
  const [googleClientId, setGoogleClientId] = useState('');
  const [googleClientSecret, setGoogleClientSecret] = useState('');
  const [msClientId, setMsClientId] = useState('');
  const [msClientSecret, setMsClientSecret] = useState('');
  const [isSavingConfig, setIsSavingConfig] = useState(false);

  // IMAP Form State
  const [imapName, setImapName] = useState('');
  const [imapHost, setImapHost] = useState('');
  const [imapPort, setImapPort] = useState('993');
  const [imapSecure, setImapSecure] = useState(true);
  const [imapUsername, setImapUsername] = useState('');
  const [imapPassword, setImapPassword] = useState('');
  const [isSavingImap, setIsSavingImap] = useState(false);

  const fetchSourcesAndProviders = async () => {
    setIsLoading(true);
    try {
      const [sourcesRes, providersRes] = await Promise.all([
        fetch('/api/inboxes'),
        fetch('/api/auth/providers')
      ]);

      const sourcesData = await sourcesRes.json();
      const providersData = await providersRes.json();

      if (sourcesData.success) setSources(sourcesData.sources);
      if (providersData.success) setOauthProviders(providersData.providers);
    } catch (err) {
      console.error('Error fetching settings:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    if (isOpen) {
      fetchSourcesAndProviders();
    }
  }, [isOpen]);

  // Handle OAuth Login
  const handleOAuthLogin = (provider: 'gmail' | 'outlook') => {
    const isConfigured = oauthProviders[provider]?.isConfigured;
    if (!isConfigured) {
      setActiveTab('keys');
      setFeedbackMsg({
        text: `Please enter your ${provider === 'gmail' ? 'Google' : 'Microsoft'} OAuth Client ID & Secret below first.`,
        isError: false
      });
      return;
    }
    // Redirect to login endpoint
    window.location.href = `/api/auth/login/${provider}`;
  };

  // Connect Demo OAuth account for instant testing
  const handleConnectDemoOAuth = async (provider: 'gmail' | 'outlook') => {
    setIsLoading(true);
    try {
      const res = await fetch('/api/auth/demo-connect', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider })
      });
      const data = await res.json();
      if (data.success) {
        setFeedbackMsg({ text: data.message });
        await fetchSourcesAndProviders();
        onRefreshInbox();
      } else {
        setFeedbackMsg({ text: data.error, isError: true });
      }
    } catch {
      setFeedbackMsg({ text: 'Error connecting demo account', isError: true });
    } finally {
      setIsLoading(false);
    }
  };

  // Save OAuth credentials
  const handleSaveOAuthConfig = async (provider: 'gmail' | 'outlook', clientId: string, clientSecret: string) => {
    setIsSavingConfig(true);
    setFeedbackMsg(null);
    try {
      const res = await fetch('/api/auth/config', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ provider, clientId, clientSecret })
      });
      const data = await res.json();
      if (data.success) {
        setFeedbackMsg({ text: `${provider.toUpperCase()} credentials saved successfully!` });
        await fetchSourcesAndProviders();
      } else {
        setFeedbackMsg({ text: data.error, isError: true });
      }
    } catch {
      setFeedbackMsg({ text: 'Failed to save configuration', isError: true });
    } finally {
      setIsSavingConfig(false);
    }
  };

  // Save IMAP source
  const handleSaveImap = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSavingImap(true);
    setFeedbackMsg(null);
    try {
      const res = await fetch('/api/inboxes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name: imapName,
          provider: 'imap',
          host: imapHost,
          port: parseInt(imapPort, 10),
          secure: imapSecure,
          username: imapUsername,
          password: imapPassword
        })
      });
      const data = await res.json();
      if (data.success) {
        setFeedbackMsg({ text: 'IMAP account attached!' });
        setImapName('');
        setImapUsername('');
        setImapPassword('');
        await fetchSourcesAndProviders();
        onRefreshInbox();
      } else {
        setFeedbackMsg({ text: data.error, isError: true });
      }
    } catch {
      setFeedbackMsg({ text: 'Error saving IMAP account', isError: true });
    } finally {
      setIsSavingImap(false);
    }
  };

  const handleDeleteSource = async (id: string) => {
    if (!confirm('Remove this inbox source?')) return;
    try {
      const res = await fetch(`/api/inboxes?id=${id}`, { method: 'DELETE' });
      const data = await res.json();
      if (data.success) {
        setSources(sources.filter(s => s.id !== id));
      }
    } catch (err) {
      console.error('Failed to delete source:', err);
    }
  };

  if (!isOpen) return null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-stone-900/50 backdrop-blur-xs animate-in fade-in duration-200">
      <div className="bg-white dark:bg-stone-900 border border-stone-200 dark:border-stone-800 rounded-2xl max-w-xl w-full max-h-[90vh] overflow-y-auto p-6 shadow-2xl relative">
        
        {/* Close Button */}
        <button
          onClick={onClose}
          className="absolute right-4 top-4 text-stone-400 hover:text-stone-600 dark:hover:text-stone-200 p-1"
        >
          <X className="w-5 h-5" />
        </button>

        {/* Title */}
        <div className="flex items-center gap-2 mb-1">
          <Mail className="w-5 h-5 text-amber-500" />
          <h2 className="text-xl font-bold font-serif text-stone-900 dark:text-stone-100">
            Inbox Sources & Accounts
          </h2>
        </div>
        <p className="text-xs text-stone-500 dark:text-stone-400 mb-5">
          Connect your Google (Gmail), Microsoft (Outlook), or IMAP accounts via OAuth.
        </p>

        {feedbackMsg && (
          <div className={`p-3 rounded-lg mb-4 text-xs flex items-center gap-2 ${
            feedbackMsg.isError
              ? 'bg-red-50 text-red-700 dark:bg-red-950/40 dark:text-red-400 border border-red-200 dark:border-red-800'
              : 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800'
          }`}>
            {feedbackMsg.isError ? <AlertCircle className="w-4 h-4 shrink-0" /> : <Check className="w-4 h-4 shrink-0" />}
            <span>{feedbackMsg.text}</span>
          </div>
        )}

        {/* Section 1: Connected Sources */}
        <div className="mb-6">
          <div className="flex items-center justify-between mb-3">
            <h3 className="text-xs font-bold uppercase tracking-wider text-stone-500 dark:text-stone-400">
              Connected Accounts ({sources.length})
            </h3>
          </div>

          {isLoading ? (
            <div className="py-6 text-center text-xs text-stone-400">Loading accounts...</div>
          ) : sources.length === 0 ? (
            <div className="p-4 rounded-xl border border-dashed border-stone-300 dark:border-stone-700 text-center">
              <p className="text-xs text-stone-500 dark:text-stone-400 mb-2">
                No external mail accounts attached yet. Connect with Google or Microsoft below.
              </p>
            </div>
          ) : (
            <div className="space-y-2">
              {sources.map(source => (
                <div
                  key={source.id}
                  className="flex items-center justify-between p-3 rounded-xl border border-stone-200/80 dark:border-stone-800 bg-stone-50/60 dark:bg-stone-800/40 text-xs"
                >
                  <div className="flex items-center gap-3">
                    <span className="w-7 h-7 rounded-full bg-amber-500/10 text-amber-700 dark:text-amber-400 font-bold flex items-center justify-center uppercase text-[11px]">
                      {source.provider === 'gmail' ? 'G' : source.provider === 'outlook' ? 'M' : '✉'}
                    </span>
                    <div>
                      <div className="font-semibold text-stone-800 dark:text-stone-200 flex items-center gap-1.5">
                        <span>{source.name}</span>
                        <span className="text-[9px] uppercase px-1.5 py-0.2 rounded bg-stone-200 dark:bg-stone-700 text-stone-600 dark:text-stone-300 font-mono">
                          {source.auth_type === 'oauth' ? 'OAuth' : 'IMAP'}
                        </span>
                      </div>
                      <div className="text-stone-400 font-mono text-[11px]">
                        {source.username}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3">
                    <span className="text-[11px] text-stone-400">
                      {source.last_synced_at
                        ? `Synced ${new Date(source.last_synced_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                        : 'Never synced'}
                    </span>
                    <button
                      onClick={() => handleDeleteSource(source.id)}
                      title="Remove account"
                      className="text-stone-400 hover:text-red-500 p-1"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Section 2: Add Source Tabs */}
        <div className="border-t border-stone-200/70 dark:border-stone-800 pt-4 mb-4">
          <div className="flex items-center gap-2 mb-4 border-b border-stone-200 dark:border-stone-800 pb-2 text-xs">
            <button
              onClick={() => setActiveTab('oauth')}
              className={`pb-1 font-semibold transition-colors border-b-2 ${
                activeTab === 'oauth'
                  ? 'border-amber-500 text-amber-600 dark:text-amber-400'
                  : 'border-transparent text-stone-500 hover:text-stone-800 dark:hover:text-stone-200'
              }`}
            >
              OAuth Sign-In (Recommended)
            </button>
            <button
              onClick={() => setActiveTab('imap')}
              className={`pb-1 font-semibold transition-colors border-b-2 ${
                activeTab === 'imap'
                  ? 'border-amber-500 text-amber-600 dark:text-amber-400'
                  : 'border-transparent text-stone-500 hover:text-stone-800 dark:hover:text-stone-200'
              }`}
            >
              Manual IMAP
            </button>
            <button
              onClick={() => setActiveTab('keys')}
              className={`pb-1 font-semibold transition-colors border-b-2 ${
                activeTab === 'keys'
                  ? 'border-amber-500 text-amber-600 dark:text-amber-400'
                  : 'border-transparent text-stone-500 hover:text-stone-800 dark:hover:text-stone-200'
              }`}
            >
              OAuth App Keys
            </button>
          </div>

          {/* TAB 1: OAuth Sign In */}
          {activeTab === 'oauth' && (
            <div className="space-y-3">
              {/* Google Button */}
              <div className="p-3.5 rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50/50 dark:bg-stone-800/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 flex items-center justify-center font-bold text-blue-600">
                    G
                  </div>
                  <div>
                    <div className="font-semibold text-stone-800 dark:text-stone-200">
                      Google (Gmail)
                    </div>
                    <div className="text-[11px] text-stone-400">
                      {oauthProviders.gmail.isConfigured ? 'Ready to authenticate' : 'Requires OAuth Client ID & Secret'}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleOAuthLogin('gmail')}
                    className="px-3.5 py-1.5 rounded-lg bg-blue-600 text-white font-medium hover:bg-blue-700 transition-colors flex items-center gap-1.5"
                  >
                    <span>Connect Google</span>
                  </button>

                  <button
                    onClick={() => handleConnectDemoOAuth('gmail')}
                    title="Connect sample Google OAuth account for immediate testing"
                    className="px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800 text-[11px]"
                  >
                    Demo Connect
                  </button>
                </div>
              </div>

              {/* Microsoft Button */}
              <div className="p-3.5 rounded-xl border border-stone-200 dark:border-stone-800 bg-stone-50/50 dark:bg-stone-800/20 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-3">
                  <div className="w-8 h-8 rounded-lg bg-white dark:bg-stone-800 border border-stone-200 dark:border-stone-700 flex items-center justify-center font-bold text-teal-600">
                    M
                  </div>
                  <div>
                    <div className="font-semibold text-stone-800 dark:text-stone-200">
                      Microsoft (Outlook / Hotmail)
                    </div>
                    <div className="text-[11px] text-stone-400">
                      {oauthProviders.outlook.isConfigured ? 'Ready to authenticate' : 'Requires OAuth Client ID & Secret'}
                    </div>
                  </div>
                </div>

                <div className="flex items-center gap-2">
                  <button
                    onClick={() => handleOAuthLogin('outlook')}
                    className="px-3.5 py-1.5 rounded-lg bg-teal-600 text-white font-medium hover:bg-teal-700 transition-colors flex items-center gap-1.5"
                  >
                    <span>Connect Outlook</span>
                  </button>

                  <button
                    onClick={() => handleConnectDemoOAuth('outlook')}
                    title="Connect sample Outlook OAuth account for immediate testing"
                    className="px-2.5 py-1.5 rounded-lg border border-stone-300 dark:border-stone-700 text-stone-600 dark:text-stone-400 hover:bg-stone-100 dark:hover:bg-stone-800 text-[11px]"
                  >
                    Demo Connect
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: Manual IMAP */}
          {activeTab === 'imap' && (
            <form onSubmit={handleSaveImap} className="space-y-3 text-xs">
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-stone-600 dark:text-stone-400 mb-1">Account Label</label>
                  <input
                    type="text"
                    required
                    placeholder="e.g. Personal Digest"
                    value={imapName}
                    onChange={(e) => setImapName(e.target.value)}
                    className="w-full p-2 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                  />
                </div>
                <div>
                  <label className="block text-stone-600 dark:text-stone-400 mb-1">Email / Username</label>
                  <input
                    type="email"
                    required
                    placeholder="you@domain.com"
                    value={imapUsername}
                    onChange={(e) => setImapUsername(e.target.value)}
                    className="w-full p-2 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900"
                  />
                </div>
              </div>

              <div className="grid grid-cols-3 gap-3">
                <div className="col-span-2">
                  <label className="block text-stone-600 dark:text-stone-400 mb-1">IMAP Host</label>
                  <input
                    type="text"
                    required
                    placeholder="imap.example.com"
                    value={imapHost}
                    onChange={(e) => setImapHost(e.target.value)}
                    className="w-full p-2 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 font-mono text-[11px]"
                  />
                </div>
                <div>
                  <label className="block text-stone-600 dark:text-stone-400 mb-1">Port</label>
                  <input
                    type="number"
                    required
                    value={imapPort}
                    onChange={(e) => setImapPort(e.target.value)}
                    className="w-full p-2 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 font-mono text-[11px]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-stone-600 dark:text-stone-400 mb-1">Password or App Password</label>
                <input
                  type="password"
                  required
                  placeholder="••••••••••••"
                  value={imapPassword}
                  onChange={(e) => setImapPassword(e.target.value)}
                  className="w-full p-2 rounded-lg border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 font-mono text-[11px]"
                />
              </div>

              <button
                type="submit"
                disabled={isSavingImap}
                className="w-full py-2 rounded-lg bg-stone-900 text-white dark:bg-stone-100 dark:text-stone-900 font-semibold"
              >
                {isSavingImap ? 'Connecting...' : 'Attach IMAP Account'}
              </button>
            </form>
          )}

          {/* TAB 3: Configure OAuth App Keys */}
          {activeTab === 'keys' && (
            <div className="space-y-4 text-xs">
              <div className="p-3 rounded-lg bg-stone-50 dark:bg-stone-800/40 border border-stone-200 dark:border-stone-700 text-stone-600 dark:text-stone-400">
                <span className="font-semibold text-stone-800 dark:text-stone-200 block mb-1">How OAuth Works on Home Server</span>
                To authenticate directly with Google or Microsoft without cloud intermediary fees, enter your Developer Client ID & Secret below. Redirect URI: <code className="px-1 py-0.5 rounded bg-stone-200 dark:bg-stone-700 font-mono text-[10px]">http://localhost:3000/api/auth/callback/[provider]</code>
              </div>

              {/* Google credentials */}
              <div className="p-3.5 rounded-xl border border-stone-200 dark:border-stone-700 space-y-2">
                <div className="font-bold text-stone-800 dark:text-stone-200">Google OAuth Keys</div>
                <input
                  type="text"
                  placeholder="Google Client ID (e.g. 12345-...apps.googleusercontent.com)"
                  value={googleClientId}
                  onChange={(e) => setGoogleClientId(e.target.value)}
                  className="w-full p-2 rounded border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 font-mono text-[11px]"
                />
                <input
                  type="password"
                  placeholder="Google Client Secret"
                  value={googleClientSecret}
                  onChange={(e) => setGoogleClientSecret(e.target.value)}
                  className="w-full p-2 rounded border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 font-mono text-[11px]"
                />
                <button
                  type="button"
                  onClick={() => handleSaveOAuthConfig('gmail', googleClientId, googleClientSecret)}
                  disabled={isSavingConfig || !googleClientId || !googleClientSecret}
                  className="px-3 py-1.5 rounded bg-blue-600 text-white font-medium disabled:opacity-50"
                >
                  Save Google Keys
                </button>
              </div>

              {/* Microsoft credentials */}
              <div className="p-3.5 rounded-xl border border-stone-200 dark:border-stone-700 space-y-2">
                <div className="font-bold text-stone-800 dark:text-stone-200">Microsoft OAuth Keys</div>
                <input
                  type="text"
                  placeholder="Microsoft Application (client) ID"
                  value={msClientId}
                  onChange={(e) => setMsClientId(e.target.value)}
                  className="w-full p-2 rounded border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 font-mono text-[11px]"
                />
                <input
                  type="password"
                  placeholder="Microsoft Client Secret Value"
                  value={msClientSecret}
                  onChange={(e) => setMsClientSecret(e.target.value)}
                  className="w-full p-2 rounded border border-stone-300 dark:border-stone-700 bg-white dark:bg-stone-900 font-mono text-[11px]"
                />
                <button
                  type="button"
                  onClick={() => handleSaveOAuthConfig('outlook', msClientId, msClientSecret)}
                  disabled={isSavingConfig || !msClientId || !msClientSecret}
                  className="px-3 py-1.5 rounded bg-teal-600 text-white font-medium disabled:opacity-50"
                >
                  Save Microsoft Keys
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Section 3: 1-Year Retention & Cloud Archival Info (Pure SVG icon, safe inside div) */}
        <div className="p-4 rounded-xl border border-stone-200/80 dark:border-stone-800 bg-stone-50/50 dark:bg-stone-800/30 text-xs space-y-2">
          <div className="flex items-center gap-2 text-stone-800 dark:text-stone-200 font-semibold">
            <ChineseCloudIcon size={20} isArchived={true} className="!p-0" />
            <span>1-Year Storage & Auspicious Cloud Policy</span>
          </div>
          <p className="text-stone-500 dark:text-stone-400 leading-relaxed text-[11px]">
            Newsletters are stored locally on your home server and automatically cleared after <strong>365 days</strong>.
            Clicking the Chinese Auspicious Cloud icon on any newsletter preserves it permanently in your permanent library.
          </p>
        </div>

      </div>
    </div>
  );
};
