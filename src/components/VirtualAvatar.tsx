import { motion } from 'motion/react';
import type { AvatarEmotion, LayoutStyleId } from '../types/assistant';

interface VirtualAvatarProps {
  emotion: AvatarEmotion;
  variant: LayoutStyleId;
  isSpeaking?: boolean;
  size?: 'sm' | 'md' | 'lg';
}

interface VariantPalette {
  shell: string;
  shellStroke: string;
  facePlate: string;
  earFill: string;
  accent: string;
  ink: string;
  blush: string;
  halo: string;
}

const PALETTES: Record<LayoutStyleId, VariantPalette> = {
  zen: {
    shell: '#F2EFE9',
    shellStroke: '#C9C3B8',
    facePlate: '#FFFFFF',
    earFill: '#4A6B53',
    accent: '#4A6B53',
    ink: '#1C1B18',
    blush: '#DFA395',
    halo: 'rgba(74, 107, 83, 0.16)',
  },
  hardware: {
    shell: '#D9D9D4',
    shellStroke: '#9D9D96',
    facePlate: '#17181A',
    earFill: '#E85D2A',
    accent: '#E85D2A',
    ink: '#F4F4F0',
    blush: '#E85D2A',
    halo: 'rgba(232, 93, 42, 0.18)',
  },
  spatial: {
    shell: '#FFFFFF',
    shellStroke: '#CBD5E1',
    facePlate: '#F1F5F9',
    earFill: '#2563EB',
    accent: '#2563EB',
    ink: '#0F172A',
    blush: '#F472B6',
    halo: 'rgba(37, 99, 235, 0.14)',
  },
  nocturne: {
    shell: '#1E2534',
    shellStroke: '#323D52',
    facePlate: '#121620',
    earFill: '#E5A93C',
    accent: '#E5A93C',
    ink: '#F8FAFC',
    blush: '#E58C6A',
    halo: 'rgba(229, 169, 60, 0.18)',
  },
  clay: {
    shell: '#FBF8F4',
    shellStroke: '#DFD6CC',
    facePlate: '#FFFDFB',
    earFill: '#C85A44',
    accent: '#C85A44',
    ink: '#2B2523',
    blush: '#E69A8D',
    halo: 'rgba(200, 90, 68, 0.16)',
  },
};

const BLUSH_EMOTIONS: AvatarEmotion[] = ['happy', 'affectionate', 'listening', 'shy', 'proud'];

