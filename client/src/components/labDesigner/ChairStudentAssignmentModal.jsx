'use client';

import React, { useState, useEffect, useMemo } from 'react';
import {
    X, User, Users, Check, Search, Trash2, Sparkles,
    ShieldCheck, AlertCircle, ArrowRight, RefreshCw, Monitor, CheckCircle
} from 'lucide-react';
import api from '@/lib/api';
import toast from 'react-hot-toast';

export default function ChairStudentAssignmentModal({
    isOpen,
    onClose,
    labId,
    classId,
    className = 'Active Class',
    chair,
    matchedComputer = null,
    sessionId = '2026-2027',
    onAllocationUpdated
}) {
    const [loading, setLoading] = useState(false);
    const [saving, setSaving] = useState(false);
    const [classStudents, setClassStudents] = useState([]);
    const [currentAllocation, setCurrentAllocation] = useState(null);
    const [searchStudent, setSearchStudent] = useState('');
    const [selectedStudentId, setSelectedStudentId] = useState('');
    const [selectedComputerIdent, setSelectedComputerIdent] = useState(
        matchedComputer?.itemNumber || matchedComputer?.label || chair?.computerIdentifier || ''
    );

    const chairIdent = chair?.chairIdentifier || chair?.itemNumber || chair?.label || chair?.invId || '';

    useEffect(() => {
        if (!isOpen || !labId || !classId) return;
        loadData();
    }, [isOpen, labId, classId, chairIdent]);

    useEffect(() => {
        if (matchedComputer) {
            setSelectedComputerIdent(matchedComputer.itemNumber || matchedComputer.label || '');
        }
    }, [matchedComputer]);

    const loadData = async () => {
        setLoading(true);
        try {
            // Fetch class details (enrolled students) and allocations for this class
            const [classRes, allocRes] = await Promise.all([
                api.get(`/classes/${classId}`),
                api.get(`/labs/${labId}/chair-allocations`, { params: { classId } })
            ]);

            const cls = classRes.data?.data?.class || classRes.data?.data;
            // Students can come from enrollments or students array
            let students = cls?.students || [];
            if (students.length === 0 && cls?.enrollments) {
                students = cls.enrollments
                    .filter(e => e.status === 'active' && e.student)
                    .map(e => ({
                        ...e.student,
                        rollNumber: e.rollNumber ?? e.student.rollNumber
                    }));
            }
            setClassStudents(students);

            const allAllocations = allocRes.data?.data?.allocations || allocRes.data?.allocations || [];
            const alloc = allAllocations.find(a => a.chairIdentifier === chairIdent);
            setCurrentAllocation(alloc || null);
            setSelectedStudentId(alloc?.studentId || '');
            if (alloc?.computerIdentifier) {
                setSelectedComputerIdent(alloc.computerIdentifier);
            }
        } catch (error) {
            console.error('Failed to load chair allocation data:', error);
            toast.error('Failed to load class student list');
        } finally {
            setLoading(false);
        }
    };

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

    // Handle student assignment
    const handleAssignStudent = async (studentId) => {
        setSaving(true);
        try {
            await api.post(`/labs/${labId}/chair-allocation`, {
                classId,
                chairIdentifier: chairIdent,
                computerIdentifier: selectedComputerIdent || null,
                sessionId,
                studentId
            });

            toast.success(`Assigned to ${chairIdent}${selectedComputerIdent ? ` & ${selectedComputerIdent}` : ''}!`, { icon: '🪑' });
            if (onAllocationUpdated) onAllocationUpdated();
            onClose();
        } catch (error) {
            console.error('Failed to save chair allocation:', error);
            toast.error(error.response?.data?.message || 'Failed to update seat assignment');
        } finally {
            setSaving(false);
        }
    };

    // Handle student unassignment
    const handleUnassign = async () => {
        setSaving(true);
        try {
            await api.post(`/labs/${labId}/chair-allocation`, {
                classId,
                chairIdentifier: chairIdent,
                studentId: null
            });

            toast.success(`Seat ${chairIdent} unassigned`, { icon: '✓' });
            if (onAllocationUpdated) onAllocationUpdated();
            onClose();
        } catch (error) {
            console.error('Failed to unassign seat:', error);
            toast.error('Failed to unassign seat');
        } finally {
            setSaving(false);
        }
    };

    if (!isOpen) return null;

    return (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-sm animate-in fade-in">
            <div className="relative w-full max-w-lg rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col overflow-hidden max-h-[85vh]">
                {/* Header */}
                <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between bg-slate-50 dark:bg-slate-900/50">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 flex items-center justify-center text-indigo-600 dark:text-indigo-400 font-bold">
                            🪑
                        </div>
                        <div>
                            <div className="flex items-center gap-2">
                                <h3 className="font-bold text-sm text-slate-800 dark:text-white">
                                    Assign Seat • {chairIdent}
                                </h3>
                                {selectedComputerIdent && (
                                    <span className="px-2 py-0.5 rounded text-3xs font-mono font-bold bg-blue-50 dark:bg-blue-950/60 text-blue-600 dark:text-blue-400 border border-blue-200 dark:border-blue-800">
                                        🖥️ {selectedComputerIdent}
                                    </span>
                                )}
                            </div>
                            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                                Class: <strong className="text-slate-700 dark:text-slate-300">{className}</strong>
                            </p>
                        </div>
                    </div>
                    <button
                        type="button"
                        onClick={onClose}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                    >
                        <X className="w-5 h-5" />
                    </button>
                </div>

                {/* Body */}
                <div className="p-4 flex-1 overflow-y-auto space-y-4">
                    {/* Current Assignment Card */}
                    {currentAllocation && currentAllocation.student && (
                        <div className="p-3.5 rounded-xl bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800 flex items-center justify-between">
                            <div className="flex items-center gap-3">
                                <div className="w-9 h-9 rounded-full bg-emerald-600 text-white flex items-center justify-center font-bold text-xs">
                                    {currentAllocation.student.firstName?.[0] || 'S'}
                                </div>
                                <div>
                                    <div className="flex items-center gap-1.5">
                                        <CheckCircle className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                                        <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                                            {currentAllocation.student.firstName} {currentAllocation.student.lastName}
                                        </h4>
                                    </div>
                                    <p className="text-2xs text-slate-500 dark:text-slate-400 font-mono mt-0.5">
                                        Roll No: {currentAllocation.student.rollNumber || 'N/A'} • Adm: {currentAllocation.student.admissionNumber || 'N/A'}
                                    </p>
                                </div>
                            </div>
                            <button
                                type="button"
                                onClick={handleUnassign}
                                disabled={saving}
                                className="px-2.5 py-1.5 rounded-lg text-xs font-semibold text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-950/60 border border-rose-200 dark:border-rose-900 transition-all flex items-center gap-1"
                            >
                                <Trash2 className="w-3.5 h-3.5" />
                                <span>Unassign</span>
                            </button>
                        </div>
                    )}

                    {/* Search Input */}
                    <div className="relative">
                        <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2.5" />
                        <input
                            type="text"
                            placeholder="Search student by name, roll number, admission..."
                            value={searchStudent}
                            onChange={(e) => setSearchStudent(e.target.value)}
                            className="w-full pl-9 pr-3 py-2 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500"
                        />
                    </div>

                    {/* Student List */}
                    <div className="space-y-1.5">
                        <div className="flex items-center justify-between text-3xs uppercase font-bold text-slate-400 px-1">
                            <span>Students ({filteredStudents.length})</span>
                            <span>Action</span>
                        </div>

                        {loading ? (
                            <div className="py-8 flex flex-col items-center justify-center text-slate-400 gap-2">
                                <RefreshCw className="w-5 h-5 animate-spin text-indigo-500" />
                                <span className="text-xs">Loading students...</span>
                            </div>
                        ) : filteredStudents.length === 0 ? (
                            <div className="py-8 text-center text-slate-400 text-xs">
                                No students found for this class.
                            </div>
                        ) : (
                            filteredStudents.map(student => {
                                const isAssignedToThisSeat = currentAllocation?.studentId === student.id;
                                return (
                                    <div
                                        key={student.id}
                                        className={`p-2.5 rounded-xl border transition-all flex items-center justify-between ${
                                            isAssignedToThisSeat
                                                ? 'bg-emerald-50 dark:bg-emerald-950/40 border-emerald-300 dark:border-emerald-700'
                                                : 'bg-slate-50 dark:bg-slate-800/60 border-slate-200 dark:border-slate-700/60 hover:bg-slate-100 dark:hover:bg-slate-800'
                                        }`}
                                    >
                                        <div className="flex items-center gap-2.5">
                                            <div className="w-7 h-7 rounded-lg bg-indigo-100 dark:bg-indigo-950 text-indigo-600 dark:text-indigo-400 font-bold text-xs flex items-center justify-center">
                                                {student.rollNumber || student.firstName?.[0] || '#'}
                                            </div>
                                            <div>
                                                <h5 className="text-xs font-semibold text-slate-900 dark:text-white leading-tight">
                                                    {student.firstName} {student.lastName}
                                                </h5>
                                                <p className="text-3xs text-slate-400 font-mono">
                                                    Adm: {student.admissionNumber || 'N/A'}
                                                </p>
                                            </div>
                                        </div>

                                        {isAssignedToThisSeat ? (
                                            <span className="text-2xs font-bold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                                                <Check className="w-3.5 h-3.5" /> Assigned
                                            </span>
                                        ) : (
                                            <button
                                                type="button"
                                                onClick={() => handleAssignStudent(student.id)}
                                                disabled={saving}
                                                className="px-3 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs shadow-xs transition-all flex items-center gap-1 disabled:opacity-50"
                                            >
                                                <span>Assign</span>
                                                <ArrowRight className="w-3 h-3" />
                                            </button>
                                        )}
                                    </div>
                                );
                            })
                        )}
                    </div>
                </div>

                {/* Footer */}
                <div className="p-3 border-t border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 flex items-center justify-between text-2xs text-slate-500 dark:text-slate-400">
                    <span>Changes take effect immediately on the floorplan</span>
                    <button
                        type="button"
                        onClick={onClose}
                        className="px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200 font-semibold text-xs transition-colors"
                    >
                        Close
                    </button>
                </div>
            </div>
        </div>
    );
}
