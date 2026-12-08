import { Search, X } from 'lucide-react';
import s from './primitives.module.css';

interface Props {
  value: string;
  onChange: (v: string) => void;
  placeholder: string;
  label?: string;
}

/** Campo de busca: lupa à esquerda e botão de limpar. */
export function SearchInput({ value, onChange, placeholder, label }: Props) {
  return (
    <div className={s.search} role="search">
      <Search size={18} className={s.searchIcon} aria-hidden />
      <input
        className={`input ${s.searchInput}`}
        type="search"
        enterKeyHint="search"
        placeholder={placeholder}
        aria-label={label ?? placeholder}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      />
      {value && (
        <button type="button" className={`icon-btn ${s.searchClear}`} aria-label="Limpar busca" onClick={() => onChange('')}>
          <X size={18} aria-hidden />
        </button>
      )}
    </div>
  );
}
