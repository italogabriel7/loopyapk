import styles from './SegmentedTabs.module.css';

interface Props<T extends string> {
  items: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}

export function SegmentedTabs<T extends string>({ items, value, onChange }: Props<T>) {
  return (
    <div className={styles.tabs} role="tablist">
      {items.map((it) => (
        <button
          key={it.value}
          role="tab"
          aria-selected={it.value === value}
          className={`${styles.tab} ${it.value === value ? styles.on : ''}`}
          onClick={() => onChange(it.value)}
        >
          {it.label}
        </button>
      ))}
    </div>
  );
}
