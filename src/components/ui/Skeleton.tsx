import s from './primitives.module.css';

/** Bloco de carregamento (shimmer discreto; parado com movimento reduzido). */
export function Skeleton({ width = '100%', height = 16, radius }: { width?: number | string; height?: number | string; radius?: number }) {
  return <span className={s.skeleton} style={{ width, height, borderRadius: radius }} aria-hidden />;
}

/** Lista de cards em carregamento. */
export function SkeletonCards({ count = 3, height = 72 }: { count?: number; height?: number }) {
  return (
    <div className="stack" aria-busy="true" aria-label="Carregando">
      {Array.from({ length: count }, (_, i) => (
        <Skeleton key={i} height={height} radius={20} />
      ))}
    </div>
  );
}
