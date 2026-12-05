import React from 'react';
import type { MoveClassification } from '../types/chess';
import { CLASSIFICATION_META } from '../utils/i18n';

interface ClassificationBadgeProps {
  classification: MoveClassification;
  size?: 'xs' | 'sm' | 'md' | 'lg' | 'board';
  className?: string;
}

/**
 * Authentic Chess.com circular move classification badge (!!, !, ★, ✓, 👍, 📖, ?!, ?, ✕, ??)
 */
export const ClassificationBadge: React.FC<ClassificationBadgeProps> = ({
  classification,
  size = 'sm',
  className = '',
}) => {
  const meta = CLASSIFICATION_META[classification];

  const sizeClass =
    size === 'xs'
      ? 'w-4 h-4'
      : size === 'sm'
        ? 'w-5 h-5'
        : size === 'md'
          ? 'w-6 h-6'
          : size === 'lg'
            ? 'w-8 h-8'
            : 'w-[34%] h-[34%] min-w-[18px] min-h-[18px] max-w-[28px] max-h-[28px]';

  const renderGlyph = () => {
    switch (classification) {
      case 'brilliant':
        return (
          <text
            x="12"
            y="16.3"
            textAnchor="middle"
            fill="#ffffff"
            fontSize="13.5"
            fontWeight="900"
            fontFamily="Inter, system-ui, sans-serif"
            letterSpacing="-0.8"
          >
            !!
          </text>
        );
      case 'great':
        return (
          <text
            x="12"
            y="16.8"
            textAnchor="middle"
            fill="#ffffff"
            fontSize="15"
            fontWeight="900"
            fontFamily="Inter, system-ui, sans-serif"
          >
            !
          </text>
        );
      case 'best':
        return (
          <path
            d="M12 4.6l2.15 4.36 4.81.7-3.48 3.39.82 4.79L12 15.58l-4.3 2.26.82-4.79-3.48-3.39 4.81-.7L12 4.6z"
            fill="#ffffff"
          />
        );
      case 'excellent':
        return (
          <path
            d="M7.2 12.4l3.1 3.2 6.6-6.9"
            fill="none"
            stroke="#ffffff"
            strokeWidth="2.7"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        );
      case 'good':
        return (
          <path
            d="M8 12.5l2.7 2.8 5.5-5.8"
            fill="none"
            stroke="#ffffff"
            strokeWidth="2.4"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        );
      case 'book':
        return (
          <g fill="none" stroke="#ffffff" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round">
            <path d="M6.5 7.5c1.8 0 3.7.5 5.5 1.7 1.8-1.2 3.7-1.7 5.5-1.7v9.3c-1.8 0-3.7.5-5.5 1.7-1.8-1.2-3.7-1.7-5.5-1.7V7.5z" />
            <path d="M12 9.2v9.3" />
          </g>
        );
      case 'forced':
        return (
          <path
            d="M6.8 12h9.5m0 0l-3.6-3.6M16.3 12l-3.6 3.6"
            fill="none"
            stroke="#ffffff"
            strokeWidth="2.3"
            strokeLinecap="round"
            strokeLinejoin="round"
          />
        );
      case 'inaccuracy':
        return (
          <text
            x="12"
            y="16.2"
            textAnchor="middle"
            fill="#1f1d1a"
            fontSize="12.5"
            fontWeight="900"
            fontFamily="Inter, system-ui, sans-serif"
            letterSpacing="-0.8"
          >
            ?!
          </text>
        );
      case 'mistake':
        return (
          <text
            x="12"
            y="16.8"
            textAnchor="middle"
            fill="#ffffff"
            fontSize="15"
            fontWeight="900"
            fontFamily="Inter, system-ui, sans-serif"
          >
            ?
          </text>
        );
      case 'miss':
        return (
          <path
            d="M8.1 8.1l7.8 7.8M15.9 8.1l-7.8 7.8"
            fill="none"
            stroke="#ffffff"
            strokeWidth="2.7"
            strokeLinecap="round"
          />
        );
      case 'blunder':
        return (
          <text
            x="12"
            y="16.1"
            textAnchor="middle"
            fill="#ffffff"
            fontSize="12.5"
            fontWeight="900"
            fontFamily="Inter, system-ui, sans-serif"
            letterSpacing="-0.9"
          >
            ??
          </text>
        );
    }
  };

  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 select-none ${sizeClass} ${className}`}
      title={meta.labelEn}
    >
      <svg viewBox="0 0 24 24" className="w-full h-full drop-shadow-[0_1.5px_2px_rgba(0,0,0,0.45)]">
        <circle cx="12" cy="12" r="11.2" fill={meta.color} stroke="rgba(0,0,0,0.22)" strokeWidth="0.9" />
        {renderGlyph()}
      </svg>
    </span>
  );
};
