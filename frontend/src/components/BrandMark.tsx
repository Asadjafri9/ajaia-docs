interface BrandMarkProps {
  size?: 'sm' | 'md';
}

export function BrandMark({ size = 'md' }: BrandMarkProps) {
  const dim = size === 'sm' ? 'h-7 w-7' : 'h-8 w-8';
  const svgDim = size === 'sm' ? 16 : 18;

  return (
    <div
      aria-hidden="true"
      className={`${dim} relative flex items-center justify-center rounded-lg bg-[#1A1918] text-[#FCFBF8] shadow-[0_1px_2px_rgba(26,25,24,0.16)] overflow-hidden shrink-0`}
    >
      <svg
        width={svgDim}
        height={svgDim}
        viewBox="0 0 18 18"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
      >
        <path
          d="M4 2.75H10.5L14 6.25V14.5C14 15.0523 13.5523 15.5 13 15.5H4.5C3.94772 15.5 3.5 15.0523 3.5 14.5V3.25C3.5 2.97386 3.72386 2.75 4 2.75Z"
          stroke="#FCFBF8"
          strokeWidth="1.35"
        />
        <path
          d="M10.25 2.75V6.5H14"
          stroke="#C45335"
          strokeWidth="1.45"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
        <path
          d="M6 9.5H11.5M6 12.25H9.75"
          stroke="#FCFBF8"
          strokeWidth="1.35"
          strokeLinecap="round"
        />
      </svg>
    </div>
  );
}
