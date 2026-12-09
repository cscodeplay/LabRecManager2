'use client';

import React, { useState, useRef, useEffect } from 'react';
import { Check, X, Sparkles, ChevronDown, Sigma } from 'lucide-react';
import {
    getMatchingFormulaSuggestions,
    getActiveFormulaFunctionHelp,
    tokenizeFormulaParentheses
} from '../utils/sheetHelpers';

/**
 * Spreadsheet Formula Bar with Name Box (cell / named range jumper),
 * context-aware Formula Autocomplete + Syntax Documentation Card (when focused
 * in the bar), and live caret reporting for grid point-and-click references.
 */
export default function FormulaBar({
    isDark,
    canEdit,
    selectedCell,
    namedRanges = {},
    formulaInput,
    isEditingCell,
    activeAutoFilter,
    onFormulaInputChange,
    onFormulaCaretChange,
    onFormulaKeyDown,
    onCommitFormula,
    onCancelFormula,
    onJumpToTarget,
    onFocusFormula,
    onBlurFormula,
    onAutoSum,
    onToggleOfficeIntel,
    onToggleLabIntel,
    nameBoxInputRef,
    formulaInputRef
}) {
    const [nameBoxText, setNameBoxText] = useState(selectedCell || 'A1');
    const [namedMenuOpen, setNamedMenuOpen] = useState(false);
    const [isBarFocused, setIsBarFocused] = useState(false);
    const [caretPos, setCaretPos] = useState(null);
    const [scrollLeft, setScrollLeft] = useState(0);
    const [activeSugIdx, setActiveSugIdx] = useState(0);
    const [hoveredSugIdx, setHoveredSugIdx] = useState(null);
    const namedRef = useRef(null);

    useEffect(() => {
        setNameBoxText(selectedCell || 'A1');
    }, [selectedCell]);

    useEffect(() => {
        if (!namedMenuOpen) return undefined;
        const onDocDown = (e) => {
            if (namedRef.current && !namedRef.current.contains(e.target)) {
                setNamedMenuOpen(false);
            }
        };
        document.addEventListener('mousedown', onDocDown);
        return () => document.removeEventListener('mousedown', onDocDown);
    }, [namedMenuOpen]);

    const namedEntries = Object.entries(namedRanges || {});

    // Show Formula Bar dropdown ONLY when Formula Bar has focus (inline cell editing uses anchored cell popup)
    const formulaSuggestions = isBarFocused && canEdit && !isEditingCell
        ? getMatchingFormulaSuggestions(formulaInput, caretPos)
        : [];
    const activeFuncHelp = isBarFocused && canEdit && !isEditingCell && formulaSuggestions.length === 0
        ? getActiveFormulaFunctionHelp(formulaInput, caretPos)
        : null;

    useEffect(() => {
        setActiveSugIdx(0);
        setHoveredSugIdx(null);
    }, [formulaSuggestions.length, formulaInput]);

    const insertSuggestion = (item) => {
        const raw = String(formulaInput || '');
        const pos = typeof caretPos === 'number' ? caretPos : raw.length;
        const before = raw.slice(0, pos);
        const after = raw.slice(pos);
        const tokenMatch = before.match(/(?:^=|[(\,+\-*\/^&<>=;]\s*)([A-Za-z][A-Za-z0-9_.]{0,18})$/);
        let nextVal = raw;
        let nextCaret = pos;
        if (tokenMatch) {
            const cutStart = before.length - tokenMatch[1].length;
            nextVal = `${before.slice(0, cutStart)}${item.name}(${after}`;
            nextCaret = cutStart + item.name.length + 1;
        } else {
            nextVal = `=${item.name}(`;
            nextCaret = nextVal.length;
        }
        onFormulaInputChange(nextVal, nextCaret);
        setCaretPos(nextCaret);
        onFormulaCaretChange?.(nextCaret);
        setTimeout(() => {
            if (formulaInputRef?.current) {
                formulaInputRef.current.focus();
                try {
                    formulaInputRef.current.setSelectionRange(nextCaret, nextCaret);
                } catch {}
            }
        }, 0);
    };

    const handleNameSubmit = (e) => {
        e.preventDefault();
        const trimmed = nameBoxText.trim();
        if (!trimmed) {
            setNameBoxText(selectedCell);
            return;
        }
        onJumpToTarget?.(trimmed);
    };

    const displayedItem = hoveredSugIdx !== null && formulaSuggestions[hoveredSugIdx]
        ? formulaSuggestions[hoveredSugIdx]
        : formulaSuggestions[activeSugIdx] || null;

    return (
        <div
            className={`px-2 py-1 border-b flex items-center gap-1.5 relative z-[50] shrink-0 ${
                isDark ? 'bg-slate-900 border-slate-800 text-slate-200' : 'bg-slate-50 border-slate-200 text-slate-800'
            }`}
        >
            {/* Name Box + Named Ranges Dropdown */}
            <div ref={namedRef} className="relative flex items-center shrink-0">
                <form onSubmit={handleNameSubmit} className="flex items-center">
                    <input
                        ref={nameBoxInputRef}
                        type="text"
                        value={nameBoxText}
                        onChange={(e) => setNameBoxText(e.target.value)}
                        onKeyDown={(e) => {
                            if (e.key === 'Escape') {
                                setNameBoxText(selectedCell);
                                e.currentTarget.blur();
                            }
                        }}
                        aria-label="Name box: enter cell, range, or named range"
                        title="Cell reference or Named Range (Enter to jump)"
                        className={`w-24 sm:w-28 px-2 py-1 text-xs font-mono font-semibold rounded-l-md border focus:outline-none focus:ring-1 focus:ring-emerald-500 ${
                            isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-white border-slate-300 text-slate-900'
                        }`}
                    />
                </form>
                <button
                    type="button"
                    aria-label="Named ranges list"
                    onClick={() => setNamedMenuOpen((v) => !v)}
                    className={`px-1 py-1.5 rounded-r-md border border-l-0 transition ${
                        isDark ? 'bg-slate-950 border-slate-700 hover:bg-slate-800 text-slate-400' : 'bg-white border-slate-300 hover:bg-slate-100 text-slate-500'
                    }`}
                    title="Jump to Named Range"
                >
                    <ChevronDown size={12} />
                </button>
                {namedMenuOpen && (
                    <div
                        className={`absolute left-0 top-full mt-1 w-56 rounded-xl border shadow-xl z-50 py-1 text-xs ${
                            isDark ? 'bg-slate-900 border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-800'
                        }`}
                    >
                        <div className="px-2.5 py-1 text-[10px] font-bold uppercase opacity-60">Named Ranges</div>
                        {namedEntries.length === 0 ? (
                            <div className="px-2.5 py-2 text-[11px] opacity-60">No named ranges yet. Add via Data → Named Ranges.</div>
                        ) : (
                            namedEntries.map(([name, range]) => (
                                <button
                                    key={name}
                                    type="button"
                                    onClick={() => {
                                        onJumpToTarget?.(name);
                                        setNamedMenuOpen(false);
                                    }}
                                    className={`w-full px-2.5 py-1.5 text-left flex items-center justify-between ${
                                        isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'
                                    }`}
                                >
                                    <span className="font-semibold text-emerald-500">{name}</span>
                                    <span className="font-mono text-[10px] opacity-60">{String(range)}</span>
                                </button>
                            ))
                        )}
                    </div>
                )}
            </div>

            {/* Commit / Cancel / fx */}
            <div className="flex items-center gap-0.5 shrink-0">
                {canEdit && (
                    <>
                        <button
                            type="button"
                            onMouseDown={(e) => { e.preventDefault(); onCancelFormula?.(); }}
                            aria-label="Cancel cell edit"
                            title="Cancel (Escape)"
                            className={`p-1 rounded transition ${isDark ? 'hover:bg-slate-800 text-slate-400' : 'hover:bg-slate-200 text-slate-500'}`}
                        >
                            <X size={13} />
                        </button>
                        <button
                            type="button"
                            onMouseDown={(e) => { e.preventDefault(); onCommitFormula?.(); }}
                            aria-label="Commit cell edit"
                            title="Commit (Enter)"
                            className={`p-1 rounded transition ${isDark ? 'hover:bg-slate-800 text-emerald-400' : 'hover:bg-slate-200 text-emerald-600'}`}
                        >
                            <Check size={13} />
                        </button>
                    </>
                )}
                <button
                    type="button"
                    onMouseDown={(e) => {
                        e.preventDefault();
                        if (canEdit) onAutoSum?.();
                    }}
                    aria-label="Insert SUM formula"
                    title="AutoSum (Alt+=)"
                    className={`px-1.5 py-0.5 rounded text-xs font-serif italic font-bold transition ${
                        isDark ? 'text-indigo-400 hover:bg-slate-800' : 'text-indigo-600 hover:bg-slate-200'
                    }`}
                >
                    <span className="inline-flex items-center gap-0.5">
                        <Sigma size={12} />
                        fx
                    </span>
                </button>
            </div>

            {/* Main Formula Input */}
            <div className="relative flex-1 min-w-0">
                {(() => {
                    const isFormulaStr = String(formulaInput || '').startsWith('=');
                    const parenInfo = isFormulaStr ? tokenizeFormulaParentheses(formulaInput, caretPos) : null;
                    const showParenOverlay = Boolean(parenInfo?.hasParens);
                    return (
                        <>
                            {showParenOverlay && (
                                <div
                                    aria-hidden="true"
                                    className={`pointer-events-none absolute inset-0 px-2.5 py-1 text-xs font-mono rounded-md border border-transparent overflow-hidden whitespace-pre flex items-center z-[1] ${
                                        isDark ? 'text-slate-100' : 'text-slate-900'
                                    }`}
                                >
                                    <div style={{ transform: `translateX(-${scrollLeft}px)` }} className="whitespace-pre">
                                        {parenInfo.tokens.map((tok, idx) => {
                                            if (tok.type === 'text') return <span key={idx}>{tok.text}</span>;
                                            return (
                                                <span
                                                    key={idx}
                                                    style={{
                                                        color: tok.color,
                                                        backgroundColor: tok.isActive ? tok.bg : 'transparent',
                                                        boxShadow: tok.isActive ? `0 0 0 1px ${tok.color}` : 'none',
                                                        borderRadius: '3px',
                                                        fontWeight: 700
                                                    }}
                                                >
                                                    {tok.text}
                                                </span>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}
                            <input
                                id="spreadsheet-formula-bar"
                                ref={formulaInputRef}
                                type="text"
                                readOnly={!canEdit}
                                value={formulaInput}
                                onScroll={(e) => setScrollLeft(e.currentTarget.scrollLeft)}
                                onSelect={(e) => {
                                    const pos = e.currentTarget.selectionStart;
                                    setCaretPos(pos);
                                    onFormulaCaretChange?.(pos);
                                    setScrollLeft(e.currentTarget.scrollLeft);
                                }}
                                onFocus={(e) => {
                                    setIsBarFocused(true);
                                    const pos = e.currentTarget.selectionStart;
                                    setCaretPos(pos);
                                    onFormulaCaretChange?.(pos);
                                    onFocusFormula?.();
                                }}
                                onBlur={() => {
                                    setTimeout(() => {
                                        if (document.activeElement !== formulaInputRef?.current) {
                                            setIsBarFocused(false);
                                            onBlurFormula?.();
                                        }
                                    }, 120);
                                }}
                                onClick={(e) => {
                                    const pos = e.currentTarget.selectionStart;
                                    setCaretPos(pos);
                                    onFormulaCaretChange?.(pos);
                                    setScrollLeft(e.currentTarget.scrollLeft);
                                }}
                                onKeyUp={(e) => {
                                    const pos = e.currentTarget.selectionStart;
                                    setCaretPos(pos);
                                    onFormulaCaretChange?.(pos);
                                    setScrollLeft(e.currentTarget.scrollLeft);
                                }}
                                onChange={(e) => {
                                    if (!canEdit) return;
                                    const pos = e.target.selectionStart;
                                    setCaretPos(pos);
                                    onFormulaCaretChange?.(pos);
                                    onFormulaInputChange(e.target.value, pos);
                                    setScrollLeft(e.target.scrollLeft);
                                }}
                                onKeyDown={(e) => {
                                    if (!canEdit) return;
                                    if (typeof e.currentTarget?.selectionStart === 'number') {
                                        onFormulaCaretChange?.(e.currentTarget.selectionStart);
                                    }
                                    if (e.key === 'Enter' && (e.altKey || e.metaKey)) {
                                        e.preventDefault();
                                        const start = e.currentTarget.selectionStart ?? String(formulaInput || '').length;
                                        const end = e.currentTarget.selectionEnd ?? start;
                                        const cur = String(formulaInput || '');
                                        const nextVal = `${cur.slice(0, start)}\n${cur.slice(end)}`;
                                        onFormulaInputChange(nextVal, start + 1);
                                        setCaretPos(start + 1);
                                        return;
                                    }
                                    if (formulaSuggestions.length > 0) {
                                        if (e.key === 'ArrowDown') {
                                            e.preventDefault();
                                            setActiveSugIdx((prev) => (prev + 1) % formulaSuggestions.length);
                                            return;
                                        }
                                        if (e.key === 'ArrowUp') {
                                            e.preventDefault();
                                            setActiveSugIdx((prev) => (prev - 1 + formulaSuggestions.length) % formulaSuggestions.length);
                                            return;
                                        }
                                        if (e.key === 'Tab') {
                                            e.preventDefault();
                                            insertSuggestion(formulaSuggestions[activeSugIdx] || formulaSuggestions[0]);
                                            return;
                                        }
                                    }
                                    if (onFormulaKeyDown?.(e) === true || e.defaultPrevented) {
                                        return;
                                    }
                                    if (e.key === 'Enter') {
                                        e.preventDefault();
                                        onCommitFormula?.('down');
                                        e.currentTarget.blur();
                                    } else if (e.key === 'Tab') {
                                        e.preventDefault();
                                        onCommitFormula?.(e.shiftKey ? 'left' : 'right');
                                        e.currentTarget.blur();
                                    } else if (e.key === 'Escape') {
                                        e.preventDefault();
                                        onCancelFormula?.();
                                        e.currentTarget.blur();
                                    }
                                }}
                                placeholder={canEdit ? 'Enter value or =FORMULA(range)  •  Ctrl/Cmd+K for OfficeIntel AI' : 'Read-only cell value'}
                                aria-label="Formula bar input"
                                className={`relative z-[2] w-full px-2.5 py-1 text-xs font-mono rounded-md border focus:outline-none focus:ring-1 focus:ring-emerald-500 ${
                                    showParenOverlay ? 'text-transparent bg-transparent caret-emerald-500 selection:bg-emerald-500/25' : ''
                                } ${
                                    isDark
                                        ? `${showParenOverlay ? '' : 'bg-slate-950 text-slate-100'} border-slate-700 placeholder:text-slate-600`
                                        : `${showParenOverlay ? '' : 'bg-white text-slate-900'} border-slate-300 placeholder:text-slate-400`
                                }`}
                                style={showParenOverlay ? { backgroundColor: isDark ? '#020617' : '#ffffff', WebkitTextFillColor: 'transparent' } : undefined}
                            />
                        </>
                    );
                })()}

                {/* Formula Suggestions Two-Pane Popover (Formula Bar focus only) */}
                {formulaSuggestions.length > 0 && (
                    <div className="absolute left-0 top-full mt-1 flex items-start gap-2 z-50">
                        <div
                            className={`w-56 rounded-xl border shadow-2xl p-1 ${
                                isDark ? 'bg-slate-900 border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-800'
                            }`}
                        >
                            <div className="flex items-center justify-between px-2 py-1 text-[10px] font-bold uppercase opacity-55">
                                <span>Function</span>
                                <span>Tab</span>
                            </div>
                            {formulaSuggestions.map((item, idx) => {
                                const isActive = idx === activeSugIdx;
                                return (
                                    <button
                                        key={item.name}
                                        type="button"
                                        onMouseEnter={() => setHoveredSugIdx(idx)}
                                        onMouseLeave={() => setHoveredSugIdx(null)}
                                        onMouseDown={(e) => {
                                            e.preventDefault();
                                            insertSuggestion(item);
                                        }}
                                        className={`w-full px-2 py-1 rounded-lg text-left flex items-center gap-1.5 font-mono text-xs transition ${
                                            isActive
                                                ? 'bg-emerald-600 text-white font-bold'
                                                : isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'
                                        }`}
                                    >
                                        <span className={`text-[10px] px-1 rounded font-sans font-bold ${isActive ? 'bg-white/20 text-white' : 'bg-emerald-500/15 text-emerald-500'}`}>fx</span>
                                        <span className="truncate">{item.name}</span>
                                    </button>
                                );
                            })}
                        </div>
                        {displayedItem && (
                            <div
                                className={`hidden sm:flex flex-col gap-1.5 w-64 p-3 rounded-xl border shadow-xl text-xs ${
                                    isDark ? 'bg-slate-900/95 border-slate-700 text-slate-200' : 'bg-white/95 border-slate-200 text-slate-800'
                                }`}
                            >
                                <div className="font-mono font-bold text-emerald-500">{displayedItem.name}</div>
                                <div className="font-mono text-[11px] opacity-75 break-all">{displayedItem.syntax}</div>
                                <div className="text-[11px] opacity-80 leading-relaxed">{displayedItem.desc}</div>
                            </div>
                        )}
                    </div>
                )}

                {/* Active Function Parameter Signature Helper */}
                {activeFuncHelp && (
                    <div
                        className={`absolute left-0 top-full mt-1 px-3 py-1.5 rounded-lg border shadow-lg z-50 text-[11px] max-w-md ${
                            isDark ? 'bg-slate-900 border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-700'
                        }`}
                    >
                        <span className="font-mono font-bold text-emerald-500 mr-2">{activeFuncHelp.funcMeta.syntax}</span>
                        <span className="opacity-70">{activeFuncHelp.funcMeta.desc}</span>
                    </div>
                )}
            </div>

            {activeAutoFilter && (
                <span className="hidden md:inline-flex items-center px-2 py-0.5 rounded bg-emerald-500/15 text-emerald-500 text-[10px] font-semibold shrink-0">
                    Filter Active
                </span>
            )}

            {canEdit && (
                <button
                    type="button"
                    onClick={onToggleOfficeIntel || onToggleLabIntel}
                    className="hidden sm:inline-flex items-center gap-1 px-2 py-1 rounded-md bg-indigo-500/10 hover:bg-indigo-500/20 text-indigo-500 text-[11px] font-semibold shrink-0 transition"
                    title="OfficeIntel AI Assistant (Ctrl/Cmd+K)"
                >
                    <Sparkles size={11} />
                    <span>OfficeIntel</span>
                </button>
            )}
        </div>
    );
}
