import type { ComponentPropsWithoutRef, ElementType } from 'react';

type Props<T extends ElementType> = { as?: T } & ComponentPropsWithoutRef<T>;

/** Superfície padrão: fundo --surface, raio --radius-card, padding --pad-card (classe global .card). */
export function Card<T extends ElementType = 'section'>({ as, className, ...rest }: Props<T>) {
  const Tag: ElementType = as ?? 'section';
  return <Tag className={`card${className ? ` ${className}` : ''}`} {...rest} />;
}
