'use client';

import React, { useState, useEffect, useMemo, useCallback } from 'react';
import Link from 'next/link';
import {
    Calendar, CheckCircle, XCircle, Clock, AlertTriangle, Users,
    Armchair, LayoutGrid, List, Save, RefreshCw, Sparkles, Filter,
    Check, ChevronLeft, ChevronRight, Search, Monitor, ArrowRight
} from 'lucide-react';
import api from '@/lib/api';
import toast from 'react-hot-toast';
import { useTranslation } from 'react-i18next';
import LabInfrastructureTabs from '@/components/LabInfrastructureTabs';

export default function AttendancePage() {
    const { t } = useTranslation(['academic', 'common']);
    // Attendance Filters
    const [classes, setClasses] = useState([]);
    const [labs, setLabs] = useState([]);
    const [selectedClassId, setSelectedClassId] = useState('');
    const [selectedDate, setSelectedDate] = useState(() => new Date().toISOString().split('T')[0]);
    const [selectedPeriod, setSelectedPeriod] = useState(1);
    const [sessionType, setSessionType] = useState('practical'); // 'practical' | 'theory'
    const [selectedLabId, setSelectedLabId] = useState('');

    // Attendance Data
    const [viewMode, setViewMode] = useState('seating'); // 'seating' | 'roster'
    const [students, setStudents] = useState([]);
    const [records, setRecords] = useState({}); // studentId -> { status: 'present'|'absent'|'late'|'excused', remarks: '' }
    const [chairAllocations, setChairAllocations] = useState([]);
    const [labLayout, setLabLayout] = useState(null);

    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');

    // 1. Initial Load of Classes and Labs
    useEffect(() => {
        loadInitialData();
    }, []);

    const loadInitialData = async () => {
        setLoading(true);
        try {
            const [classesRes, labsRes] = await Promise.all([
                api.get('/classes'),
                api.get('/labs')
            ]);

            const clsList = classesRes.data?.data?.classes || [];
            const labList = labsRes.data?.data?.labs || labsRes.data?.data || [];

            setClasses(clsList);
            setLabs(labList);

            if (clsList.length > 0) {
                const firstCls = clsList[0];
                setSelectedClassId(firstCls.id);
                if (firstCls.assignedComputerLabId) {
                    setSelectedLabId(firstCls.assignedComputerLabId);
                } else if (labList.length > 0) {
                    setSelectedLabId(labList[0].id);
                }
            }
        } catch (error) {
            console.error('Failed to load classes/labs for attendance:', error);
            toast.error('Failed to load class roster data');
        } finally {
            setLoading(false);
        }
    };

    const loadSessionData = useCallback(async () => {
        if (!selectedClassId) return;
        setLoading(true);
        try {
            // Fetch enrolled students and existing attendance records for this session
            const [studentsRes, attendanceRes] = await Promise.all([
                api.get(`/classes/${selectedClassId}/students`),
                api.get('/attendance/session', {
                    params: {
                        classId: selectedClassId,
                        date: selectedDate,
                        periodNumber: selectedPeriod,
                        sessionType,
                        labId: selectedLabId || undefined
                    }
                })
            ]);

            const enrolled = studentsRes.data?.data?.students || studentsRes.data?.students || [];
            setStudents(enrolled);

            const existingRoster = attendanceRes.data?.data?.roster || [];
            const attendanceMap = {};
            existingRoster.forEach(rec => {
                if (rec.isMarked) {
                    attendanceMap[rec.studentId] = {
                        status: rec.status,
                        remarks: rec.remarks || ''
                    };
                }
            });

            // Default unrecorded students to 'present'
            enrolled.forEach(st => {
                if (!attendanceMap[st.id]) {
                    attendanceMap[st.id] = { status: 'present', remarks: '' };
                }
            });
            setRecords(attendanceMap);

            // If lab is selected, fetch chair allocations & layout for seating view
            if (selectedLabId) {
                const [allocRes, labRes] = await Promise.all([
                    api.get(`/labs/${selectedLabId}/chair-allocations`),
                    api.get(`/labs/${selectedLabId}/layout`)
                ]);

                const allocs = allocRes.data?.data?.allocations || [];
                const classAllocs = allocs.filter(a => a.classId === selectedClassId);
                setChairAllocations(classAllocs);

                const layout = labRes.data?.data?.layoutConfig || null;
                setLabLayout(layout);
            }
        } catch (error) {
            console.error('Failed to load session attendance:', error);
        } finally {
            setLoading(false);
        }
    }, [selectedClassId, selectedDate, selectedPeriod, sessionType, selectedLabId]);

    // 2. Load Class Details, Students, Existing Attendance, and Lab Layout
    useEffect(() => {
        if (!selectedClassId) return;
        loadSessionData();
    }, [selectedClassId, loadSessionData]);

    // Auto-update selectedLabId when selectedClass changes
    const handleClassChange = (classId) => {
        setSelectedClassId(classId);
        const cls = classes.find(c => c.id === classId);
        if (cls?.assignedComputerLabId) {
            setSelectedLabId(cls.assignedComputerLabId);
        }
    };

    // Toggle Student Attendance Status
    const toggleStatus = (studentId) => {
        setRecords(prev => {
            const current = prev[studentId]?.status || 'present';
            const nextStatus =
                current === 'present' ? 'absent' :
                current === 'absent' ? 'late' : 'present';

            return {
                ...prev,
                [studentId]: { ...prev[studentId], status: nextStatus }
            };
        });
    };

    // Set specific status
    const setStatus = (studentId, status) => {
        setRecords(prev => ({
            ...prev,
            [studentId]: { ...prev[studentId], status }
        }));
    };

    // Batch actions
    const handleMarkAll = (status) => {
        setRecords(prev => {
            const next = { ...prev };
            students.forEach(st => {
                next[st.id] = { ...next[st.id], status };
            });
            return next;
        });
        toast.success(`Marked all students as ${status.toUpperCase()}!`, { icon: '📋' });
    };

    // Save Attendance to Backend
    const handleSaveAttendance = async () => {
        setSaving(true);
        try {
            // Build chair map for lookup
            const chairMap = {};
            chairAllocations.forEach(a => {
                if (a.studentId) chairMap[a.studentId] = a.chairIdentifier;
            });

            const attendancePayload = students.map(st => ({
                studentId: st.id,
                status: records[st.id]?.status || 'present',
                remarks: records[st.id]?.remarks || null,
                chairIdentifier: chairMap[st.id] || null
            }));

            await api.post('/attendance/mark', {
                classId: selectedClassId,
                date: selectedDate,
                periodNumber: selectedPeriod,
                sessionType,
                labId: sessionType === 'practical' ? selectedLabId : null,
                records: attendancePayload
            });

            toast.success('Attendance recorded and synchronized successfully!', { icon: '✅' });
        } catch (error) {
            console.error('Failed to save attendance:', error);
            toast.error(error.response?.data?.message || 'Failed to submit attendance');
        } finally {
            setSaving(false);
        }
    };

    // Calculated Statistics
    const stats = useMemo(() => {
        const total = students.length;
        if (total === 0) return { present: 0, absent: 0, late: 0, percentage: 0 };

        let present = 0;
        let absent = 0;
        let late = 0;

        students.forEach(st => {
            const s = records[st.id]?.status;
            if (s === 'present') present++;
            else if (s === 'absent') absent++;
            else if (s === 'late') late++;
            else present++; // default
        });

        const percentage = Math.round(((present + late) / total) * 100);
        return { present, absent, late, percentage };
    }, [students, records]);

    // Filtered Students for Roster Mode
    const filteredStudents = useMemo(() => {
        if (!searchQuery.trim()) return students;
        const q = searchQuery.toLowerCase();
        return students.filter(st =>
            `${st.firstName} ${st.lastName}`.toLowerCase().includes(q) ||
            (st.admissionNumber && st.admissionNumber.toLowerCase().includes(q)) ||
            (st.rollNumber && String(st.rollNumber).toLowerCase().includes(q))
        );
    }, [students, searchQuery]);

    // Active Selected Class Object
    const currentClass = useMemo(() => {
        return classes.find(c => c.id === selectedClassId);
    }, [classes, selectedClassId]);

    // Active Selected Lab Object
    const currentLab = useMemo(() => {
        return labs.find(l => l.id === selectedLabId);
    }, [labs, selectedLabId]);

    return (
        <div className="min-h-screen bg-slate-50 dark:bg-slate-950 text-slate-900 dark:text-slate-100 flex flex-col font-sans transition-colors">
            {/* Top Lab Infrastructure Tab Bar */}
            <LabInfrastructureTabs activeTab="attendance" />

            {/* Top Bar */}
            <header className="px-6 py-4 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4 transition-colors">
                <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-emerald-500 to-teal-700 flex items-center justify-center text-white shadow-lg shadow-emerald-500/20 font-bold">
                        📋
                    </div>
                    <div>
                        <div className="flex items-center gap-2">
                            <h1 className="text-lg font-bold text-slate-900 dark:text-white">{t('attendance.title', { defaultValue: 'Daily Lab & Classroom Attendance' })}</h1>
                            <span className="text-3xs uppercase tracking-wider font-semibold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                                Live Session
                            </span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-slate-400">
                            Dual-view attendance tracking with interactive workstation seating layouts & instant roster sync.
                        </p>
                    </div>
                </div>

                {/* View Switcher & Quick Save */}
                <div className="flex items-center gap-3">
                    <div className="flex p-1 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
                        <button
                            type="button"
                            onClick={() => setViewMode('seating')}
                            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                                viewMode === 'seating'
                                    ? 'bg-emerald-600 text-white shadow-sm'
                                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                            }`}
                        >
                            <Armchair className="w-4 h-4" />
                            <span>Seating Layout</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setViewMode('roster')}
                            className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-all ${
                                viewMode === 'roster'
                                    ? 'bg-emerald-600 text-white shadow-sm'
                                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                            }`}
                        >
                            <List className="w-4 h-4" />
                            <span>Roster Table</span>
                        </button>
                    </div>

                    <button
                        type="button"
                        onClick={handleSaveAttendance}
                        disabled={saving}
                        className="flex items-center gap-2 px-5 py-2 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-semibold text-xs shadow-lg shadow-emerald-600/20 disabled:opacity-50 transition-all"
                    >
                        {saving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
                        <span>{saving ? t('common.loading', { ns: 'common', defaultValue: 'Saving...' }) : t('common.submit', { ns: 'common', defaultValue: 'Submit Attendance' })}</span>
                    </button>
                </div>
            </header>

            {/* Session Filter Controls Bar */}
            <div className="px-6 py-3 bg-slate-100/70 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800 grid grid-cols-2 md:grid-cols-5 gap-3 items-center">
                {/* 1. Class Select */}
                <div>
                    <label className="block text-3xs uppercase font-bold text-slate-500 dark:text-slate-400 tracking-wider mb-1">
                        Class & Stream
                    </label>
                    <select
                        className="w-full text-xs font-semibold rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                        value={selectedClassId}
                        onChange={(e) => handleClassChange(e.target.value)}
                    >
                        {classes.map(c => (
                            <option key={c.id} value={c.id}>
                                {c.name} {c.stream ? `(${c.stream})` : ''}
                            </option>
                        ))}
                    </select>
                </div>

                {/* 2. Date */}
                <div>
                    <label className="block text-3xs uppercase font-bold text-slate-500 dark:text-slate-400 tracking-wider mb-1">
                        Session Date
                    </label>
                    <input
                        type="date"
                        value={selectedDate}
                        onChange={(e) => setSelectedDate(e.target.value)}
                        className="w-full text-xs font-semibold rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                    />
                </div>

                {/* 3. Period (1 - 8) */}
                <div>
                    <label className="block text-3xs uppercase font-bold text-slate-500 dark:text-slate-400 tracking-wider mb-1">
                        Period / Slot
                    </label>
                    <select
                        className="w-full text-xs font-semibold rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                        value={selectedPeriod}
                        onChange={(e) => setSelectedPeriod(parseInt(e.target.value, 10))}
                    >
                        {[1, 2, 3, 4, 5, 6, 7, 8].map(p => (
                            <option key={p} value={p}>
                                Period {p} {p <= 4 ? '(Morning)' : '(Afternoon)'}
                            </option>
                        ))}
                    </select>
                </div>

                {/* 4. Session Type */}
                <div>
                    <label className="block text-3xs uppercase font-bold text-slate-500 dark:text-slate-400 tracking-wider mb-1">
                        Session Mode
                    </label>
                    <div className="flex rounded-xl bg-white dark:bg-slate-800 p-0.5 border border-slate-300 dark:border-slate-700">
                        <button
                            type="button"
                            onClick={() => setSessionType('practical')}
                            className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                                sessionType === 'practical'
                                    ? 'bg-indigo-600 text-white shadow-xs'
                                    : 'text-slate-600 dark:text-slate-400'
                            }`}
                        >
                            Lab Practical
                        </button>
                        <button
                            type="button"
                            onClick={() => setSessionType('theory')}
                            className={`flex-1 py-1.5 text-xs font-semibold rounded-lg transition-colors ${
                                sessionType === 'theory'
                                    ? 'bg-indigo-600 text-white shadow-xs'
                                    : 'text-slate-600 dark:text-slate-400'
                            }`}
                        >
                            Theory
                        </button>
                    </div>
                </div>

                {/* 5. Assigned Lab */}
                <div>
                    <label className="block text-3xs uppercase font-bold text-slate-500 dark:text-slate-400 tracking-wider mb-1">
                        Active Lab Facility
                    </label>
                    <select
                        className="w-full text-xs font-semibold rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-slate-900 dark:text-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                        value={selectedLabId}
                        onChange={(e) => setSelectedLabId(e.target.value)}
                    >
                        {labs.map(l => (
                            <option key={l.id} value={l.id}>
                                {l.name} ({l.roomNumber || 'Room'})
                            </option>
                        ))}
                    </select>
                </div>
            </div>

            {/* Quick Metrics & Batch Toggle Bar */}
            <div className="px-6 py-3 bg-white/70 dark:bg-slate-900/30 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-4">
                {/* Stats Counters */}
                <div className="flex items-center gap-4 text-xs font-mono">
                    <div className="flex items-center gap-1.5">
                        <span className="text-slate-500 dark:text-slate-400">Total Enrolled:</span>
                        <span className="font-bold text-slate-900 dark:text-white">{students.length}</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                        <span className="text-emerald-700 dark:text-emerald-400 font-bold">{stats.present} Present</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-rose-500" />
                        <span className="text-rose-700 dark:text-rose-400 font-bold">{stats.absent} Absent</span>
                    </div>
                    <div className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-full bg-amber-500" />
                        <span className="text-amber-700 dark:text-amber-400 font-bold">{stats.late} Late</span>
                    </div>
                    <div className="flex items-center gap-1.5 pl-2 border-l border-slate-200 dark:border-slate-800">
                        <span className="text-slate-500 dark:text-slate-400">Attendance:</span>
                        <span className={`font-bold ${stats.percentage >= 75 ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'}`}>
                            {stats.percentage}%
                        </span>
                    </div>
                </div>

                {/* Batch Mark Controls */}
                <div className="flex items-center gap-2">
                    <button
                        type="button"
                        onClick={() => handleMarkAll('present')}
                        className="px-3 py-1 rounded-lg bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800 hover:bg-emerald-200 dark:hover:bg-emerald-900 text-xs font-medium transition-colors"
                    >
                        Mark All Present
                    </button>
                    <button
                        type="button"
                        onClick={() => handleMarkAll('absent')}
                        className="px-3 py-1 rounded-lg bg-rose-100 dark:bg-rose-950 text-rose-800 dark:text-rose-300 border border-rose-200 dark:border-rose-800 hover:bg-rose-200 dark:hover:bg-rose-900 text-xs font-medium transition-colors"
                    >
                        Mark All Absent
                    </button>
                    {currentLab && (
                        <Link
                            href={`/admin/labs/${currentLab.id}/designer`}
                            className="px-3 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-700 text-xs font-medium flex items-center gap-1 transition-colors"
                        >
                            <Armchair className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                            <span>Edit Seating Layout</span>
                        </Link>
                    )}
                </div>
            </div>

            {/* Main Content Area */}
            <main className="flex-1 p-6 overflow-y-auto max-w-7xl mx-auto w-full">
                {loading ? (
                    <div className="py-20 flex flex-col items-center justify-center gap-3 text-slate-500">
                        <RefreshCw className="w-7 h-7 animate-spin text-emerald-500" />
                        <p className="text-sm font-medium">Synchronizing session seating matrix...</p>
                    </div>
                ) : viewMode === 'seating' ? (
                    /* ----------------------------------------------------------- */
                    /* MODE 1: INTERACTIVE SEATING LAYOUT VIEW                     */
                    /* ----------------------------------------------------------- */
                    <div className="space-y-4">
                        <div className="flex items-center justify-between">
                            <div>
                                <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                                    <span>{currentLab?.name || 'Lab'} Interactive Floorplan</span>
                                    <span className="text-3xs text-emerald-700 dark:text-emerald-400 font-mono font-normal">
                                        (Tap any seat to toggle Present / Absent / Late)
                                    </span>
                                </h3>
                            </div>
                            <div className="flex items-center gap-3 text-2xs">
                                <span className="flex items-center gap-1 text-emerald-700 dark:text-emerald-400">
                                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500 inline-block" /> Present
                                </span>
                                <span className="flex items-center gap-1 text-rose-700 dark:text-rose-400">
                                    <span className="w-2.5 h-2.5 rounded-full bg-rose-500 inline-block" /> Absent
                                </span>
                                <span className="flex items-center gap-1 text-amber-700 dark:text-amber-400">
                                    <span className="w-2.5 h-2.5 rounded-full bg-amber-500 inline-block" /> Late
                                </span>
                                <span className="flex items-center gap-1 text-slate-500 dark:text-slate-400">
                                    <span className="w-2.5 h-2.5 rounded-full bg-slate-300 dark:bg-slate-700 inline-block" /> Vacant
                                </span>
                            </div>
                        </div>

                        {/* Visual 2D Seating Grid */}
                        <div className="p-6 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 min-h-[500px] overflow-x-auto relative shadow-xs">
                            {/* Teacher Desk & Whiteboard Indicator (Front of Lab) */}
                            <div className="w-full max-w-xl mx-auto mb-8 p-3 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-center flex items-center justify-center gap-3 shadow-xs">
                                <Monitor className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                                <span className="text-xs font-bold text-slate-700 dark:text-slate-300 uppercase tracking-widest font-mono">
                                    FRONT OF ROOM • INSTRUCTOR PODIUM & PROJECTOR SCREEN
                                </span>
                            </div>

                            {/* Chairs Grid (Uses designer-placed chairs when configured, else lab capacity grid) */}
                            <div className="grid grid-cols-4 sm:grid-cols-5 md:grid-cols-8 gap-4 max-w-5xl mx-auto">
                                {(() => {
                                    const placedChairs = Array.isArray(labLayout?.elements)
                                        ? labLayout.elements.filter(el => el.type === 'chair')
                                        : [];
                                    const labPrefix = (currentLab?.roomNumber === 'ROOM-102' || (currentLab?.name || '').includes('2')) ? 'CL2' :
                                        currentLab?.roomNumber === 'ROOM-204' ? 'PHY' :
                                        currentLab?.roomNumber === 'ROOM-302' ? 'CHEM' :
                                        currentLab?.roomNumber === 'ROOM-304' ? 'BIO' : 'CL1';

                                    const seats = placedChairs.length > 0
                                        ? placedChairs.map((ch, idx) => ({
                                            chairIdent: ch.chairIdentifier || ch.itemNumber || ch.label || `${labPrefix}-CH-${String(idx + 1).padStart(3, '0')}`,
                                            shortLabel: (ch.itemNumber || ch.label || `C-${String(idx + 1).padStart(3, '0')}`).split('-').slice(-1)[0]
                                        }))
                                        : Array.from({ length: currentLab?.capacity || 40 }).map((_, idx) => {
                                            const num = String(idx + 1).padStart(3, '0');
                                            return {
                                                chairIdent: `${labPrefix}-CH-${num}`,
                                                shortLabel: `C-${num}`
                                            };
                                        });

                                    return seats.map(({ chairIdent, shortLabel }) => {
                                        const allocation = chairAllocations.find(a => a.chairIdentifier === chairIdent);
                                        const student = allocation?.student;
                                        const studentId = student?.id;
                                        const status = studentId ? (records[studentId]?.status || 'present') : null;

                                        return (
                                            <div
                                                key={chairIdent}
                                                onClick={() => {
                                                    if (studentId) toggleStatus(studentId);
                                                }}
                                                className={`p-3 rounded-xl border flex flex-col items-center justify-between text-center transition-all min-h-[96px] ${
                                                    !student
                                                        ? 'bg-slate-50 dark:bg-slate-950/40 border-slate-200 dark:border-slate-800/60 opacity-40 cursor-not-allowed'
                                                        : status === 'present'
                                                        ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-400 dark:border-emerald-500/80 hover:bg-emerald-100 dark:hover:bg-emerald-950/60 shadow-xs cursor-pointer'
                                                        : status === 'absent'
                                                        ? 'bg-rose-50 dark:bg-rose-950/40 border-rose-400 dark:border-rose-500/80 hover:bg-rose-100 dark:hover:bg-rose-950/60 shadow-xs cursor-pointer'
                                                        : 'bg-amber-50 dark:bg-amber-950/40 border-amber-400 dark:border-amber-500/80 hover:bg-amber-100 dark:hover:bg-amber-950/60 shadow-xs cursor-pointer'
                                                }`}
                                            >
                                                {/* Chair Identifier */}
                                                <div className="flex items-center justify-between w-full text-3xs font-mono font-bold text-slate-500 dark:text-slate-400">
                                                    <span>{shortLabel}</span>
                                                    {status && (
                                                        <span className={`w-2 h-2 rounded-full ${
                                                            status === 'present' ? 'bg-emerald-500' :
                                                            status === 'absent' ? 'bg-rose-500' : 'bg-amber-500'
                                                        }`} />
                                                    )}
                                                </div>

                                                {/* Chair Icon */}
                                                <Armchair className={`w-6 h-6 my-1 ${
                                                    !student ? 'text-slate-400 dark:text-slate-600' :
                                                    status === 'present' ? 'text-emerald-600 dark:text-emerald-400' :
                                                    status === 'absent' ? 'text-rose-600 dark:text-rose-400' : 'text-amber-600 dark:text-amber-400'
                                                }`} />

                                                {/* Student Info */}
                                                {student ? (
                                                    <div className="w-full">
                                                        <div className="text-xs font-bold text-slate-900 dark:text-white truncate leading-tight">
                                                            {student.firstName}
                                                        </div>
                                                        <div className="text-3xs text-slate-500 dark:text-slate-400 font-mono truncate">
                                                            {student.rollNumber ? `#${student.rollNumber}` : student.lastName}
                                                        </div>
                                                    </div>
                                                ) : (
                                                    <span className="text-3xs text-slate-400 dark:text-slate-600 font-mono">Vacant</span>
                                                )}
                                            </div>
                                        );
                                    });
                                })()}
                            </div>
                        </div>
                    </div>
                ) : (
                    /* ----------------------------------------------------------- */
                    /* MODE 2: ROSTER TABLE VIEW                                   */
                    /* ----------------------------------------------------------- */
                    <div className="space-y-4">
                        {/* Search & Stats */}
                        <div className="flex items-center justify-between gap-4">
                            <div className="relative max-w-sm w-full">
                                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                                <input
                                    type="text"
                                    placeholder="Search student by name or roll number..."
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    className="w-full pl-9 pr-3 py-2 text-xs rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-900 dark:text-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                                />
                            </div>
                            <span className="text-xs text-slate-500 dark:text-slate-400">
                                Showing {filteredStudents.length} of {students.length} students
                            </span>
                        </div>

                        {/* Roster Table */}
                        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900 overflow-hidden shadow-xs">
                            <table className="w-full text-left text-xs">
                                <thead className="bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400 uppercase font-mono text-3xs tracking-wider">
                                    <tr>
                                        <th className="p-3.5">Roll / Adm</th>
                                        <th className="p-3.5">Student Name</th>
                                        <th className="p-3.5">Assigned Chair</th>
                                        <th className="p-3.5 text-center">Status Action</th>
                                        <th className="p-3.5">Remarks</th>
                                    </tr>
                                </thead>
                                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                                    {filteredStudents.length === 0 ? (
                                        <tr>
                                            <td colSpan={5} className="py-12 text-center text-slate-400">
                                                No students found.
                                            </td>
                                        </tr>
                                    ) : (
                                        filteredStudents.map(st => {
                                            const status = records[st.id]?.status || 'present';
                                            const alloc = chairAllocations.find(a => a.studentId === st.id);

                                            return (
                                                <tr key={st.id} className="hover:bg-slate-50/80 dark:hover:bg-slate-800/40 transition-colors">
                                                    <td className="p-3.5 font-mono text-slate-700 dark:text-slate-300">
                                                        <div className="font-bold text-slate-900 dark:text-white">#{st.rollNumber || '—'}</div>
                                                        <div className="text-3xs text-slate-400">{st.admissionNumber}</div>
                                                    </td>
                                                    <td className="p-3.5">
                                                        <div className="font-bold text-slate-900 dark:text-white">
                                                            {st.firstName} {st.lastName}
                                                        </div>
                                                        <div className="text-3xs text-slate-500 dark:text-slate-400">{st.email}</div>
                                                    </td>
                                                    <td className="p-3.5">
                                                        {alloc?.chairIdentifier ? (
                                                            <span className="px-2 py-0.5 rounded font-mono font-bold text-2xs bg-emerald-100 dark:bg-emerald-950 text-emerald-800 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                                                                {alloc.chairIdentifier}
                                                            </span>
                                                        ) : (
                                                            <span className="text-3xs text-slate-400 italic">Unassigned</span>
                                                        )}
                                                    </td>
                                                    <td className="p-3.5 text-center">
                                                        <div className="inline-flex rounded-xl bg-slate-100 dark:bg-slate-950 p-1 border border-slate-200 dark:border-slate-800 gap-1">
                                                            <button
                                                                type="button"
                                                                onClick={() => setStatus(st.id, 'present')}
                                                                className={`px-3 py-1 rounded-lg text-2xs font-bold transition-all ${
                                                                    status === 'present'
                                                                        ? 'bg-emerald-600 text-white shadow-xs'
                                                                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                                                                }`}
                                                            >
                                                                P
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => setStatus(st.id, 'absent')}
                                                                className={`px-3 py-1 rounded-lg text-2xs font-bold transition-all ${
                                                                    status === 'absent'
                                                                        ? 'bg-rose-600 text-white shadow-xs'
                                                                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                                                                }`}
                                                            >
                                                                A
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => setStatus(st.id, 'late')}
                                                                className={`px-3 py-1 rounded-lg text-2xs font-bold transition-all ${
                                                                    status === 'late'
                                                                        ? 'bg-amber-600 text-white shadow-xs'
                                                                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                                                                }`}
                                                            >
                                                                L
                                                            </button>
                                                        </div>
                                                    </td>
                                                    <td className="p-3.5">
                                                        <input
                                                            type="text"
                                                            placeholder="Add remark..."
                                                            value={records[st.id]?.remarks || ''}
                                                            onChange={(e) => {
                                                                const val = e.target.value;
                                                                setRecords(prev => ({
                                                                    ...prev,
                                                                    [st.id]: { ...prev[st.id], remarks: val }
                                                                }));
                                                            }}
                                                            className="w-full px-2.5 py-1 text-2xs rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                                                        />
                                                    </td>
                                                </tr>
                                            );
                                        })
                                    )}
                                </tbody>
                            </table>
                        </div>
                    </div>
                )}
            </main>
        </div>
    );
}
