import React, { useMemo, useRef, useState, useEffect } from 'react';
import { MapPin, Plus, ChevronDown } from 'lucide-react';
import { useApp } from '../context/AppContext';
import { normalizeLocationName } from '../utils/calculations';

interface LocationAutocompleteProps {
  id?: string;
  label: string;
  value: string;
  onChange: (val: string) => void;
  placeholder?: string;
  required?: boolean;
  disabled?: boolean;
}

export const LocationAutocomplete: React.FC<LocationAutocompleteProps> = ({
  id,
  label,
  value,
  onChange,
  placeholder = 'Search or type site/building...',
  required,
  disabled,
}) => {
  const { locations, addLocation, addToast } = useApp();
  const [open, setOpen] = useState(false);
  const [adding, setAdding] = useState(false);
  const containerRef = useRef<HTMLDivElement>(null);

  const activeLocations = useMemo(
    () => locations.filter((l) => l.isActive).sort((a, b) => a.name.localeCompare(b.name)),
    [locations]
  );

  const filtered = useMemo(() => {
    const q = value.trim().toLowerCase();
    if (!q) return activeLocations.slice(0, 20);
    return activeLocations.filter((l) => l.name.toLowerCase().includes(q)).slice(0, 20);
  }, [activeLocations, value]);

  const exactExists = useMemo(() => {
    const norm = normalizeLocationName(value);
    if (!norm) return true;
    return activeLocations.some((l) => l.normalizedName === norm);
  }, [activeLocations, value]);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpen(false);
      }
    };
    document.addEventListener('mousedown', onDocClick);
    return () => document.removeEventListener('mousedown', onDocClick);
  }, []);

  const handleInlineAdd = async () => {
    const clean = value.trim();
    if (!clean || adding) return;
    setAdding(true);
    const res = await addLocation(clean);
    setAdding(false);
    if (res.ok && res.location) {
      onChange(res.location.name);
      addToast({
        title: 'Location added to Master',
        description: res.location.name,
        type: 'success',
      });
      setOpen(false);
    } else if (res.error) {
      addToast({ title: 'Could not add location', description: res.error, type: 'error' });
    }
  };

  return (
    <div ref={containerRef} className="relative">
      <label
        htmlFor={id}
        className="block text-xs font-medium text-slate-700 dark:text-slate-300 mb-1.5"
      >
        {label}
        {required && <span className="text-[#E4002B] ml-0.5">*</span>}
      </label>
      <div className="relative">
        <input
          id={id}
          type="text"
          value={value}
          disabled={disabled}
          onFocus={() => setOpen(true)}
          onChange={(e) => {
            onChange(e.target.value);
            setOpen(true);
          }}
          placeholder={placeholder}
          autoComplete="off"
          className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 pr-9 text-sm text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:border-[#E4002B] focus:outline-none focus:ring-2 focus:ring-[#E4002B]/20 disabled:opacity-60"
        />
        <button
          type="button"
          tabIndex={-1}
          disabled={disabled}
          onClick={() => setOpen((o) => !o)}
          className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
        >
          <ChevronDown className="w-4 h-4" />
        </button>
      </div>

      {open && !disabled && (
        <div className="absolute z-40 mt-1 w-full rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 shadow-lg max-h-60 overflow-y-auto">
          {filtered.map((loc) => (
            <button
              key={loc.id}
              type="button"
              onClick={() => {
                onChange(loc.name);
                setOpen(false);
              }}
              className="w-full flex items-center gap-2 px-3 py-2 text-left text-sm text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
            >
              <MapPin className="w-3.5 h-3.5 text-slate-400 shrink-0" />
              <span className="truncate">{loc.name}</span>
            </button>
          ))}

          {!exactExists && value.trim().length > 0 && (
            <button
              type="button"
              onClick={handleInlineAdd}
              disabled={adding}
              className="w-full flex items-center gap-2 px-3 py-2.5 text-left text-sm font-medium text-[#E4002B] bg-red-50/70 dark:bg-red-950/30 hover:bg-red-50 dark:hover:bg-red-950/50 border-t border-slate-200 dark:border-slate-800 transition-colors"
            >
              <Plus className="w-4 h-4 shrink-0" />
              <span className="truncate">Add &ldquo;{value.trim()}&rdquo; as new location</span>
            </button>
          )}

          {filtered.length === 0 && exactExists && (
            <div className="px-3 py-3 text-xs text-slate-500">No matching locations</div>
          )}
        </div>
      )}
    </div>
  );
};
