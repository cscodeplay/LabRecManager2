'use client';

import React, { useState, useEffect, useRef } from 'react';
import {
    Sparkles,
    X,
    Send,
    Check,
    Calculator,
    TrendingUp,
    Table,
    RefreshCw,
    Compass,
    Zap,
    MessageSquare,
    ShieldCheck,
    Layers
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '@/lib/api';

const QUICK_PROMPT_CHIPS = [
    {
        icon: <Table size={13} className="text-emerald-400" />,
        label: 'Marks Table + Max/Min',
        prompt: 'Create a clean 6-student marks table with Student Name, Mathematics, Physics, Chemistry, and Computer Science, add a Total and Average column per student right after the last subject column, and add Max, Min, and Average rows per subject below the input rows while excluding the Total row and Roll No/Total columns from Max/Min/Average.'
    },
    {
        icon: <Calculator size={13} className="text-cyan-400" />,
        label: 'Row Total & Average',
        prompt: 'Add a Total column and an Average column immediately after the last input data column for every raw input row.'
    },
    {
        icon: <Layers size={13} className="text-indigo-400" />,
        label: 'Col Max, Min & Avg',
        prompt: 'Add Max, Min, and Average summary rows vertically below the data table for every raw metric column, strictly excluding any Total/Summary/All Students rows or Roll No/Total columns.'
    },
    {
        icon: <TrendingUp size={13} className="text-amber-400" />,
        label: 'Summary Statistics',
        prompt: 'Calculate Mean, Median, Min, Max, and Standard Deviation for all raw numeric input columns.'
    },
    {
        icon: <Compass size={13} className="text-purple-400" />,
        label: 'Calibration Slope',
        prompt: 'Calculate linear regression slope and intercept for the numeric X and Y data columns.'
    }
];

function buildWelcomeMessage(activeCell) {
    return {
        role: 'assistant',
        content: `Hello! I am **OfficeIntel**, your Excel table, formula, and aggregation assistant.\n\nAsk me to create complete tables, place horizontal row formulas (Total/Average) right after your last input column, or place vertical column aggregates (Max/Min/Average) while automatically excluding summary/Total rows. Currently focused on **${activeCell || 'A1'}**.`,
        data: null
    };
}

export default function OfficeIntelSidebar({
    isOpen,
    onClose,
    isDark,
    initialMode = 'chat',
    activeCell = 'A1',
    sheetContext,
    onApplyAction,
    onApplyFormula
}) {
    const [mode, setMode] = useState(initialMode === 'quick' ? 'quick' : 'chat');
    const [prompt, setPrompt] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [messages, setMessages] = useState(() => [buildWelcomeMessage(activeCell)]);
    const inputRef = useRef(null);
    const messagesEndRef = useRef(null);

    useEffect(() => {
        if (!isOpen) return;
        setMode(initialMode === 'quick' ? 'quick' : 'chat');
        const timer = setTimeout(() => {
            inputRef.current?.focus();
        }, 40);
        return () => clearTimeout(timer);
    }, [isOpen, initialMode]);

    useEffect(() => {
        if (!isOpen) return;
        messagesEndRef.current?.scrollIntoView({ behavior: 'smooth', block: 'end' });
    }, [messages, isOpen]);

    if (!isOpen) return null;

    const structure = sheetContext?.structure || null;

    const handleSubmit = async (userPromptText) => {
        const query = (userPromptText || prompt).trim();
        if (!query || isLoading) return;

        setMessages((prev) => [...prev, { role: 'user', content: query }]);
        setPrompt('');
        setIsLoading(true);

        try {
            const res = await api.post('/ai/office-intel', {
                prompt: query,
                mode,
                sheetContext
            });

            if (res.data?.success && res.data.data) {
                const aiData = res.data.data;
                setMessages((prev) => [
                    ...prev,
                    {
                        role: 'assistant',
                        content: aiData.explanation || 'Here is your OfficeIntel spreadsheet result:',
                        data: aiData,
                        provider: res.data.provider,
                        model: res.data.model
                    }
                ]);
            } else {
                toast.error('OfficeIntel could not process this request.');
            }
        } catch (err) {
            console.error('OfficeIntel Error:', err);
            toast.error(err.response?.data?.message || 'Failed to reach OfficeIntel AI service');
            setMessages((prev) => [
                ...prev,
                {
                    role: 'assistant',
                    content: 'Failed to connect to OfficeIntel AI. Please check your network or try again.',
                    isError: true
                }
            ]);
        } finally {
            setIsLoading(false);
        }
    };

    const hasApplicableAction = (data) => Boolean(
        data && (
            data.formula ||
            data.batchUpdates ||
            data.updates ||
            data.columnData ||
            (Array.isArray(data.columns) && data.columns.length > 0) ||
            (Array.isArray(data.summaryRows) && data.summaryRows.length > 0) ||
            data.tableData
        )
    );

    const handleApply = (data) => {
        if (!data) return;
        if (onApplyAction) {
            onApplyAction(data);
        } else if (data.formula && onApplyFormula) {
            onApplyFormula(data.formula);
        }
        toast.success('Applied to sheet!');
    };

    const renderActionPreview = (data) => {
        if (!data) return null;
        const columnList = [
            ...(data.columnData ? [data.columnData] : []),
            ...(Array.isArray(data.columns) ? data.columns : [])
        ];
        const summaryList = Array.isArray(data.summaryRows) ? data.summaryRows : [];
        const batchEntries = Object.entries(data.batchUpdates || data.updates || {});

        return (
            <div className={`mt-2.5 p-2.5 rounded-xl border text-[11px] ${
                isDark ? 'bg-slate-950 border-slate-800' : 'bg-white border-slate-200'
            }`}>
                {data.suggestionTitle && (
                    <div className="flex items-center gap-1.5 font-bold text-cyan-400 mb-2 text-xs border-b border-cyan-500/20 pb-1.5">
                        <Sparkles size={13} className="shrink-0 text-cyan-400" />
                        <span>{data.suggestionTitle}</span>
                    </div>
                )}

                {data.tableData && (
                    <div className="space-y-1.5 mb-2">
                        <div className="flex items-center justify-between text-[10px] uppercase font-bold text-slate-400">
                            <span>Generated Table ({data.tableData.rows?.length || 0} rows)</span>
                            {data.tableData.startCell && (
                                <span className="font-mono text-emerald-400">Start: {data.tableData.startCell}</span>
                            )}
                        </div>
                        <div className={`p-1.5 rounded border font-mono text-[10px] overflow-x-auto ${
                            isDark ? 'bg-slate-900 border-slate-800 text-slate-300' : 'bg-slate-50 border-slate-200 text-slate-700'
                        }`}>
                            <div>Headers: {(data.tableData.headers || []).join(' | ')}</div>
                            {Array.isArray(data.tableData.rows) && data.tableData.rows.slice(0, 3).map((row, idx) => (
                                <div key={idx} className="truncate opacity-80">
                                    Row {idx + 1}: {Array.isArray(row) ? row.join(' | ') : String(row)}
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {columnList.length > 0 && (
                    <div className="space-y-1.5 mb-2">
                        <span className="text-[10px] uppercase font-bold text-slate-400">
                            Horizontal Aggregate Columns ({columnList.length}):
                        </span>
                        {columnList.map((col, idx) => (
                            <div key={idx} className="p-2 rounded bg-cyan-500/10 text-cyan-400 border border-cyan-500/20 space-y-1">
                                <div className="flex items-center justify-between font-bold">
                                    <span>{col.header || 'Column'}</span>
                                    <span className="font-mono text-[10px] bg-cyan-500/20 px-1.5 py-0.5 rounded">
                                        Col {col.targetColLetter || structure?.nextHorizontalColLetter || 'Next'}
                                    </span>
                                </div>
                                {col.formulas?.[0] && (
                                    <div className="font-mono text-[11px] opacity-90 truncate">
                                        {col.formulas[0]}
                                        {col.formulas.length > 1 && ` (${col.formulas.length} rows)`}
                                    </div>
                                )}
                            </div>
                        ))}
                    </div>
                )}

                {summaryList.length > 0 && (
                    <div className="space-y-1.5 mb-2">
                        <span className="text-[10px] uppercase font-bold text-slate-400">
                            Vertical Summary Rows ({summaryList.length}):
                        </span>
                        <div className="space-y-1 font-mono text-[10px]">
                            {summaryList.map((rowObj, idx) => {
                                const cellEntries = rowObj.cells || rowObj.formulas;
                                const rowNumLabel = rowObj.row || rowObj.targetRow || 'Auto';
                                return (
                                    <div key={idx} className="p-1.5 rounded bg-emerald-500/10 text-emerald-400 border border-emerald-500/20">
                                        <div className="flex items-center justify-between font-bold">
                                            <span>{rowObj.label || `Summary ${idx + 1}`}</span>
                                            <span>Row {rowNumLabel}</span>
                                        </div>
                                        {cellEntries && typeof cellEntries === 'object' && (
                                            <div className="truncate opacity-85">
                                                {Object.entries(cellEntries).map(([col, f]) => `${col}: ${f}`).join('  |  ')}
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                )}

                {batchEntries.length > 0 && (
                    <div className="space-y-1.5 mb-2">
                        <span className="text-[10px] uppercase font-bold text-slate-400">Cell Updates ({batchEntries.length}):</span>
                        <div className="space-y-1 font-mono text-[10px] max-h-32 overflow-y-auto">
                            {batchEntries.map(([k, v]) => (
                                <div key={k} className="p-1.5 rounded bg-cyan-500/10 text-cyan-400 border border-cyan-500/20 flex items-center justify-between gap-2">
                                    <span className="font-bold shrink-0">{k}</span>
                                    <span className="truncate">{String(v)}</span>
                                </div>
                            ))}
                        </div>
                    </div>
                )}

                {data.formula && batchEntries.length === 0 && columnList.length === 0 && (
                    <div className="space-y-1 mb-2">
                        <span className="text-[10px] uppercase font-bold text-slate-400">
                            Target Cell: {data.targetCell || activeCell}
                        </span>
                        <div className="p-1.5 rounded bg-cyan-500/10 text-cyan-400 font-mono font-semibold text-xs border border-cyan-500/20 truncate">
                            {data.formula}
                        </div>
                    </div>
                )}

                {Array.isArray(data.insights) && data.insights.length > 0 && (
                    <ul className={`list-disc pl-4 space-y-1 mb-2 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                        {data.insights.map((pt, i) => (
                            <li key={i}>{pt}</li>
                        ))}
                    </ul>
                )}

                {hasApplicableAction(data) && (
                    <button
                        type="button"
                        onClick={() => handleApply(data)}
                        className="mt-2 w-full py-2 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition shadow-xs cursor-pointer"
                    >
                        <Check size={14} />
                        <span>Apply to Sheet</span>
                    </button>
                )}
            </div>
        );
    };

    const latestAssistantAction = [...messages].reverse().find((m) => m.role === 'assistant' && hasApplicableAction(m.data));

    return (
        <aside
            className={`w-84 sm:w-96 border-l flex flex-col z-30 transition-all select-none shadow-2xl ${
                isDark ? 'bg-slate-950/95 border-slate-800 text-slate-100' : 'bg-white/95 border-slate-200 text-slate-800'
            }`}
            aria-label="OfficeIntel AI Panel"
        >
            {/* Header */}
            <div className={`p-3 border-b flex items-center justify-between ${
                isDark ? 'border-slate-800/80 bg-slate-900/60' : 'border-slate-200 bg-slate-50/80'
            }`}>
                <div className="flex items-center gap-2 min-w-0">
                    <div className="w-7 h-7 rounded-lg bg-cyan-500/15 text-cyan-400 flex items-center justify-center border border-cyan-500/30 shadow-xs shrink-0">
                        <Sparkles size={15} />
                    </div>
                    <div className="min-w-0">
                        <div className="flex items-center gap-1.5">
                            <span className="font-bold text-xs tracking-tight truncate">OfficeIntel</span>
                            <span className="text-[10px] px-1.5 py-0.5 rounded font-mono font-bold bg-cyan-500/15 text-cyan-400 border border-cyan-500/30">
                                AI
                            </span>
                        </div>
                        <p className="text-[10px] text-slate-400 truncate">Excel Tables, Formulas &amp; Smart Aggregates</p>
                    </div>
                </div>
                <button
                    type="button"
                    onClick={onClose}
                    className={`p-1.5 rounded-lg transition ${
                        isDark ? 'hover:bg-slate-800 text-slate-400 hover:text-white' : 'hover:bg-slate-200 text-slate-500 hover:text-slate-900'
                    }`}
                    title="Close OfficeIntel Sidebar"
                    aria-label="Close OfficeIntel Sidebar"
                >
                    <X size={15} />
                </button>
            </div>

            {/* Unified Mode Toggle + Sheet Structure Badge */}
            <div className={`px-3 py-2 border-b space-y-2 ${
                isDark ? 'border-slate-800/70 bg-slate-900/30' : 'border-slate-200 bg-slate-50/50'
            }`}>
                <div className={`grid grid-cols-2 p-0.5 rounded-lg border text-[11px] font-semibold ${
                    isDark ? 'bg-slate-900 border-slate-800' : 'bg-slate-100 border-slate-200'
                }`}>
                    <button
                        type="button"
                        onClick={() => {
                            setMode('quick');
                            inputRef.current?.focus();
                        }}
                        className={`py-1 px-2 rounded-md flex items-center justify-center gap-1.5 transition ${
                            mode === 'quick'
                                ? 'bg-cyan-600 text-white shadow-xs'
                                : isDark ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-900'
                        }`}
                    >
                        <Zap size={12} />
                        <span>Quick Command</span>
                    </button>
                    <button
                        type="button"
                        onClick={() => setMode('chat')}
                        className={`py-1 px-2 rounded-md flex items-center justify-center gap-1.5 transition ${
                            mode === 'chat'
                                ? 'bg-cyan-600 text-white shadow-xs'
                                : isDark ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-900'
                        }`}
                    >
                        <MessageSquare size={12} />
                        <span>Analyst &amp; Tables</span>
                    </button>
                </div>

                <div className={`px-2 py-1.5 rounded-lg border text-[10px] flex flex-wrap items-center gap-x-2.5 gap-y-1 ${
                    isDark ? 'bg-slate-900/80 border-slate-800 text-slate-300' : 'bg-white border-slate-200 text-slate-600'
                }`}>
                    <span className="font-mono font-bold text-cyan-400">Cell {activeCell}</span>
                    {structure?.lastInputRow ? (
                        <>
                            <span>
                                Inputs: R{structure.inputStartRow}–R{structure.lastInputRow}
                                {structure.inputColLetters?.length ? ` (${structure.inputColLetters.join(', ')})` : ''}
                            </span>
                            {(structure.summaryRowNumbers?.length > 0 || structure.summaryColLetters?.length > 0) && (
                                <span className="inline-flex items-center gap-1 text-emerald-400 font-semibold">
                                    <ShieldCheck size={11} />
                                    Excludes{' '}
                                    {[
                                        structure.summaryRowNumbers?.length ? `R${structure.summaryRowNumbers.join(',R')}` : '',
                                        structure.summaryColLetters?.length ? `Col ${structure.summaryColLetters.join(',')}` : ''
                                    ].filter(Boolean).join(' & ')}
                                </span>
                            )}
                            <span className="opacity-75">
                                Next: Col {structure.firstEmptyAfterInputColLetter || structure.nextHorizontalColLetter} / Row {structure.nextVerticalRow}
                            </span>
                        </>
                    ) : (
                        <span className="opacity-75">Empty sheet — ready to build table &amp; formulas</span>
                    )}
                </div>
            </div>

            {/* Body */}
            {mode === 'quick' ? (
                <div className="flex-1 overflow-y-auto p-3.5 space-y-3 text-xs">
                    <div className={`p-3 rounded-xl border space-y-1.5 ${
                        isDark ? 'bg-slate-900/70 border-slate-800 text-slate-300' : 'bg-slate-50 border-slate-200 text-slate-700'
                    }`}>
                        <div className="font-bold flex items-center gap-1.5 text-cyan-400">
                            <Zap size={13} />
                            <span>Quick Formula &amp; Table Command ({activeCell})</span>
                        </div>
                        <p className="text-[11px] opacity-80 leading-relaxed">
                            Describe a formula (e.g. <span className="font-mono">=MAX(...)</span> excluding totals), a new aggregate column/row, or a complete Excel data table.
                        </p>
                    </div>

                    {latestAssistantAction && (
                        <div className="space-y-1">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-1">
                                Latest Result
                            </span>
                            {renderActionPreview(latestAssistantAction.data)}
                        </div>
                    )}

                    {isLoading && (
                        <div className="flex items-center gap-2 p-3 text-xs text-cyan-400 animate-pulse">
                            <RefreshCw size={14} className="animate-spin" />
                            <span>OfficeIntel is computing structure-aware ranges...</span>
                        </div>
                    )}
                </div>
            ) : (
                <div className="flex-1 overflow-y-auto p-3.5 space-y-3 text-xs">
                    {messages.map((msg, idx) => (
                        <div
                            key={idx}
                            className={`flex flex-col gap-1.5 ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
                        >
                            <div
                                className={`max-w-[94%] p-3 rounded-2xl leading-relaxed ${
                                    msg.role === 'user'
                                        ? 'bg-cyan-600 text-white rounded-br-none shadow-md'
                                        : isDark
                                            ? 'bg-slate-900 border border-slate-800/80 text-slate-200 rounded-bl-none shadow-xs'
                                            : 'bg-slate-100 border border-slate-200 text-slate-800 rounded-bl-none shadow-xs'
                                }`}
                            >
                                <p className="whitespace-pre-wrap">{msg.content}</p>
                                {renderActionPreview(msg.data)}
                            </div>
                        </div>
                    ))}

                    {isLoading && (
                        <div className="flex items-center gap-2 p-3 text-xs text-cyan-400 animate-pulse">
                            <RefreshCw size={14} className="animate-spin" />
                            <span>OfficeIntel is analyzing &amp; separating raw inputs from totals...</span>
                        </div>
                    )}
                    <div ref={messagesEndRef} />
                </div>
            )}

            {/* Quick Action Suggestion Chips */}
            <div className={`p-2.5 border-t space-y-1.5 ${
                isDark ? 'border-slate-800/80 bg-slate-900/40' : 'border-slate-200 bg-slate-50/60'
            }`}>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-1">Smart Prompts</span>
                <div className="grid grid-cols-2 gap-1.5">
                    {QUICK_PROMPT_CHIPS.map((chip, idx) => (
                        <button
                            key={idx}
                            type="button"
                            onClick={() => handleSubmit(chip.prompt)}
                            disabled={isLoading}
                            className={`p-1.5 rounded-lg border text-left flex items-center gap-1.5 text-[11px] font-medium transition ${
                                isDark
                                    ? 'bg-slate-900/90 hover:bg-slate-800 border-slate-800 text-slate-300 hover:text-white'
                                    : 'bg-white hover:bg-slate-100 border-slate-200 text-slate-700 hover:text-slate-900'
                            }`}
                        >
                            {chip.icon}
                            <span className="truncate">{chip.label}</span>
                        </button>
                    ))}
                </div>
            </div>

            {/* Input Bar */}
            <form
                onSubmit={(e) => {
                    e.preventDefault();
                    handleSubmit();
                }}
                className={`p-3 border-t flex items-center gap-2 ${
                    isDark ? 'border-slate-800 bg-slate-950' : 'border-slate-200 bg-white'
                }`}
            >
                <input
                    ref={inputRef}
                    type="text"
                    value={prompt}
                    onChange={(e) => setPrompt(e.target.value)}
                    onKeyDown={(e) => {
                        if (e.key === 'Escape') {
                            e.preventDefault();
                            onClose?.();
                        }
                    }}
                    placeholder={
                        mode === 'quick'
                            ? `Formula / table for ${activeCell} (Ctrl/Cmd+K)...`
                            : 'Ask OfficeIntel to create tables, totals, Max/Min/Avg...'
                    }
                    disabled={isLoading}
                    className={`flex-1 px-3 py-2 rounded-xl text-xs border outline-none transition ${
                        isDark
                            ? 'bg-slate-900 border-slate-800 text-white focus:border-cyan-500 placeholder-slate-500'
                            : 'bg-slate-50 border-slate-300 text-slate-900 focus:border-cyan-600 placeholder-slate-400'
                    }`}
                />
                <button
                    type="submit"
                    disabled={isLoading || !prompt.trim()}
                    className={`p-2 rounded-xl text-white font-bold transition flex items-center justify-center ${
                        isLoading || !prompt.trim()
                            ? 'bg-slate-700/50 opacity-40 cursor-not-allowed'
                            : 'bg-cyan-600 hover:bg-cyan-500 shadow-md shadow-cyan-600/20'
                    }`}
                    title="Send to OfficeIntel"
                    aria-label="Send to OfficeIntel"
                >
                    <Send size={15} />
                </button>
            </form>
        </aside>
    );
}
