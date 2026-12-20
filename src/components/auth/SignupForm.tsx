'use client';

import { useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useSignupMutation } from '@/lib/queries/auth';
import { signupSchema } from '@/lib/schemas/auth';
import {
  SIGNUP_PART_FIELDS,
  SIGNUP_PARTS,
  hasNoProblems,
  partIsValid,
  phoneKeystroke,
  signupPayload,
  signupProblems,
  suggestUsername,
  usernameAlternatives,
  usernameFormatError,
  usernameKeystroke,
  type DobParts,
  type SignupField,
  type SignupPart,
  type SignupPayload,
} from '@/lib/domain/signupForm';
import UsernameField from './signup/UsernameField';
import DobField from './signup/DobField';
import PasswordFields from './signup/PasswordFields';
import SignupStepIndicator from './signup/SignupStepIndicator';
import { useUsernameAvailability } from './signup/useUsernameAvailability';
import { ERROR_CLASS, LABEL_CLASS, fieldStackClass, inputClass } from './signup/fieldStyles';

interface SignupFormProps {
  onSuccess?: () => void;
  compact?: boolean;
}

const COMFORTABLE_ACTION_PADDING_CLASSES = 'py-3';
const COMPACT_ACTION_PADDING_CLASSES = 'py-2.5';

const EMPTY_DOB: DobParts = { day: '', month: '', year: '' };
const FOCUSABLE_SELECTOR = 'input, select';
const SUBMIT_SELECTOR = 'button[type="submit"]';
const NAME_MAX_LENGTH = 100;
const FIRST_PART: SignupPart = 1;
const FINAL_PART: SignupPart = 2;

function serverAccepts(field: keyof SignupPayload, value: string): boolean {
  return signupSchema.shape[field].safeParse(value).success;
}

