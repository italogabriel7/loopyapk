import type { ComponentPropsWithoutRef, ElementType } from 'react';

type Props<T extends ElementType> = { as?: T; variant?: 'default' | 'active' | 'outline' } & ComponentPropsWithoutRef<T>;

/** Superfície padrão: --surface, borda --border, raio --r-lg, padding --sp-4 (classe global .card). */
export function Card<T extends ElementType = 'section'>({ as, variant = 'default', className, ...rest }: Props<T>) {
  const Tag: ElementType = as ?? 'section';
  const v = variant === 'default' ? '' : ` card--${variant}`;
  return <Tag className={`card${v}${className ? ` ${className}` : ''}`} {...rest} />;
}
