'use client';

import React, { useState, useMemo, useEffect, useRef } from 'react';
import { Search, X, CornerDownLeft } from 'lucide-react';

/**
 * Microsoft 365 "Tell Me what you want to do" command palette (Alt+Q).
 * Works across LabSheet, LabDocs, and LabSlides cleanly.
 */
export default function OfficeCommandPaletteModal({
    isOpen,
    isDark,
    appTitle = 'Office App',
    commands = [],
    onClose
}) {
    const [query, setQuery] = useState('');
    const [activeIdx, setActiveIdx] = useState(0);
    const inputRef = useRef(null);

    useEffect(() => {
        if (isOpen) {
            setQuery('');
            setActiveIdx(0);
            requestAnimationFrame(() => inputRef.current?.focus());
        }
    }, [isOpen]);

    const filtered = useMemo(() => {
        const q = query.trim().toLowerCase();
        const available = commands.filter((c) => !c.disabled);
        if (!q) return available.slice(0, 40);
        return available.filter((c) => {
            const hay = `${c.label} ${c.category || ''} ${c.keywords || ''}`.toLowerCase();
            return hay.includes(q);
        }).slice(0, 40);
    }, [commands, query]);

    if (!isOpen) return null;

    const clampedIdx = Math.max(0, Math.min(activeIdx, Math.max(0, filtered.length - 1)));

    const executeItem = (item) => {
        if (!item) return;
        onClose?.();
        setTimeout(() => item.onRun?.(), 10);
    };

    return (
        <div
            className="fixed inset-0 z-[140] bg-slate-950/55 backdrop-blur-xs flex items-start justify-center pt-20 p-4"
            onClick={onClose}
        >
            <div
                onClick={(e) => e.stopPropagation()}
                onKeyDown={(e) => {
                    if (e.key === 'Escape') {
                        e.stopPropagation();
                        onClose?.();
                    } else if (e.key === 'ArrowDown' && filtered.length > 0) {
                        e.preventDefault();
                        setActiveIdx((i) => (i + 1) % filtered.length);
                    } else if (e.key === 'ArrowUp' && filtered.length > 0) {
                        e.preventDefault();
                        setActiveIdx((i) => (i - 1 + filtered.length) % filtered.length);
                    } else if (e.key === 'Enter' && filtered[clampedIdx]) {
                        e.preventDefault();
                        executeItem(filtered[clampedIdx]);
                    }
                }}
                className={`w-full max-w-xl rounded-2xl border shadow-2xl overflow-hidden text-xs ${
                    isDark ? 'bg-slate-900 border-slate-700 text-slate-100' : 'bg-white border-slate-200 text-slate-800'
                }`}
            >
                <div className="px-3.5 py-2.5 border-b border-slate-200 dark:border-slate-800 flex items-center gap-2.5">
                    <Search size={15} className="text-emerald-500 shrink-0" />
                    <input
                        ref={inputRef}
                        type="text"
                        value={query}
                        onChange={(e) => { setQuery(e.target.value); setActiveIdx(0); }}
                        placeholder={`Tell me what you want to do in ${appTitle}...`}
                        className="flex-1 bg-transparent text-xs sm:text-sm focus:outline-none"
                    />
                    <span className="hidden sm:inline text-[10px] font-mono opacity-50 px-1.5 py-0.5 rounded bg-slate-500/15">Alt+Q</span>
                    <button type="button" onClick={onClose}><X size={15} /></button>
                </div>

                <div className="max-h-80 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800/80">
                    {filtered.length === 0 ? (
                        <div className="py-10 text-center opacity-60">No matching commands found</div>
                    ) : (
                        filtered.map((cmd, idx) => (
                            <button
                                key={cmd.id}
                                type="button"
                                onMouseEnter={() => setActiveIdx(idx)}
                                onClick={() => executeItem(cmd)}
                                className={`w-full px-3.5 py-2.5 text-left flex items-center justify-between gap-3 transition ${
                                    idx === clampedIdx
                                        ? isDark ? 'bg-emerald-950/60 text-emerald-300' : 'bg-emerald-50 text-emerald-800'
                                        : ''
                                }`}
                            >
                                <div className="min-w-0">
                                    <div className="font-semibold truncate">{cmd.label}</div>
                                    {cmd.category && (
                                        <div className="text-[10px] opacity-60">{cmd.category}</div>
                                    )}
                                </div>
                                <div className="flex items-center gap-2 shrink-0">
                                    {cmd.shortcut && (
                                        <span className="px-1.5 py-0.5 rounded bg-slate-500/15 font-mono text-[10px]">
                                            {cmd.shortcut}
                                        </span>
                                    )}
                                    {idx === clampedIdx && <CornerDownLeft size={12} className="text-emerald-500" />}
                                </div>
                            </button>
                        ))
                    )}
                </div>
            </div>
        </div>
    );
}