function Eyes({ emotion, palette }: { emotion: AvatarEmotion; palette: VariantPalette }) {
  if (emotion === 'happy' || emotion === 'affectionate') {
    return (
      <g stroke={palette.ink} strokeWidth="4" strokeLinecap="round" fill="none">
        <path d="M 76 102 Q 86 90 96 102" />
        <path d="M 124 102 Q 134 90 144 102" />
      </g>
    );
  }

  if (emotion === 'shy') {
    return (
      <g stroke={palette.ink} strokeWidth="4" strokeLinecap="round" fill="none">
        <path d="M 76 104 Q 86 96 96 104" />
        <path d="M 124 104 Q 134 96 144 104" />
        <line x1="80" y1="95" x2="85" y2="99" />
        <line x1="140" y1="95" x2="135" y2="99" />
      </g>
    );
  }

  if (emotion === 'sad') {
    return (
      <g stroke={palette.ink} strokeWidth="4" strokeLinecap="round" fill="none">
        <path d="M 76 108 Q 86 100 96 108" />
        <path d="M 124 108 Q 134 100 144 108" />
        <path d="M 90 106 q 4 6 0 9 q -4 -3 0 -9" fill={palette.accent} stroke="none" />
      </g>
    );
  }

  if (emotion === 'angry') {
    return (
      <g>
        <g stroke={palette.ink} strokeWidth="4" strokeLinecap="round">
          <line x1="76" y1="92" x2="96" y2="98" />
          <line x1="144" y1="92" x2="124" y2="98" />
        </g>
        <circle cx="86" cy="104" r="6" fill={palette.ink} />
        <circle cx="134" cy="104" r="6" fill={palette.ink} />
      </g>
    );
  }

  if (emotion === 'surprised') {
    return (
      <g>
        <circle cx="86" cy="100" r="9" fill={palette.ink} />
        <circle cx="134" cy="100" r="9" fill={palette.ink} />
        <circle cx="89" cy="97" r="3" fill={palette.facePlate} />
        <circle cx="137" cy="97" r="3" fill={palette.facePlate} />
      </g>
    );
  }

  if (emotion === 'worried') {
    return (
      <g>
        <g stroke={palette.ink} strokeWidth="4" strokeLinecap="round" fill="none">
          <line x1="76" y1="94" x2="94" y2="99" />
          <line x1="144" y1="94" x2="126" y2="99" />
        </g>
        <ellipse cx="86" cy="103" rx="5.5" ry="6.5" fill={palette.ink} />
        <ellipse cx="134" cy="103" rx="5.5" ry="6.5" fill={palette.ink} />
      </g>
    );
  }

  if (emotion === 'sleepy') {
    return (
      <g stroke={palette.ink} strokeWidth="4" strokeLinecap="round" fill="none">
        <path d="M 76 100 Q 86 94 96 100" />
        <path d="M 124 100 Q 134 94 144 100" />
        <line x1="79" y1="104" x2="93" y2="104" />
        <line x1="127" y1="104" x2="141" y2="104" />
      </g>
    );
  }

  if (emotion === 'proud') {
    return (
      <g stroke={palette.ink} strokeWidth="4" strokeLinecap="round" fill="none">
        <path d="M 76 100 Q 86 90 96 100" />
        <path d="M 124 100 Q 134 90 144 100" />
        <line x1="79" y1="86" x2="91" y2="90" />
        <line x1="141" y1="86" x2="129" y2="90" />
      </g>
    );
  }

  if (emotion === 'curious') {
    return (
      <g>
        <circle cx="84" cy="100" r="6" fill={palette.ink} />
        <circle cx="134" cy="100" r="8" fill={palette.ink} />
        <circle cx="137" cy="97" r="2.6" fill={palette.facePlate} />
        <line
          x1="123"
          y1="88"
          x2="143"
          y2="92"
          stroke={palette.ink}
          strokeWidth="4"
          strokeLinecap="round"
        />
      </g>
    );
  }

  if (emotion === 'thinking') {
    return (
      <g>
        <circle cx="86" cy="96" r="6.5" fill={palette.ink} />
        <circle cx="88" cy="93.5" r="2.2" fill={palette.facePlate} />
        <line x1="124" y1="98" x2="142" y2="98" stroke={palette.ink} strokeWidth="4" strokeLinecap="round" />
      </g>
    );
  }

  if (emotion === 'busy') {
    return (
      <g>
        <g stroke={palette.ink} strokeWidth="4" strokeLinecap="round">
          <line x1="77" y1="92" x2="95" y2="94" />
          <line x1="143" y1="92" x2="125" y2="94" />
        </g>
        <ellipse cx="86" cy="100" rx="6.5" ry="8" fill={palette.ink} />
        <ellipse cx="134" cy="100" rx="6.5" ry="8" fill={palette.ink} />
        <circle cx="88.5" cy="97" r="2.3" fill={palette.facePlate} />
        <circle cx="136.5" cy="97" r="2.3" fill={palette.facePlate} />
      </g>
    );
  }

  if (emotion === 'alert') {
    return (
      <g>
        <circle cx="86" cy="100" r="8" fill={palette.accent} />
        <circle cx="134" cy="100" r="8" fill={palette.accent} />
        <circle cx="88" cy="97.5" r="2.6" fill="#FFFFFF" />
        <circle cx="136" cy="97.5" r="2.6" fill="#FFFFFF" />
      </g>
    );
  }

  if (emotion === 'daydream') {
    return (
      <g>
        <g stroke={palette.ink} strokeWidth="4" strokeLinecap="round" fill="none">
          <path d="M 76 96 Q 86 90 96 96" />
          <path d="M 124 96 Q 134 90 144 96" />
        </g>
        <circle cx="86" cy="101" r="3" fill={palette.ink} />
        <circle cx="134" cy="101" r="3" fill={palette.ink} />
      </g>
    );
  }

  if (emotion === 'bored') {
    return (
      <g>
        <g stroke={palette.ink} strokeWidth="4" strokeLinecap="round" fill="none">
          <line x1="78" y1="96" x2="94" y2="96" />
          <line x1="126" y1="96" x2="142" y2="96" />
        </g>
        <circle cx="86" cy="103" r="3" fill={palette.ink} />
        <circle cx="134" cy="103" r="3" fill={palette.ink} />
      </g>
    );
  }

  // idle / listening（及默认）
  const big = emotion === 'listening';
  return (
    <g className="animate-avatar-blink">
      <ellipse cx="86" cy="100" rx={big ? 7.5 : 6.5} ry={big ? 9 : 8} fill={palette.ink} />
      <ellipse cx="134" cy="100" rx={big ? 7.5 : 6.5} ry={big ? 9 : 8} fill={palette.ink} />
      <circle cx="88.5" cy="97" r="2.3" fill={palette.facePlate} />
      <circle cx="136.5" cy="97" r="2.3" fill={palette.facePlate} />
    </g>
  );
}

