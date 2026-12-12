'use client';

import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { SECONDARY_BUTTON_CLASS } from '@/components/pwa/pwaClasses';

interface CopyableCodeProps {
  label: string;
  code: string;
}

export default function CopyableCode({ label, code }: CopyableCodeProps) {
  const [copied, setCopied] = useState(false);
  const [copyFailed, setCopyFailed] = useState(false);

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      setCopied(true);
      setCopyFailed(false);
    } catch {
      setCopyFailed(true);
    }
  };

  return (
    <div className="space-y-1.5 min-w-0">
      <div className="flex items-center justify-between gap-3">
        <p className="text-xs font-medium text-gray-600 dark:text-gray-300">{label}</p>
        <button type="button" onClick={handleCopy} aria-label={`Copy ${label}`} className={SECONDARY_BUTTON_CLASS}>
          {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
          {copied ? 'Copied' : 'Copy'}
        </button>
      </div>
      <pre className="overflow-x-auto rounded-md bg-white dark:bg-gray-900 px-3 py-2 text-xs font-mono text-gray-900 dark:text-gray-100">
        <code>{code}</code>
      </pre>
      {copyFailed && <p className="text-sm text-red-600 dark:text-red-400">Copy failed. Select the text and copy it by hand.</p>}
    </div>
  );
}
