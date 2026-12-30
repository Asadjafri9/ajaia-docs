import { getInitials } from '../utils/formatters';

interface AvatarProps {
  name: string;
  color: string;
  size?: 'xs' | 'sm' | 'sidebar' | 'md' | 'lg';
}

const SIZE_CLASSES: Record<NonNullable<AvatarProps['size']>, string> = {
  xs: 'h-5 w-5 text-[10px]',
  sm: 'h-7 w-7 text-[10.5px]',
  sidebar: 'h-[26px] w-[26px] text-[10px]',
  md: 'h-[34px] w-[34px] text-xs',
  lg: 'h-10 w-10 text-sm',
};

const EDITORIAL_COLOR_MAP: Record<string, string> = {
  '#2563EB': '#1A1918', // Charcoal Ink
  '#059669': '#C45335', // Terracotta
  '#7C3AED': '#3D6354', // Muted Pine
  '#D97706': '#7A6352', // Warm Umber
};

export function Avatar({ name, color, size = 'md' }: AvatarProps) {
  const normalized = (color || '').toUpperCase();
  const resolvedColor = EDITORIAL_COLOR_MAP[normalized] || color || '#1A1918';

  return (
    <span
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-semibold text-[#FCFBF8] select-none tracking-tight ${SIZE_CLASSES[size]}`}
      style={{ backgroundColor: resolvedColor }}
      title={name}
      aria-hidden="true"
    >
      {getInitials(name)}
    </span>
  );
}
