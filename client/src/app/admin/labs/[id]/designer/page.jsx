'use client';

import React, { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
    ArrowLeft, Monitor, RefreshCw, Layers, ShieldCheck,
    HelpCircle, Eye, Settings, Share2, Download
} from 'lucide-react';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import LabDesignerCanvas from '@/components/labDesigner/LabDesignerCanvas';

export default function LabDesignerPage() {
    const params = useParams();
    const router = useRouter();
    const labId = params?.id;

    const [lab, setLab] = useState(null);
    const [loading, setLoading] = useState(true);
    const [showHelp, setShowHelp] = useState(false);

    useEffect(() => {
        if (!labId) return;
        loadLabDetails();
    }, [labId]);

    const loadLabDetails = async () => {
        setLoading(true);
        try {
            const res = await api.get(`/labs/${labId}`);
            setLab(res.data?.data?.lab || res.data?.data);
        } catch (error) {
            console.error('Failed to load lab:', error);
            toast.error('Failed to load lab information');
        } finally {
            setLoading(false);
        }
    };

    if (loading) {
        return (
            <div className="w-full h-screen bg-slate-950 flex flex-col items-center justify-center text-slate-400 gap-3">
                <RefreshCw className="w-8 h-8 animate-spin text-emerald-500" />
                <p className="text-sm font-medium">Initializing Interactive Lab Designer...</p>
            </div>
        );
    }

    if (!lab) {
        return (
            <div className="w-full h-screen bg-slate-950 flex flex-col items-center justify-center text-slate-300 gap-4 p-6">
                <div className="p-4 rounded-2xl bg-rose-950/50 border border-rose-800 text-rose-300 max-w-md text-center">
                    <h3 className="text-lg font-bold">Lab Not Found</h3>
                    <p className="text-sm mt-1 text-slate-400">
                        The requested laboratory could not be loaded or you do not have permission.
                    </p>
                    <Link
                        href="/admin/labs"
                        className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-white text-xs font-semibold"
                    >
                        <ArrowLeft className="w-4 h-4" /> Return to Labs
                    </Link>
                </div>
            </div>
        );
    }

    return (
        <div className="w-full h-screen bg-slate-950 flex flex-col overflow-hidden">
            {/* Top Navigation Bar */}
            <header className="h-14 bg-slate-900 border-b border-slate-800 flex items-center justify-between px-4 z-40 select-none">
                <div className="flex items-center gap-3">
                    <button
                        type="button"
                        onClick={() => router.back()}
                        className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                        title="Go Back"
                    >
                        <ArrowLeft className="w-5 h-5" />
                    </button>

                    <div className="flex items-center gap-2">
                        <div className="w-8 h-8 rounded-lg bg-emerald-600/20 border border-emerald-500/30 flex items-center justify-center text-emerald-400">
                            <Monitor className="w-4 h-4" />
                        </div>
                        <div>
                            <div className="flex items-center gap-2">
                                <h1 className="text-sm font-bold text-white leading-tight">
                                    {lab.name}
                                </h1>
                                <span className="text-3xs uppercase tracking-wider font-semibold px-2 py-0.5 rounded-full bg-emerald-950 text-emerald-400 border border-emerald-800">
                                    {lab.roomNumber || 'Lab Canvas'}
                                </span>
                            </div>
                            <p className="text-3xs text-slate-400 font-mono">
                                Capacity: {lab.capacity} Seats • Institutional Spatial Layout Designer
                            </p>
                        </div>
                    </div>
                </div>

                {/* Right Quick Controls */}
                <div className="flex items-center gap-2">
                    <Link
                        href={`/admin/labs/${lab.id}`}
                        className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium transition-colors"
                    >
                        Lab Details
                    </Link>
                    <Link
                        href="/admin/labs/capacity-planning"
                        className="px-3 py-1.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-slate-300 text-xs font-medium transition-colors"
                    >
                        Capacity Matrix
                    </Link>
                    <button
                        type="button"
                        onClick={() => setShowHelp(prev => !prev)}
                        className="p-2 rounded-xl text-slate-400 hover:text-white hover:bg-slate-800 transition-colors"
                        title="Shortcuts & Instructions"
                    >
                        <HelpCircle className="w-4 h-4" />
                    </button>
                </div>
            </header>

            {/* Help Quick Reference Modal */}
            {showHelp && (
                <div className="absolute top-16 right-4 z-50 w-80 p-4 rounded-2xl bg-slate-900 border border-slate-700 shadow-2xl text-slate-300 text-xs space-y-3 animate-fadeIn">
                    <div className="flex items-center justify-between font-bold text-white border-b border-slate-800 pb-2">
                        <span>Designer Shortcuts</span>
                        <button onClick={() => setShowHelp(false)} className="text-slate-400 hover:text-white">✕</button>
                    </div>
                    <div className="space-y-1.5 font-mono text-3xs">
                        <div className="flex justify-between"><span>V</span><span className="text-slate-400">Select & Move Tool</span></div>
                        <div className="flex justify-between"><span>H / Space</span><span className="text-slate-400">Pan Viewport</span></div>
                        <div className="flex justify-between"><span>C</span><span className="text-slate-400">Cable Snapping Tool</span></div>
                        <div className="flex justify-between"><span>I</span><span className="text-slate-400">Toggle Inventory Pool</span></div>
                        <div className="flex justify-between"><span>Ctrl + Z</span><span className="text-slate-400">Undo Action</span></div>
                        <div className="flex justify-between"><span>Del / Backspace</span><span className="text-slate-400">Remove Selected Item</span></div>
                    </div>
                    <div className="pt-2 border-t border-slate-800 text-3xs text-slate-400">
                        • Double-click an Almirah to view/edit files & spares.<br />
                        • Click a Chair to bind students from assigned classes.<br />
                        • Drag PCs over Tables to automatically attach them.
                    </div>
                </div>
            )}

            {/* Full Viewport Canvas */}
            <main className="flex-1 w-full h-[calc(100vh-3.5rem)] relative overflow-hidden">
                <LabDesignerCanvas
                    labId={lab.id}
                    labName={lab.name}
                    initialLayout={lab.layoutConfig}
                    onSaveSuccess={(newLayout) => {
                        setLab(prev => ({ ...prev, layoutConfig: newLayout }));
                    }}
                />
            </main>
        </div>
    );
}
