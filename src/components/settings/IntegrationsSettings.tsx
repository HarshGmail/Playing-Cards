'use client';

import { useState, useSyncExternalStore } from 'react';
import { Check, Copy, KeyRound, Loader2, Trash2 } from 'lucide-react';
import CopyableCode from '@/components/settings/CopyableCode';
import { PRIMARY_BUTTON_CLASS, SECONDARY_BUTTON_CLASS } from '@/components/pwa/pwaClasses';
import { buildConnectionGuides, buildEndpointUrl, McpToolSummary } from '@/lib/mcp/clientSnippets';
import { useApiTokensQuery, useCreateApiTokenMutation, useRevokeApiTokenMutation } from '@/lib/queries/apiTokens';
import { MAX_API_TOKENS_PER_USER } from '@/lib/schemas/apiTokens';
import type { ApiTokenSummary, CreatedApiToken } from '@/types';

const DEFAULT_TOKEN_NAME = 'AI assistant';
const REVEALED_TOKEN_LABEL = 'Your new token';
const MUTED_TEXT = 'text-sm text-gray-600 dark:text-gray-400';

interface IntegrationsSettingsProps {
  toolSummaries: McpToolSummary[];
}

function formatDate(value: string): string {
  return new Date(value).toLocaleDateString();
}

function describeUsage(token: ApiTokenSummary): string {
  return token.lastUsedAt ? `Last used ${formatDate(token.lastUsedAt)}` : 'Not used yet';
}

function subscribeToNothing(): () => void {
  return () => {};
}

function readEndpointUrl(): string {
  return buildEndpointUrl(window.location.origin);
}

function readNoEndpointUrl(): null {
  return null;
}

