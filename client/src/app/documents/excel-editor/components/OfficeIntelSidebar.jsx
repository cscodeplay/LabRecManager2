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
    Layers,
    Copy,
    Pencil,
    RotateCcw,
    ThumbsUp,
    ThumbsDown,
    Square,
    SquarePen,
    BookOpen,
    Wand2,
    Undo2,
    Search,
    Play
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '@/lib/api';
import {
    OFFICE_INTEL_COMMAND_CATALOG,
    formatAssistantMessageForCopy,
    normalizeOfficeIntelActionPlan
} from '../utils/sheetHelpers';

const QUICK_PROMPT_CHIPS = [
    {
        icon: <Table size={13} className="text-emerald-400" />,
        label: 'Products in New Sheet',
        prompt: 'Create a new sheet called "Products" and generate 8 electronics products (SKU, Product Name, Category, Unit Price, Stock)'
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
        label: 'Format & 3D Dark Chart',
        prompt: 'Bold row 1 headers, apply all grid borders to the used range, and create a 3D column chart with Dark Slate theme'
    },
    {
        icon: <Compass size={13} className="text-purple-400" />,
        label: 'Calibration Slope',
        prompt: 'Calculate linear regression slope and intercept for the numeric X and Y data columns.'
    }
];

function createWelcomeMessage(activeCell) {
    return {
        id: `msg_welcome_${Date.now()}`,
        role: 'assistant',
        content: `Hello! I am **OfficeIntel**, your Excel table, command, formatting, and formula assistant.\n\nI follow your exact instructions: ask for raw product/student data in a new sheet and I will only create that data; ask for totals, max/min/average, sorting, borders, freeze panes, or 3D charts and I will prepare them for you to review & apply. Active cell: **${activeCell || 'A1'}**.`,
        data: {
            suggestedActions: [
                { label: 'Create Products Sheet', prompt: 'Create a new sheet called "Products" with 8 electronics products (SKU, Name, Category, Price, Stock)' },
                { label: 'Marks Table + Totals & Max/Min', prompt: 'Create a 6-student marks table with Math, Science, English, Total column per student, and Max, Min, Average rows per subject excluding Totals' },
                { label: 'Format & Borders', prompt: 'Bold row 1 with dark header fill and apply all grid borders across used cells' }
            ]
        }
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
    onApplyFormula,
    onUndo
}) {
    const [mode, setMode] = useState(initialMode === 'quick' ? 'quick' : 'chat');
    const [prompt, setPrompt] = useState('');
    const [isLoading, setIsLoading] = useState(false);
    const [messages, setMessages] = useState(() => [createWelcomeMessage(activeCell)]);
    const [editingMsgId, setEditingMsgId] = useState(null);
    const [editingDraft, setEditingDraft] = useState('');
    const [copiedId, setCopiedId] = useState(null);
    const [showCommandsDrawer, setShowCommandsDrawer] = useState(false);
    const [commandSearch, setCommandSearch] = useState('');

    const inputRef = useRef(null);
    const messagesEndRef = useRef(null);
    const abortControllerRef = useRef(null);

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
    }, [messages, isOpen, isLoading]);

    useEffect(() => () => {
        abortControllerRef.current?.abort();
    }, []);

    if (!isOpen) return null;

    const structure = sheetContext?.structure || null;

    const handleStopGeneration = () => {
        abortControllerRef.current?.abort();
        abortControllerRef.current = null;
        setIsLoading(false);
        toast('Stopped OfficeIntel request', { icon: '⏹️' });
    };

    const handleNewChat = () => {
        abortControllerRef.current?.abort();
        abortControllerRef.current = null;
        setIsLoading(false);
        setEditingMsgId(null);
        setEditingDraft('');
        setShowCommandsDrawer(false);
        setMessages([createWelcomeMessage(activeCell)]);
        toast.success('Started a fresh OfficeIntel chat');
        requestAnimationFrame(() => inputRef.current?.focus());
    };

    const runPromptRequest = async (queryText, { baseMessages = null } = {}) => {
        const query = String(queryText || '').trim();
        if (!query || isLoading) return;

        abortControllerRef.current?.abort();
        const controller = new AbortController();
        abortControllerRef.current = controller;

        const userMsgId = `msg_u_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
        const userMsg = {
            id: userMsgId,
            role: 'user',
            content: query
        };

        const seedThread = Array.isArray(baseMessages) ? baseMessages : messages;
        setMessages([...seedThread, userMsg]);
        setPrompt('');
        setEditingMsgId(null);
        setEditingDraft('');
        setShowCommandsDrawer(false);
        setIsLoading(true);

        try {
            const res = await api.post('/ai/office-intel', {
                prompt: query,
                mode,
                sheetContext
            }, { signal: controller.signal });

            if (res.data?.success && res.data.data) {
                const aiData = res.data.data;
                setMessages((prev) => [
                    ...prev,
                    {
                        id: `msg_a_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                        role: 'assistant',
                        content: aiData.explanation || 'Here is your OfficeIntel result:',
                        sourcePrompt: query,
                        data: aiData,
                        provider: res.data.provider,
                        model: res.data.model,
                        applied: false,
                        feedback: null
                    }
                ]);
            } else {
                toast.error('OfficeIntel could not process this request.');
            }
        } catch (err) {
            if (err?.name === 'CanceledError' || err?.code === 'ERR_CANCELED') {
                return;
            }
            console.error('OfficeIntel Error:', err);
            toast.error(err.response?.data?.message || 'Failed to reach OfficeIntel AI service');
            setMessages((prev) => [
                ...prev,
                {
                    id: `msg_err_${Date.now()}`,
                    role: 'assistant',
                    content: 'Failed to connect to OfficeIntel AI. Please check your network or retry.',
                    sourcePrompt: query,
                    isError: true,
                    feedback: null
                }
            ]);
        } finally {
            if (abortControllerRef.current === controller) {
                abortControllerRef.current = null;
            }
            setIsLoading(false);
        }
    };

    const handleEditAndResubmit = (msgIndex, editedText) => {
        const clean = String(editedText || '').trim();
        if (!clean || isLoading) return;
        const prefixThread = messages.slice(0, msgIndex);
        runPromptRequest(clean, { baseMessages: prefixThread });
    };

    const handleRegenerateAssistant = (msgIndex, fallbackPrompt = '') => {
        if (isLoading) return;
        const targetMsg = messages[msgIndex];
        let promptToRun = targetMsg?.sourcePrompt || fallbackPrompt;
        if (!promptToRun) {
            for (let i = msgIndex - 1; i >= 0; i--) {
                if (messages[i]?.role === 'user') {
                    promptToRun = messages[i].content;
                    break;
                }
            }
        }
        if (!promptToRun) {
            toast('No prompt available to regenerate');
            return;
        }
        // Truncate right before preceding user message so the thread regenerates cleanly without duplicate user turns
        let cutIdx = msgIndex;
        for (let i = msgIndex - 1; i >= 0; i--) {
            if (messages[i]?.role === 'user') {
                cutIdx = i;
                break;
            }
        }
        runPromptRequest(promptToRun, { baseMessages: messages.slice(0, cutIdx) });
    };

    const handleCopyText = async (id, text) => {
        const payload = String(text || '').trim();
        if (!payload) return;
        try {
            await navigator.clipboard.writeText(payload);
            setCopiedId(id);
            setTimeout(() => setCopiedId((prev) => (prev === id ? null : prev)), 1500);
            toast.success('Copied to clipboard');
        } catch {
            toast.error('Clipboard permission unavailable');
        }
    };

    const hasApplicableAction = (data) => {
        if (!data) return false;
        const plan = normalizeOfficeIntelActionPlan(data);
        return plan.length > 0 || Boolean(
            data.formula ||
            data.batchUpdates ||
            data.updates ||
            data.columnData ||
            (Array.isArray(data.columns) && data.columns.length > 0) ||
            (Array.isArray(data.summaryRows) && data.summaryRows.length > 0) ||
            data.tableData ||
            data.newSheetName ||
            data.createSheet
        );
    };

    const handleApply = (msgId, data) => {
        if (!data) return;
        if (onApplyAction) {
            onApplyAction(data);
        } else if (data.formula && onApplyFormula) {
            onApplyFormula(data.formula);
        }
        if (msgId) {
            setMessages((prev) => prev.map((m) => (m.id === msgId ? { ...m, applied: true } : m)));
        }
        toast.success('Applied to spreadsheet!');
    };

    const handleFeedbackToggle = (msgId, val) => {
        setMessages((prev) => prev.map((m) => (
            m.id === msgId ? { ...m, feedback: m.feedback === val ? null : val } : m
        )));
    };

    const renderActionPreview = (msg) => {
        const data = msg?.data;
        if (!data) return null;
        const columnList = [
            ...(data.columnData ? [data.columnData] : []),
            ...(Array.isArray(data.columns) ? data.columns : [])
        ];
        const summaryList = Array.isArray(data.summaryRows) ? data.summaryRows : [];
        const batchEntries = Object.entries(data.batchUpdates || data.updates || {});
        const actionSteps = Array.isArray(data.actions) ? data.actions : [];
        const suggestedActions = Array.isArray(data.suggestedActions) ? data.suggestedActions : [];
        const canApply = hasApplicableAction(data);

        return (
            <div className={`mt-2.5 p-2.5 rounded-xl border text-[11px] space-y-2 ${
                isDark ? 'bg-slate-950 border-slate-800' : 'bg-white border-slate-200'
            }`}>
                {data.suggestionTitle && (
                    <div className="flex items-center justify-between gap-2 font-bold text-cyan-400 text-xs border-b border-cyan-500/20 pb-1.5">
                        <div className="flex items-center gap-1.5 min-w-0">
                            <Sparkles size={13} className="shrink-0 text-cyan-400" />
                            <span className="truncate">{data.suggestionTitle}</span>
                        </div>
                        {msg.applied && (
                            <span className="px-1.5 py-0.5 rounded bg-emerald-500/15 text-emerald-400 text-[9px] font-bold shrink-0">
                                Applied ✓
                            </span>
                        )}
                    </div>
                )}

                {actionSteps.length > 0 && (
                    <div className="space-y-1">
                        <span className="text-[10px] uppercase font-bold text-slate-400">
                            Planned Workbook Actions ({actionSteps.length})
                        </span>
                        <div className="flex flex-wrap gap-1">
                            {actionSteps.map((act, idx) => (
                                <span
                                    key={idx}
                                    className="px-2 py-0.5 rounded-md bg-indigo-500/15 text-indigo-300 border border-indigo-500/25 font-mono text-[10px]"
                                >
                                    {idx + 1}. {act.type}
                                    {act.sheetName ? `: ${act.sheetName}` : act.targetSheet ? ` (${act.targetSheet})` : ''}
                                    {act.type === 'create_pivot' && act.rowField ? ` [${act.rowField} → ${act.aggFn || 'SUM'}${act.valueField ? `(${act.valueField})` : ''}]` : ''}
                                    {act.range ? ` [${act.range}]` : ''}
                                </span>
                            ))}
                        </div>
                    </div>
                )}

                {(data.tableData || actionSteps.find((a) => a.tableData)?.tableData) && (() => {
                    const td = data.tableData || actionSteps.find((a) => a.tableData)?.tableData;
                    return (
                        <div className="space-y-1">
                            <div className="flex items-center justify-between text-[10px] uppercase font-bold text-slate-400">
                                <span>Table Data ({td.rows?.length || 0} rows)</span>
                                {td.startCell && <span className="font-mono text-emerald-400">Start: {td.startCell}</span>}
                            </div>
                            <div className={`p-1.5 rounded border font-mono text-[10px] overflow-x-auto ${
                                isDark ? 'bg-slate-900 border-slate-800 text-slate-300' : 'bg-slate-50 border-slate-200 text-slate-700'
                            }`}>
                                <div>Headers: {(td.headers || []).join(' | ')}</div>
                                {Array.isArray(td.rows) && td.rows.slice(0, 3).map((row, idx) => (
                                    <div key={idx} className="truncate opacity-80">
                                        Row {idx + 1}: {Array.isArray(row) ? row.join(' | ') : String(row)}
                                    </div>
                                ))}
                            </div>
                        </div>
                    );
                })()}

                {columnList.length > 0 && (
                    <div className="space-y-1.5">
                        <span className="text-[10px] uppercase font-bold text-slate-400">
                            Horizontal Columns ({columnList.length}):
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
                    <div className="space-y-1.5">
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
                    <div className="space-y-1">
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
                    <div className="space-y-1">
                        <span className="text-[10px] uppercase font-bold text-slate-400">
                            Target Cell: {data.targetCell || activeCell}
                        </span>
                        <div className="p-1.5 rounded bg-cyan-500/10 text-cyan-400 font-mono font-semibold text-xs border border-cyan-500/20 truncate">
                            {data.formula}
                        </div>
                    </div>
                )}

                {Array.isArray(data.insights) && data.insights.length > 0 && (
                    <ul className={`list-disc pl-4 space-y-1 ${isDark ? 'text-slate-300' : 'text-slate-700'}`}>
                        {data.insights.map((pt, i) => (
                            <li key={i}>{pt}</li>
                        ))}
                    </ul>
                )}

                {canApply && (
                    <div className="flex items-center gap-1.5 pt-0.5">
                        <button
                            type="button"
                            onClick={() => handleApply(msg.id, data)}
                            className="flex-1 py-2 px-3 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold text-xs flex items-center justify-center gap-1.5 transition shadow-xs cursor-pointer"
                        >
                            <Check size={14} />
                            <span>{msg.applied ? 'Re-apply to Sheet' : 'Apply to Sheet'}</span>
                        </button>
                        {msg.applied && onUndo && (
                            <button
                                type="button"
                                onClick={() => {
                                    onUndo();
                                    toast.success('Undid last sheet change');
                                }}
                                title="Undo last applied change"
                                className={`py-2 px-2.5 rounded-lg border font-semibold text-xs flex items-center gap-1 transition ${
                                    isDark ? 'border-slate-700 bg-slate-900 hover:bg-slate-800 text-slate-200' : 'border-slate-300 bg-slate-50 hover:bg-slate-100 text-slate-700'
                                }`}
                            >
                                <Undo2 size={13} /> Undo
                            </button>
                        )}
                    </div>
                )}

                {/* Suggested Next Actions (rendered after every AI request) */}
                {suggestedActions.length > 0 && (
                    <div className={`pt-2 border-t space-y-1.5 ${isDark ? 'border-slate-800' : 'border-slate-200'}`}>
                        <div className="text-[9px] font-bold uppercase tracking-wider text-slate-400">
                            Suggested Next Actions
                        </div>
                        <div className="flex flex-wrap gap-1.5">
                            {suggestedActions.map((sug, sIdx) => (
                                <button
                                    key={sIdx}
                                    type="button"
                                    disabled={isLoading}
                                    onClick={() => runPromptRequest(sug.prompt)}
                                    title={sug.prompt}
                                    className={`px-2 py-1 rounded-lg border text-[10px] font-semibold flex items-center gap-1 transition disabled:opacity-40 ${
                                        isDark
                                            ? 'bg-slate-900 border-slate-700 text-cyan-300 hover:border-cyan-500/60 hover:bg-slate-800'
                                            : 'bg-slate-50 border-slate-200 text-cyan-700 hover:border-cyan-500 hover:bg-cyan-50'
                                    }`}
                                >
                                    <Play size={9} className="shrink-0" />
                                    <span className="truncate max-w-[165px]">{sug.label}</span>
                                </button>
                            ))}
                        </div>
                    </div>
                )}
            </div>
        );
    };

    const filteredCatalog = OFFICE_INTEL_COMMAND_CATALOG.map((cat) => ({
        ...cat,
        items: cat.items.filter((it) => {
            if (!commandSearch.trim()) return true;
            const q = commandSearch.toLowerCase();
            return (
                cat.category.toLowerCase().includes(q) ||
                it.title.toLowerCase().includes(q) ||
                it.prompt.toLowerCase().includes(q) ||
                it.desc.toLowerCase().includes(q)
            );
        })
    })).filter((c) => c.items.length > 0);

    const latestAssistantActionMsg = [...messages].reverse().find((m) => m.role === 'assistant' && hasApplicableAction(m.data));

    return (
        <aside
            className={`w-84 sm:w-96 border-l flex flex-col z-30 transition-all shadow-2xl ${
                isDark ? 'bg-slate-950/95 border-slate-800 text-slate-100' : 'bg-white/95 border-slate-200 text-slate-800'
            }`}
            aria-label="OfficeIntel AI Panel"
        >
            {/* Header */}
            <div className={`p-3 border-b flex items-center justify-between gap-2 ${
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
                        <p className="text-[10px] text-slate-400 truncate">Sheets, Commands, Charts &amp; Formulas</p>
                    </div>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                    <button
                        type="button"
                        onClick={() => setShowCommandsDrawer((v) => !v)}
                        title="Browse All Supported Commands"
                        aria-label="Supported Commands Reference"
                        className={`p-1.5 rounded-lg transition ${
                            showCommandsDrawer
                                ? 'bg-cyan-600 text-white'
                                : isDark ? 'hover:bg-slate-800 text-slate-400 hover:text-white' : 'hover:bg-slate-200 text-slate-500 hover:text-slate-900'
                        }`}
                    >
                        <BookOpen size={14} />
                    </button>
                    <button
                        type="button"
                        onClick={handleNewChat}
                        title="Start New Chat"
                        aria-label="New Chat"
                        className={`p-1.5 rounded-lg transition ${
                            isDark ? 'hover:bg-slate-800 text-slate-400 hover:text-white' : 'hover:bg-slate-200 text-slate-500 hover:text-slate-900'
                        }`}
                    >
                        <SquarePen size={14} />
                    </button>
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
                            setShowCommandsDrawer(false);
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
                        onClick={() => {
                            setShowCommandsDrawer(false);
                            setMode('chat');
                        }}
                        className={`py-1 px-2 rounded-md flex items-center justify-center gap-1.5 transition ${
                            mode === 'chat'
                                ? 'bg-cyan-600 text-white shadow-xs'
                                : isDark ? 'text-slate-400 hover:text-white' : 'text-slate-600 hover:text-slate-900'
                        }`}
                    >
                        <MessageSquare size={12} />
                        <span>Analyst &amp; Commands</span>
                    </button>
                </div>

                <div className={`px-2 py-1.5 rounded-lg border text-[10px] flex flex-wrap items-center gap-x-2.5 gap-y-1 ${
                    isDark ? 'bg-slate-900/80 border-slate-800 text-slate-300' : 'bg-white border-slate-200 text-slate-600'
                }`}>
                    <span className="font-mono font-bold text-cyan-400">{sheetContext?.activeSheet || 'Sheet1'}!{activeCell}</span>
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
                        <span className="opacity-75">Empty sheet — asks for data create raw data only</span>
                    )}
                </div>
            </div>

            {/* Searchable Supported Commands Directory Overlay */}
            {showCommandsDrawer ? (
                <div className="flex-1 overflow-y-auto p-3 space-y-3 text-xs">
                    <div className="flex items-center justify-between">
                        <span className="font-bold text-cyan-400 flex items-center gap-1.5">
                            <BookOpen size={13} /> Supported OfficeIntel Commands
                        </span>
                        <button
                            type="button"
                            onClick={() => setShowCommandsDrawer(false)}
                            className="text-[11px] opacity-70 hover:opacity-100 underline"
                        >
                            Back to Chat
                        </button>
                    </div>
                    <div className={`flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border ${
                        isDark ? 'bg-slate-900 border-slate-800' : 'bg-slate-50 border-slate-200'
                    }`}>
                        <Search size={12} className="opacity-50" />
                        <input
                            type="text"
                            value={commandSearch}
                            onChange={(e) => setCommandSearch(e.target.value)}
                            placeholder="Filter commands (sheet, sort, border, chart...)"
                            className="flex-1 bg-transparent outline-none text-[11px]"
                        />
                    </div>
                    {filteredCatalog.map((group) => (
                        <div key={group.category} className="space-y-1.5">
                            <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                                {group.category}
                            </div>
                            <div className="space-y-1.5">
                                {group.items.map((item) => (
                                    <button
                                        key={item.title}
                                        type="button"
                                        onClick={() => {
                                            setPrompt(item.prompt);
                                            setShowCommandsDrawer(false);
                                            requestAnimationFrame(() => inputRef.current?.focus());
                                        }}
                                        className={`w-full text-left p-2 rounded-xl border transition space-y-0.5 ${
                                            isDark
                                                ? 'bg-slate-900/70 border-slate-800 hover:border-cyan-500/60'
                                                : 'bg-slate-50 border-slate-200 hover:border-cyan-500'
                                        }`}
                                    >
                                        <div className="font-bold text-[11px] flex items-center justify-between">
                                            <span>{item.title}</span>
                                            <span className="text-[10px] text-cyan-400 font-semibold">Insert ↗</span>
                                        </div>
                                        <p className="text-[10px] opacity-70">{item.desc}</p>
                                    </button>
                                ))}
                            </div>
                        </div>
                    ))}
                </div>
            ) : mode === 'quick' ? (
                <div className="flex-1 overflow-y-auto p-3.5 space-y-3 text-xs">
                    <div className={`p-3 rounded-xl border space-y-1.5 ${
                        isDark ? 'bg-slate-900/70 border-slate-800 text-slate-300' : 'bg-slate-50 border-slate-200 text-slate-700'
                    }`}>
                        <div className="font-bold flex items-center gap-1.5 text-cyan-400">
                            <Zap size={13} />
                            <span>Quick Command ({sheetContext?.activeSheet || 'Sheet1'}!{activeCell})</span>
                        </div>
                        <p className="text-[11px] opacity-80 leading-relaxed">
                            Ask for any command: new sheet + data, formulas, sorting, borders, freeze panes, or 3D charts. Preview before applying.
                        </p>
                    </div>

                    {latestAssistantActionMsg && (
                        <div className="space-y-1">
                            <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-1">
                                Latest Result
                            </span>
                            {renderActionPreview(latestAssistantActionMsg)}
                        </div>
                    )}

                    {isLoading && (
                        <div className="flex items-center gap-2 p-3 text-xs text-cyan-400 animate-pulse">
                            <RefreshCw size={14} className="animate-spin" />
                            <span>OfficeIntel is preparing exact command...</span>
                        </div>
                    )}
                </div>
            ) : (
                <div className="flex-1 overflow-y-auto p-3.5 space-y-3 text-xs">
                    {messages.map((msg, idx) => {
                        const isUser = msg.role === 'user';
                        const isEditingThis = editingMsgId === msg.id;
                        return (
                            <div
                                key={msg.id || idx}
                                className={`group flex flex-col gap-1 ${isUser ? 'items-end' : 'items-start'}`}
                            >
                                <div
                                    className={`max-w-[94%] p-3 rounded-2xl leading-relaxed ${
                                        isUser
                                            ? 'bg-cyan-600 text-white rounded-br-none shadow-md'
                                            : isDark
                                                ? 'bg-slate-900 border border-slate-800/80 text-slate-200 rounded-bl-none shadow-xs'
                                                : 'bg-slate-100 border border-slate-200 text-slate-800 rounded-bl-none shadow-xs'
                                    }`}
                                >
                                    {isEditingThis ? (
                                        <div className="space-y-2 min-w-[220px]">
                                            <textarea
                                                rows={3}
                                                value={editingDraft}
                                                onChange={(e) => setEditingDraft(e.target.value)}
                                                className="w-full p-2 rounded-lg text-xs bg-slate-950/90 text-white border border-cyan-300 outline-none resize-y"
                                                autoFocus
                                            />
                                            <div className="flex items-center justify-end gap-1.5">
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setEditingMsgId(null);
                                                        setEditingDraft('');
                                                    }}
                                                    className="px-2 py-1 rounded bg-white/15 hover:bg-white/25 text-[10px] font-semibold"
                                                >
                                                    Cancel
                                                </button>
                                                <button
                                                    type="button"
                                                    disabled={!editingDraft.trim() || isLoading}
                                                    onClick={() => handleEditAndResubmit(idx, editingDraft)}
                                                    className="px-2.5 py-1 rounded bg-white text-cyan-700 font-bold text-[10px] hover:bg-cyan-50"
                                                >
                                                    Save &amp; Resubmit
                                                </button>
                                            </div>
                                        </div>
                                    ) : (
                                        <p className="whitespace-pre-wrap select-text">{msg.content}</p>
                                    )}
                                    {!isUser && renderActionPreview(msg)}
                                </div>

                                {/* Standard Chatbot Message Toolbar (Edit / Copy / Regenerate / Refine / Feedback) */}
                                {!isEditingThis && (
                                    <div className="flex items-center gap-1 px-1 text-[10px] text-slate-400">
                                        <button
                                            type="button"
                                            onClick={() => handleCopyText(
                                                msg.id || `c_${idx}`,
                                                isUser ? msg.content : formatAssistantMessageForCopy(msg)
                                            )}
                                            title={isUser ? 'Copy prompt' : 'Copy response'}
                                            aria-label={isUser ? 'Copy prompt' : 'Copy response'}
                                            className={`p-1 rounded transition ${
                                                copiedId === (msg.id || `c_${idx}`)
                                                    ? 'text-emerald-400'
                                                    : 'hover:text-cyan-400 hover:bg-slate-800/40'
                                            }`}
                                        >
                                            {copiedId === (msg.id || `c_${idx}`) ? <Check size={12} /> : <Copy size={12} />}
                                        </button>

                                        {isUser ? (
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setEditingMsgId(msg.id);
                                                    setEditingDraft(msg.content);
                                                }}
                                                title="Edit prompt & resubmit"
                                                aria-label="Edit prompt"
                                                className="p-1 rounded hover:text-cyan-400 hover:bg-slate-800/40 transition flex items-center gap-0.5"
                                            >
                                                <Pencil size={11} />
                                            </button>
                                        ) : idx > 0 && (
                                            <>
                                                <button
                                                    type="button"
                                                    disabled={isLoading}
                                                    onClick={() => handleRegenerateAssistant(idx)}
                                                    title="Regenerate response"
                                                    aria-label="Regenerate response"
                                                    className="p-1 rounded hover:text-cyan-400 hover:bg-slate-800/40 transition disabled:opacity-40"
                                                >
                                                    <RotateCcw size={11} />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setPrompt(`Refine previous (${msg.sourcePrompt || 'task'}): `);
                                                        requestAnimationFrame(() => inputRef.current?.focus());
                                                    }}
                                                    title="Refine or follow up"
                                                    aria-label="Refine result"
                                                    className="p-1 rounded hover:text-cyan-400 hover:bg-slate-800/40 transition"
                                                >
                                                    <Wand2 size={11} />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => handleFeedbackToggle(msg.id, 'up')}
                                                    title="Helpful"
                                                    aria-label="Thumbs up"
                                                    className={`p-1 rounded transition ${
                                                        msg.feedback === 'up' ? 'text-emerald-400' : 'hover:text-emerald-400 hover:bg-slate-800/40'
                                                    }`}
                                                >
                                                    <ThumbsUp size={11} />
                                                </button>
                                                <button
                                                    type="button"
                                                    onClick={() => handleFeedbackToggle(msg.id, 'down')}
                                                    title="Not helpful"
                                                    aria-label="Thumbs down"
                                                    className={`p-1 rounded transition ${
                                                        msg.feedback === 'down' ? 'text-rose-400' : 'hover:text-rose-400 hover:bg-slate-800/40'
                                                    }`}
                                                >
                                                    <ThumbsDown size={11} />
                                                </button>
                                            </>
                                        )}
                                    </div>
                                )}
                            </div>
                        );
                    })}

                    {isLoading && (
                        <div className="flex items-center gap-2 p-3 text-xs text-cyan-400 animate-pulse">
                            <RefreshCw size={14} className="animate-spin" />
                            <span>OfficeIntel is analyzing &amp; executing intent...</span>
                        </div>
                    )}
                    <div ref={messagesEndRef} />
                </div>
            )}

            {/* Quick Action Suggestion Chips */}
            <div className={`p-2.5 border-t space-y-1.5 ${
                isDark ? 'border-slate-800/80 bg-slate-900/40' : 'border-slate-200 bg-slate-50/60'
            }`}>
                <span className="text-[10px] font-bold uppercase tracking-wider text-slate-400 px-1">Quick Prompts</span>
                <div className="grid grid-cols-2 gap-1.5">
                    {QUICK_PROMPT_CHIPS.map((chip, idx) => (
                        <button
                            key={idx}
                            type="button"
                            onClick={() => runPromptRequest(chip.prompt)}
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
                    runPromptRequest(prompt);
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
                            ? `Command for ${activeCell} (Ctrl/Cmd+K)...`
                            : 'Ask OfficeIntel (new sheet, data, format, sort, 3D chart...)'
                    }
                    disabled={isLoading}
                    className={`flex-1 px-3 py-2 rounded-xl text-xs border outline-none transition ${
                        isDark
                            ? 'bg-slate-900 border-slate-800 text-white focus:border-cyan-500 placeholder-slate-500'
                            : 'bg-slate-50 border-slate-300 text-slate-900 focus:border-cyan-600 placeholder-slate-400'
                    }`}
                />
                {isLoading ? (
                    <button
                        type="button"
                        onClick={handleStopGeneration}
                        className="p-2 rounded-xl bg-rose-600 hover:bg-rose-500 text-white font-bold transition flex items-center justify-center shadow-md"
                        title="Stop request"
                        aria-label="Stop OfficeIntel request"
                    >
                        <Square size={14} />
                    </button>
                ) : (
                    <button
                        type="submit"
                        disabled={!prompt.trim()}
                        className={`p-2 rounded-xl text-white font-bold transition flex items-center justify-center ${
                            !prompt.trim()
                                ? 'bg-slate-700/50 opacity-40 cursor-not-allowed'
                                : 'bg-cyan-600 hover:bg-cyan-500 shadow-md shadow-cyan-600/20'
                        }`}
                        title="Send to OfficeIntel"
                        aria-label="Send to OfficeIntel"
                    >
                        <Send size={15} />
                    </button>
                )}
            </form>
        </aside>
    );
}