function Mouth({
  emotion,
  palette,
  isSpeaking,
}: {
  emotion: AvatarEmotion;
  palette: VariantPalette;
  isSpeaking: boolean;
}) {
  if (isSpeaking) {
    return (
      <motion.ellipse
        cx="110"
        cy="122"
        rx="8"
        ry="6"
        fill={palette.accent}
        animate={{ ry: [2.5, 7, 3.5, 6.5, 2.5] }}
        transition={{ duration: 0.45, repeat: Infinity }}
      />
    );
  }

  const stroke = {
    stroke: palette.ink,
    strokeWidth: 3.6,
    strokeLinecap: 'round' as const,
    fill: 'none' as const,
  };

  switch (emotion) {
    case 'happy':
    case 'affectionate':
      return <path d="M 98 119 Q 110 131 122 119" {...stroke} />;
    case 'shy':
      return (
        <path
          d="M 103 121 Q 110 126 117 121"
          stroke={palette.ink}
          strokeWidth={3.2}
          strokeLinecap="round"
          fill="none"
        />
      );
    case 'sad':
      return <path d="M 101 128 Q 110 120 119 128" {...stroke} />;
    case 'angry':
      return <path d="M 100 124 L 120 121" {...stroke} />;
    case 'surprised':
      return <circle cx="110" cy="123" r="7" fill={palette.accent} />;
    case 'worried':
      return <path d="M 104 124 Q 110 121 116 124" {...stroke} />;
    case 'sleepy':
      return <circle cx="110" cy="123" r="3" fill={palette.ink} />;
    case 'proud':
      return <path d="M 100 120 Q 110 128 122 119" {...stroke} />;
    case 'curious':
      return <circle cx="110" cy="122" r="4.5" fill={palette.accent} />;
    case 'listening':
      return <circle cx="110" cy="122" r="4.5" fill={palette.accent} />;
    case 'thinking':
      return (
        <path
          d="M 103 122 Q 110 119 117 122"
          stroke={palette.ink}
          strokeWidth={3.2}
          strokeLinecap="round"
          fill="none"
        />
      );
    case 'alert':
      return <rect x="102" y="117" width="16" height="9" rx="4.5" fill={palette.accent} />;
    case 'busy':
      return <ellipse cx="110" cy="122" rx="4" ry="2.6" fill={palette.ink} />;
    case 'daydream':
      return <circle cx="110" cy="122" r="3.5" fill={palette.ink} />;
    case 'bored':
      return <path d="M 101 124 Q 110 127 119 124" {...stroke} />;
    default:
      return (
        <path
          d="M 101 120 Q 110 126 119 120"
          stroke={palette.ink}
          strokeWidth={3.4}
          strokeLinecap="round"
          fill="none"
        />
      );
  }
}

