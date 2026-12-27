interface IconProps {
  name: string;
  filled?: boolean;
  className?: string;
}

export function Icon({ name, filled = false, className = 'text-[20px]' }: IconProps) {
  return (
    <span
      className={`material-symbols-outlined${filled ? ' is-filled' : ''} ${className}`}
      aria-hidden="true"
    >
      {name}
    </span>
  );
}
