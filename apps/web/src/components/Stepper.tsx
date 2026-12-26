import { useEffect, useRef } from 'react';
import { CheckIcon } from './icons';

export interface StepDef<K extends string = string> {
  key: K;
  label: string;
}

interface StepperProps<K extends string> {
  steps: StepDef<K>[];
  current: K;
  isAvailable: (key: K) => boolean;
  onSelect: (key: K) => void;
}

export function Stepper<K extends string>({ steps, current, isAvailable, onSelect }: StepperProps<K>) {
  const currentIndex = steps.findIndex((s) => s.key === current);
  const currentRef = useRef<HTMLButtonElement | null>(null);

  // На узких экранах степпер прокручивается по горизонтали: держим текущий шаг в видимой части,
  // прокручивая только сам контейнер (страницу не двигаем).
  useEffect(() => {
    const el = currentRef.current;
    const scroller = el?.closest<HTMLElement>('.wizard__stepper');
    if (!el || !scroller) return;
    const elRect = el.getBoundingClientRect();
    const scRect = scroller.getBoundingClientRect();
    if (elRect.left < scRect.left || elRect.right > scRect.right) {
      scroller.scrollLeft += elRect.left - scRect.left - (scRect.width - elRect.width) / 2;
    }
  }, [current]);

  return (
    <nav aria-label="Шаги мастера">
      <ol className="stepper">
        {steps.map((step, index) => {
          const isCurrent = step.key === current;
          const isDone = index < currentIndex;
          const available = isAvailable(step.key);
          return (
            <li
              key={step.key}
              className={[
                'stepper__item',
                isCurrent ? 'is-current' : '',
                isDone ? 'is-done' : '',
              ]
                .filter(Boolean)
                .join(' ')}
            >
              {index > 0 && <span className="stepper__sep" aria-hidden="true" />}
              <button
                ref={isCurrent ? currentRef : undefined}
                type="button"
                disabled={!available || isCurrent}
                aria-current={isCurrent ? 'step' : undefined}
                onClick={() => onSelect(step.key)}
              >
                <span className="stepper__num">{isDone ? <CheckIcon width={14} height={14} /> : index + 1}</span>
                {step.label}
              </button>
            </li>
          );
        })}
      </ol>
    </nav>
  );
}
