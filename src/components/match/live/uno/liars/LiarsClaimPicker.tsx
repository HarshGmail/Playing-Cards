'use client';

import { useState } from 'react';
import { UNO_COLOURS, parseUnoCard, type UnoColour } from '@/lib/live/uno/core/cards';
import { claimCodesFor, claimNeedsColour } from '@/lib/live/uno/liars/claims';
import UnoCardFace from '../UnoCardFace';
import UnoColourPicker from '../UnoColourPicker';
import { unoCardLabel } from '../unoCopy';
import { isSevenClaim } from './liarsCopy';

export interface ClaimChoice {
  claim: string;
  colour?: UnoColour;
  swapWith?: string;
}

export interface SwapOpponent {
  id: string;
  name: string;
}

interface LiarsClaimPickerProps {
  openFace: string;
  activeColour: UnoColour | null;
  opponents: SwapOpponent[];
  busy: boolean;
  onConfirm: (choice: ClaimChoice) => void;
  onCancel: () => void;
}

const CLAIM_CARD_SIZE = 'sm';

export default function LiarsClaimPicker({
  openFace,
  activeColour,
  opponents,
  busy,
  onConfirm,
  onCancel,
}: LiarsClaimPickerProps) {
  const [claim, setClaim] = useState<string | null>(null);
  const [colour, setColour] = useState<UnoColour | null>(null);
  const claims = claimCodesFor(openFace, activeColour);
  const claimsOfColour = (c: UnoColour) => claims.filter((code) => parseUnoCard(code)?.colour === c);
  const wildClaims = claims.filter((code) => parseUnoCard(code)?.colour === null);
  const needsColour = claim !== null && claimNeedsColour(claim) && colour === null;
  const needsSwap = claim !== null && isSevenClaim(claim);

  const pickClaim = (code: string) => {
    setClaim(code);
    setColour(null);
    if (!claimNeedsColour(code) && !isSevenClaim(code)) onConfirm({ claim: code });
  };

  const pickColour = (chosen: UnoColour) => {
    setColour(chosen);
    if (claim !== null && !isSevenClaim(claim)) onConfirm({ claim, colour: chosen });
  };

  const pickOpponent = (swapWith: string) => {
    if (claim !== null) onConfirm({ claim, colour: colour ?? undefined, swapWith });
  };

  const claimButton = (code: string) => (
    <button
      key={code}
      type="button"
      disabled={busy}
      onClick={() => pickClaim(code)}
      aria-label={`Claim ${unoCardLabel(code)}`}
      aria-pressed={claim === code}
      className={`rounded-md transition hover:-translate-y-0.5 disabled:opacity-40 ${
        claim === code ? 'ring-2 ring-amber-400' : ''
      }`}
    >
      <UnoCardFace code={code} size={CLAIM_CARD_SIZE} />
    </button>
  );

  return (
    <section
      aria-label="Claim picker"
      className="flex flex-col items-center gap-3 rounded-xl border border-gray-200 bg-white p-3 shadow-sm dark:border-gray-600 dark:bg-gray-800"
    >
      <p className="text-center text-xs font-semibold text-gray-700 dark:text-gray-200">
        Claim what this Liar&apos;s Card is. Only plausible claims are offered.
      </p>
      <div className="flex w-full flex-col gap-2">
        {UNO_COLOURS.map((colourOption) => {
          const options = claimsOfColour(colourOption);
          if (options.length === 0) return null;
          return (
            <div key={colourOption} className="flex flex-wrap justify-center gap-1.5">
              {options.map(claimButton)}
            </div>
          );
        })}
        {wildClaims.length > 0 && <div className="flex justify-center gap-1.5">{wildClaims.map(claimButton)}</div>}
      </div>

      {needsColour && claim !== null && (
        <UnoColourPicker title={`Claim ${unoCardLabel(claim)} as`} busy={busy} onPick={pickColour} />
      )}

      {needsSwap && (
        <div className="flex flex-col items-center gap-2">
          <p className="text-xs font-semibold text-gray-700 dark:text-gray-200">Swap hands with</p>
          <div className="flex flex-wrap justify-center gap-2">
            {opponents.map((opponent) => (
              <button
                key={opponent.id}
                type="button"
                disabled={busy}
                onClick={() => pickOpponent(opponent.id)}
                className="rounded-full border border-gray-300 px-3 py-1 text-xs font-semibold text-gray-800 hover:bg-gray-100 disabled:opacity-40 dark:border-gray-600 dark:text-gray-100 dark:hover:bg-gray-700"
              >
                {opponent.name}
              </button>
            ))}
          </div>
        </div>
      )}

      <button
        type="button"
        onClick={onCancel}
        disabled={busy}
        className="text-xs font-semibold text-gray-500 hover:text-gray-800 disabled:opacity-40 dark:text-gray-400 dark:hover:text-white"
      >
        Cancel
      </button>
    </section>
  );
}