function FloatingIndicators({ emotion, palette }: { emotion: AvatarEmotion; palette: VariantPalette }) {
  if (emotion === 'affectionate') {
    return (
      <motion.path
        d="M 174 44 C 174 39, 167 39, 167 44 C 167 49, 174 53, 174 55 C 174 53, 181 49, 181 44 C 181 39, 174 39, 174 44 Z"
        fill={palette.accent}
        animate={{ y: [0, -6, 0], opacity: [0.75, 1, 0.75] }}
        transition={{ duration: 1.8, repeat: Infinity }}
      />
    );
  }

  if (emotion === 'shy') {
    return (
      <motion.g
        animate={{ opacity: [0.4, 0.9, 0.4] }}
        transition={{ duration: 1.4, repeat: Infinity }}
      >
        <path
          d="M 176 48 C 176 44, 170 44, 170 48 C 170 52, 176 55, 176 57 C 176 55, 182 52, 182 48 C 182 44, 176 44, 176 48 Z"
          fill={palette.blush}
          opacity={0.85}
        />
      </motion.g>
    );
  }

  if (emotion === 'sad') {
    return (
      <motion.path
        d="M 132 52 q 4 7 0 11 q -4 -4 0 -11"
        fill={palette.accent}
        animate={{ y: [0, 5, 0], opacity: [0.7, 1, 0.7] }}
        transition={{ duration: 1.6, repeat: Infinity }}
      />
    );
  }

  if (emotion === 'angry') {
    return (
      <motion.g stroke={palette.accent} strokeWidth="4" strokeLinecap="round" animate={{ rotate: [0, 12, -12, 0] }} transition={{ duration: 0.8, repeat: Infinity }} style={{ originX: '176px', originY: '48px' }}>
        <line x1="170" y1="44" x2="182" y2="52" />
        <line x1="182" y1="44" x2="170" y2="52" />
      </motion.g>
    );
  }

  if (emotion === 'surprised') {
    return (
      <motion.g
        animate={{ y: [0, -7, 0], scale: [1, 1.15, 1] }}
        transition={{ duration: 0.9, repeat: Infinity }}
        style={{ originX: '176px', originY: '46px' }}
      >
        <text x="174" y="50" fill={palette.accent} fontSize="24" fontWeight="700" fontFamily="sans-serif">!</text>
      </motion.g>
    );
  }

  if (emotion === 'worried') {
    return (
      <motion.path
        d="M 172 46 q 4 6 0 9 q -4 -3 0 -9"
        fill={palette.accent}
        animate={{ y: [0, 4, 0], opacity: [0.6, 1, 0.6] }}
        transition={{ duration: 1.5, repeat: Infinity }}
      />
    );
  }

  if (emotion === 'sleepy') {
    return (
      <motion.g
        fill={palette.ink}
        animate={{ opacity: [0.35, 1, 0.35] }}
        transition={{ duration: 1.8, repeat: Infinity }}
      >
        <text x="164" y="48" fontSize="15" fontWeight="700" fontFamily="sans-serif">z</text>
        <text x="178" y="38" fontSize="11" fontWeight="700" fontFamily="sans-serif">z</text>
      </motion.g>
    );
  }

  if (emotion === 'proud') {
    return (
      <motion.path
        d="M 178 44 L 180 50 L 186 51 L 181 55 L 183 61 L 178 58 L 173 61 L 175 55 L 170 51 L 176 50 Z"
        fill={palette.accent}
        animate={{ scale: [1, 1.2, 1], rotate: [0, 18, 0] }}
        transition={{ duration: 1.4, repeat: Infinity }}
      />
    );
  }

  if (emotion === 'curious') {
    return (
      <motion.g
        animate={{ y: [0, -5, 0], rotate: [0, 8, -8, 0] }}
        transition={{ duration: 1.3, repeat: Infinity }}
        style={{ originX: '176px', originY: '46px' }}
      >
        <text x="173" y="50" fill={palette.accent} fontSize="24" fontWeight="700" fontFamily="sans-serif">?</text>
      </motion.g>
    );
  }

  if (emotion === 'thinking') {
    return (
      <g fill={palette.accent}>
        <motion.circle cx="166" cy="54" r="3.2" animate={{ opacity: [0.3, 1, 0.3] }} transition={{ duration: 1.2, repeat: Infinity, delay: 0 }} />
        <motion.circle cx="176" cy="45" r="4.2" animate={{ opacity: [0.3, 1, 0.3] }} transition={{ duration: 1.2, repeat: Infinity, delay: 0.25 }} />
        <motion.circle cx="188" cy="35" r="5.2" animate={{ opacity: [0.3, 1, 0.3] }} transition={{ duration: 1.2, repeat: Infinity, delay: 0.5 }} />
      </g>
    );
  }

  if (emotion === 'busy') {
    return (
      <motion.g
        animate={{ rotate: 360 }}
        transition={{ duration: 1.1, repeat: Infinity, ease: 'linear' }}
        style={{ originX: '178px', originY: '45px' }}
      >
        <circle
          cx="178"
          cy="45"
          r="9"
          fill="none"
          stroke={palette.accent}
          strokeWidth="3.5"
          strokeLinecap="round"
          strokeDasharray="40 16"
        />
      </motion.g>
    );
  }

  if (emotion === 'daydream') {
    return (
      <motion.g
        fill={palette.accent}
        animate={{ y: [0, -5, 0], opacity: [0.55, 0.95, 0.55] }}
        transition={{ duration: 2.6, repeat: Infinity, ease: 'easeInOut' }}
      >
        <circle cx="172" cy="45" r="6" />
        <circle cx="180" cy="41" r="8" />
        <circle cx="188" cy="46" r="5" />
      </motion.g>
    );
  }

  if (emotion === 'bored') {
    return (
      <motion.g
        fill={palette.ink}
        animate={{ y: [0, 4, 0], opacity: [0.35, 0.7, 0.35] }}
        transition={{ duration: 2.8, repeat: Infinity }}
      >
        <circle cx="170" cy="46" r="2.2" />
        <circle cx="178" cy="46" r="2.2" />
        <circle cx="186" cy="46" r="2.2" />
      </motion.g>
    );
  }

  return null;
}