export default function SignupForm({ onSuccess, compact = false }: SignupFormProps) {
  const router = useRouter();
  const actionPaddingClasses = compact ? COMPACT_ACTION_PADDING_CLASSES : COMFORTABLE_ACTION_PADDING_CLASSES;
  const signupMutation = useSignupMutation();
  const formRef = useRef<HTMLFormElement>(null);

  const [name, setName] = useState('');
  const [username, setUsername] = useState('');
  const [usernameEdited, setUsernameEdited] = useState(false);
  const [usernameRejection, setUsernameRejection] = useState<string | null>(null);
  const [email, setEmail] = useState('');
  const [phone, setPhone] = useState('');
  const [dobParts, setDobParts] = useState<DobParts>(EMPTY_DOB);
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [touched, setTouched] = useState<Set<SignupField>>(() => new Set());
  const [showAllErrors, setShowAllErrors] = useState(false);
  const [serverError, setServerError] = useState('');
  const [part, setPart] = useState<SignupPart>(FIRST_PART);

  const isLoading = signupMutation.isPending;
  const isFinalPart = part === FINAL_PART;
  const availability = useUsernameAvailability(username, usernameFormatError(username) === null);
  const alternatives = useMemo(
    () => (availability === 'taken' ? usernameAlternatives(username) : []),
    [availability, username]
  );

  const draft = { name, username, email, phone, dobParts, password, confirmPassword };
  const problems = signupProblems(draft, availability, serverAccepts);

  const markTouched = (field: SignupField) =>
    setTouched((current) => (current.has(field) ? current : new Set(current).add(field)));
  const touchFields = (fields: readonly SignupField[]) =>
    setTouched((current) => new Set([...Array.from(current), ...fields]));
  const visibleProblem = (field: SignupField) =>
    showAllErrors || touched.has(field) ? problems[field] : null;

  const handleNameChange = (value: string) => {
    setName(value);
    if (!usernameEdited) {
      setUsername(suggestUsername(value));
      setUsernameRejection(null);
    }
  };

  const handleUsernameChange = (raw: string) => {
    const { value, rejection } = usernameKeystroke(raw);
    setUsername(value);
    setUsernameRejection(rejection);
    setUsernameEdited(true);
  };

  const pickAlternative = (candidate: string) => {
    setUsername(candidate);
    setUsernameRejection(null);
    setUsernameEdited(true);
  };

  const focusFirstField = () => {
    window.requestAnimationFrame(() => {
      formRef.current?.querySelector<HTMLInputElement>('input')?.focus();
    });
  };

  const submitViaButton = () => {
    formRef.current?.querySelector<HTMLButtonElement>(SUBMIT_SELECTOR)?.click();
  };

  const focusNextField = (current: HTMLElement) => {
    const form = formRef.current;
    if (!form) return;
    const fields = Array.from(form.querySelectorAll<HTMLInputElement>(FOCUSABLE_SELECTOR)).filter(
      (field) => !field.disabled
    );
    const next = fields[fields.indexOf(current as HTMLInputElement) + 1];
    if (next) next.focus();
    else submitViaButton();
  };

  const handleKeyDown = (event: React.KeyboardEvent<HTMLFormElement>) => {
    if (event.key !== 'Enter' || event.nativeEvent.isComposing) return;
    const target = event.target as HTMLElement;
    if (target.tagName !== 'INPUT' && target.tagName !== 'SELECT') return;
    event.preventDefault();
    focusNextField(target);
  };

  const focusFirstProblem = () => {
    window.requestAnimationFrame(() => {
      formRef.current?.querySelector<HTMLElement>('[aria-invalid="true"]')?.focus();
    });
  };

  const returnToPart = (target: SignupPart) => {
    setPart(target);
    touchFields(SIGNUP_PART_FIELDS[target]);
    focusFirstProblem();
  };

  const goToPart = (target: SignupPart) => {
    setPart(target);
    focusFirstField();
  };

  const handleSubmit = async (event: React.FormEvent) => {
    event.preventDefault();
    if (isLoading) return;
    setServerError('');
    if (!partIsValid(problems, FIRST_PART)) {
      returnToPart(FIRST_PART);
      return;
    }
    if (!isFinalPart) {
      goToPart(FINAL_PART);
      return;
    }
    if (!hasNoProblems(problems)) {
      setShowAllErrors(true);
      focusFirstProblem();
      return;
    }

    try {
      await signupMutation.mutateAsync(signupPayload(draft));
      if (onSuccess) {
        onSuccess();
      } else {
        router.push('/dashboard');
      }
    } catch (err: unknown) {
      setServerError(err instanceof Error ? err.message : 'Signup failed. Please try again.');
    }
  };

  const nameProblem = visibleProblem('name');
  const emailProblem = visibleProblem('email');
  const phoneProblem = visibleProblem('phone');

  const submitLabel = isFinalPart
    ? isLoading
      ? 'Creating your account...'
      : 'Create account'
    : 'Next';

  return (
    <form ref={formRef} onSubmit={handleSubmit} onKeyDown={handleKeyDown} noValidate className={fieldStackClass(compact)}>
      <SignupStepIndicator current={part} total={SIGNUP_PARTS.length} />

      {serverError && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-800 dark:bg-red-900/20 dark:text-red-400"
        >
          {serverError}
        </div>
      )}

      {!isFinalPart && (
        <>
          <div>
            <label htmlFor="signup-name" className={LABEL_CLASS}>
              Full name
            </label>
            <input
              id="signup-name"
              type="text"
              name="name"
              autoComplete="name"
              autoCapitalize="words"
              enterKeyHint="next"
              maxLength={NAME_MAX_LENGTH}
              value={name}
              onChange={(event) => handleNameChange(event.target.value)}
              onBlur={() => markTouched('name')}
              placeholder="John Doe"
              disabled={isLoading}
              aria-invalid={!!nameProblem}
              className={inputClass(compact)}
            />
            {nameProblem && <p className={ERROR_CLASS}>{nameProblem}</p>}
          </div>

          <UsernameField
            value={username}
            onChange={handleUsernameChange}
            rejection={usernameRejection}
            formatError={usernameFormatError(username)}
            availability={availability}
            alternatives={alternatives}
            onPickAlternative={pickAlternative}
            showErrors={showAllErrors || touched.has('username')}
            disabled={isLoading}
            compact={compact}
          />

          <div>
            <label htmlFor="signup-email" className={LABEL_CLASS}>
              Email
            </label>
            <input
              id="signup-email"
              type="email"
              name="email"
              autoComplete="email"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              inputMode="email"
              enterKeyHint="next"
              value={email}
              onChange={(event) => setEmail(event.target.value.replace(/\s/g, ''))}
              onBlur={() => markTouched('email')}
              placeholder="john@example.com"
              disabled={isLoading}
              aria-invalid={!!emailProblem}
              className={inputClass(compact)}
            />
            {emailProblem && <p className={ERROR_CLASS}>{emailProblem}</p>}
          </div>
        </>
      )}

      {isFinalPart && (
        <>
          <div>
            <label htmlFor="signup-phone" className={LABEL_CLASS}>
              Phone
            </label>
            <input
              id="signup-phone"
              type="tel"
              name="phone"
              autoComplete="tel"
              inputMode="tel"
              enterKeyHint="next"
              value={phone}
              onChange={(event) => setPhone(phoneKeystroke(event.target.value))}
              onBlur={() => markTouched('phone')}
              placeholder="+91 98765 43210"
              disabled={isLoading}
              aria-invalid={!!phoneProblem}
              className={inputClass(compact)}
            />
            {phoneProblem && <p className={ERROR_CLASS}>{phoneProblem}</p>}
          </div>

          <DobField
            parts={dobParts}
            onChange={setDobParts}
            showError={showAllErrors}
            disabled={isLoading}
            compact={compact}
          />

          <PasswordFields
            password={password}
            confirmPassword={confirmPassword}
            onPasswordChange={setPassword}
            onConfirmChange={setConfirmPassword}
            showErrors={showAllErrors}
            disabled={isLoading}
            compact={compact}
          />
        </>
      )}

      <div className="flex gap-2 pt-1">
        {isFinalPart && (
          <button
            type="button"
            onClick={() => goToPart(FIRST_PART)}
            disabled={isLoading}
            className={`rounded-xl border border-gray-300 px-4 ${actionPaddingClasses} text-base font-semibold text-gray-700 transition hover:bg-gray-100 disabled:opacity-60 dark:border-gray-700 dark:text-gray-200 dark:hover:bg-gray-800`}
          >
            Previous
          </button>
        )}
        <button
          type="submit"
          disabled={isLoading}
          className={`flex-1 rounded-xl bg-violet-600 ${actionPaddingClasses} text-base font-semibold text-white shadow-md shadow-violet-600/25 transition hover:bg-violet-700 disabled:opacity-60`}
        >
          {submitLabel}
        </button>
      </div>
    </form>
  );
}
