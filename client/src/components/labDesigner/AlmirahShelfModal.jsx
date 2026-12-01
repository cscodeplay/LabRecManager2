'use client';

import React, { useState, useEffect } from 'react';
import { X, Lock, Unlock, Plus, Trash2, FileText, Package, ShieldCheck, Download, Save } from 'lucide-react';
import toast from 'react-hot-toast';

const DEFAULT_SHELVES = [
    {
        shelfIndex: 1,
        name: 'Shelf 1: Archive & Invoices',
        items: [
            { id: 'item_1_1', name: 'GeM Purchase Order Bills 2025-26', category: 'file', tag: 'DOC-GEM-01', condition: 'Good' },
            { id: 'item_1_2', name: 'Spare Cat6 Patch Cables (Pack 25)', category: 'equip', tag: 'NET-CAT6-25', condition: 'New' }
        ]
    },
    {
        shelfIndex: 2,
        name: 'Shelf 2: Official Stock Registers & Logs',
        items: [
            { id: 'item_2_1', name: 'Permanent Asset Stock Register', category: 'file', tag: 'REG-STOCK-01', condition: 'Permanent' },
            { id: 'item_2_2', name: 'Hardware Maintenance & Ticket Logbook', category: 'file', tag: 'LOG-MAINT-01', condition: 'Active' }
        ]
    },
    {
        shelfIndex: 3,
        name: 'Shelf 3: Computer Spares & Components',
        items: [
            { id: 'item_3_1', name: 'Dell Standard Keyboards (Qty: 5)', category: 'equip', tag: 'SPR-KB-05', condition: 'Good' },
            { id: 'item_3_2', name: 'HP Optical USB Mice (Qty: 8)', category: 'equip', tag: 'SPR-MS-08', condition: 'Good' },
            { id: 'item_3_3', name: 'DDR5 16GB 4800MHz RAM (Qty: 4)', category: 'equip', tag: 'SPR-RAM-04', condition: 'New' }
        ]
    },
    {
        shelfIndex: 4,
        name: 'Shelf 4: Network Diagnostic Toolkits',
        items: [
            { id: 'item_4_1', name: 'RJ-45 Crimping Tool & Cable Tester Kit', category: 'equip', tag: 'TOOL-NET-01', condition: 'Good' }
        ]
    },
    {
        shelfIndex: 5,
        name: 'Shelf 5 (Locker): High-Security Spares & Master Keys',
        items: [
            { id: 'item_5_1', name: 'Server Rack Master Keys (Set of 2)', category: 'security', tag: 'KEY-RACK-01', condition: 'Secured' },
            { id: 'item_5_2', name: 'Spare 1000VA Offline UPS Unit', category: 'equip', tag: 'UPS-SPR-01', condition: 'Tested Good' }
        ]
    }
];

