import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';
import styles from './StatCard.module.css';

interface Props {
  title: string;
  icon: LucideIcon;
  iconColor: string;
  value: ReactNode;
  subtitle?: ReactNode;
  trailing?: ReactNode;
  onClick?: () => void;
  children?: ReactNode;
}

export function StatCard({ title, icon: Icon, iconColor, value, subtitle, trailing, onClick, children }: Props) {
  const Tag = onClick ? 'button' : 'section';
  return (
    <Tag className={`card ${styles.card}`} onClick={onClick}>
      <div className={styles.head}>
        <span className={styles.icon} style={{ color: iconColor }}>
          <Icon size={18} aria-hidden />
        </span>
        <span className="label">{title}</span>
      </div>
      <div className={styles.main}>
        <div className={styles.text}>
          <div className="title-lg num">{value}</div>
          {subtitle && <div className="label">{subtitle}</div>}
        </div>
        {trailing}
      </div>
      {children}
    </Tag>
  );
}