export default function IntegrationsSettings({ toolSummaries }: IntegrationsSettingsProps) {
  const tokens = useApiTokensQuery();
  const createToken = useCreateApiTokenMutation();
  const revokeToken = useRevokeApiTokenMutation();
  const [name, setName] = useState(DEFAULT_TOKEN_NAME);
  const [revealed, setRevealed] = useState<CreatedApiToken | null>(null);
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);
  const endpointUrl = useSyncExternalStore(subscribeToNothing, readEndpointUrl, readNoEndpointUrl);
  const [endpointCopied, setEndpointCopied] = useState(false);

  const list = tokens.data ?? [];
  const atLimit = list.length >= MAX_API_TOKENS_PER_USER;
  const connectionGuides = endpointUrl
    ? buildConnectionGuides({ endpointUrl, token: revealed?.token ?? null })
    : [];

  const handleCreate = () => {
    createToken.mutate(name.trim() || DEFAULT_TOKEN_NAME, {
      onSuccess: (created) => {
        setRevealed(created);
        setCopied(false);
        setCopyFailed(false);
      },
    });
  };

  const handleCopy = async () => {
    if (!revealed) return;
    try {
      await navigator.clipboard.writeText(revealed.token);
      setCopied(true);
      setCopyFailed(false);
    } catch {
      setCopyFailed(true);
    }
  };

  const handleCopyEndpoint = async () => {
    if (!endpointUrl) return;
    try {
      await navigator.clipboard.writeText(endpointUrl);
      setEndpointCopied(true);
    } catch {
      setEndpointCopied(false);
    }
  };

  return (
    <div className="space-y-5">
      <div className="space-y-3">
        <h3 className="font-medium text-gray-900 dark:text-white">Connect an AI assistant</h3>
        <p className={MUTED_TEXT}>
          A connected assistant can create card nights, add rounds and read standings for you. Create a token, copy it
          once and give it to your app. You can revoke a token at any time. A token acts as the user who created it. You
          can have up to {MAX_API_TOKENS_PER_USER} tokens.
        </p>
      </div>

      <div className="space-y-2">
        <h4 className="font-medium text-sm text-gray-900 dark:text-white">Server URL</h4>
        {endpointUrl ? (
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <code className="flex-1 min-w-0 break-all rounded-md bg-gray-100 dark:bg-gray-900 px-3 py-2 text-sm font-mono text-gray-900 dark:text-gray-100">
              {endpointUrl}
            </code>
            <button type="button" onClick={handleCopyEndpoint} className={SECONDARY_BUTTON_CLASS}>
              {endpointCopied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {endpointCopied ? 'Copied' : 'Copy URL'}
            </button>
          </div>
        ) : (
          <p className={MUTED_TEXT}>Loading server URL…</p>
        )}
      </div>

      <div className="space-y-3">
        <div className="flex flex-col sm:flex-row gap-3">
          <input
            type="text"
            value={name}
            onChange={(event) => setName(event.target.value)}
            maxLength={50}
            aria-label="Token name"
            className="flex-1 rounded-lg border border-gray-300 dark:border-gray-600 bg-white dark:bg-gray-900 px-3 py-2 text-sm text-gray-900 dark:text-white"
          />
          <button
            type="button"
            onClick={handleCreate}
            disabled={createToken.isPending || atLimit}
            className={PRIMARY_BUTTON_CLASS}
          >
            {createToken.isPending ? <Loader2 className="w-4 h-4 animate-spin" /> : <KeyRound className="w-4 h-4" />}
            Create token
          </button>
        </div>
        {atLimit && (
          <p className="text-sm text-amber-700 dark:text-amber-300">
            You have {MAX_API_TOKENS_PER_USER} tokens. Revoke one to create another.
          </p>
        )}
        {createToken.error && <p className="text-sm text-red-600 dark:text-red-400">{createToken.error.message}</p>}
      </div>

      {revealed && (
        <div className="rounded-lg border border-violet-200 dark:border-violet-800 bg-violet-50 dark:bg-violet-900/20 p-4 space-y-3">
          <p className="text-sm font-medium text-gray-900 dark:text-white">{REVEALED_TOKEN_LABEL}</p>
          <code className="block break-all rounded-md bg-white dark:bg-gray-900 px-3 py-2 text-sm font-mono text-gray-900 dark:text-gray-100 select-all">
            {revealed.token}
          </code>
          <div className="flex flex-wrap items-center gap-3">
            <button type="button" onClick={handleCopy} className={PRIMARY_BUTTON_CLASS}>
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              {copied ? 'Copied' : 'Copy'}
            </button>
            <button type="button" onClick={() => setRevealed(null)} className={SECONDARY_BUTTON_CLASS}>
              Done
            </button>
            <p className="text-xs text-gray-600 dark:text-gray-300">
              Shown once. If you lose it, revoke it and create a new one.
            </p>
          </div>
          {copyFailed && (
            <p className="text-sm text-red-600 dark:text-red-400">Copy failed. Select the token and copy it by hand.</p>
          )}
        </div>
      )}

      {connectionGuides.length > 0 && (
        <div className="space-y-4">
          <div className="space-y-1">
            <h4 className="font-medium text-sm text-gray-900 dark:text-white">Connect your app</h4>
            {!revealed && (
              <p className={MUTED_TEXT}>Create a token above and the commands below will include it.</p>
            )}
          </div>
          {connectionGuides.map((guide) => (
            <div
              key={guide.id}
              className="rounded-lg border border-gray-200 dark:border-gray-700 p-4 space-y-3 min-w-0"
            >
              <h5 className="font-medium text-gray-900 dark:text-white">{guide.title}</h5>
              <ol className={`list-decimal pl-5 space-y-1 ${MUTED_TEXT}`}>
                {guide.steps.map((step) => (
                  <li key={step}>{step}</li>
                ))}
              </ol>
              {guide.snippets.map((snippet) => (
                <CopyableCode key={snippet.label} label={snippet.label} code={snippet.code} />
              ))}
            </div>
          ))}
        </div>
      )}

      <div className="space-y-2">
        <h4 className="font-medium text-sm text-gray-900 dark:text-white">What the assistant can do</h4>
        <ul className="divide-y divide-gray-200 dark:divide-gray-700">
          {toolSummaries.map((tool) => (
            <li key={tool.name} className="py-2 space-y-0.5">
              <code className="text-xs font-mono text-gray-900 dark:text-gray-100">{tool.name}</code>
              <p className={MUTED_TEXT}>{tool.description}</p>
            </li>
          ))}
        </ul>
      </div>

      <div className="space-y-2">
        <h3 className="font-medium text-gray-900 dark:text-white">Your tokens</h3>
        {tokens.isLoading && <p className={MUTED_TEXT}>Loading tokens…</p>}
        {tokens.error && <p className="text-sm text-red-600 dark:text-red-400">{tokens.error.message}</p>}
        {!tokens.isLoading && list.length === 0 && <p className={MUTED_TEXT}>No tokens yet.</p>}
        {list.length > 0 && (
          <ul className="divide-y divide-gray-200 dark:divide-gray-700">
            {list.map((token) => (
              <li key={token.id} className="flex items-center justify-between gap-3 py-3">
                <div className="min-w-0">
                  <p className="font-medium text-gray-900 dark:text-white truncate">{token.name}</p>
                  <p className="text-xs text-gray-600 dark:text-gray-400">
                    {token.prefix}… · Created {formatDate(token.createdAt)} · {describeUsage(token)}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => revokeToken.mutate(token.id)}
                  disabled={revokeToken.isPending}
                  aria-label={`Revoke ${token.name}`}
                  className={SECONDARY_BUTTON_CLASS}
                >
                  <Trash2 className="w-4 h-4" />
                  Revoke
                </button>
              </li>
            ))}
          </ul>
        )}
      </div>
    </div>
  );
}
