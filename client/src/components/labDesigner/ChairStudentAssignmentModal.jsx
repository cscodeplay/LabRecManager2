'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
    X, User, Users, Check, Search, Trash2, Sparkles,
    ShieldCheck, AlertCircle, ArrowRight, RefreshCw, Monitor, Calendar
} from 'lucide-react';
import api from '@/lib/api';
import toast from 'react-hot-toast';

export default function ChairStudentAssignmentModal({
    isOpen,
    onClose,
    labId,
    chair,
    matchedComputer = null,
    sessionId = '2026-2027',
    preSelectedClassId = '',
    onAllocationUpdated
}) {
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [autoSeating, setAutoSeating] = useState(false);
    const [classes, setClasses] = useState([]);
    const [selectedClassId, setSelectedClassId] = useState(preSelectedClassId || '');
    const [classStudents, setClassStudents] = useState([]);
    const [chairAllocations, setChairAllocations] = useState([]);
    const [searchStudent, setSearchStudent] = useState('');
    const [selectedStudentId, setSelectedStudentId] = useState('');
    const [selectedComputerIdent, setSelectedComputerIdent] = useState(
        matchedComputer?.itemNumber || matchedComputer?.label || chair?.computerIdentifier || ''
    );

    const chairIdent = chair?.chairIdentifier || chair?.itemNumber || chair?.label || chair?.invId || '';

    // Load Lab's Assigned Classes and Existing Chair Allocations
    useEffect(() => {
        if (!isOpen || !labId) return;
        loadInitialData();
    }, [isOpen, labId]);

    useEffect(() => {
        if (preSelectedClassId) {
            setSelectedClassId(preSelectedClassId);
        }
    }, [preSelectedClassId]);

    useEffect(() => {
        if (matchedComputer) {
            setSelectedComputerIdent(matchedComputer.itemNumber || matchedComputer.label || '');
        }
    }, [matchedComputer]);

    const loadInitialData = async () => {
        setLoading(true);
        try {
            const [allocRes, classesRes] = await Promise.all([
                api.get(`/labs/${labId}/chair-allocations`),
                api.get('/classes')
            ]);

            const allAllocations = allocRes.data?.data?.allocations || allocRes.data?.allocations || allocRes.data?.data || [];
            setChairAllocations(allAllocations);

            const allClasses = classesRes.data?.data?.classes || [];
            // Filter classes assigned to this lab
            const labClasses = allClasses.filter(c => !c.assignedComputerLabId || c.assignedComputerLabId === labId);
            setClasses(labClasses);

            if (labClasses.length > 0) {
                if (preSelectedClassId && labClasses.some(c => c.id === preSelectedClassId)) {
                    setSelectedClassId(preSelectedClassId);
                } else {
                    const existingForChair = allAllocations.find(a => a.chairIdentifier === chairIdent);
                    if (existingForChair && labClasses.some(c => c.id === existingForChair.classId)) {
                        setSelectedClassId(existingForChair.classId);
                    } else if (!selectedClassId) {
                        setSelectedClassId(labClasses[0].id);
                    }
                }
            }
        } catch (error) {
            console.error('Failed to load lab allocation data:', error);
            toast.error('Failed to load chair allocation details');
        } finally {
            setLoading(false);
        }
    };

    // When selected class changes, load its enrolled students
    useEffect(() => {
        if (!selectedClassId) return;
        loadClassStudents(selectedClassId);
    }, [selectedClassId]);

    const loadClassStudents = async (classId) => {
        try {
            const res = await api.get(`/classes/${classId}`);
            const cls = res.data?.data?.class || res.data?.data;
            const students = cls?.students || [];
            setClassStudents(students);

            // Find current allocation for this chair in this class
            const currentAlloc = chairAllocations.find(
                a => a.classId === classId && a.chairIdentifier === chairIdent
            );
            setSelectedStudentId(currentAlloc?.studentId || '');
            if (currentAlloc?.computerIdentifier) {
                setSelectedComputerIdent(currentAlloc.computerIdentifier);
            }
        } catch (error) {
            console.error('Failed to load students for class:', error);
        }
    };

    // Find who is assigned to this chair for the currently selected class
    const currentAssignment = useMemo(() => {
        if (!selectedClassId) return null;
        return chairAllocations.find(
            a => a.classId === selectedClassId && a.chairIdentifier === chairIdent
        );
    }, [chairAllocations, selectedClassId, chairIdent]);

    // Find all allocations for this chair across all classes (multi-class mapping support)
    const allAssignmentsForThisChair = useMemo(() => {
        return chairAllocations.filter(a => a.chairIdentifier === chairIdent);
    }, [chairAllocations, chairIdent]);

    // Filter students by search term
    const filteredStudents = useMemo(() => {
        if (!searchStudent.trim()) return classStudents;
        const q = searchStudent.toLowerCase();
        return classStudents.filter(s =>
            `${s.firstName} ${s.lastName}`.toLowerCase().includes(q) ||
            (s.admissionNumber && s.admissionNumber.toLowerCase().includes(q)) ||
            (s.rollNumber && String(s.rollNumber).toLowerCase().includes(q))
        );
    }, [classStudents, searchStudent]);

    // Save allocation for selected class & student & computer
    const handleSaveAllocation = async () => {
        if (!selectedClassId) {
            toast.error('Please select a class');
            return;
        }

        setSaving(true);
        try {
            const res = await api.post(`/labs/${labId}/chair-allocation`, {
                classId: selectedClassId,
                chairIdentifier: chairIdent,
                computerIdentifier: selectedComputerIdent || null,
                sessionId,
                studentId: selectedStudentId || null
            });

            toast.success(
                selectedStudentId
                    ? `Assigned student to ${chairIdent}${selectedComputerIdent ? ` & ${selectedComputerIdent}` : ''}!`
                    : `Unassigned student from ${chairIdent}`,
                { icon: '🪑' }
            );

            // Refresh allocations
            const updatedAlloc = res.data?.data?.allocation || res.data?.data;
            setChairAllocations(prev => {
                const filtered = prev.filter(a => !(a.classId === selectedClassId && a.chairIdentifier === chairIdent));
                return updatedAlloc ? [...filtered, updatedAlloc] : filtered;
            });

            if (onAllocationUpdated) onAllocationUpdated();
            onClose();
        } catch (error) {
            console.error('Failed to save chair allocation:', error);
            toast.error(error.response?.data?.message || 'Failed to update chair allocation');
        } finally {
            setSaving(false);
        }
    };

    // Auto Seat entire class
    const handleAutoSeat = async () => {
        if (!selectedClassId) {
            toast.error('Please select a class to auto-seat');
            return;
        }

        setAutoSeating(true);
        try {
            const res = await api.post(`/labs/${labId}/auto-seat-allocation`, {
                classId: selectedClassId,
                sessionId
            });

            toast.success(res.data?.message || 'Students automatically assigned to chairs & computers!', { icon: '✨' });
            loadInitialData();
            if (onAllocationUpdated) onAllocationUpdated();
        } catch (error) {
            console.error('Auto seat error:', error);
            toast.error(error.response?.data?.message || 'Failed to auto-seat class');
        } finally {
            setAutoSeating(false);
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/70 backdrop-blur-sm animate-fadeIn">
            <div
                className="bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200 dark:border-slate-800 w-full max-w-2xl overflow-hidden flex flex-col max-h-[90vh]"
                onClick={(e) => e.stopPropagation()}
            >
                {/* Header */}
                <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-gradient-to-r from-emerald-500/10 via-sky-500/10 to-transparent flex items-center justify-between">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-emerald-600 text-white flex items-center justify-center font-bold text-lg shadow-md shadow-emerald-500/20">
                            🪑
                        </div>
                        <div>
                            <div className="flex items-center gap-2">
                                <h3 className="text-lg font-bold text-slate-900 dark:text-white">
                                    Workstation Seat Mapping: <span className="font-mono text-emerald-600 dark:text-emerald-400">{chairIdent}</span>
                                </h3>
                                <span className="text-2xs uppercase tracking-wider font-semibold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                                    Session Dependent
                                </span>
                            </div>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                Binds student to chair & computer for the academic session. 1 student per class limit.
                            </p>
                        </div>
                    </div>
                    <button
                        onClick={onClose}
                        className="p-2 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Body Content */}
                <div className="p-6 overflow-y-auto flex-1 space-y-5">
                    {/* Workstation Hardware Pairing Card (Chair + Computer + Session) */}
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60">
                        <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-lg bg-emerald-100 dark:bg-emerald-950 text-emerald-600 dark:text-emerald-400 flex items-center justify-center text-xs font-bold">
                                🪑
                            </div>
                            <div>
                                <div className="text-3xs uppercase font-bold text-slate-400">Assigned Chair</div>
                                <div className="text-xs font-bold font-mono text-slate-900 dark:text-white">{chairIdent}</div>
                            </div>
                        </div>

                        <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-lg bg-sky-100 dark:bg-sky-950 text-sky-600 dark:text-sky-400 flex items-center justify-center text-xs font-bold">
                                <Monitor className="w-4 h-4" />
                            </div>
                            <div>
                                <div className="text-3xs uppercase font-bold text-slate-400">Paired Computer</div>
                                <input
                                    type="text"
                                    placeholder="e.g. CL1-PC-001"
                                    value={selectedComputerIdent}
                                    onChange={(e) => setSelectedComputerIdent(e.target.value)}
                                    className="text-xs font-bold font-mono text-slate-900 dark:text-white bg-transparent border-b border-dashed border-slate-400 dark:border-slate-600 focus:outline-none focus:border-sky-500 w-28"
                                />
                            </div>
                        </div>

                        <div className="flex items-center gap-2.5">
                            <div className="w-8 h-8 rounded-lg bg-purple-100 dark:bg-purple-950 text-purple-600 dark:text-purple-400 flex items-center justify-center text-xs font-bold">
                                <Calendar className="w-4 h-4" />
                            </div>
                            <div>
                                <div className="text-3xs uppercase font-bold text-slate-400">Academic Session</div>
                                <div className="text-xs font-bold font-mono text-purple-700 dark:text-purple-300">{sessionId}</div>
                            </div>
                        </div>
                    </div>

                    {/* Multi-Class Active Allocations Pill Grid */}
                    {allAssignmentsForThisChair.length > 0 && (
                        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200 dark:border-slate-800">
                            <div className="text-2xs font-semibold text-slate-600 dark:text-slate-400 mb-1.5 flex items-center gap-1.5">
                                <ShieldCheck className="w-3.5 h-3.5 text-emerald-500" />
                                Active Student Assignments on this Workstation across Scheduled Classes:
                            </div>
                            <div className="flex flex-wrap gap-2">
                                {allAssignmentsForThisChair.map(a => (
                                    <div
                                        key={a.id}
                                        onClick={() => setSelectedClassId(a.classId)}
                                        className={`cursor-pointer px-2.5 py-1 rounded-lg text-xs font-medium border flex items-center gap-1.5 transition-all ${
                                            selectedClassId === a.classId
                                                ? 'bg-emerald-500 text-white border-emerald-600 shadow-xs'
                                                : 'bg-white dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-emerald-400'
                                        }`}
                                    >
                                        <span className="font-semibold">{a.class?.name || 'Class'}:</span>
                                        <span>{a.student?.firstName} {a.student?.lastName}</span>
                                        {a.student?.rollNumber && <span className="opacity-75 font-mono text-3xs">(#{a.student.rollNumber})</span>}
                                        {a.computerIdentifier && <span className="font-mono text-3xs opacity-80">• {a.computerIdentifier}</span>}
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    {/* Class Selector & Auto-Seat Button */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-3 items-end">
                        <div className="md:col-span-2">
                            <label className="block text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 mb-1.5">
                                Select Active Class
                            </label>
                            <select
                                className="w-full text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2.5 text-slate-900 dark:text-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                                value={selectedClassId}
                                onChange={(e) => setSelectedClassId(e.target.value)}
                            >
                                {classes.map(c => (
                                    <option key={c.id} value={c.id}>
                                        {c.name} {c.stream ? `(${c.stream})` : ''} — {c.students?.length || 0} Students
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div>
                            <button
                                type="button"
                                onClick={handleAutoSeat}
                                disabled={autoSeating || !selectedClassId}
                                className="w-full flex items-center justify-center gap-1.5 py-2.5 px-3 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white text-xs font-semibold shadow-md shadow-emerald-600/20 disabled:opacity-50 transition-all"
                            >
                                {autoSeating ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                                Auto-Seat Entire Class
                            </button>
                        </div>
                    </div>

                    {/* Currently Assigned Student Banner */}
                    <div className="p-3.5 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200 dark:border-emerald-800/50 flex items-center justify-between">
                        <div>
                            <div className="text-3xs uppercase tracking-wider font-bold text-emerald-800 dark:text-emerald-300">
                                Allocated Student for Selected Class ({classes.find(c => c.id === selectedClassId)?.name || 'Class'})
                            </div>
                            <div className="text-sm font-bold text-slate-900 dark:text-white mt-0.5">
                                {currentAssignment?.student
                                    ? `${currentAssignment.student.firstName} ${currentAssignment.student.lastName}`
                                    : 'None Assigned (Seat is Vacant)'}
                            </div>
                            {currentAssignment?.student?.admissionNumber && (
                                <div className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                                    Adm: {currentAssignment.student.admissionNumber} {currentAssignment.student.rollNumber ? `• Roll: ${currentAssignment.student.rollNumber}` : ''}
                                    {currentAssignment.computerIdentifier ? ` • PC: ${currentAssignment.computerIdentifier}` : ''}
                                </div>
                            )}
                        </div>
                        {selectedStudentId && (
                            <button
                                type="button"
                                onClick={() => setSelectedStudentId('')}
                                className="px-2.5 py-1 text-xs rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-950/50 flex items-center gap-1 font-semibold transition-colors"
                            >
                                <Trash2 className="w-3.5 h-3.5" />
                                Unseat
                            </button>
                        )}
                    </div>

                    {/* Student Selection List */}
                    <div>
                        <div className="flex items-center justify-between mb-2">
                            <label className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400">
                                Pick Student to Assign
                            </label>
                            <span className="text-xs text-slate-500">
                                {filteredStudents.length} students found
                            </span>
                        </div>

                        {/* Search Input */}
                        <div className="relative mb-3">
                            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                            <input
                                type="text"
                                placeholder="Search by student name or roll number..."
                                value={searchStudent}
                                onChange={(e) => setSearchStudent(e.target.value)}
                                className="w-full pl-9 pr-3 py-2 text-sm rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white placeholder:text-slate-400 focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                            />
                        </div>

                        {/* Student selection scroll area */}
                        <div className="max-h-52 overflow-y-auto space-y-1 border border-slate-200 dark:border-slate-800 rounded-xl p-2 bg-slate-50/50 dark:bg-slate-800/40 divide-y divide-slate-100 dark:divide-slate-800">
                            {filteredStudents.length === 0 ? (
                                <div className="text-center py-6 text-xs text-slate-500">
                                    No students found for this class.
                                </div>
                            ) : (
                                filteredStudents.map((st) => {
                                    const isSelected = selectedStudentId === st.id;
                                    const otherChairAlloc = chairAllocations.find(
                                        a => a.classId === selectedClassId && a.studentId === st.id && a.chairIdentifier !== chairIdent
                                    );

                                    return (
                                        <div
                                            key={st.id}
                                            onClick={() => setSelectedStudentId(st.id)}
                                            className={`p-2.5 rounded-lg flex items-center justify-between cursor-pointer transition-all ${
                                                isSelected
                                                    ? 'bg-emerald-500 text-white font-semibold shadow-xs'
                                                    : 'hover:bg-slate-200/60 dark:hover:bg-slate-700/60 text-slate-800 dark:text-slate-200'
                                            }`}
                                        >
                                            <div className="flex items-center gap-2.5">
                                                <div className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold ${
                                                    isSelected ? 'bg-white text-emerald-600' : 'bg-slate-200 dark:bg-slate-700 text-slate-700 dark:text-slate-300'
                                                }`}>
                                                    {st.firstName?.[0] || 'S'}
                                                </div>
                                                <div>
                                                    <div className="text-sm leading-tight">
                                                        {st.firstName} {st.lastName}
                                                    </div>
                                                    <div className={`text-2xs font-mono ${isSelected ? 'text-emerald-100' : 'text-slate-500 dark:text-slate-400'}`}>
                                                        {st.rollNumber ? `Roll #${st.rollNumber} • ` : ''}Adm: {st.admissionNumber || 'N/A'}
                                                    </div>
                                                </div>
                                            </div>

                                            <div className="flex items-center gap-2">
                                                {otherChairAlloc && (
                                                    <span className={`text-2xs px-2 py-0.5 rounded-full font-mono ${
                                                        isSelected ? 'bg-emerald-600 text-white' : 'bg-amber-100 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300'
                                                    }`}>
                                                        Seated at {otherChairAlloc.chairIdentifier}
                                                    </span>
                                                )}
                                                {isSelected && <Check className="w-4 h-4 text-white" />}
                                            </div>
                                        </div>
                                    );
                                })
                            )}
                        </div>
                    </div>
                </div>

                {/* Footer Controls */}
                <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-800/40 flex items-center justify-between">
                    <button
                        type="button"
                        onClick={onClose}
                        className="px-4 py-2 text-sm font-medium text-slate-700 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-700 rounded-xl transition-colors"
                    >
                        Cancel
                    </button>
                    <button
                        type="button"
                        onClick={handleSaveAllocation}
                        disabled={saving}
                        className="px-5 py-2 text-sm font-semibold rounded-xl bg-emerald-600 hover:bg-emerald-500 text-white shadow-md shadow-emerald-600/20 flex items-center gap-2 transition-all disabled:opacity-50"
                    >
                        {saving ? <RefreshCw className="w-4 h-4 animate-spin" /> : <Check className="w-4 h-4" />}
                        Save Mapping
                    </button>
                </div>
            </div>
        </div>
    );
}