export function VirtualAvatar({
  emotion,
  variant,
  isSpeaking = false,
  size = 'lg',
}: VirtualAvatarProps) {
  const palette = PALETTES[variant];
  const dimensionClass =
    size === 'sm' ? 'w-28 h-28' : size === 'md' ? 'w-40 h-40' : 'w-52 h-52';

  const bodyMotion =
    emotion === 'happy'
      ? { y: [0, -7, 0], rotate: [0, -2, 2, 0] }
      : emotion === 'listening'
        ? { y: [0, -3, 0], rotate: [0, 3, 0] }
        : emotion === 'thinking'
          ? { y: [0, -4, 0], rotate: [0, -4, -2, 0] }
          : emotion === 'alert'
            ? { x: [0, -4, 4, -3, 3, 0] }
            : emotion === 'affectionate'
              ? { y: [0, -4, 0], scale: [1, 1.025, 1] }
              : emotion === 'shy'
                ? { x: [0, -3, 3, -2, 0], rotate: [0, -3, 3, 0] }
                : emotion === 'sad'
                  ? { y: [0, 4, 0] }
                  : emotion === 'angry'
                    ? { x: [0, -3, 3, -3, 3, 0] }
                    : emotion === 'surprised'
                      ? { y: [0, -8, 0], scale: [1, 1.05, 1] }
                      : emotion === 'worried'
                        ? { x: [0, -1.5, 1.5, -1.5, 1.5, 0] }
                        : emotion === 'sleepy'
                          ? { rotate: [0, -4, 0], y: [0, 2, 0] }
                          : emotion === 'proud'
                            ? { y: [0, -6, 0], scale: [1, 1.04, 1] }
                            : emotion === 'curious'
                              ? { rotate: [0, -6, 0] }
                              : emotion === 'busy'
                                ? { x: [0, -1.5, 1.5, 0], y: [0, -2, 0] }
                                : emotion === 'daydream'
                                  ? { rotate: [0, -3, 0], y: [0, -3, 0] }
                                  : emotion === 'bored'
                                    ? { rotate: [0, -2.5, 0], y: [0, 2, 0] }
                                    : { y: [0, -4, 0] };

  const bodyDuration =
    emotion === 'alert' || emotion === 'angry'
      ? 0.6
      : emotion === 'busy'
        ? 0.9
        : emotion === 'surprised'
          ? 0.7
          : emotion === 'happy' || emotion === 'shy' || emotion === 'curious' || emotion === 'proud'
            ? 1.4
            : emotion === 'sleepy' || emotion === 'sad' || emotion === 'daydream' || emotion === 'bored'
              ? 3.6
              : 3.2;

  return (
    <div
      className={`relative flex items-center justify-center select-none ${dimensionClass}`}
      data-testid="virtual-avatar"
      data-emotion={emotion}
      data-variant={variant}
    >
      {/* Active listening / alert acoustic halo */}
      {(emotion === 'listening' || emotion === 'alert' || isSpeaking) && (
        <span
          aria-hidden="true"
          className="absolute inset-2 rounded-full border-2 animate-ripple-ring pointer-events-none"
          style={{ borderColor: palette.accent }}
        />
      )}

      <motion.div
        animate={bodyMotion}
        transition={{ duration: bodyDuration, repeat: Infinity, ease: 'easeInOut' }}
        className="w-full h-full flex items-center justify-center"
      >
        <svg
          viewBox="0 0 220 220"
          className="w-full h-full overflow-visible"
          role="img"
          aria-label={`桌面助手虚拟形象，当前表情：${emotion}`}
        >
          {/* Ground soft shadow */}
          <ellipse cx="110" cy="196" rx="54" ry="10" fill={palette.halo} />

          {/* Top acoustic antenna / sprout */}
          <motion.g
            animate={
              emotion === 'listening' || emotion === 'alert'
                ? { rotate: [-6, 6, -6] }
                : { rotate: [0, 2, 0] }
            }
            transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }}
            style={{ originX: '110px', originY: '48px' }}
          >
            <line x1="110" y1="48" x2="110" y2="25" stroke={palette.shellStroke} strokeWidth="4" strokeLinecap="round" />
            <circle cx="110" cy="21" r="7" fill={palette.accent} />
          </motion.g>

          {/* Left & Right Ear / Speaker Pods */}
          <motion.g
            animate={
              emotion === 'listening'
                ? { y: -4, rotate: -6 }
                : emotion === 'shy'
                  ? { rotate: -8 }
                  : emotion === 'happy'
                    ? { y: -2, rotate: -3 }
                    : { y: 0, rotate: 0 }
            }
            transition={{ duration: 0.25 }}
            style={{ originX: '48px', originY: '108px' }}
          >
            <rect x="28" y="84" width="22" height="46" rx="11" fill={palette.earFill} />
            <line x1="39" y1="96" x2="39" y2="118" stroke="#FFFFFF" strokeOpacity="0.45" strokeWidth="2.5" strokeLinecap="round" />
          </motion.g>

          <motion.g
            animate={
              emotion === 'listening'
                ? { y: -4, rotate: 6 }
                : emotion === 'shy'
                  ? { rotate: 8 }
                  : emotion === 'happy'
                    ? { y: -2, rotate: 3 }
                    : { y: 0, rotate: 0 }
            }
            transition={{ duration: 0.25 }}
            style={{ originX: '172px', originY: '108px' }}
          >
            <rect x="170" y="84" width="22" height="46" rx="11" fill={palette.earFill} />
            <line x1="181" y1="96" x2="181" y2="118" stroke="#FFFFFF" strokeOpacity="0.45" strokeWidth="2.5" strokeLinecap="round" />
          </motion.g>

          {/* Outer head / desk companion shell */}
          <rect
            x="44"
            y="48"
            width="132"
            height="118"
            rx={variant === 'hardware' ? '26' : '44'}
            fill={palette.shell}
            stroke={palette.shellStroke}
            strokeWidth="3"
          />

          {/* Inner face visor / plate */}
          <rect
            x="58"
            y="66"
            width="104"
            height="78"
            rx={variant === 'hardware' ? '14' : '28'}
            fill={palette.facePlate}
          />

          {/* Cheek blush */}
          {BLUSH_EMOTIONS.includes(emotion) && (
            <g opacity={emotion === 'affectionate' || emotion === 'shy' ? 0.85 : 0.45}>
              <ellipse cx="77" cy="117" rx="8" ry="4.5" fill={palette.blush} />
              <ellipse cx="143" cy="117" rx="8" ry="4.5" fill={palette.blush} />
            </g>
          )}

          <Eyes emotion={emotion} palette={palette} />

          <Mouth emotion={emotion} palette={palette} isSpeaking={isSpeaking} />

          {/* Little friendly desk base / waving hands */}
          <motion.g
            animate={
              emotion === 'happy' || emotion === 'affectionate' || emotion === 'proud'
                ? { rotate: [0, -18, 0] }
                : { rotate: 0 }
            }
            transition={{
              duration: 0.9,
              repeat: emotion === 'happy' || emotion === 'affectionate' || emotion === 'proud' ? Infinity : 0,
              ease: 'easeInOut',
            }}
            style={{ originX: '46px', originY: '150px' }}
          >
            <path d="M 46 150 Q 28 140 24 128" stroke={palette.shellStroke} strokeWidth="7" strokeLinecap="round" fill="none" />
          </motion.g>
          <path d="M 174 150 Q 190 146 192 158" stroke={palette.shellStroke} strokeWidth="7" strokeLinecap="round" fill="none" />

          {/* Compact desk stand foot */}
          <rect x="78" y="166" width="64" height="14" rx="7" fill={palette.shell} stroke={palette.shellStroke} strokeWidth="2.5" />

          <FloatingIndicators emotion={emotion} palette={palette} />
        </svg>
      </motion.div>
    </div>
  );
}
