'use client';

import { useLayoutEffect, useRef, useState, type RefObject } from 'react';
import { useRouter } from 'next/navigation';
import { motion, useReducedMotion } from 'framer-motion';
import { ArrowLeft } from 'lucide-react';
import LoginForm from '@/components/auth/LoginForm';
import SignupForm from '@/components/auth/SignupForm';
import AuthCardFront from './AuthCardFront';
import type { AuthTab, CardFace } from '@/lib/landing/authEntry';

interface LandingAuthCardProps {
  destination: string;
  initialFace: CardFace;
}

const FLIP_DURATION_SECONDS = 0.6;
const FADE_DURATION_SECONDS = 0.25;
const HALF_TURN_DEGREES = 180;
const FLIP_EASING = 'easeInOut';

const CARD_FRAME_CLASSES =
  'mx-auto aspect-[380/680] w-full max-w-[360px] lg:mx-0 lg:aspect-auto lg:h-[680px] lg:w-[380px] lg:max-w-none';
const CARD_FACE_CLASSES =
  'absolute inset-0 overflow-hidden rounded-2xl border border-gray-300 bg-white shadow-xl [backface-visibility:hidden] dark:border-gray-700 dark:bg-gray-900';
const CARD_BACK_PADDING_CLASSES = 'flex h-full flex-col p-5 sm:p-6';
const BACK_BAR_CLASSES = 'mb-4 flex items-center justify-between gap-3';
const BACK_BUTTON_CLASSES =
  'inline-flex items-center gap-1 rounded-lg px-2 py-1 text-sm font-medium text-gray-600 hover:text-gray-900 dark:text-gray-400 dark:hover:text-white';
const FORM_SCROLL_CLASSES = 'min-h-0 flex-1 overflow-y-auto px-1 pb-1';

const FORM_TITLES: Record<AuthTab, string> = {
  login: 'Log in',
  signup: 'Create account',
};

function useInert(ref: RefObject<HTMLElement>, inert: boolean) {
  useLayoutEffect(() => {
    if (ref.current) ref.current.inert = inert;
  }, [ref, inert]);
}

export default function LandingAuthCard({ destination, initialFace }: LandingAuthCardProps) {
  const router = useRouter();
  const reduceMotion = useReducedMotion();
  const [choice, setChoice] = useState<AuthTab>(initialFace === 'front' ? 'login' : initialFace);
  const [flipped, setFlipped] = useState(initialFace !== 'front');
  const frontRef = useRef<HTMLDivElement>(null);
  const backRef = useRef<HTMLDivElement>(null);

  const goToDestination = () => router.push(destination);

  const openForm = (tab: AuthTab) => {
    setChoice(tab);
    setFlipped(true);
    window.requestAnimationFrame(() => backRef.current?.querySelector<HTMLInputElement>('input')?.focus());
  };

  const closeForm = () => {
    setFlipped(false);
    window.requestAnimationFrame(() => frontRef.current?.querySelector<HTMLButtonElement>('button')?.focus());
  };

  useInert(frontRef, flipped);
  useInert(backRef, !flipped);

  return (
    <section id="get-started" aria-label="Account" className={CARD_FRAME_CLASSES}>
      <div className="h-full w-full [perspective:1200px]">
        <motion.div
          className="relative h-full w-full [transform-style:preserve-3d]"
          initial={false}
          animate={{ rotateY: flipped && !reduceMotion ? HALF_TURN_DEGREES : 0 }}
          transition={{ duration: FLIP_DURATION_SECONDS, ease: FLIP_EASING }}
        >
          <motion.div
            ref={frontRef}
            className={CARD_FACE_CLASSES}
            initial={false}
            animate={{ opacity: reduceMotion && flipped ? 0 : 1 }}
            transition={{ duration: FADE_DURATION_SECONDS }}
            aria-hidden={flipped}
          >
            <AuthCardFront onChoose={openForm} />
          </motion.div>

          <motion.div
            ref={backRef}
            className={CARD_FACE_CLASSES}
            style={{ rotateY: reduceMotion ? 0 : HALF_TURN_DEGREES }}
            initial={false}
            animate={{ opacity: reduceMotion && !flipped ? 0 : 1 }}
            transition={{ duration: FADE_DURATION_SECONDS }}
            aria-hidden={!flipped}
          >
            <div className={CARD_BACK_PADDING_CLASSES}>
              <div className={BACK_BAR_CLASSES}>
                <button type="button" onClick={closeForm} className={BACK_BUTTON_CLASSES}>
                  <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                  Back
                </button>
                <h2 className="text-lg font-bold text-gray-900 dark:text-white">{FORM_TITLES[choice]}</h2>
              </div>
              <div className={FORM_SCROLL_CLASSES}>
                {choice === 'signup' ? (
                  <SignupForm onSuccess={goToDestination} />
                ) : (
                  <LoginForm onSuccess={goToDestination} />
                )}
              </div>
            </div>
          </motion.div>
        </motion.div>
      </div>
    </section>
  );
}