export default function AlmirahShelfModal({ isOpen, onClose, almirah, almirahData, onSave }) {
    const activeAlmirah = almirah || almirahData;
    const almirahLabel = activeAlmirah?.label || activeAlmirah?.itemNumber || 'CL1-AL-001';

    // Always invoke hooks unconditionally before early return
    const [shelves, setShelves] = useState(() => activeAlmirah?.shelves || DEFAULT_SHELVES);
    const [isDoorsOpen, setIsDoorsOpen] = useState(true);
    const [selectedShelfIndex, setSelectedShelfIndex] = useState(1);
    const [showAddItemModal, setShowAddItemModal] = useState(false);
    const [newItemForm, setNewItemForm] = useState({
        name: '',
        category: 'file',
        tag: '',
        condition: 'Good'
    });

    // Re-sync shelf state whenever a different almirah is opened
    useEffect(() => {
        if (activeAlmirah) {
            setShelves(activeAlmirah.shelves || DEFAULT_SHELVES);
            setIsDoorsOpen(true);
            setSelectedShelfIndex(1);
            setShowAddItemModal(false);
        }
    }, [activeAlmirah]);

    if (!isOpen || !activeAlmirah) return null;

    const totalItems = shelves.reduce((acc, s) => acc + s.items.length, 0);

    const handleAddItem = (e) => {
        e.preventDefault();
        if (!newItemForm.name.trim()) return;

        const updated = shelves.map(s => {
            if (s.shelfIndex === selectedShelfIndex) {
                return {
                    ...s,
                    items: [
                        ...s.items,
                        {
                            id: `item_${Date.now()}`,
                            name: newItemForm.name.trim(),
                            category: newItemForm.category,
                            tag: newItemForm.tag.trim() || `TAG-${Math.floor(1000 + Math.random() * 9000)}`,
                            condition: newItemForm.condition
                        }
                    ]
                };
            }
            return s;
        });

        setShelves(updated);
        setShowAddItemModal(false);
        setNewItemForm({ name: '', category: 'file', tag: '', condition: 'Good' });
        toast.success(`Item added to Shelf ${selectedShelfIndex}`);
    };

    const handleDeleteItem = (shelfIndex, itemId) => {
        const updated = shelves.map(s => {
            if (s.shelfIndex === shelfIndex) {
                return {
                    ...s,
                    items: s.items.filter(i => i.id !== itemId)
                };
            }
            return s;
        });
        setShelves(updated);
        toast.success('Item removed from shelf');
    };

    const handleSave = () => {
        if (onSave) {
            onSave({ ...activeAlmirah, shelves });
        }
        toast.success(`Almirah ${almirahLabel} shelf inventory saved!`);
        onClose();
    };

    const handleExport = () => {
        const rows = [['Shelf', 'Item Name', 'Category', 'Tag', 'Condition']];
        shelves.forEach(s => {
            s.items.forEach(it => {
                rows.push([s.name, it.name, it.category, it.tag, it.condition]);
            });
        });
        const csv = rows.map(r => r.map(v => `"${String(v ?? '').replace(/"/g, '""')}"`).join(',')).join('\n');
        const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
        const url = URL.createObjectURL(blob);
        const link = document.createElement('a');
        link.href = url;
        link.download = `${almirahLabel}-shelf-manifest.csv`;
        link.click();
        URL.revokeObjectURL(url);
        toast.success(`Shelf inventory manifest for ${almirahLabel} exported!`);
    };

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/80 backdrop-blur-sm animate-in fade-in duration-200">
            <div className="relative w-full max-w-4xl max-h-[92vh] flex flex-col bg-slate-900 border border-slate-700 rounded-2xl shadow-2xl overflow-hidden">
                
                {/* Header */}
                <div className="flex items-center justify-between px-6 py-4 bg-slate-950 border-b border-slate-800">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-purple-500/20 text-purple-400 flex items-center justify-center text-xl font-bold border border-purple-500/30">
                            🗄️
                        </div>
                        <div>
                            <div className="flex items-center gap-2">
                                <h3 className="text-base font-bold text-white">Almirah Shelf Inventory</h3>
                                <span className="px-2 py-0.5 rounded text-xs font-mono font-bold bg-purple-950 text-purple-300 border border-purple-800">
                                    {almirahLabel}
                                </span>
                            </div>
                            <p className="text-xs text-slate-400">
                                Godrej Heavy Duty Steel Almirah • 5 Multi-tier Shelves + Lockable Base
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-2">
                        <button
                            onClick={() => setIsDoorsOpen(!isDoorsOpen)}
                            className="px-3 py-1.5 rounded-lg border border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200 text-xs font-semibold flex items-center gap-1.5 transition"
                        >
                            {isDoorsOpen ? <Unlock className="w-3.5 h-3.5 text-emerald-400" /> : <Lock className="w-3.5 h-3.5 text-rose-400" />}
                            {isDoorsOpen ? 'Doors: OPEN' : 'Doors: CLOSED'}
                        </button>
                        <button
                            onClick={onClose}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800 transition"
                        >
                            <X className="w-5 h-5" />
                        </button>
                    </div>
                </div>

                {/* Body / Shelves Container */}
                <div className="flex-1 overflow-y-auto p-6 space-y-4 bg-slate-950/60 relative">
                    {!isDoorsOpen ? (
                        <div className="flex flex-col items-center justify-center py-20 text-center space-y-3">
                            <div className="w-16 h-16 rounded-2xl bg-slate-800/80 border border-slate-700 flex items-center justify-center text-3xl">
                                🚪🔒
                            </div>
                            <h4 className="text-sm font-bold text-white">Almirah Double Doors are Closed & Locked</h4>
                            <p className="text-xs text-slate-400 max-w-sm">
                                Click &quot;Doors: CLOSED&quot; in the top-right to swing open the steel doors and inspect/manage shelf contents.
                            </p>
                            <button
                                onClick={() => setIsDoorsOpen(true)}
                                className="px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white text-xs font-semibold shadow"
                            >
                                Swing Open Doors
                            </button>
                        </div>
                    ) : (
                        shelves.map((shelf) => (
                            <div
                                key={shelf.shelfIndex}
                                className="bg-slate-900 border border-slate-800 rounded-xl p-4 space-y-2.5 shadow-md hover:border-slate-700 transition"
                            >
                                <div className="flex items-center justify-between">
                                    <div className="flex items-center gap-2">
                                        <span className="text-xs font-bold text-slate-200 uppercase tracking-wider flex items-center gap-1.5">
                                            {shelf.shelfIndex === 5 ? '🔐' : '📦'} {shelf.name}
                                        </span>
                                        <span className="text-[10px] text-slate-500 font-mono">({shelf.items.length} items)</span>
                                    </div>
                                    <button
                                        onClick={() => {
                                            setSelectedShelfIndex(shelf.shelfIndex);
                                            setShowAddItemModal(true);
                                        }}
                                        className="px-2.5 py-1 rounded-lg bg-blue-600/20 text-blue-400 hover:bg-blue-600/30 border border-blue-500/30 text-[11px] font-semibold flex items-center gap-1 transition"
                                    >
                                        <Plus className="w-3 h-3" /> Add Item
                                    </button>
                                </div>

                                <div className="min-h-[50px] p-2.5 rounded-lg border border-dashed border-slate-700/80 bg-slate-950/40 flex flex-wrap gap-2 items-center">
                                    {shelf.items.length === 0 ? (
                                        <span className="text-[11px] text-slate-500 italic pl-1">Empty shelf slot. Click &quot;Add Item&quot; to place files or spares.</span>
                                    ) : (
                                        shelf.items.map((it) => (
                                            <div
                                                key={it.id}
                                                className="px-3 py-1.5 rounded-lg bg-slate-800 border border-slate-700 text-xs text-slate-200 flex items-center gap-2.5 shadow-sm group hover:border-slate-600"
                                            >
                                                {it.category === 'file' ? (
                                                    <FileText className="w-3.5 h-3.5 text-blue-400 shrink-0" />
                                                ) : it.category === 'security' ? (
                                                    <ShieldCheck className="w-3.5 h-3.5 text-rose-400 shrink-0" />
                                                ) : (
                                                    <Package className="w-3.5 h-3.5 text-emerald-400 shrink-0" />
                                                )}
                                                <div className="flex flex-col">
                                                    <span className="font-medium text-white">{it.name}</span>
                                                    <span className="text-[9px] text-slate-400 font-mono">
                                                        {it.tag} • {it.condition}
                                                    </span>
                                                </div>
                                                <button
                                                    onClick={() => handleDeleteItem(shelf.shelfIndex, it.id)}
                                                    className="opacity-0 group-hover:opacity-100 p-1 hover:text-rose-400 text-slate-500 transition"
                                                    title="Delete item"
                                                >
                                                    <Trash2 className="w-3 h-3" />
                                                </button>
                                            </div>
                                        ))
                                    )}
                                </div>
                            </div>
                        ))
                    )}
                </div>

                {/* Footer */}
                <div className="flex items-center justify-between px-6 py-3.5 bg-slate-950 border-t border-slate-800 text-xs">
                    <span className="text-slate-400">
                        Total Stored: <strong className="text-white font-mono">{totalItems} Items</strong> across 5 shelves
                    </span>
                    <div className="flex items-center gap-2.5">
                        <button
                            onClick={handleExport}
                            className="px-3 py-1.5 rounded-lg bg-slate-800 hover:bg-slate-700 border border-slate-700 text-slate-200 font-medium flex items-center gap-1.5 transition"
                        >
                            <Download className="w-3.5 h-3.5" /> Export Manifest
                        </button>
                        <button
                            onClick={handleSave}
                            className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold flex items-center gap-1.5 shadow transition"
                        >
                            <Save className="w-3.5 h-3.5" /> Save Almirah
                        </button>
                    </div>
                </div>

                {/* Add Item Modal */}
                {showAddItemModal && (
                    <div className="absolute inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-xs">
                        <div className="bg-slate-900 border border-slate-700 rounded-xl p-5 max-w-md w-full shadow-2xl space-y-4">
                            <div className="flex items-center justify-between border-b border-slate-800 pb-2">
                                <h4 className="text-sm font-bold text-white">Add Item to Shelf {selectedShelfIndex}</h4>
                                <button onClick={() => setShowAddItemModal(false)} className="text-slate-400 hover:text-white">
                                    <X className="w-4 h-4" />
                                </button>
                            </div>

                            <form onSubmit={handleAddItem} className="space-y-3 text-xs">
                                <div>
                                    <label className="text-slate-400 block mb-1">Item / Document Name *</label>
                                    <input
                                        type="text"
                                        required
                                        placeholder="e.g. Annual Equipment Register 2026-27"
                                        value={newItemForm.name}
                                        onChange={(e) => setNewItemForm({ ...newItemForm, name: e.target.value })}
                                        className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-white focus:outline-none focus:ring-1 focus:ring-blue-500"
                                    />
                                </div>

                                <div className="grid grid-cols-2 gap-3">
                                    <div>
                                        <label className="text-slate-400 block mb-1">Category</label>
                                        <select
                                            value={newItemForm.category}
                                            onChange={(e) => setNewItemForm({ ...newItemForm, category: e.target.value })}
                                            className="w-full bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-2 text-white focus:outline-none"
                                        >
                                            <option value="file">📁 File / Register</option>
                                            <option value="equip">📦 Hardware Spare</option>
                                            <option value="security">🔐 Key / Security</option>
                                        </select>
                                    </div>
                                    <div>
                                        <label className="text-slate-400 block mb-1">Condition</label>
                                        <select
                                            value={newItemForm.condition}
                                            onChange={(e) => setNewItemForm({ ...newItemForm, condition: e.target.value })}
                                            className="w-full bg-slate-800 border border-slate-700 rounded-lg px-2.5 py-2 text-white focus:outline-none"
                                        >
                                            <option value="Good">Good / Functional</option>
                                            <option value="New">Brand New / Sealed</option>
                                            <option value="Permanent">Permanent Archive</option>
                                            <option value="Maintenance">Needs Inspection</option>
                                        </select>
                                    </div>
                                </div>

                                <div>
                                    <label className="text-slate-400 block mb-1">Asset Tag / Reference Code</label>
                                    <input
                                        type="text"
                                        placeholder="e.g. REG-AST-01"
                                        value={newItemForm.tag}
                                        onChange={(e) => setNewItemForm({ ...newItemForm, tag: e.target.value })}
                                        className="w-full bg-slate-800 border border-slate-700 rounded-lg px-3 py-2 text-white font-mono focus:outline-none"
                                    />
                                </div>

                                <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-800">
                                    <button
                                        type="button"
                                        onClick={() => setShowAddItemModal(false)}
                                        className="px-3 py-1.5 rounded-lg bg-slate-800 text-slate-300 hover:bg-slate-700 font-medium"
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        type="submit"
                                        className="px-4 py-1.5 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-semibold shadow"
                                    >
                                        Add to Shelf
                                    </button>
                                </div>
                            </form>
                        </div>
                    </div>
                )}

            </div>
        </div>
    );
}
