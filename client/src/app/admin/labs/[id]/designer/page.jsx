'use client';

import React, { useState, useEffect } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
    ArrowLeft, Monitor, RefreshCw, Layers, ShieldCheck,
    HelpCircle, Eye, Settings, Share2, Download, ExternalLink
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

    useEffect(() => {
        if (!labId) return;
        let cancelled = false;
        const loadLabDetails = async () => {
            setLoading(true);
            try {
                const res = await api.get(`/labs/${labId}`);
                if (!cancelled) {
                    setLab(res.data?.data?.lab || res.data?.data);
                }
            } catch (error) {
                console.error('Failed to load lab:', error);
                if (!cancelled) toast.error('Failed to load lab information');
            } finally {
                if (!cancelled) setLoading(false);
            }
        };
        loadLabDetails();
        return () => { cancelled = true; };
    }, [labId]);

    if (loading) {
        return (
            <div className="w-full h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center text-slate-500 dark:text-slate-400 gap-3">
                <RefreshCw className="w-8 h-8 animate-spin text-indigo-500" />
                <p className="text-sm font-medium">Initializing Interactive Lab Designer...</p>
            </div>
        );
    }

    if (!lab) {
        return (
            <div className="w-full h-screen bg-slate-50 dark:bg-slate-950 flex flex-col items-center justify-center text-slate-700 dark:text-slate-300 gap-4 p-6">
                <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200 max-w-md text-center shadow-lg">
                    <h3 className="text-lg font-bold">Lab Not Found</h3>
                    <p className="text-sm mt-1 text-slate-500 dark:text-slate-400">
                        The requested laboratory could not be loaded or you do not have permission.
                    </p>
                    <Link
                        href="/admin/labs"
                        className="mt-4 inline-flex items-center gap-2 px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white text-xs font-semibold shadow-xs"
                    >
                        <ArrowLeft className="w-4 h-4" /> Return to Labs
                    </Link>
                </div>
            </div>
        );
    }

    return (
        <div className="w-full h-screen bg-slate-50 dark:bg-slate-950 flex flex-col overflow-hidden text-slate-900 dark:text-white">
            {/* Top Primary Navigation Bar */}
            <header className="h-14 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between px-4 z-40 select-none shadow-2xs">
                <div className="flex items-center gap-3">
                    <button
                        type="button"
                        onClick={() => router.back()}
                        className="p-2 rounded-xl text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                        title="Go Back"
                    >
                        <ArrowLeft className="w-5 h-5" />
                    </button>

                    <div className="flex items-center gap-2.5">
                        <div className="w-8 h-8 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800 flex items-center justify-center text-indigo-600 dark:text-indigo-400 font-bold">
                            <Monitor className="w-4 h-4" />
                        </div>
                        <div>
                            <div className="flex items-center gap-2">
                                <h1 className="text-sm font-bold text-slate-900 dark:text-white leading-tight">
                                    {lab.name}
                                </h1>
                                <span className="text-3xs uppercase tracking-wider font-semibold px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                                    {lab.roomNumber || 'Lab Canvas'}
                                </span>
                            </div>
                            <p className="text-3xs text-slate-500 dark:text-slate-400 font-mono">
                                Institutional Spatial Floorplan • Capacity: {lab.capacity || 40} Workstations
                            </p>
                        </div>
                    </div>
                </div>

                {/* Right Quick Navigation Links */}
                <div className="flex items-center gap-2">
                    <Link
                        href={`/admin/labs/${lab.id}/pcs`}
                        className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold transition-colors flex items-center gap-1.5"
                    >
                        <span>Workstations & Inventory</span>
                        <ExternalLink className="w-3 h-3 text-slate-400" />
                    </Link>
                    <Link
                        href="/admin/labs/capacity-planning"
                        className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold transition-colors"
                    >
                        Capacity Matrix
                    </Link>
                </div>
            </header>

            {/* Main Interactive Canvas Area */}
            <main className="flex-1 w-full h-[calc(100vh-3.5rem)] relative overflow-hidden">
                <LabDesignerCanvas
                    labId={lab.id}
                    labName={lab.name}
                    initialLayout={lab.layoutConfig}
                />
            </main>
        </div>
    );
}
