'use client';

import React, { useState, useEffect } from 'react';
import Link from 'next/link';
import {
    Monitor, Armchair, AlertTriangle, CheckCircle, RefreshCw,
    Users, ArrowRight, Layers, Sparkles, Building, ChevronRight,
    TrendingUp, ShieldAlert, Sliders, ExternalLink
} from 'lucide-react';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import LabInfrastructureTabs from '@/components/LabInfrastructureTabs';

export default function CapacityPlanningPage() {
    const [analysis, setAnalysis] = useState([]);
    const [loading, setLoading] = useState(true);
    const [selectedLabId, setSelectedLabId] = useState(null);

    useEffect(() => {
        loadCapacityAnalysis();
    }, []);

    const loadCapacityAnalysis = async () => {
        setLoading(true);
        try {
            const res = await api.get('/labs/capacity-analysis');
            const data = res.data?.data?.analysis || res.data?.data?.labs || [];
            setAnalysis(data);
            if (data.length > 0) setSelectedLabId(data[0].id);
        } catch (error) {
            console.error('Failed to load capacity analysis:', error);
            toast.error('Failed to load lab capacity analysis');
        } finally {
            setLoading(false);
        }
    };

    // Aggregate Metrics (defensively calculated)
    const totalCapacity = analysis.reduce((sum, l) => sum + (l?.capacity || 0), 0);
    const totalAssignedClasses = analysis.reduce((sum, l) => sum + (l?.assignedClasses?.length || 0), 0);
    const overcapacityLabs = analysis.filter(l => l?.overcapacityAlert);

    return (
        <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 font-sans transition-colors">
            {/* Top Lab Infrastructure Tab Bar */}
            <LabInfrastructureTabs activeTab="capacity-planning" />

            <div className="p-6 md:p-8 space-y-8 max-w-7xl mx-auto">
                {/* Top Navigation & Header */}
                <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 dark:border-slate-800 pb-6">
                    <div className="flex items-center gap-3">
                        <div className="w-12 h-12 rounded-2xl bg-gradient-to-br from-indigo-500 to-purple-700 flex items-center justify-center text-white shadow-xl shadow-indigo-500/20 text-xl font-bold">
                            📊
                        </div>
                        <div>
                            <div className="flex items-center gap-2">
                                <h1 className="text-2xl font-black text-slate-900 dark:text-white">Institutional Lab Capacity Planning</h1>
                                <span className="text-2xs uppercase tracking-wider font-bold px-2.5 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-400 border border-indigo-200 dark:border-indigo-800">
                                    2026-2027 Academic Year
                                </span>
                            </div>
                            <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                                Spatial optimization, class-to-lab load balancing, and batch splitting recommendations.
                            </p>
                        </div>
                    </div>

                    <div className="flex items-center gap-3">
                        <button
                            type="button"
                            onClick={loadCapacityAnalysis}
                            disabled={loading}
                            className="px-4 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-800 hover:bg-slate-100 dark:hover:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5 transition-colors shadow-xs"
                        >
                            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                            <span>Refresh Metrics</span>
                        </button>
                        <Link
                            href="/attendance"
                            className="px-4 py-2 rounded-xl bg-slate-900 dark:bg-slate-800 hover:bg-slate-800 dark:hover:bg-slate-700 text-xs font-semibold text-white transition-colors shadow-xs"
                        >
                            Daily Attendance
                        </Link>
                    </div>
                </div>

                {/* KPI Summary Cards */}
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
                    <div className="p-5 rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 flex items-center justify-between shadow-xs">
                        <div>
                            <div className="text-3xs uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400">Total Lab Facilities</div>
                            <div className="text-2xl font-black text-slate-900 dark:text-white mt-1">{analysis.length} Laboratories</div>
                            <div className="text-2xs text-slate-500 mt-1">Computer, Physics, Chem & Bio</div>
                        </div>
                        <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-600/20 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold border border-indigo-100 dark:border-transparent">
                            <Building className="w-5 h-5" />
                        </div>
                    </div>

                    <div className="p-5 rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 flex items-center justify-between shadow-xs">
                        <div>
                            <div className="text-3xs uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400">Total Workstation Capacity</div>
                            <div className="text-2xl font-black text-emerald-600 dark:text-emerald-400 mt-1">{totalCapacity} Desks</div>
                            <div className="text-2xs text-slate-500 mt-1">Simultaneous laboratory seating</div>
                        </div>
                        <div className="w-10 h-10 rounded-xl bg-emerald-50 dark:bg-emerald-600/20 text-emerald-600 dark:text-emerald-400 flex items-center justify-center font-bold border border-emerald-100 dark:border-transparent">
                            <Armchair className="w-5 h-5" />
                        </div>
                    </div>

                    <div className="p-5 rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 flex items-center justify-between shadow-xs">
                        <div>
                            <div className="text-3xs uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400">Assigned Class Mappings</div>
                            <div className="text-2xl font-black text-sky-600 dark:text-sky-400 mt-1">{totalAssignedClasses} Classes</div>
                            <div className="text-2xs text-slate-500 mt-1">10 Classes per Computer Lab</div>
                        </div>
                        <div className="w-10 h-10 rounded-xl bg-sky-50 dark:bg-sky-600/20 text-sky-600 dark:text-sky-400 flex items-center justify-center font-bold border border-sky-100 dark:border-transparent">
                            <Users className="w-5 h-5" />
                        </div>
                    </div>

                    <div className="p-5 rounded-2xl bg-white dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 flex items-center justify-between shadow-xs">
                        <div>
                            <div className="text-3xs uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400">Overcapacity Warnings</div>
                            <div className={`text-2xl font-black mt-1 ${overcapacityLabs.length > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'}`}>
                                {overcapacityLabs.length} Facilities
                            </div>
                            <div className="text-2xs text-slate-500 mt-1">
                                {overcapacityLabs.length > 0 ? 'Batch splitting required' : 'All classes fit within capacity'}
                            </div>
                        </div>
                        <div className={`w-10 h-10 rounded-xl flex items-center justify-center font-bold border ${
                            overcapacityLabs.length > 0
                                ? 'bg-amber-50 dark:bg-amber-600/20 text-amber-600 dark:text-amber-400 border-amber-100 dark:border-transparent'
                                : 'bg-emerald-50 dark:bg-emerald-600/20 text-emerald-600 dark:text-emerald-400 border-emerald-100 dark:border-transparent'
                        }`}>
                            <ShieldAlert className="w-5 h-5" />
                        </div>
                    </div>
                </div>

                {/* Labs Capacity Grid */}
                <div className="space-y-4">
                    <div className="flex items-center justify-between">
                        <h2 className="text-lg font-bold text-slate-900 dark:text-white flex items-center gap-2">
                            <span>Laboratory Facilities & Spatial Allocation</span>
                        </h2>
                    </div>

                    {loading ? (
                        <div className="py-20 flex flex-col items-center justify-center gap-3 text-slate-500">
                            <RefreshCw className="w-7 h-7 animate-spin text-indigo-500" />
                            <p className="text-xs">Computing facility capacity matrix...</p>
                        </div>
                    ) : (
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                            {analysis.map((lab, idx) => {
                                const labName = lab?.name || `Laboratory ${idx + 1}`;
                                const isComp = labName.includes('Computer');
                                const isPhys = labName.includes('Physics');
                                const isChem = labName.includes('Chemistry');
                                const isBio = labName.includes('Biology');

                                return (
                                    <div
                                        key={lab.id || `lab-${idx}`}
                                        className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/90 overflow-hidden flex flex-col shadow-xs dark:shadow-xl hover:border-slate-300 dark:hover:border-slate-700 transition-all"
                                    >
                                        {/* Card Header */}
                                        <div className="p-5 border-b border-slate-200 dark:border-slate-800 bg-gradient-to-r from-slate-50 to-slate-100/60 dark:from-slate-900 dark:to-slate-850 flex items-center justify-between">
                                            <div className="flex items-center gap-3">
                                                <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-800 text-indigo-600 dark:text-indigo-400 flex items-center justify-center font-bold text-lg border border-slate-200 dark:border-slate-700 shadow-xs">
                                                    {isComp ? '💻' : isPhys ? '⚡' : isChem ? '🧪' : isBio ? '🧬' : '🔬'}
                                                </div>
                                                <div>
                                                    <div className="flex items-center gap-2">
                                                        <h3 className="text-base font-bold text-slate-900 dark:text-white">{labName}</h3>
                                                        <span className="text-3xs font-mono font-bold px-2 py-0.5 rounded bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                                                            {lab?.roomNumber || 'Room'}
                                                        </span>
                                                    </div>
                                                    <p className="text-xs text-slate-500 dark:text-slate-400">
                                                        Designated Capacity: <span className="font-bold text-emerald-600 dark:text-emerald-400">{lab?.capacity || 40} Workstations</span>
                                                    </p>
                                                </div>
                                            </div>

                                            {/* Action Button to Open Fullscreen Designer */}
                                            {lab?.id && (
                                                <Link
                                                    href={`/admin/labs/${lab.id}/designer`}
                                                    className="px-3.5 py-2 rounded-xl bg-gradient-to-r from-indigo-600 to-purple-600 hover:from-indigo-500 hover:to-purple-500 text-white text-xs font-semibold flex items-center gap-1.5 shadow-md shadow-indigo-600/20 transition-all"
                                                >
                                                    <Monitor className="w-3.5 h-3.5" />
                                                    <span>Open in Lab Designer</span>
                                                    <ArrowRight className="w-3.5 h-3.5" />
                                                </Link>
                                            )}
                                        </div>

                                        {/* Body */}
                                        <div className="p-5 space-y-4 flex-1">
                                            {/* Overcapacity Warning Banner */}
                                            {lab?.overcapacityAlert && (
                                                <div className="p-3.5 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/80 text-amber-900 dark:text-amber-300 text-xs flex items-start gap-3">
                                                    <AlertTriangle className="w-4 h-4 text-amber-500 dark:text-amber-400 shrink-0 mt-0.5" />
                                                    <div>
                                                        <div className="font-bold">Overcapacity Alert</div>
                                                        <p className="text-2xs text-amber-800 dark:text-amber-200/80 mt-0.5">
                                                            Some assigned classes have student counts exceeding {lab.capacity} seats. Recommended: Split students into 2 laboratory practical batches (e.g., Roll 1-25 Batch A, Roll 26-50 Batch B).
                                                        </p>
                                                    </div>
                                                </div>
                                            )}

                                            {/* Assigned Classes List */}
                                            <div>
                                                <div className="text-3xs uppercase tracking-wider font-bold text-slate-500 dark:text-slate-400 mb-2 flex items-center justify-between">
                                                    <span>Assigned Classes ({lab?.assignedClasses?.length || 0})</span>
                                                    <span className="text-2xs text-slate-500">Max Class Size: {lab?.maxClassStrength || 0}</span>
                                                </div>

                                                <div className="flex flex-wrap gap-2">
                                                    {lab?.assignedClasses && lab.assignedClasses.length > 0 ? (
                                                        lab.assignedClasses.map((cls, cIdx) => {
                                                            const isOver = (cls.studentCount || 0) > (lab?.capacity || 40);

                                                            return (
                                                                <div
                                                                    key={cls.id || `cls-${cIdx}`}
                                                                    className={`px-3 py-1.5 rounded-xl text-xs font-medium border flex items-center gap-2 ${
                                                                        isOver
                                                                            ? 'bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-amber-200 border-amber-200 dark:border-amber-800'
                                                                            : 'bg-slate-100 dark:bg-slate-800 text-slate-800 dark:text-slate-200 border-slate-200 dark:border-slate-700'
                                                                    }`}
                                                                >
                                                                    <span className="font-bold">{cls.name}</span>
                                                                    {cls.stream && (
                                                                        <span className="text-3xs px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 font-mono">
                                                                            {cls.stream}
                                                                        </span>
                                                                    )}
                                                                    <span className={`text-2xs font-mono font-bold px-1.5 py-0.5 rounded ${
                                                                        isOver
                                                                            ? 'bg-amber-500 text-slate-950'
                                                                            : 'bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300'
                                                                    }`}>
                                                                        {cls.studentCount || 0} Students
                                                                    </span>
                                                                </div>
                                                            );
                                                        })
                                                    ) : (
                                                        <div className="text-xs text-slate-500 italic py-2">
                                                            No specific class mapped directly. Available for shared practical scheduling.
                                                        </div>
                                                    )}
                                                </div>
                                            </div>

                                            {/* Spatial Equipment Specs */}
                                            <div className="grid grid-cols-3 gap-3 pt-3 border-t border-slate-200 dark:border-slate-800/80 text-xs font-mono">
                                                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
                                                    <div className="text-3xs text-slate-500 uppercase">Allocated Chairs</div>
                                                    <div className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                                                        {lab?.allocatedChairsCount || 40} / {lab?.capacity || 40}
                                                    </div>
                                                </div>
                                                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
                                                    <div className="text-3xs text-slate-500 uppercase">Storage Units</div>
                                                    <div className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                                                        2 Almirahs
                                                    </div>
                                                </div>
                                                <div className="p-2.5 rounded-xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800">
                                                    <div className="text-3xs text-slate-500 uppercase">Network Fabric</div>
                                                    <div className="text-sm font-bold text-emerald-600 dark:text-emerald-400 mt-0.5">
                                                        GbE Cat6 + Fiber
                                                    </div>
                                                </div>
                                            </div>
                                        </div>

                                        {/* Card Footer */}
                                        <div className="px-5 py-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-950/40 flex items-center justify-between text-2xs text-slate-500 dark:text-slate-400">
                                            <span>Nomenclature: {labName.includes('2') ? 'CL2-TL-* / CL2-CH-*' : 'CL1-TL-* / CL1-CH-*'}</span>
                                            {lab?.id && (
                                                <Link
                                                    href={`/attendance?labId=${lab.id}`}
                                                    className="text-emerald-600 dark:text-emerald-400 hover:text-emerald-700 dark:hover:text-emerald-300 font-semibold flex items-center gap-1"
                                                >
                                                    <span>Mark Attendance in {lab?.roomNumber || 'Lab'}</span>
                                                    <ChevronRight className="w-3.5 h-3.5" />
                                                </Link>
                                            )}
                                        </div>
                                    </div>
                                );
                            })}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
}
