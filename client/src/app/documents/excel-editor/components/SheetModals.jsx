'use client';

import React, { useState, useEffect } from 'react';
import {
    X, Search, Trash2, Plus, Database, Clock, Printer,
    Keyboard, BookOpen, ShieldCheck, Layers, Tags, ScissorsLineDashed,
    Link2, Image as ImageIcon, Upload, RotateCcw
} from 'lucide-react';
import {
    EXCEL_SHORTCUT_CATALOG,
    FORMULA_SUGGESTIONS,
    colToLetter,
    formatCellDisplayValue
} from '../utils/sheetHelpers';

/**
 * Unified container for LabSheets modals & floating overlays:
 * Context menu, Validation Picker, Find & Replace, Rename Sheet,
 * Conditional Formatting, Data Validation, Named Ranges, Remove Duplicates,
 * Split Text to Columns, Insert Hyperlink, Insert Image (URL / Upload),
 * School Data Import, Revisions History, Shortcuts + Functions, Print Preview.
 */
export default function SheetModals({
    isDark,
    canEdit,
    activeSheet,
    rowCount,
    colCount,
    title,
    headerFooter,
    setHeaderFooter,
    // Context Menu
    contextMenu,
    onCloseContextMenu,
    onCut,
    onCopy,
    onPaste,
    onPasteSpecial,
    onClearSelection,
    onInsertRow,
    onInsertCol,
    onDeleteActiveRow,
    onDeleteActiveCol,
    onHideActiveRow,
    onHideActiveCol,
    onAddCommentAtCell,
    // Validation Dropdown
    validationDropdown,
    onCloseValidationDropdown,
    onSelectValidationItem,
    // Find & Replace
    showFindReplace,
    onCloseFindReplace,
    findQuery,
    setFindQuery,
    replaceQuery,
    setReplaceQuery,
    matchCase,
    setMatchCase,
    findMatches,
    activeMatchIdx,
    onStepMatch,
    onReplaceOne,
    onReplaceAll,
    // Rename Sheet
    renameModal,
    setRenameModal,
    onConfirmRenameSheet,
    // Conditional Formatting
    showCondFormat,
    onCloseCondFormat,
    condRules,
    onAddCondRule,
    onDeleteCondRule,
    // Data Validation
    showValidationModal,
    onCloseValidationModal,
    validationTarget,
    setValidationTarget,
    onSaveValidationRule,
    // Named Ranges
    showNamedRanges,
    onCloseNamedRanges,
    namedRanges,
    selectionRange,
    onAddNamedRange,
    onDeleteNamedRange,
    onJumpToTarget,
    // Remove Duplicates
    showRemoveDuplicates,
    onCloseRemoveDuplicates,
    onExecuteRemoveDuplicates,
    // Split Text to Columns
    showSplitText,
    onCloseSplitText,
    onExecuteSplitText,
    // Hyperlink Modal
    hyperlinkModal,
    setHyperlinkModal,
    onConfirmHyperlink,
    // Image Modal
    imageModal,
    setImageModal,
    onConfirmImage,
    // School Data Modal
    showSchoolData,
    onCloseSchoolData,
    schoolDataLoading,
    onLoadSchoolDataset,
    // Revisions Modal
    showRevisions,
    onCloseRevisions,
    revisions,
    revisionsLoading,
    onRestoreRevision,
    // Shortcuts Modal
    showShortcuts,
    onCloseShortcuts,
    // Print Preview Modal
    showPrintPreview,
    onClosePrintPreview
}) {
    const [condForm, setCondForm] = useState({
        condition: 'gt',
        val: '50',
        val2: '100',
        bg: '#dcfce7',
        color: '#166534'
    });
    const [valRuleForm, setValRuleForm] = useState({
        type: 'list',
        itemsText: 'Pass, Review, Fail',
        min: '0',
        max: '100'
    });
    const [namedForm, setNamedForm] = useState({ name: '', range: '' });
    const [dupForm, setDupForm] = useState({ hasHeader: true, cols: [] });
    const [splitDelimiter, setSplitDelimiter] = useState(',');
    const [customDelimiter, setCustomDelimiter] = useState('|');
    const [linkForm, setLinkForm] = useState({ text: '', url: 'https://' });
    const [imgUrlDraft, setImgUrlDraft] = useState('');
    const [shortcutTab, setShortcutTab] = useState('shortcuts'); // 'shortcuts' | 'formulas'

    useEffect(() => {
        if (showNamedRanges) {
            const r = selectionRange
                ? (selectionRange.start === selectionRange.end ? selectionRange.start : `${selectionRange.start}:${selectionRange.end}`)
                : 'A1:D10';
            setNamedForm({ name: '', range: r });
        }
    }, [showNamedRanges, selectionRange]);

    useEffect(() => {
        if (hyperlinkModal?.isOpen) {
            setLinkForm({ text: hyperlinkModal.initialText || '', url: hyperlinkModal.initialUrl || 'https://' });
        }
    }, [hyperlinkModal]);

    useEffect(() => {
        if (imageModal?.isOpen) {
            setImgUrlDraft(imageModal.initialUrl || '');
        }
    }, [imageModal]);

    const overlayCls = 'fixed inset-0 z-[110] bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4';
    const cardCls = `w-full rounded-2xl border shadow-2xl overflow-hidden ${
        isDark ? 'bg-slate-900 border-slate-700 text-slate-100' : 'bg-white border-slate-200 text-slate-800'
    }`;
    const inputCls = `w-full px-3 py-1.5 rounded-lg border text-xs focus:outline-none focus:ring-1 focus:ring-emerald-500 ${
        isDark ? 'bg-slate-950 border-slate-700 text-white' : 'bg-slate-50 border-slate-300 text-slate-900'
    }`;

    return (
        <>
            {/* 1. Floating Cell Context Menu */}
            {contextMenu && (
                <div
                    onMouseDown={(e) => e.stopPropagation()}
                    style={{
                        left: typeof window !== 'undefined' ? `${Math.min(contextMenu.x, window.innerWidth - 210)}px` : '100px',
                        top: typeof window !== 'undefined' ? `${Math.min(contextMenu.y, window.innerHeight - 320)}px` : '100px'
                    }}
                    className={`fixed z-[120] w-48 rounded-xl border shadow-2xl py-1 text-xs ${
                        isDark ? 'bg-slate-900 border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-800'
                    }`}
                >
                    {canEdit && (
                        <>
                            <button type="button" onClick={() => { onCut(); onCloseContextMenu(); }} className={`w-full px-3 py-1.5 text-left ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>Cut</button>
                            <button type="button" onClick={() => { onCopy(); onCloseContextMenu(); }} className={`w-full px-3 py-1.5 text-left ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>Copy</button>
                            <button type="button" onClick={() => { onPaste(); onCloseContextMenu(); }} className={`w-full px-3 py-1.5 text-left ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>Paste</button>
                            <button type="button" onClick={() => { onPasteSpecial('values'); onCloseContextMenu(); }} className={`w-full px-3 py-1.5 text-left ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>Paste Values Only</button>
                            <div className={`my-1 h-px ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`} />
                            <button type="button" onClick={() => { onInsertRow(0); onCloseContextMenu(); }} className={`w-full px-3 py-1.5 text-left ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>Insert Row Above</button>
                            <button type="button" onClick={() => { onInsertCol(0); onCloseContextMenu(); }} className={`w-full px-3 py-1.5 text-left ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>Insert Column Left</button>
                            <button type="button" onClick={() => { onHideActiveRow(); onCloseContextMenu(); }} className={`w-full px-3 py-1.5 text-left ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>Hide Active Row</button>
                            <button type="button" onClick={() => { onHideActiveCol(); onCloseContextMenu(); }} className={`w-full px-3 py-1.5 text-left ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>Hide Active Column</button>
                            <button type="button" onClick={() => { onDeleteActiveRow(); onCloseContextMenu(); }} className={`w-full px-3 py-1.5 text-left text-rose-500 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>Delete Active Row</button>
                            <button type="button" onClick={() => { onDeleteActiveCol(); onCloseContextMenu(); }} className={`w-full px-3 py-1.5 text-left text-rose-500 ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>Delete Active Column</button>
                            <div className={`my-1 h-px ${isDark ? 'bg-slate-800' : 'bg-slate-200'}`} />
                            <button type="button" onClick={() => { onClearSelection(); onCloseContextMenu(); }} className={`w-full px-3 py-1.5 text-left ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>Clear Cell Contents</button>
                        </>
                    )}
                    {!canEdit && (
                        <button type="button" onClick={() => { onCopy(); onCloseContextMenu(); }} className={`w-full px-3 py-1.5 text-left ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>Copy Selection</button>
                    )}
                    <button type="button" onClick={() => { onAddCommentAtCell(); onCloseContextMenu(); }} className={`w-full px-3 py-1.5 text-left ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}>Add Comment</button>
                </div>
            )}

            {/* 2. Data Validation Cell Dropdown Picker */}
            {validationDropdown && (
                <div
                    onMouseDown={(e) => e.stopPropagation()}
                    style={{
                        left: `${Math.min(validationDropdown.x, (typeof window !== 'undefined' ? window.innerWidth : 1000) - 180)}px`,
                        top: `${Math.min(validationDropdown.y, (typeof window !== 'undefined' ? window.innerHeight : 800) - 220)}px`
                    }}
                    className={`fixed z-[120] w-44 max-h-52 overflow-y-auto rounded-xl border shadow-2xl py-1 text-xs ${
                        isDark ? 'bg-slate-900 border-slate-700 text-slate-200' : 'bg-white border-slate-200 text-slate-800'
                    }`}
                >
                    {validationDropdown.items.map((item) => (
                        <button
                            key={item}
                            type="button"
                            onClick={() => {
                                onSelectValidationItem(validationDropdown.coord, item);
                                onCloseValidationDropdown();
                            }}
                            className={`w-full px-3 py-1.5 text-left ${isDark ? 'hover:bg-slate-800' : 'hover:bg-slate-100'}`}
                        >
                            {item}
                        </button>
                    ))}
                </div>
            )}

            {/* 3. Find & Replace Floating Panel */}
            {showFindReplace && (
                <div className="fixed top-28 right-6 z-[105] w-80 rounded-2xl border shadow-2xl p-4 space-y-3 bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 text-xs">
                    <div className="flex items-center justify-between font-bold">
                        <span className="flex items-center gap-1.5"><Search size={13} className="text-emerald-500" /> Find &amp; Replace</span>
                        <button type="button" onClick={onCloseFindReplace}><X size={14} /></button>
                    </div>
                    <input type="text" placeholder="Find text or value..." value={findQuery} onChange={(e) => setFindQuery(e.target.value)} className={inputCls} autoFocus />
                    <input type="text" placeholder="Replace with..." value={replaceQuery} onChange={(e) => setReplaceQuery(e.target.value)} className={inputCls} />
                    <div className="flex items-center justify-between">
                        <label className="flex items-center gap-1.5 cursor-pointer">
                            <input type="checkbox" checked={matchCase} onChange={(e) => setMatchCase(e.target.checked)} />
                            <span>Match case</span>
                        </label>
                        <span className="font-mono text-[11px] opacity-70">
                            {findMatches.length > 0 ? `${activeMatchIdx + 1} / ${findMatches.length}` : '0 matches'}
                        </span>
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                        <button type="button" onClick={() => onStepMatch(-1)} className={`py-1.5 rounded-lg border font-semibold ${isDark ? 'border-slate-700 hover:bg-slate-800' : 'border-slate-300 hover:bg-slate-100'}`}>Previous</button>
                        <button type="button" onClick={() => onStepMatch(1)} className="py-1.5 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold">Find Next</button>
                        {canEdit && (
                            <>
                                <button type="button" onClick={onReplaceOne} className={`py-1.5 rounded-lg border font-semibold ${isDark ? 'border-slate-700 hover:bg-slate-800' : 'border-slate-300 hover:bg-slate-100'}`}>Replace</button>
                                <button type="button" onClick={onReplaceAll} className="py-1.5 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold">Replace All</button>
                            </>
                        )}
                    </div>
                </div>
            )}

            {/* 4. Rename Sheet Modal */}
            {renameModal && (
                <div className={overlayCls} onClick={(e) => e.target === e.currentTarget && setRenameModal(null)}>
                    <form
                        onSubmit={(e) => { e.preventDefault(); onConfirmRenameSheet(); }}
                        className={`${cardCls} max-w-sm p-5 space-y-3`}
                    >
                        <div className="flex items-center justify-between font-bold text-sm">
                            <span>Rename Worksheet</span>
                            <button type="button" onClick={() => setRenameModal(null)}><X size={15} /></button>
                        </div>
                        <input
                            type="text"
                            autoFocus
                            value={renameModal.name}
                            onChange={(e) => setRenameModal((p) => ({ ...p, name: e.target.value }))}
                            className={inputCls}
                        />
                        <div className="flex justify-end gap-2">
                            <button type="button" onClick={() => setRenameModal(null)} className="px-3 py-1.5 rounded-lg text-xs opacity-70 hover:underline">Cancel</button>
                            <button type="submit" className="px-4 py-1.5 rounded-lg bg-emerald-600 text-white text-xs font-semibold">Save Name</button>
                        </div>
                    </form>
                </div>
            )}

            {/* 5. Conditional Formatting Modal */}
            {showCondFormat && (
                <div className={overlayCls} onClick={(e) => e.target === e.currentTarget && onCloseCondFormat()}>
                    <div className={`${cardCls} max-w-md p-5 space-y-4 text-xs`}>
                        <div className="flex items-center justify-between font-bold text-sm">
                            <span className="flex items-center gap-2"><Layers size={15} className="text-emerald-500" /> Conditional Formatting</span>
                            <button type="button" onClick={onCloseCondFormat}><X size={15} /></button>
                        </div>

                        <div className="grid grid-cols-2 gap-2.5">
                            <div>
                                <label className="block font-semibold mb-1">Condition</label>
                                <select value={condForm.condition} onChange={(e) => setCondForm((p) => ({ ...p, condition: e.target.value }))} className={inputCls}>
                                    <option value="gt">Greater than (&gt;)</option>
                                    <option value="lt">Less than (&lt;)</option>
                                    <option value="eq">Equals (=)</option>
                                    <option value="neq">Not equal (≠)</option>
                                    <option value="between">Between</option>
                                    <option value="contains">Text contains</option>
                                </select>
                            </div>
                            <div>
                                <label className="block font-semibold mb-1">Value</label>
                                <input type="text" value={condForm.val} onChange={(e) => setCondForm((p) => ({ ...p, val: e.target.value }))} className={inputCls} />
                            </div>
                            {condForm.condition === 'between' && (
                                <div className="col-span-2">
                                    <label className="block font-semibold mb-1">And Upper Value</label>
                                    <input type="text" value={condForm.val2} onChange={(e) => setCondForm((p) => ({ ...p, val2: e.target.value }))} className={inputCls} />
                                </div>
                            )}
                            <div>
                                <label className="block font-semibold mb-1">Fill Color</label>
                                <input type="color" value={condForm.bg} onChange={(e) => setCondForm((p) => ({ ...p, bg: e.target.value }))} className="w-full h-8 rounded cursor-pointer" />
                            </div>
                            <div>
                                <label className="block font-semibold mb-1">Text Color</label>
                                <input type="color" value={condForm.color} onChange={(e) => setCondForm((p) => ({ ...p, color: e.target.value }))} className="w-full h-8 rounded cursor-pointer" />
                            </div>
                        </div>

                        <button
                            type="button"
                            onClick={() => onAddCondRule(condForm)}
                            className="w-full py-2 rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white font-semibold flex items-center justify-center gap-1"
                        >
                            <Plus size={13} /> Add Highlight Rule
                        </button>

                        {condRules.length > 0 && (
                            <div className="space-y-1.5 max-h-40 overflow-y-auto pt-2 border-t border-slate-200 dark:border-slate-800">
                                {condRules.map((rule) => (
                                    <div key={rule.id} className="flex items-center justify-between px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800">
                                        <div className="flex items-center gap-2">
                                            <span style={{ backgroundColor: rule.bg, color: rule.color }} className="px-2 py-0.5 rounded font-semibold">Abc</span>
                                            <span>{rule.condition} <strong>{rule.val}</strong>{rule.val2 ? ` – ${rule.val2}` : ''}</span>
                                        </div>
                                        <button type="button" onClick={() => onDeleteCondRule(rule.id)} className="text-rose-500"><Trash2 size={13} /></button>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>
                </div>
            )}

            {/* 6. Data Validation Modal */}
            {showValidationModal && (
                <div className={overlayCls} onClick={(e) => e.target === e.currentTarget && onCloseValidationModal()}>
                    <div className={`${cardCls} max-w-md p-5 space-y-3 text-xs`}>
                        <div className="flex items-center justify-between font-bold text-sm">
                            <span className="flex items-center gap-2"><ShieldCheck size={15} className="text-emerald-500" /> Data Validation</span>
                            <button type="button" onClick={onCloseValidationModal}><X size={15} /></button>
                        </div>
                        <div>
                            <label className="block font-semibold mb-1">Apply to Cell / Range</label>
                            <input type="text" value={validationTarget} onChange={(e) => setValidationTarget(e.target.value.toUpperCase())} className={`${inputCls} font-mono`} />
                        </div>
                        <div>
                            <label className="block font-semibold mb-1">Rule Type</label>
                            <select value={valRuleForm.type} onChange={(e) => setValRuleForm((p) => ({ ...p, type: e.target.value }))} className={inputCls}>
                                <option value="list">Dropdown List of Values</option>
                                <option value="number_range">Number Range (Min – Max)</option>
                                <option value="none">Clear Validation Rule</option>
                            </select>
                        </div>
                        {valRuleForm.type === 'list' && (
                            <div>
                                <label className="block font-semibold mb-1">Dropdown Items (comma-separated)</label>
                                <input type="text" value={valRuleForm.itemsText} onChange={(e) => setValRuleForm((p) => ({ ...p, itemsText: e.target.value }))} className={inputCls} />
                            </div>
                        )}
                        {valRuleForm.type === 'number_range' && (
                            <div className="grid grid-cols-2 gap-2">
                                <div>
                                    <label className="block font-semibold mb-1">Min</label>
                                    <input type="number" value={valRuleForm.min} onChange={(e) => setValRuleForm((p) => ({ ...p, min: e.target.value }))} className={inputCls} />
                                </div>
                                <div>
                                    <label className="block font-semibold mb-1">Max</label>
                                    <input type="number" value={valRuleForm.max} onChange={(e) => setValRuleForm((p) => ({ ...p, max: e.target.value }))} className={inputCls} />
                                </div>
                            </div>
                        )}
                        <div className="flex justify-end gap-2 pt-2">
                            <button type="button" onClick={onCloseValidationModal} className="px-3 py-1.5 opacity-70 hover:underline">Cancel</button>
                            <button type="button" onClick={() => onSaveValidationRule(validationTarget, valRuleForm)} className="px-4 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold">Apply Rule</button>
                        </div>
                    </div>
                </div>
            )}

            {/* 7. Named Ranges Manager */}
            {showNamedRanges && (
                <div className={overlayCls} onClick={(e) => e.target === e.currentTarget && onCloseNamedRanges()}>
                    <div className={`${cardCls} max-w-md p-5 space-y-3 text-xs`}>
                        <div className="flex items-center justify-between font-bold text-sm">
                            <span className="flex items-center gap-2"><Tags size={15} className="text-emerald-500" /> Named Ranges</span>
                            <button type="button" onClick={onCloseNamedRanges}><X size={15} /></button>
                        </div>
                        <div className="grid grid-cols-2 gap-2">
                            <input
                                type="text"
                                placeholder="Name (e.g. TAX_RATE)"
                                value={namedForm.name}
                                onChange={(e) => setNamedForm((p) => ({ ...p, name: e.target.value.replace(/[^A-Za-z0-9_]/g, '').toUpperCase() }))}
                                className={`${inputCls} font-mono`}
                            />
                            <input
                                type="text"
                                placeholder="Range (e.g. B2:B20)"
                                value={namedForm.range}
                                onChange={(e) => setNamedForm((p) => ({ ...p, range: e.target.value.toUpperCase() }))}
                                className={`${inputCls} font-mono`}
                            />
                        </div>
                        <button
                            type="button"
                            onClick={() => {
                                if (!namedForm.name || !namedForm.range) return;
                                onAddNamedRange(namedForm.name, namedForm.range);
                                setNamedForm({ name: '', range: namedForm.range });
                            }}
                            className="w-full py-1.5 rounded-lg bg-emerald-600 text-white font-semibold"
                        >
                            Save Named Range (use inside =SUM(NAME))
                        </button>
                        <div className="max-h-44 overflow-y-auto space-y-1.5 pt-2 border-t border-slate-200 dark:border-slate-800">
                            {Object.entries(namedRanges || {}).length === 0 ? (
                                <div className="opacity-60 text-center py-3">No named ranges defined yet.</div>
                            ) : (
                                Object.entries(namedRanges).map(([name, range]) => (
                                    <div key={name} className="flex items-center justify-between px-2.5 py-1.5 rounded-lg border border-slate-200 dark:border-slate-800">
                                        <button type="button" onClick={() => { onJumpToTarget(name); onCloseNamedRanges(); }} className="flex items-center gap-2 hover:underline">
                                            <span className="font-mono font-bold text-emerald-500">{name}</span>
                                            <span className="font-mono opacity-60">{range}</span>
                                        </button>
                                        <button type="button" onClick={() => onDeleteNamedRange(name)} className="text-rose-500"><Trash2 size={13} /></button>
                                    </div>
                                ))
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* 8. Remove Duplicates Modal */}
            {showRemoveDuplicates && (
                <div className={overlayCls} onClick={(e) => e.target === e.currentTarget && onCloseRemoveDuplicates()}>
                    <div className={`${cardCls} max-w-md p-5 space-y-3 text-xs`}>
                        <div className="flex items-center justify-between font-bold text-sm">
                            <span>Remove Duplicate Rows</span>
                            <button type="button" onClick={onCloseRemoveDuplicates}><X size={15} /></button>
                        </div>
                        <label className="flex items-center gap-2 cursor-pointer">
                            <input type="checkbox" checked={dupForm.hasHeader} onChange={(e) => setDupForm((p) => ({ ...p, hasHeader: e.target.checked }))} />
                            <span>Row 1 contains column headers</span>
                        </label>
                        <div>
                            <div className="font-semibold mb-1.5">Columns to compare (empty = all used columns)</div>
                            <div className="flex flex-wrap gap-1.5 max-h-36 overflow-y-auto">
                                {Array.from({ length: Math.min(26, colCount) }, (_, idx) => {
                                    const colL = colToLetter(idx);
                                    const checked = dupForm.cols.includes(idx);
                                    return (
                                        <button
                                            key={colL}
                                            type="button"
                                            onClick={() => setDupForm((p) => ({
                                                ...p,
                                                cols: checked ? p.cols.filter((c) => c !== idx) : [...p.cols, idx]
                                            }))}
                                            className={`px-2 py-1 rounded border font-mono ${
                                                checked ? 'bg-emerald-600 text-white border-emerald-500' : isDark ? 'border-slate-700' : 'border-slate-300'
                                            }`}
                                        >
                                            {colL}
                                        </button>
                                    );
                                })}
                            </div>
                        </div>
                        <div className="flex justify-end gap-2 pt-2">
                            <button type="button" onClick={onCloseRemoveDuplicates} className="px-3 py-1.5 opacity-70">Cancel</button>
                            <button type="button" onClick={() => onExecuteRemoveDuplicates(dupForm)} className="px-4 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold">Remove Duplicates</button>
                        </div>
                    </div>
                </div>
            )}

            {/* 9. Split Text to Columns Modal */}
            {showSplitText && (
                <div className={overlayCls} onClick={(e) => e.target === e.currentTarget && onCloseSplitText()}>
                    <div className={`${cardCls} max-w-sm p-5 space-y-3 text-xs`}>
                        <div className="flex items-center justify-between font-bold text-sm">
                            <span className="flex items-center gap-2"><ScissorsLineDashed size={15} className="text-emerald-500" /> Split Text to Columns</span>
                            <button type="button" onClick={onCloseSplitText}><X size={15} /></button>
                        </div>
                        <select value={splitDelimiter} onChange={(e) => setSplitDelimiter(e.target.value)} className={inputCls}>
                            <option value=",">Comma (,)</option>
                            <option value=" ">Space ( )</option>
                            <option value=";">Semicolon (;)</option>
                            <option value="\t">Tab</option>
                            <option value="custom">Custom Delimiter</option>
                        </select>
                        {splitDelimiter === 'custom' && (
                            <input type="text" value={customDelimiter} onChange={(e) => setCustomDelimiter(e.target.value)} placeholder="Delimiter" className={inputCls} />
                        )}
                        <div className="flex justify-end gap-2 pt-1">
                            <button type="button" onClick={onCloseSplitText} className="px-3 py-1.5 opacity-70">Cancel</button>
                            <button
                                type="button"
                                onClick={() => onExecuteSplitText(splitDelimiter === 'custom' ? customDelimiter : (splitDelimiter === '\\t' ? '\t' : splitDelimiter))}
                                className="px-4 py-1.5 rounded-lg bg-emerald-600 text-white font-semibold"
                            >
                                Split Cells
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* 10. Insert Hyperlink Modal */}
            {hyperlinkModal?.isOpen && (
                <div className={overlayCls} onClick={(e) => e.target === e.currentTarget && setHyperlinkModal(null)}>
                    <form
                        onSubmit={(e) => {
                            e.preventDefault();
                            onConfirmHyperlink(linkForm);
                            setHyperlinkModal(null);
                        }}
                        className={`${cardCls} max-w-sm p-5 space-y-3 text-xs`}
                    >
                        <div className="flex items-center justify-between font-bold text-sm">
                            <span className="flex items-center gap-2"><Link2 size={15} className="text-sky-500" /> Insert Cell Hyperlink</span>
                            <button type="button" onClick={() => setHyperlinkModal(null)}><X size={15} /></button>
                        </div>
                        <div>
                            <label className="block font-semibold mb-1">Display Label</label>
                            <input type="text" value={linkForm.text} onChange={(e) => setLinkForm((p) => ({ ...p, text: e.target.value }))} placeholder="Open Reference" className={inputCls} />
                        </div>
                        <div>
                            <label className="block font-semibold mb-1">URL</label>
                            <input type="url" required value={linkForm.url} onChange={(e) => setLinkForm((p) => ({ ...p, url: e.target.value }))} placeholder="https://..." className={inputCls} autoFocus />
                        </div>
                        <div className="flex justify-end gap-2 pt-1">
                            <button type="button" onClick={() => setHyperlinkModal(null)} className="px-3 py-1.5 opacity-70">Cancel</button>
                            <button type="submit" className="px-4 py-1.5 rounded-lg bg-sky-600 text-white font-semibold">Apply Link</button>
                        </div>
                    </form>
                </div>
            )}

            {/* 11. Insert Image Modal (replaces browser prompt) */}
            {imageModal?.isOpen && (
                <div className={overlayCls} onClick={(e) => e.target === e.currentTarget && setImageModal(null)}>
                    <div className={`${cardCls} max-w-sm p-5 space-y-3 text-xs`}>
                        <div className="flex items-center justify-between font-bold text-sm">
                            <span className="flex items-center gap-2"><ImageIcon size={15} className="text-emerald-500" /> Insert Image into Cell</span>
                            <button type="button" onClick={() => setImageModal(null)}><X size={15} /></button>
                        </div>
                        <div>
                            <label className="block font-semibold mb-1">Image URL</label>
                            <input type="url" value={imgUrlDraft} onChange={(e) => setImgUrlDraft(e.target.value)} placeholder="https://example.com/chart.png" className={inputCls} autoFocus />
                        </div>
                        <div className="flex items-center justify-between pt-1">
                            <label className={`px-3 py-1.5 rounded-lg border font-semibold cursor-pointer flex items-center gap-1.5 ${isDark ? 'border-slate-700 hover:bg-slate-800' : 'border-slate-300 hover:bg-slate-100'}`}>
                                <Upload size={12} /> Upload Local Image
                                <input
                                    type="file"
                                    accept="image/*"
                                    className="hidden"
                                    onChange={(e) => {
                                        const file = e.target.files?.[0];
                                        if (!file) return;
                                        const reader = new FileReader();
                                        reader.onload = () => {
                                            if (typeof reader.result === 'string') {
                                                onConfirmImage(reader.result);
                                                setImageModal(null);
                                            }
                                        };
                                        reader.readAsDataURL(file);
                                    }}
                                />
                            </label>
                            <button
                                type="button"
                                disabled={!imgUrlDraft.trim()}
                                onClick={() => {
                                    onConfirmImage(imgUrlDraft.trim());
                                    setImageModal(null);
                                }}
                                className="px-4 py-1.5 rounded-lg bg-emerald-600 disabled:opacity-40 text-white font-semibold"
                            >
                                Insert Image
                            </button>
                        </div>
                    </div>
                </div>
            )}

            {/* 12. School Data Import Modal */}
            {showSchoolData && (
                <div className={overlayCls} onClick={(e) => e.target === e.currentTarget && onCloseSchoolData()}>
                    <div className={`${cardCls} max-w-md p-5 space-y-3 text-xs`}>
                        <div className="flex items-center justify-between font-bold text-sm">
                            <span className="flex items-center gap-2"><Database size={15} className="text-sky-500" /> Import Live Institution Dataset</span>
                            <button type="button" onClick={onCloseSchoolData}><X size={15} /></button>
                        </div>
                        <p className="opacity-70">Populate active sheet columns directly from your connected school database:</p>
                        <div className="grid grid-cols-2 gap-2">
                            {[
                                ['students', 'Students Roster'],
                                ['grades', 'Lab Grades & Marks'],
                                ['courses', 'Courses & Subjects'],
                                ['attendance', 'Attendance Summary']
                            ].map(([key, label]) => (
                                <button
                                    key={key}
                                    type="button"
                                    disabled={schoolDataLoading}
                                    onClick={() => onLoadSchoolDataset(key)}
                                    className={`p-3 rounded-xl border text-left font-semibold transition ${
                                        isDark ? 'border-slate-700 hover:border-emerald-500 hover:bg-slate-800' : 'border-slate-200 hover:border-emerald-500 hover:bg-emerald-50/50'
                                    }`}
                                >
                                    {label}
                                </button>
                            ))}
                        </div>
                    </div>
                </div>
            )}

            {/* 13. Version Revisions Modal */}
            {showRevisions && (
                <div className={overlayCls} onClick={(e) => e.target === e.currentTarget && onCloseRevisions()}>
                    <div className={`${cardCls} max-w-md p-5 space-y-3 text-xs`}>
                        <div className="flex items-center justify-between font-bold text-sm">
                            <span className="flex items-center gap-2"><Clock size={15} className="text-indigo-500" /> Version History</span>
                            <button type="button" onClick={onCloseRevisions}><X size={15} /></button>
                        </div>
                        <div className="max-h-72 overflow-y-auto space-y-2">
                            {revisionsLoading ? (
                                <div className="py-6 text-center opacity-60">Loading snapshots...</div>
                            ) : revisions.length === 0 ? (
                                <div className="py-6 text-center opacity-60">No prior saved versions recorded yet.</div>
                            ) : (
                                revisions.map((rev) => (
                                    <div key={rev.id} className={`p-3 rounded-xl border flex items-center justify-between ${isDark ? 'border-slate-800 bg-slate-950' : 'border-slate-200 bg-slate-50'}`}>
                                        <div>
                                            <div className="font-semibold">Version {rev.version_number}</div>
                                            <div className="text-[10px] opacity-60">{rev.created_at ? new Date(rev.created_at).toLocaleString() : ''}</div>
                                        </div>
                                        {canEdit && (
                                            <button
                                                type="button"
                                                onClick={() => onRestoreRevision(rev)}
                                                className="px-2.5 py-1 rounded-lg bg-indigo-600 text-white font-semibold flex items-center gap-1"
                                            >
                                                <RotateCcw size={11} /> Restore
                                            </button>
                                        )}
                                    </div>
                                ))
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* 14. Shortcuts & Formulas Catalog Modal */}
            {showShortcuts && (
                <div className={overlayCls} onClick={(e) => e.target === e.currentTarget && onCloseShortcuts()}>
                    <div className={`${cardCls} max-w-3xl max-h-[82vh] flex flex-col`}>
                        <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => setShortcutTab('shortcuts')}
                                    className={`px-3 py-1 rounded-lg text-xs font-bold flex items-center gap-1.5 ${
                                        shortcutTab === 'shortcuts' ? 'bg-emerald-600 text-white' : 'opacity-70'
                                    }`}
                                >
                                    <Keyboard size={13} /> Keyboard Shortcuts
                                </button>
                                <button
                                    type="button"
                                    onClick={() => setShortcutTab('formulas')}
                                    className={`px-3 py-1 rounded-lg text-xs font-bold flex items-center gap-1.5 ${
                                        shortcutTab === 'formulas' ? 'bg-emerald-600 text-white' : 'opacity-70'
                                    }`}
                                >
                                    <BookOpen size={13} /> Formula Catalog ({FORMULA_SUGGESTIONS.length})
                                </button>
                            </div>
                            <button type="button" onClick={onCloseShortcuts}><X size={16} /></button>
                        </div>

                        <div className="p-5 overflow-y-auto text-xs space-y-4">
                            {shortcutTab === 'shortcuts' ? (
                                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                                    {EXCEL_SHORTCUT_CATALOG.map((cat) => (
                                        <div key={cat.category} className={`p-3 rounded-xl border ${isDark ? 'border-slate-800 bg-slate-950' : 'border-slate-200 bg-slate-50'}`}>
                                            <div className="font-bold text-emerald-500 mb-2">{cat.category}</div>
                                            <div className="space-y-1.5">
                                                {cat.items.map(([k, desc]) => (
                                                    <div key={k} className="flex items-center justify-between gap-2">
                                                        <span className="opacity-80">{desc}</span>
                                                        <kbd className={`px-1.5 py-0.5 rounded font-mono text-[10px] shrink-0 ${isDark ? 'bg-slate-800 text-slate-200' : 'bg-white border border-slate-300 text-slate-700'}`}>{k}</kbd>
                                                    </div>
                                                ))}
                                            </div>
                                        </div>
                                    ))}
                                </div>
                            ) : (
                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                    {FORMULA_SUGGESTIONS.map((fn) => (
                                        <div key={fn.name} className={`p-2.5 rounded-xl border ${isDark ? 'border-slate-800 bg-slate-950' : 'border-slate-200 bg-slate-50'}`}>
                                            <div className="font-mono font-bold text-emerald-500">{fn.syntax}</div>
                                            <div className="opacity-75 text-[11px] mt-0.5">{fn.desc}</div>
                                        </div>
                                    ))}
                                </div>
                            )}
                        </div>
                    </div>
                </div>
            )}

            {/* 15. Print Preview Modal */}
            {showPrintPreview && activeSheet && (
                <div className={overlayCls} onClick={(e) => e.target === e.currentTarget && onClosePrintPreview()}>
                    <div className={`${cardCls} max-w-4xl max-h-[88vh] flex flex-col`}>
                        <div className="px-5 py-3 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between text-xs">
                            <span className="font-bold text-sm flex items-center gap-2"><Printer size={15} className="text-indigo-500" /> Print Preview — {title} ({activeSheet.name})</span>
                            <div className="flex items-center gap-2">
                                <button
                                    type="button"
                                    onClick={() => window.print()}
                                    className="px-3.5 py-1.5 rounded-lg bg-indigo-600 text-white font-semibold flex items-center gap-1.5"
                                >
                                    <Printer size={13} /> Print / Save PDF
                                </button>
                                <button type="button" onClick={onClosePrintPreview}><X size={16} /></button>
                            </div>
                        </div>
                        <div className="p-4 border-b border-slate-200 dark:border-slate-800 grid grid-cols-3 gap-2 text-xs">
                            <input
                                type="text"
                                placeholder="Header Left"
                                value={headerFooter?.headerLeft || ''}
                                onChange={(e) => setHeaderFooter?.((p) => ({ ...p, headerLeft: e.target.value }))}
                                className={inputCls}
                            />
                            <input
                                type="text"
                                placeholder="Header Center"
                                value={headerFooter?.headerCenter || ''}
                                onChange={(e) => setHeaderFooter?.((p) => ({ ...p, headerCenter: e.target.value }))}
                                className={inputCls}
                            />
                            <input
                                type="text"
                                placeholder="Footer Note"
                                value={headerFooter?.footerLeft || ''}
                                onChange={(e) => setHeaderFooter?.((p) => ({ ...p, footerLeft: e.target.value }))}
                                className={inputCls}
                            />
                        </div>
                        <div className="flex-1 overflow-auto p-6 bg-slate-200 dark:bg-slate-950">
                            <div className="mx-auto bg-white text-slate-900 shadow-lg p-6 max-w-3xl overflow-auto">
                                <div className="flex justify-between text-[10px] text-slate-500 pb-2 mb-3 border-b border-slate-300">
                                    <span>{headerFooter?.headerLeft || title}</span>
                                    <span>{headerFooter?.headerCenter || activeSheet.name}</span>
                                    <span>{new Date().toLocaleDateString()}</span>
                                </div>
                                <table className="w-full border-collapse text-[11px]">
                                    <tbody>
                                        {Array.from({ length: Math.min(45, rowCount) }, (_, rIdx) => {
                                            const r = rIdx + 1;
                                            return (
                                                <tr key={r}>
                                                    {Array.from({ length: Math.min(12, colCount) }, (_, cIdx) => {
                                                        const k = `${colToLetter(cIdx)}${r}`;
                                                        const cell = activeSheet.cells?.[k];
                                                        return (
                                                            <td
                                                                key={k}
                                                                style={{
                                                                    backgroundColor: cell?.bg,
                                                                    color: cell?.color,
                                                                    fontWeight: cell?.bold ? '700' : '400'
                                                                }}
                                                                className="border border-slate-300 px-1.5 py-1 truncate max-w-[120px]"
                                                            >
                                                                {formatCellDisplayValue(cell)}
                                                            </td>
                                                        );
                                                    })}
                                                </tr>
                                            );
                                        })}
                                    </tbody>
                                </table>
                            </div>
                        </div>
                    </div>
                </div>
            )}
        </>
    );
}
