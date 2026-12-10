'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import {
    Sparkles, HelpCircle, Play, Clock, 
    Share2, QrCode, Copy, Check, Trash2, Search, ArrowRight,
    Award, CheckCircle2, XCircle, RefreshCw, ChevronDown, ChevronUp,
    Users, Send, BarChart3, FileText, X, CheckSquare, Square,
    Edit3, Plus, LayoutGrid, List, ChevronLeft, ChevronRight, ChevronsLeft, ChevronsRight,
    Wand2, ArrowUp, ArrowDown, Settings2, Filter, Layers, UserCheck, Database, Eye, Image as ImageIcon,
    AlertTriangle, CheckCircle, Globe, ExternalLink, Link2
} from 'lucide-react';
import toast from 'react-hot-toast';
import QRCode from 'qrcode';
import PageHeader from '@/components/PageHeader';
import { useAuthStore, useAIStatusStore } from '@/lib/store';
import { quizAPI, classesAPI } from '@/lib/api';
import { formatDate } from '@/lib/dateUtils';
import MathRenderer from '@/components/MathRenderer';
import QuizReviewModal from '@/components/QuizReviewModal';
import QuestionDiagram, { DIAGRAM_PRESETS } from '@/components/QuestionDiagram';
import ExamYearSelector from '@/components/ExamYearSelector';
import QuizPreviewPalette from '@/components/QuizPreviewPalette';
import OfficeCloudFileBrowserModal from '@/components/OfficeCloudFileBrowserModal';

export default function QuizDashboardPage() {
    const router = useRouter();
    const { user, isAuthenticated, _hasHydrated } = useAuthStore();
    const {
        status: aiStatus,
        activeProvider: aiProvider,
        activeModel: aiModel,
        message: aiStatusMessage,
        isChecking: isCheckingAI,
        checkModelAvailability
    } = useAIStatusStore();

    const [activeTab, setActiveTab] = useState('created'); // 'created' | 'completed'
    const [joinCodeInput, setJoinCodeInput] = useState('');
    const [reviewModalSubmission, setReviewModalSubmission] = useState(null);

    // List of created/available quizzes
    const [quizzes, setQuizzes] = useState([]);
    const [isLoadingQuizzes, setIsLoadingQuizzes] = useState(false);
    const [searchFilter, setSearchFilter] = useState('');

    // View Mode & Selection (Grid / List & Check All / Bulk Delete)
    const [viewMode, setViewMode] = useState('grid'); // 'grid' | 'list'
    const [selectedQuizIds, setSelectedQuizIds] = useState(new Set());
    const [isBulkDeleting, setIsBulkDeleting] = useState(false);

    // Pagination & Page Jumper
    const [currentPage, setCurrentPage] = useState(1);
    const [pageSize, setPageSize] = useState(9);
    const [pageJumperInput, setPageJumperInput] = useState('');

    // Edit Quiz Modal State
    const [editingQuiz, setEditingQuiz] = useState(null);
    const [editFormData, setEditFormData] = useState({
        title: '',
        description: '',
        keywords: '',
        difficulty: 'medium',
        timeLimitMinutes: 10,
        maxAttempts: 1,
        status: 'published',
        questions: []
    });
    const [expandedQuestionIndices, setExpandedQuestionIndices] = useState(new Set([0]));
    const [isSavingEdit, setIsSavingEdit] = useState(false);

    // Add More Questions with AI Panel State
    const [showAiAddPanel, setShowAiAddPanel] = useState(false);
    const [aiMoreKeywords, setAiMoreKeywords] = useState('');
    const [aiMoreCount, setAiMoreCount] = useState(3);
    const [aiMoreDifficulty, setAiMoreDifficulty] = useState('medium');
    const [isGeneratingMoreAI, setIsGeneratingMoreAI] = useState(false);
    const [aiImprovingQuestionIdx, setAiImprovingQuestionIdx] = useState(null);

    // List of completed submissions for student
    const [myResults, setMyResults] = useState([]);
    const [isLoadingResults, setIsLoadingResults] = useState(false);
    const [expandedResultIds, setExpandedResultIds] = useState(new Set());

    // Share / QR Code Modal
    const [shareQuiz, setShareQuiz] = useState(null);
    const [qrCodeDataUrl, setQrCodeDataUrl] = useState('');
    const [copied, setCopied] = useState(false);

    // AI Generator Modal in Dashboard
    const [showCreateModal, setShowCreateModal] = useState(false);
    const [keywords, setKeywords] = useState('');
    const [examType, setExamType] = useState('GATE');
    const [examYear, setExamYear] = useState('2024');
    const [selectedExams, setSelectedExams] = useState(['GATE']);
    const [selectedYears, setSelectedYears] = useState(['2024']);
    const [questionFormat, setQuestionFormat] = useState('all');
    const [selectedQuestionTypes, setSelectedQuestionTypes] = useState(['mcq', 'fill_in_the_blank']);
    const [customSource, setCustomSource] = useState('');
    const [noQuestionsNotice, setNoQuestionsNotice] = useState(null);
    const [difficulty, setDifficulty] = useState('medium');
    const [questionCount, setQuestionCount] = useState(5);
    const [timeLimitMinutes, setTimeLimitMinutes] = useState(10);
    const [maxAttemptsInput, setMaxAttemptsInput] = useState(1);
    const [isGenerating, setIsGenerating] = useState(false);
    const [generationSource, setGenerationSource] = useState(null);
    const [generatedQuestions, setGeneratedQuestions] = useState([]);
    const [quizTitle, setQuizTitle] = useState('');
    const [quizStatus, setQuizStatus] = useState('draft');
    const [isSaving, setIsSaving] = useState(false);
    const [createLinkedFiles, setCreateLinkedFiles] = useState([]);
    const [editLinkedFiles, setEditLinkedFiles] = useState([]);
    const [linkPickerTarget, setLinkPickerTarget] = useState(null); // null | 'create' | 'edit'

    // Question Bank State
    const [bankQuestions, setBankQuestions] = useState([]);
    const [bankLoading, setBankLoading] = useState(false);
    const [bankSearch, setBankSearch] = useState('');
    const [bankExamType, setBankExamType] = useState('');
    const [bankExamYear, setBankExamYear] = useState('');
    const [bankDifficulty, setBankDifficulty] = useState('');
    const [bankPage, setBankPage] = useState(1);
    const [bankPageSize, setBankPageSize] = useState(10);
    const [bankTotal, setBankTotal] = useState(0);
    const [bankTotalPages, setBankTotalPages] = useState(1);
    const [bankStats, setBankStats] = useState([]);
    const [selectedBankIds, setSelectedBankIds] = useState(new Set());
    const [expandedBankExplIds, setExpandedBankExplIds] = useState(new Set());

    // Add / Edit Question Bank Modal State
    const [showAddBankModal, setShowAddBankModal] = useState(false);
    const [editingBankQuestion, setEditingBankQuestion] = useState(null);
    const [bankFormData, setBankFormData] = useState({
        topic: '',
        examType: 'GATE',
        examYear: '2026',
        difficulty: 'medium',
        points: 1,
        question: '',
        diagramSvg: '',
        diagramUrl: '',
        options: [
            { key: 'A', text: '' },
            { key: 'B', text: '' },
            { key: 'C', text: '' },
            { key: 'D', text: '' }
        ],
        correctOption: 'A',
        explanation: '',
        isMock: false,
        webSource: 'Official Paper'
    });
    const [isSavingBankQuestion, setIsSavingBankQuestion] = useState(false);
    const [bankDiagramType, setBankDiagramType] = useState('none'); // 'none' | 'svg' | 'url'
    const [previewBankQuestion, setPreviewBankQuestion] = useState(false);

    // Publish Confirmation Modal State
    const [showPublishConfirmModal, setShowPublishConfirmModal] = useState(false);
    const [publishConfirmData, setPublishConfirmData] = useState(null); // { type: 'new' | 'existing', ... }
    const [isConfirmingPublish, setIsConfirmingPublish] = useState(false);

    // Assign Quiz Modal State (Multi-Quiz, Multi-Class, Multi-Group, Filtered/Persisted Students)
    const [assignQuizTargets, setAssignQuizTargets] = useState([]); // Array of quizzes to assign
    const [assignQuizSearch, setAssignQuizSearch] = useState('');
    const [classList, setClassList] = useState([]);
    const [selectedAssignClasses, setSelectedAssignClasses] = useState([]); // array of classIds
    const [assignClassSearch, setAssignClassSearch] = useState('');
    const [assignTargetType, setAssignTargetType] = useState('class'); // 'class' | 'group' | 'student'
    const [allClassGroups, setAllClassGroups] = useState([]); // { id, name, classId, className }
    const [selectedAssignGroups, setSelectedAssignGroups] = useState([]); // array of groupIds
    const [assignGroupSearch, setAssignGroupSearch] = useState('');
    const [allClassStudents, setAllClassStudents] = useState([]); // { id, firstName, lastName, email, studentId, classId, className }
    const [selectedAssignStudents, setSelectedAssignStudents] = useState([]); // array of studentIds (persisted!)
    const [studentClassFilter, setStudentClassFilter] = useState('all'); // 'all' or classId
    const [assignStudentSearch, setAssignStudentSearch] = useState('');
    const [activeAssignments, setActiveAssignments] = useState([]);
    const [isLoadingAssignments, setIsLoadingAssignments] = useState(false);
    const [isAssigning, setIsAssigning] = useState(false);

    // Original index maps to preserve pool order when unchecking
    const classOriginalIndexMap = useMemo(() => new Map(classList.map((c, i) => [c.id, i])), [classList]);
    const groupOriginalIndexMap = useMemo(() => new Map(allClassGroups.map((g, i) => [g.id, i])), [allClassGroups]);
    const studentOriginalIndexMap = useMemo(() => new Map(allClassStudents.map((s, i) => [s.id, i])), [allClassStudents]);

    // Submissions / Results Modal State (Admin/Instructor View)
    const [viewSubmissionsQuiz, setViewSubmissionsQuiz] = useState(null);
    const [submissionsData, setSubmissionsData] = useState(null);
    const [isLoadingSubmissions, setIsLoadingSubmissions] = useState(false);
    const [expandedSubmissionIds, setExpandedSubmissionIds] = useState(new Set());

    const isInstructorOrAdmin = user && ['admin', 'instructor', 'principal', 'lab_assistant'].includes(user.role);

    useEffect(() => {
        if (!_hasHydrated) return;
        if (!isAuthenticated) {
            router.push('/login?redirect=/quiz');
            return;
        }
        fetchQuizzes();
        fetchMyResults();
    }, [_hasHydrated, isAuthenticated]);

    const fetchQuizzes = async () => {
        try {
            setIsLoadingQuizzes(true);
            const res = await quizAPI.getAll();
            if (res.data.success) {
                setQuizzes(res.data.data.quizzes || []);
            }
        } catch (err) {
            console.error('Failed to load quizzes', err);
        } finally {
            setIsLoadingQuizzes(false);
        }
    };

    const fetchMyResults = async () => {
        try {
            setIsLoadingResults(true);
            const res = await quizAPI.getMyResults();
            if (res.data.success) {
                setMyResults(res.data.data || []);
            }
        } catch (err) {
            console.error('Failed to load my results', err);
        } finally {
            setIsLoadingResults(false);
        }
    };

    const handleJoinWithCode = (e) => {
        e.preventDefault();
        const code = joinCodeInput.trim().toUpperCase();
        if (!code) {
            toast.error('Please enter a Quiz ID or Join Code');
            return;
        }
        router.push(`/quiz/join/${code}`);
    };

    const handleOpenShare = async (quiz) => {
        try {
            setShareQuiz(quiz);
            const url = `${window.location.origin}/quiz/join/${quiz.code || quiz.id}`;
            const qr = await QRCode.toDataURL(url, { width: 220, margin: 2 });
            setQrCodeDataUrl(qr);
        } catch (err) {
            console.error('QR code error', err);
        }
    };

    const handleCopyLink = () => {
        if (!shareQuiz) return;
        const url = `${window.location.origin}/quiz/join/${shareQuiz.code || shareQuiz.id}`;
        navigator.clipboard.writeText(url);
        setCopied(true);
        toast.success('Link copied to clipboard!');
        setTimeout(() => setCopied(false), 2000);
    };

    const handleDeleteQuiz = async (quizId) => {
        if (!confirm('Are you sure you want to delete this quiz?')) return;
        try {
            const res = await quizAPI.delete(quizId);
            if (res.data.success) {
                toast.success('Quiz deleted');
                fetchQuizzes();
            }
        } catch (err) {
            console.error('Failed to delete quiz', err);
            toast.error('Failed to delete quiz');
        }
    };

    // Filtered quizzes based on search filter
    const filteredQuizzes = quizzes.filter(q => 
        !searchFilter || 
        q.title.toLowerCase().includes(searchFilter.toLowerCase()) || 
        q.code.includes(searchFilter.toUpperCase()) ||
        (q.keywords && q.keywords.toLowerCase().includes(searchFilter.toLowerCase()))
    );

    const totalQuizzes = filteredQuizzes.length;
    const totalPages = Math.max(1, Math.ceil(totalQuizzes / pageSize));

    // Clamp currentPage when filtered items shrink
    useEffect(() => {
        if (currentPage > totalPages) {
            setCurrentPage(totalPages);
        }
    }, [totalPages, currentPage]);

    // Reset page to 1 when search filter changes
    useEffect(() => {
        setCurrentPage(1);
    }, [searchFilter]);

    // Paginated slice for current page
    const paginatedQuizzes = filteredQuizzes.slice(
        (currentPage - 1) * pageSize,
        currentPage * pageSize
    );

    // Selection helpers for bulk actions
    const isAllSelected = paginatedQuizzes.length > 0 && paginatedQuizzes.every(q => selectedQuizIds.has(q.id));
    const isSomeSelected = paginatedQuizzes.some(q => selectedQuizIds.has(q.id));

    const handleToggleSelectAll = () => {
        if (isAllSelected) {
            setSelectedQuizIds(prev => {
                const next = new Set(prev);
                paginatedQuizzes.forEach(q => next.delete(q.id));
                return next;
            });
        } else {
            setSelectedQuizIds(prev => {
                const next = new Set(prev);
                paginatedQuizzes.forEach(q => next.add(q.id));
                return next;
            });
        }
    };

    const handleToggleSelectOne = (quizId) => {
        setSelectedQuizIds(prev => {
            const next = new Set(prev);
            if (next.has(quizId)) next.delete(quizId);
            else next.add(quizId);
            return next;
        });
    };

    const handleSelectAllFiltered = () => {
        setSelectedQuizIds(new Set(filteredQuizzes.map(q => q.id)));
    };

    const handleClearSelection = () => {
        setSelectedQuizIds(new Set());
    };

    const handleBulkDelete = async () => {
        if (selectedQuizIds.size === 0) return;
        const count = selectedQuizIds.size;
        if (!confirm(`Are you sure you want to delete ${count} selected quiz${count > 1 ? 'zes' : ''}? This action cannot be undone.`)) {
            return;
        }
        try {
            setIsBulkDeleting(true);
            const res = await quizAPI.bulkDelete(Array.from(selectedQuizIds));
            if (res.data.success) {
                toast.success(`Deleted ${res.data.count || count} quizzes successfully`);
                setSelectedQuizIds(new Set());
                fetchQuizzes();
            }
        } catch (err) {
            console.error('Bulk delete failed, attempting fallback', err);
            try {
                let deletedCount = 0;
                for (const id of selectedQuizIds) {
                    await quizAPI.delete(id);
                    deletedCount++;
                }
                toast.success(`Deleted ${deletedCount} quizzes`);
                setSelectedQuizIds(new Set());
                fetchQuizzes();
            } catch (fallbackErr) {
                toast.error('Failed to delete some quizzes');
            }
        } finally {
            setIsBulkDeleting(false);
        }
    };

    const handlePageJump = (e) => {
        if (e) e.preventDefault();
        const pageNum = parseInt(pageJumperInput);
        if (isNaN(pageNum) || pageNum < 1 || pageNum > totalPages) {
            toast.error(`Please enter a page between 1 and ${totalPages}`);
            return;
        }
        setCurrentPage(pageNum);
        setPageJumperInput('');
    };

    // ============================================
    // EDIT QUIZ HANDLERS
    // ============================================
    const handleOpenEditQuiz = (quiz) => {
        setEditingQuiz(quiz);
        const standardKeys = ['A', 'B', 'C', 'D'];
        const safeQuestions = (Array.isArray(quiz.questions) ? quiz.questions : []).map((q, qIdx) => {
            const opts = (Array.isArray(q.options) ? q.options : []).map((opt, oIdx) => ({
                key: standardKeys[oIdx] || 'A',
                text: typeof opt === 'string' ? opt : (opt?.text || '')
            }));
            while (opts.length < 4) {
                opts.push({ key: standardKeys[opts.length], text: '' });
            }
            return {
                id: q.id || qIdx + 1,
                question: q.question || '',
                options: opts.slice(0, 4),
                correctOption: (q.correctOption || 'A').toUpperCase(),
                explanation: q.explanation || '',
                difficulty: q.difficulty || quiz.difficulty || 'medium',
                points: q.points || 1,
                isMock: Boolean(q.isMock),
                webSource: q.webSource || '',
                examOccurrences: q.examOccurrences || [],
                examType: q.examType || '',
                examYear: q.examYear || ''
            };
        });

        setEditFormData({
            title: quiz.title || '',
            description: quiz.description || '',
            keywords: quiz.keywords || '',
            difficulty: quiz.difficulty || 'medium',
            timeLimitMinutes: quiz.timeLimitMinutes || 10,
            maxAttempts: quiz.maxAttempts || 1,
            status: quiz.status || 'published',
            questions: safeQuestions
        });
        setEditLinkedFiles(Array.isArray(quiz.attachments) ? quiz.attachments : []);
        setExpandedQuestionIndices(new Set([0]));
        setShowAiAddPanel(false);
        setAiMoreKeywords(quiz.keywords || quiz.title || '');
        setAiMoreDifficulty(quiz.difficulty || 'medium');
        setAiMoreCount(3);
    };

    const handleUpdateQuestionField = (qIdx, field, value) => {
        setEditFormData(prev => {
            const updated = [...prev.questions];
            updated[qIdx] = { ...updated[qIdx], [field]: value };
            return { ...prev, questions: updated };
        });
    };

    const handleUpdateOptionText = (qIdx, optKey, text) => {
        setEditFormData(prev => {
            const updated = [...prev.questions];
            const q = { ...updated[qIdx] };
            q.options = q.options.map(opt => opt.key === optKey ? { ...opt, text } : opt);
            updated[qIdx] = q;
            return { ...prev, questions: updated };
        });
    };

    const handleSetCorrectOption = (qIdx, optKey) => {
        setEditFormData(prev => {
            const updated = [...prev.questions];
            updated[qIdx] = { ...updated[qIdx], correctOption: optKey };
            return { ...prev, questions: updated };
        });
    };

    const toggleQuestionExpanded = (qIdx) => {
        setExpandedQuestionIndices(prev => {
            const next = new Set(prev);
            if (next.has(qIdx)) next.delete(qIdx);
            else next.add(qIdx);
            return next;
        });
    };

    const handleExpandAllQuestions = () => {
        setExpandedQuestionIndices(new Set(editFormData.questions.map((_, idx) => idx)));
    };

    const handleCollapseAllQuestions = () => {
        setExpandedQuestionIndices(new Set());
    };

    const handleAddQuestionManual = () => {
        const newQ = {
            id: editFormData.questions.length + 1,
            question: '',
            options: [
                { key: 'A', text: '' },
                { key: 'B', text: '' },
                { key: 'C', text: '' },
                { key: 'D', text: '' },
            ],
            correctOption: 'A',
            explanation: '',
            difficulty: editFormData.difficulty || 'medium',
            points: 1,
            isMock: false,
            webSource: 'Manual Instructor'
        };
        const updated = [...editFormData.questions, newQ];
        setEditFormData(prev => ({ ...prev, questions: updated }));
        setExpandedQuestionIndices(prev => new Set(prev).add(updated.length - 1));
        toast.success(`Question ${updated.length} added!`);
    };

    const handleAddMoreWithAI = async () => {
        const kw = (aiMoreKeywords || editFormData.keywords || editFormData.title || '').trim();
        if (!kw) {
            toast.error('Please enter keywords or topics for the new questions');
            return;
        }
        try {
            setIsGeneratingMoreAI(true);
            const res = await quizAPI.generate({
                keywords: kw,
                difficulty: aiMoreDifficulty,
                numberOfQuestions: Math.max(1, parseInt(aiMoreCount) || 3),
                timeLimitMinutes: editFormData.timeLimitMinutes || 10
            });
            if (res.data.success && Array.isArray(res.data.data.questions)) {
                const newQs = res.data.data.questions.map((q, idx) => ({
                    ...q,
                    id: editFormData.questions.length + idx + 1
                }));
                setEditFormData(prev => ({
                    ...prev,
                    questions: [...prev.questions, ...newQs]
                }));
                toast.success(`Added ${newQs.length} new AI-generated questions!`);
                setShowAiAddPanel(false);
            }
        } catch (err) {
            console.error('Failed to generate more questions with AI', err);
            toast.error(err.response?.data?.message || 'Failed to generate questions');
        } finally {
            setIsGeneratingMoreAI(false);
        }
    };

    const handleImproveQuestionWithAI = async (qIdx) => {
        const currentQ = editFormData.questions[qIdx];
        if (!currentQ || (!currentQ.question.trim() && !editFormData.keywords.trim())) {
            toast.error('Question must have some text or topic to improve');
            return;
        }
        try {
            setAiImprovingQuestionIdx(qIdx);
            const promptKeywords = currentQ.question.trim() || editFormData.keywords || editFormData.title;
            const res = await quizAPI.generate({
                keywords: promptKeywords,
                difficulty: currentQ.difficulty || editFormData.difficulty || 'medium',
                numberOfQuestions: 1,
                customInstructions: `Improve and rephrase this multiple-choice question: "${currentQ.question}". Ensure exactly 4 high quality options and a clear educational explanation.`
            });
            if (res.data.success && res.data.data.questions?.[0]) {
                const improved = res.data.data.questions[0];
                const updatedQuestions = [...editFormData.questions];
                updatedQuestions[qIdx] = {
                    ...updatedQuestions[qIdx],
                    question: improved.question,
                    options: improved.options,
                    correctOption: improved.correctOption,
                    explanation: improved.explanation || updatedQuestions[qIdx].explanation
                };
                setEditFormData(prev => ({ ...prev, questions: updatedQuestions }));
                toast.success(`Question #${qIdx + 1} refined with AI!`);
            }
        } catch (err) {
            console.error('Failed to improve question with AI', err);
            toast.error(err.response?.data?.message || 'Failed to refine question');
        } finally {
            setAiImprovingQuestionIdx(null);
        }
    };

    const handleDeleteQuestion = (qIdx) => {
        if (editFormData.questions.length <= 1) {
            toast.error('A quiz must have at least 1 question');
            return;
        }
        const filtered = editFormData.questions.filter((_, idx) => idx !== qIdx).map((q, idx) => ({
            ...q,
            id: idx + 1
        }));
        setEditFormData(prev => ({ ...prev, questions: filtered }));
        toast.success(`Removed question #${qIdx + 1}`);
    };

    const handleMoveQuestion = (fromIdx, toIdx) => {
        if (toIdx < 0 || toIdx >= editFormData.questions.length) return;
        const updated = [...editFormData.questions];
        const [moved] = updated.splice(fromIdx, 1);
        updated.splice(toIdx, 0, moved);
        const reindexed = updated.map((q, idx) => ({ ...q, id: idx + 1 }));
        setEditFormData(prev => ({ ...prev, questions: reindexed }));
        setExpandedQuestionIndices(new Set([toIdx]));
    };

    const handleSaveEditedQuiz = async () => {
        if (!editFormData.title.trim()) {
            toast.error('Please enter a quiz title');
            return;
        }
        if (editFormData.questions.length === 0) {
            toast.error('A quiz must have at least 1 question');
            return;
        }

        // Validate that questions are not completely empty
        for (let i = 0; i < editFormData.questions.length; i++) {
            const q = editFormData.questions[i];
            if (!q.question.trim()) {
                toast.error(`Question #${i + 1} prompt cannot be empty`);
                setExpandedQuestionIndices(prev => new Set(prev).add(i));
                return;
            }
            for (let j = 0; j < q.options.length; j++) {
                if (!q.options[j].text.trim()) {
                    toast.error(`Option ${q.options[j].key} in Question #${i + 1} cannot be empty`);
                    setExpandedQuestionIndices(prev => new Set(prev).add(i));
                    return;
                }
            }
        }

        try {
            setIsSavingEdit(true);
            const res = await quizAPI.update(editingQuiz.id, {
                title: editFormData.title.trim(),
                description: editFormData.description,
                keywords: editFormData.keywords.trim(),
                difficulty: editFormData.difficulty,
                timeLimitMinutes: Math.max(parseInt(editFormData.timeLimitMinutes) || 10, 1),
                maxAttempts: Math.max(parseInt(editFormData.maxAttempts) || 1, 1),
                questions: editFormData.questions,
                status: editFormData.status,
                attachments: editLinkedFiles
            });
            if (res.data.success) {
                toast.success(`Quiz "${res.data.data.title}" updated successfully!`);
                setEditingQuiz(null);
                fetchQuizzes();
            }
        } catch (err) {
            console.error('Failed to update quiz', err);
            toast.error(err.response?.data?.message || 'Failed to update quiz');
        } finally {
            setIsSavingEdit(false);
        }
    };

    // Toggle Accordion in Student My Scores View
    const toggleResultAccordion = (resId) => {
        setExpandedResultIds(prev => {
            const next = new Set(prev);
            if (next.has(resId)) next.delete(resId);
            else next.add(resId);
            return next;
        });
    };

    // Toggle Accordion in Admin Submissions View
    const toggleSubmissionAccordion = (subId) => {
        setExpandedSubmissionIds(prev => {
            const next = new Set(prev);
            if (next.has(subId)) next.delete(subId);
            else next.add(subId);
            return next;
        });
    };

    // Toggle Question Type Checkbox
    const toggleQuestionType = (typeKey) => {
        setSelectedQuestionTypes(prev => {
            if (prev.includes(typeKey)) {
                if (prev.length === 1) {
                    toast.error('Select at least one question type');
                    return prev;
                }
                return prev.filter(t => t !== typeKey);
            }
            return [...prev, typeKey];
        });
    };

    // AI Generation inside Modal
    const handleGenerateAI = async () => {
        if (!keywords.trim()) {
            toast.error('Please enter a topic or keywords');
            return;
        }
        try {
            setIsGenerating(true);
            setGenerationSource(null);
            setNoQuestionsNotice(null);
            const res = await quizAPI.generate({
                keywords: keywords.trim(),
                topic: keywords.trim(),
                examTypes: selectedExams.length > 0 ? selectedExams : (examType ? [examType] : []),
                examYears: selectedYears.length > 0 ? selectedYears : (examYear ? [examYear] : []),
                examType: selectedExams[0] || examType || '',
                examYear: selectedYears[0] || examYear || '',
                customSource: customSource.trim(),
                questionFormat: selectedQuestionTypes.length === 1 ? selectedQuestionTypes[0] : selectedQuestionTypes.join(','),
                questionTypes: selectedQuestionTypes,
                difficulty,
                numberOfQuestions: questionCount,
                timeLimitMinutes
            });

            if (res.data?.noQuestionsFound) {
                setNoQuestionsNotice({
                    message: res.data.message,
                    reason: res.data.reason,
                    availableYears: res.data.availableYearsInBank?.[selectedExams[0]] || res.data.availableYears || [],
                    relatedExams: res.data.relatedExams || [],
                    requestedExams: res.data.requestedExams || selectedExams,
                    requestedYears: res.data.requestedYears || selectedYears
                });
                setGeneratedQuestions([]);
                toast.error(res.data.message || 'No authentic questions found for selected criteria.');
                return;
            }

            if (res.data?.success && res.data.data) {
                setNoQuestionsNotice(null);
                setGeneratedQuestions(res.data.data.questions || []);
                const src = res.data.data.source || 'ai';
                setGenerationSource(src);

                const primaryExam = selectedExams[0] || res.data.data.examType || 'Exam';
                const primaryYears = selectedYears.join(', ') || res.data.data.examYear || '';
                const examHeader = `${primaryExam} ${primaryYears}`.trim();
                setQuizTitle(examHeader ? `${examHeader}: ${res.data.data.topic || keywords.trim()}` : `Quiz: ${res.data.data.topic || keywords.trim()}`);
                
                const sourceLabel = src === 'question_bank'
                    ? 'Retrieved from Question Bank!'
                    : src === 'hybrid_bank_web'
                    ? 'Combined Question Bank & Web Grounded!'
                    : 'Grounded via Web Sources & Saved to Question Bank!';
                toast.success(`Generated ${res.data.data.questions?.length || 0} questions! (${sourceLabel})`);
            } else {
                toast.error(res.data?.message || 'Failed to generate quiz');
            }
        } catch (err) {
            console.error('Generation failed', err);
            toast.error(err.response?.data?.message || 'Failed to generate quiz');
        } finally {
            setIsGenerating(false);
        }
    };

    const handleSaveGeneratedQuiz = async (forcedStatus = null) => {
        const statusToSave = forcedStatus || quizStatus || 'draft';
        if (!quizTitle.trim()) {
            toast.error('Please enter a quiz title');
            return;
        }
        if (generatedQuestions.length === 0) {
            toast.error('Please generate questions first');
            return;
        }

        try {
            setIsSaving(true);
            const res = await quizAPI.create({
                title: quizTitle.trim(),
                keywords: keywords.trim(),
                difficulty,
                totalQuestions: generatedQuestions.length,
                timeLimitMinutes,
                maxAttempts: Math.max(parseInt(maxAttemptsInput) || 1, 1),
                questions: generatedQuestions,
                status: statusToSave,
                attachments: createLinkedFiles
            });
            if (res.data.success) {
                setShowCreateModal(false);
                setShowPublishConfirmModal(false);
                setPublishConfirmData(null);
                setGeneratedQuestions([]);
                setCreateLinkedFiles([]);
                setKeywords('');
                setMaxAttemptsInput(1);
                fetchQuizzes();

                if (statusToSave === 'published') {
                    toast.success(`Quiz "${res.data.data.title}" published! Join Code: ${res.data.data.code}`);
                    handleOpenShare(res.data.data);
                } else {
                    toast.success(`Quiz "${res.data.data.title}" saved as Draft. You can publish it whenever you are ready.`);
                }
            }
        } catch (err) {
            console.error('Failed to save quiz', err);
            toast.error(err.response?.data?.message || 'Failed to save quiz');
        } finally {
            setIsSaving(false);
        }
    };

    // Confirm Publishing Handler
    const handleConfirmPublish = async () => {
        if (!publishConfirmData) return;
        try {
            setIsConfirmingPublish(true);
            if (publishConfirmData.type === 'new') {
                await handleSaveGeneratedQuiz('published');
            } else if (publishConfirmData.type === 'existing' && publishConfirmData.quiz) {
                const res = await quizAPI.update(publishConfirmData.quiz.id, {
                    status: 'published'
                });
                if (res.data.success) {
                    toast.success(`Quiz "${publishConfirmData.quiz.title}" published! Join Code: ${res.data.data.code}`);
                    setShowPublishConfirmModal(false);
                    setPublishConfirmData(null);
                    fetchQuizzes();
                    handleOpenShare(res.data.data);
                }
            }
        } catch (err) {
            console.error('Failed to publish quiz', err);
            toast.error(err.response?.data?.message || 'Failed to publish quiz');
        } finally {
            setIsConfirmingPublish(false);
        }
    };

    // Toggle publish status for existing quiz
    const handleTogglePublishStatus = async (quiz, targetStatus) => {
        if (targetStatus === 'published') {
            setPublishConfirmData({ type: 'existing', quiz });
            setShowPublishConfirmModal(true);
            return;
        }

        if (!confirm(`Are you sure you want to unpublish "${quiz.title}" back to draft? Students will no longer be able to take it.`)) {
            return;
        }

        try {
            const res = await quizAPI.update(quiz.id, { status: 'draft' });
            if (res.data.success) {
                toast.success(`Quiz "${quiz.title}" set to Draft.`);
                fetchQuizzes();
            }
        } catch (err) {
            console.error('Failed to unpublish quiz', err);
            toast.error(err.response?.data?.message || 'Failed to update quiz status');
        }
    };

    // Question Bank: Fetch data with pagination & filters
    const fetchQuestionBank = async (page = bankPage) => {
        try {
            setBankLoading(true);
            const res = await quizAPI.getQuestionBank({
                search: bankSearch.trim(),
                examType: bankExamType.trim(),
                examYear: bankExamYear.trim(),
                difficulty: bankDifficulty.trim(),
                page: page,
                pageSize: bankPageSize
            });
            if (res.data?.success) {
                const d = res.data.data;
                setBankQuestions(d.questions || []);
                setBankTotal(d.total || 0);
                setBankPage(d.page || 1);
                setBankTotalPages(d.totalPages || 1);
                if (d.stats) setBankStats(d.stats);
            }
        } catch (err) {
            console.error('Failed to load question bank', err);
            toast.error('Failed to load Question Bank');
        } finally {
            setBankLoading(false);
        }
    };

    // Load Question Bank when bank tab is selected or filters change
    useEffect(() => {
        if (activeTab === 'bank' && isInstructorOrAdmin) {
            fetchQuestionBank(1);
        }
    }, [activeTab, bankExamType, bankExamYear, bankDifficulty, bankPageSize]);

    // Debounced search for Question Bank
    useEffect(() => {
        if (activeTab === 'bank' && isInstructorOrAdmin) {
            const timer = setTimeout(() => {
                fetchQuestionBank(1);
            }, 350);
            return () => clearTimeout(timer);
        }
    }, [bankSearch]);

    // Question Bank: Open Add Modal
    const handleOpenAddBankModal = () => {
        setEditingBankQuestion(null);
        setBankFormData({
            topic: '',
            examType: 'GATE',
            examYear: '2026',
            difficulty: 'medium',
            points: 1,
            question: '',
            diagramSvg: '',
            diagramUrl: '',
            options: [
                { key: 'A', text: '' },
                { key: 'B', text: '' },
                { key: 'C', text: '' },
                { key: 'D', text: '' }
            ],
            correctOption: 'A',
            explanation: '',
            isMock: false,
            webSource: 'Official Paper'
        });
        setBankDiagramType('none');
        setPreviewBankQuestion(false);
        setShowAddBankModal(true);
    };

    // Question Bank: Open Edit Modal
    const handleOpenEditBankModal = (q) => {
        setEditingBankQuestion(q);
        const opts = Array.isArray(q.options) ? q.options : [];
        const stdKeys = ['A', 'B', 'C', 'D'];
        const normalizedOpts = stdKeys.map((key, idx) => {
            const existing = opts.find(o => (o.key || '').toUpperCase() === key) || opts[idx];
            return {
                key,
                text: existing ? (typeof existing === 'string' ? existing : existing.text || '') : ''
            };
        });

        const hasSvg = Boolean(q.diagramSvg && q.diagramSvg.trim().startsWith('<svg'));
        const hasUrl = Boolean(q.diagramUrl && q.diagramUrl.trim().length > 0);

        setBankFormData({
            topic: q.topic || '',
            examType: q.examType || 'General',
            examYear: q.examYear || '',
            difficulty: q.difficulty || 'medium',
            points: q.points || 1,
            question: q.question || '',
            diagramSvg: q.diagramSvg || '',
            diagramUrl: q.diagramUrl || '',
            options: normalizedOpts,
            correctOption: q.correctOption || 'A',
            explanation: q.explanation || '',
            isMock: Boolean(q.isMock),
            webSource: q.webSource || ''
        });
        setBankDiagramType(hasSvg ? 'svg' : (hasUrl ? 'url' : 'none'));
        setPreviewBankQuestion(false);
        setShowAddBankModal(true);
    };

    // Question Bank: Save or Update
    const handleSaveBankQuestion = async () => {
        if (!bankFormData.topic.trim()) {
            toast.error('Topic / Subject is required');
            return;
        }
        if (!bankFormData.question.trim()) {
            toast.error('Question prompt statement is required');
            return;
        }
        for (const opt of bankFormData.options) {
            if (!opt.text.trim()) {
                toast.error(`Option ${opt.key} text cannot be empty`);
                return;
            }
        }

        try {
            setIsSavingBankQuestion(true);
            const payload = {
                topic: bankFormData.topic.trim(),
                examType: bankFormData.examType.trim(),
                examYear: bankFormData.examYear.trim(),
                difficulty: bankFormData.difficulty,
                points: Math.max(parseInt(bankFormData.points) || 1, 1),
                question: bankFormData.question.trim(),
                options: bankFormData.options,
                correctOption: bankFormData.correctOption,
                explanation: bankFormData.explanation.trim(),
                isMock: Boolean(bankFormData.isMock),
                webSource: bankFormData.webSource ? bankFormData.webSource.trim() : 'Official Paper',
                diagramSvg: bankDiagramType === 'svg' ? bankFormData.diagramSvg.trim() : null,
                diagramUrl: bankDiagramType === 'url' ? bankFormData.diagramUrl.trim() : null
            };

            if (editingBankQuestion) {
                const res = await quizAPI.updateQuestionBank(editingBankQuestion.id, payload);
                if (res.data?.success) {
                    toast.success('Question updated in Question Bank!');
                    setShowAddBankModal(false);
                    fetchQuestionBank(bankPage);
                }
            } else {
                const res = await quizAPI.addQuestionBank(payload);
                if (res.data?.success) {
                    toast.success('New question added to Question Bank!');
                    setShowAddBankModal(false);
                    fetchQuestionBank(1);
                }
            }
        } catch (err) {
            console.error('Failed to save bank question', err);
            toast.error(err.response?.data?.message || 'Failed to save question');
        } finally {
            setIsSavingBankQuestion(false);
        }
    };

    // Question Bank: Delete question
    const handleDeleteBankQuestion = async (qId) => {
        if (!confirm('Are you sure you want to delete this question from the Question Bank?')) return;
        try {
            const res = await quizAPI.deleteQuestionBank(qId);
            if (res.data?.success) {
                toast.success('Question deleted from Question Bank');
                fetchQuestionBank(bankPage);
            }
        } catch (err) {
            console.error('Failed to delete bank question', err);
            toast.error('Failed to delete question');
        }
    };

    // Question Bank: Create Quiz directly from bank questions
    const handleCreateQuizFromBank = (questionsToUse) => {
        if (!questionsToUse || questionsToUse.length === 0) return;
        const normalized = questionsToUse.map((q, idx) => ({
            id: idx + 1,
            question: q.question,
            options: q.options,
            correctOption: q.correctOption,
            explanation: q.explanation,
            difficulty: q.difficulty || 'medium',
            points: q.points || 1,
            diagramSvg: q.diagramSvg || null,
            diagramUrl: q.diagramUrl || null,
            source: 'question_bank',
            examType: q.examType,
            examYear: q.examYear
        }));

        setGeneratedQuestions(normalized);
        const firstQ = questionsToUse[0];
        const examPrefix = firstQ.examType ? `${firstQ.examType} ${firstQ.examYear || ''}`.trim() : '';
        setQuizTitle(examPrefix ? `${examPrefix}: ${firstQ.topic || 'Practice Quiz'}` : `Quiz: ${firstQ.topic || 'Practice Quiz'}`);
        setKeywords(firstQ.topic || '');
        setQuizStatus('draft'); // Default to draft for safety!
        setShowCreateModal(true);
        toast.success(`Loaded ${normalized.length} question(s) from Question Bank into Quiz Creator!`);
    };

    // Question Bank: Selection helpers
    const handleToggleBankSelect = (id) => {
        setSelectedBankIds(prev => {
            const next = new Set(prev);
            if (next.has(id)) next.delete(id);
            else next.add(id);
            return next;
        });
    };

    const handleToggleSelectAllBank = () => {
        if (selectedBankIds.size === bankQuestions.length && bankQuestions.length > 0) {
            setSelectedBankIds(new Set());
        } else {
            setSelectedBankIds(new Set(bankQuestions.map(q => q.id)));
        }
    };

    // Open Assign Modal for a single quiz
    const handleOpenAssignModal = async (quiz) => {
        setAssignQuizTargets([quiz]);
        await initializeAssignModalData([quiz]);
    };

    // Open Assign Modal for multiple selected quizzes (bulk)
    const handleOpenBulkAssignModal = async () => {
        const selectedList = quizzes.filter(q => selectedQuizIds.has(q.id));
        if (selectedList.length === 0) {
            toast.error('Please select at least one quiz to assign');
            return;
        }
        setAssignQuizTargets(selectedList);
        await initializeAssignModalData(selectedList);
    };

    // Add or remove a quiz from the targets in the modal
    const handleAddQuizToAssignTargets = (quiz) => {
        if (!assignQuizTargets.some(q => q.id === quiz.id)) {
            setAssignQuizTargets(prev => [...prev, quiz]);
        }
        setAssignQuizSearch('');
    };

    const handleRemoveQuizFromAssignTargets = (quizId) => {
        if (assignQuizTargets.length <= 1) {
            toast.error('At least one quiz must be selected for assignment');
            return;
        }
        setAssignQuizTargets(prev => prev.filter(q => q.id !== quizId));
    };

    // Initialize assign modal data
    const initializeAssignModalData = async (targetQuizzes) => {
        setSelectedAssignClasses([]);
        setSelectedAssignGroups([]);
        setSelectedAssignStudents([]);
        setAssignClassSearch('');
        setAssignGroupSearch('');
        setAssignStudentSearch('');
        setStudentClassFilter('all');
        setAssignTargetType('class');
        setActiveAssignments([]);
        setIsLoadingAssignments(true);

        try {
            const [classesRes, assignRes] = await Promise.all([
                classesAPI.getAll(),
                targetQuizzes.length === 1 ? quizAPI.getAssignments(targetQuizzes[0].id) : Promise.resolve({ data: { data: [] } })
            ]);

            const loadedClasses = classesRes.data?.data?.classes || classesRes.data?.data || classesRes.data?.classes || [];
            setClassList(loadedClasses);

            if (assignRes.data?.success) {
                const existing = assignRes.data.data || [];
                setActiveAssignments(existing);
                const existingClassIds = existing.filter(a => a.targetType === 'class' && a.targetClassId).map(a => a.targetClassId);
                const existingGroupIds = existing.filter(a => a.targetType === 'group' && a.targetGroupId).map(a => a.targetGroupId);
                const existingStudentIds = existing.filter(a => a.targetType === 'student' && a.targetStudentId).map(a => a.targetStudentId);

                setSelectedAssignClasses(existingClassIds);
                setSelectedAssignGroups(existingGroupIds);
                setSelectedAssignStudents(existingStudentIds);
            }

            if (loadedClasses.length > 0) {
                await loadAllClassesData(loadedClasses);
            }
        } catch (err) {
            console.error('Failed to load assignment data', err);
            toast.error('Failed to load classes or assignments');
        } finally {
            setIsLoadingAssignments(false);
        }
    };

    // Load groups and students across all classes
    const loadAllClassesData = async (classes) => {
        try {
            const groupFetches = classes.map(c =>
                classesAPI.getGroups(c.id)
                    .then(res => {
                        const grps = res.data?.data?.groups || res.data?.data || [];
                        return grps.map(g => ({
                            ...g,
                            classId: c.id,
                            className: `${c.name} ${c.section ? `(${c.section})` : ''}`
                        }));
                    })
                    .catch(() => [])
            );

            const studentFetches = classes.map(c =>
                classesAPI.getStudents(c.id)
                    .then(res => {
                        const stds = res.data?.data?.students || res.data?.data || [];
                        return stds.map(s => ({
                            ...s,
                            classId: c.id,
                            className: `${c.name} ${c.section ? `(${c.section})` : ''}`
                        }));
                    })
                    .catch(() => [])
            );

            const [groupsArrays, studentsArrays] = await Promise.all([
                Promise.all(groupFetches),
                Promise.all(studentFetches)
            ]);

            setAllClassGroups(groupsArrays.flat());

            const studentMap = new Map();
            studentsArrays.flat().forEach(s => {
                if (!studentMap.has(s.id)) {
                    studentMap.set(s.id, s);
                }
            });
            setAllClassStudents(Array.from(studentMap.values()));
        } catch (err) {
            console.error('Failed to load class groups or students', err);
        }
    };

    // Class selection handlers
    const handleToggleClassSelection = (classId) => {
        setSelectedAssignClasses(prev =>
            prev.includes(classId) ? prev.filter(id => id !== classId) : [...prev, classId]
        );
    };

    const handleSelectAllFilteredClasses = (filteredClasses) => {
        const ids = filteredClasses.map(c => c.id);
        setSelectedAssignClasses(prev => Array.from(new Set([...prev, ...ids])));
    };

    const handleDeselectFilteredClasses = (filteredClasses) => {
        const idSet = new Set(filteredClasses.map(c => c.id));
        setSelectedAssignClasses(prev => prev.filter(id => !idSet.has(id)));
    };

    // Group selection handlers
    const handleToggleGroupSelection = (groupId) => {
        setSelectedAssignGroups(prev =>
            prev.includes(groupId) ? prev.filter(id => id !== groupId) : [...prev, groupId]
        );
    };

    const handleSelectAllFilteredGroups = (filteredGroups) => {
        const ids = filteredGroups.map(g => g.id);
        setSelectedAssignGroups(prev => Array.from(new Set([...prev, ...ids])));
    };

    const handleDeselectFilteredGroups = (filteredGroups) => {
        const idSet = new Set(filteredGroups.map(g => g.id));
        setSelectedAssignGroups(prev => prev.filter(id => !idSet.has(id)));
    };

    // Student selection handlers (PERSISTENT across class filter and search!)
    const handleToggleStudentSelection = (studentId) => {
        setSelectedAssignStudents(prev =>
            prev.includes(studentId) ? prev.filter(id => id !== studentId) : [...prev, studentId]
        );
    };

    const handleSelectAllFilteredStudents = (filteredStudents) => {
        const ids = filteredStudents.map(s => s.id);
        setSelectedAssignStudents(prev => Array.from(new Set([...prev, ...ids])));
    };

    const handleDeselectFilteredStudents = (filteredStudents) => {
        const idSet = new Set(filteredStudents.map(s => s.id));
        setSelectedAssignStudents(prev => prev.filter(id => !idSet.has(id)));
    };

    const handleClearAllSelectedStudents = () => {
        setSelectedAssignStudents([]);
    };

    // Save Assignment (to Classes, Groups, and/or Students)
    const handleSaveAssignment = async () => {
        if (assignQuizTargets.length === 0) {
            toast.error('No quiz selected');
            return;
        }

        const hasClass = selectedAssignClasses.length > 0;
        const hasGroup = selectedAssignGroups.length > 0;
        const hasStudent = selectedAssignStudents.length > 0;

        if (!hasClass && !hasGroup && !hasStudent) {
            toast.error('Please select at least one class, group, or student to assign');
            return;
        }

        try {
            setIsAssigning(true);
            const payload = {
                targetType: 'multi',
                targetClassIds: selectedAssignClasses,
                targetGroupIds: selectedAssignGroups,
                targetStudentIds: selectedAssignStudents
            };

            if (assignQuizTargets.length === 1) {
                await quizAPI.assign(assignQuizTargets[0].id, payload);
            } else {
                await quizAPI.bulkAssign({
                    quizIds: assignQuizTargets.map(q => q.id),
                    ...payload
                });
            }

            const targetSummary = [
                hasClass ? `${selectedAssignClasses.length} class(es)` : null,
                hasGroup ? `${selectedAssignGroups.length} group(s)` : null,
                hasStudent ? `${selectedAssignStudents.length} student(s)` : null
            ].filter(Boolean).join(', ');

            toast.success(`Successfully assigned to ${targetSummary}!`);

            // Refresh active assignments if single quiz
            if (assignQuizTargets.length === 1) {
                const updated = await quizAPI.getAssignments(assignQuizTargets[0].id);
                if (updated.data?.success) {
                    setActiveAssignments(updated.data.data || []);
                }
            }

            fetchQuizzes();
        } catch (err) {
            console.error('Failed to assign quiz', err);
            toast.error(err.response?.data?.message || 'Failed to assign quiz');
        } finally {
            setIsAssigning(false);
        }
    };

    const handleRemoveAssignment = async (assignmentId) => {
        const targetQuizId = assignQuizTargets[0]?.id;
        if (!targetQuizId) return;
        try {
            const res = await quizAPI.deleteAssignment(targetQuizId, assignmentId);
            if (res.data.success) {
                toast.success('Assignment removed');
                setActiveAssignments(prev => prev.filter(a => a.id !== assignmentId));
                fetchQuizzes();
            }
        } catch (err) {
            console.error('Failed to remove assignment', err);
            toast.error('Failed to remove assignment');
        }
    };

    // Open Submissions / Leaderboard Modal for Admin/Instructor
    const handleOpenSubmissionsModal = async (quiz) => {
        setViewSubmissionsQuiz(quiz);
        setSubmissionsData(null);
        setExpandedSubmissionIds(new Set());
        try {
            setIsLoadingSubmissions(true);
            const res = await quizAPI.getResults(quiz.id);
            if (res.data.success) {
                setSubmissionsData(res.data.data);
            }
        } catch (err) {
            console.error('Failed to load submissions', err);
            toast.error('Failed to load quiz submissions');
        } finally {
            setIsLoadingSubmissions(false);
        }
    };

    if (!_hasHydrated) return null;

    const pageTitle = isInstructorOrAdmin ? 'AI Quiz Maker' : 'Quizzes & Tests';
    const pageSubtitle = isInstructorOrAdmin
        ? 'Create, assign, and track multiple-choice assessments'
        : 'Take assigned quizzes and review your performance';

    return (
        <div className="min-h-[100dvh] bg-[#F3F2EF] dark:bg-slate-950 pb-[calc(3rem+env(safe-area-inset-bottom))]">
            {/* Standard Page Header */}
            <PageHeader title={pageTitle} titleHindi={isInstructorOrAdmin ? 'एआई क्विज़ मेकर' : 'क्विज़ और परीक्षाएं'}>
                {isInstructorOrAdmin && (
                    <button
                        onClick={() => setShowCreateModal(true)}
                        className="py-2 px-3.5 min-h-[40px] bg-primary-600 hover:bg-primary-700 text-white rounded-xl font-bold text-xs shadow-sm transition flex items-center justify-center gap-1.5"
                    >
                        <Sparkles className="w-4 h-4" />
                        Create AI Quiz
                    </button>
                )}
            </PageHeader>

            <main className="max-w-7xl mx-auto px-4 lg:px-6 py-6 space-y-6">

                {/* Quick Join Card */}
                <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 sm:p-5 flex flex-col sm:flex-row items-center justify-between gap-4 shadow-sm">
                    <div className="flex items-center gap-3">
                        <div className="w-10 h-10 rounded-xl bg-primary-50 dark:bg-primary-950/40 text-primary-600 flex items-center justify-center">
                            <Play className="w-5 h-5 fill-current" />
                        </div>
                        <div>
                            <h3 className="font-bold text-sm text-slate-900 dark:text-white">Join with Code</h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400">Have a 6-character Quiz Code? Enter it below to begin.</p>
                        </div>
                    </div>
                    <form onSubmit={handleJoinWithCode} className="flex items-center gap-2 w-full sm:w-auto">
                        <input
                            type="text"
                            value={joinCodeInput}
                            onChange={(e) => setJoinCodeInput(e.target.value)}
                            placeholder="Enter Code (e.g. 8K2P9X)"
                            className="bg-slate-50 dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-4 py-2 text-xs text-slate-900 dark:text-white uppercase font-mono tracking-wider placeholder-slate-400 focus:outline-none focus:border-primary-500 w-full sm:w-56"
                        />
                        <button
                            type="submit"
                            className="py-2 px-4 bg-primary-600 hover:bg-primary-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1 shadow-sm flex-shrink-0"
                        >
                            Join <ArrowRight className="w-3.5 h-3.5" />
                        </button>
                    </form>
                </div>

                {/* Navigation Tabs */}
                <div className="flex items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-2">
                    <button
                        onClick={() => setActiveTab('created')}
                        className={`py-2 px-4 rounded-xl text-xs font-bold transition ${
                            activeTab === 'created'
                                ? 'bg-primary-600 text-white shadow-sm'
                                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800'
                        }`}
                    >
                        {isInstructorOrAdmin ? `All Quizzes (${quizzes.length})` : `Assigned Quizzes (${quizzes.length})`}
                    </button>
                    {isInstructorOrAdmin && (
                        <button
                            onClick={() => setActiveTab('bank')}
                            className={`py-2 px-4 rounded-xl text-xs font-bold transition flex items-center gap-1.5 ${
                                activeTab === 'bank'
                                    ? 'bg-primary-600 text-white shadow-sm'
                                    : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800'
                            }`}
                        >
                            <Database className="w-3.5 h-3.5" />
                            <span>Question Bank</span>
                            {bankTotal > 0 && (
                                <span className={`text-[10px] px-1.5 py-0.2 rounded-full font-mono ${
                                    activeTab === 'bank' ? 'bg-white/20 text-white' : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                                }`}>
                                    {bankTotal}
                                </span>
                            )}
                        </button>
                    )}
                    <button
                        onClick={() => setActiveTab('completed')}
                        className={`py-2 px-4 rounded-xl text-xs font-bold transition ${
                            activeTab === 'completed'
                                ? 'bg-primary-600 text-white shadow-sm'
                                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-800'
                        }`}
                    >
                        My Scores & Results ({myResults.length})
                    </button>
                </div>

                {/* TAB 1: AVAILABLE / ASSIGNED QUIZZES */}
                {activeTab === 'created' && (
                    <div className="space-y-4">
                        {/* Toolbar: Search, View Mode, Items per page, Refresh */}
                        <div className="flex flex-wrap items-center justify-between gap-3">
                            <div className="relative flex-1 min-w-[200px] max-w-md">
                                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                                <input
                                    type="text"
                                    value={searchFilter}
                                    onChange={(e) => setSearchFilter(e.target.value)}
                                    placeholder="Search by title, topic, or code..."
                                    className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-primary-500 shadow-sm"
                                />
                            </div>

                            <div className="flex items-center gap-2.5">
                                {/* Items per page */}
                                <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
                                    <span className="hidden sm:inline">Show:</span>
                                    <select
                                        value={pageSize}
                                        onChange={(e) => {
                                            setPageSize(Number(e.target.value));
                                            setCurrentPage(1);
                                        }}
                                        className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-primary-500 shadow-sm"
                                    >
                                        <option value={6}>6</option>
                                        <option value={9}>9</option>
                                        <option value={12}>12</option>
                                        <option value={24}>24</option>
                                        <option value={48}>48</option>
                                    </select>
                                </div>

                                {/* View Switcher: Grid vs List */}
                                <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-0.5 rounded-xl border border-slate-200 dark:border-slate-700 shadow-sm">
                                    <button
                                        type="button"
                                        onClick={() => setViewMode('grid')}
                                        className={`p-1.5 rounded-lg transition ${
                                            viewMode === 'grid'
                                                ? 'bg-white dark:bg-slate-900 text-primary-600 dark:text-primary-400 shadow-xs'
                                                : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                                        }`}
                                        title="Grid View"
                                    >
                                        <LayoutGrid className="w-4 h-4" />
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setViewMode('list')}
                                        className={`p-1.5 rounded-lg transition ${
                                            viewMode === 'list'
                                                ? 'bg-white dark:bg-slate-900 text-primary-600 dark:text-primary-400 shadow-xs'
                                                : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                                        }`}
                                        title="List View"
                                    >
                                        <List className="w-4 h-4" />
                                    </button>
                                </div>

                                <button
                                    onClick={fetchQuizzes}
                                    className="p-2 bg-white dark:bg-slate-900 hover:bg-slate-50 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 rounded-xl transition border border-slate-200 dark:border-slate-700 shadow-sm"
                                    title="Refresh Quizzes"
                                >
                                    <RefreshCw className={`w-4 h-4 ${isLoadingQuizzes ? 'animate-spin' : ''}`} />
                                </button>
                            </div>
                        </div>

                        {/* Bulk Action / Selection Bar (when instructor/admin) */}
                        {isInstructorOrAdmin && filteredQuizzes.length > 0 && (
                            <div className="flex flex-wrap items-center justify-between gap-2.5 bg-slate-50 dark:bg-slate-800/60 p-2.5 rounded-2xl border border-slate-200 dark:border-slate-700 text-xs">
                                <div className="flex items-center gap-3">
                                    <label className="flex items-center gap-2 cursor-pointer select-none font-semibold text-slate-700 dark:text-slate-300">
                                        <input
                                            type="checkbox"
                                            checked={isAllSelected}
                                            onChange={handleToggleSelectAll}
                                            className="w-4 h-4 text-primary-600 rounded border-slate-300 dark:border-slate-700 cursor-pointer"
                                        />
                                        <span>Select All ({paginatedQuizzes.length} on page)</span>
                                    </label>
                                    {selectedQuizIds.size > 0 && selectedQuizIds.size < totalQuizzes && (
                                        <button
                                            type="button"
                                            onClick={handleSelectAllFiltered}
                                            className="text-primary-600 dark:text-primary-400 hover:underline font-bold"
                                        >
                                            Select all {totalQuizzes} quizzes across pages
                                        </button>
                                    )}
                                </div>

                                {selectedQuizIds.size > 0 && (
                                    <div className="flex items-center gap-2">
                                        <span className="font-bold text-slate-700 dark:text-slate-200 bg-white dark:bg-slate-900 px-2.5 py-1 rounded-xl border border-slate-200 dark:border-slate-700">
                                            {selectedQuizIds.size} selected
                                        </span>
                                        <button
                                            type="button"
                                            onClick={handleClearSelection}
                                            className="py-1 px-2.5 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-400 rounded-xl transition"
                                        >
                                            Clear
                                        </button>
                                        <button
                                            type="button"
                                            onClick={handleOpenBulkAssignModal}
                                            className="py-1 px-3 bg-primary-600 hover:bg-primary-700 text-white rounded-xl font-bold transition flex items-center gap-1.5 shadow-sm"
                                            title="Assign selected quizzes to classes, groups, or students"
                                        >
                                            <Users className="w-3.5 h-3.5" />
                                            Assign Selected ({selectedQuizIds.size})
                                        </button>
                                        <button
                                            type="button"
                                            onClick={handleBulkDelete}
                                            disabled={isBulkDeleting}
                                            className="py-1 px-3 bg-rose-600 hover:bg-rose-700 disabled:opacity-50 text-white rounded-xl font-bold transition flex items-center gap-1.5 shadow-sm"
                                        >
                                            <Trash2 className="w-3.5 h-3.5" />
                                            {isBulkDeleting ? 'Deleting...' : `Delete Selected (${selectedQuizIds.size})`}
                                        </button>
                                    </div>
                                )}
                            </div>
                        )}

                        {isLoadingQuizzes ? (
                            <div className="py-16 text-center text-slate-500 text-xs animate-pulse">
                                Loading quizzes...
                            </div>
                        ) : filteredQuizzes.length === 0 ? (
                            <div className="py-16 text-center space-y-3 bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm p-8">
                                <HelpCircle className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto" />
                                <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">
                                    {searchFilter ? 'No matching quizzes found' : (isInstructorOrAdmin ? 'No Quizzes Created Yet' : 'No Quizzes Assigned to You')}
                                </h3>
                                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                                    {searchFilter 
                                        ? 'Try searching with a different keyword, topic, or quiz code.'
                                        : (isInstructorOrAdmin 
                                            ? 'Click "Create AI Quiz" to generate an assessment with AI and assign it to classes or students.' 
                                            : 'Any quizzes assigned to your class or group by your instructor will appear here.')}
                                </p>
                            </div>
                        ) : viewMode === 'grid' ? (
                            /* GRID VIEW */
                            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                                {paginatedQuizzes.map((quiz) => {
                                    const isSelected = selectedQuizIds.has(quiz.id);
                                    return (
                                        <div
                                            key={quiz.id}
                                            className={`bg-white dark:bg-slate-800 border rounded-2xl p-5 space-y-4 hover:border-primary-400 dark:hover:border-primary-500 transition shadow-sm group flex flex-col justify-between ${
                                                isSelected 
                                                    ? 'border-primary-500 dark:border-primary-500 ring-2 ring-primary-500/20' 
                                                    : 'border-slate-200 dark:border-slate-700'
                                            }`}
                                        >
                                            <div className="space-y-2.5">
                                                <div className="flex items-center justify-between gap-2">
                                                    <div className="flex items-center gap-2">
                                                        {isInstructorOrAdmin && (
                                                            <input
                                                                type="checkbox"
                                                                checked={isSelected}
                                                                onChange={() => handleToggleSelectOne(quiz.id)}
                                                                className="w-4 h-4 text-primary-600 rounded border-slate-300 dark:border-slate-700 cursor-pointer"
                                                                title="Select quiz"
                                                            />
                                                        )}
                                                        <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${
                                                            quiz.status === 'published'
                                                                ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-700/40'
                                                                : 'bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-700/40'
                                                        }`}>
                                                            {quiz.status}
                                                        </span>
                                                    </div>
                                                    <span className="font-mono text-xs font-bold text-primary-600 dark:text-primary-400 bg-primary-50 dark:bg-primary-950/40 px-2 py-0.5 rounded border border-primary-200 dark:border-primary-800">
                                                        {quiz.code}
                                                    </span>
                                                </div>

                                                <h3 className="text-sm font-bold text-slate-900 dark:text-white leading-snug group-hover:text-primary-600 transition">
                                                    {quiz.title}
                                                </h3>

                                                {quiz.keywords && (
                                                    <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2">
                                                        Topic: {quiz.keywords}
                                                    </p>
                                                )}

                                                <div className="flex flex-wrap items-center gap-2.5 text-xs text-slate-500 dark:text-slate-400 pt-1">
                                                    <span className="flex items-center gap-1 font-medium">
                                                        <HelpCircle className="w-3.5 h-3.5 text-primary-500" />
                                                        {quiz.totalQuestions} Questions
                                                    </span>
                                                    <span className="w-1 h-1 bg-slate-300 dark:bg-slate-600 rounded-full" />
                                                    <span className="flex items-center gap-1 font-medium">
                                                        <Clock className="w-3.5 h-3.5 text-amber-500" />
                                                        {quiz.timeLimitMinutes} Mins
                                                    </span>
                                                    <span className="w-1 h-1 bg-slate-300 dark:bg-slate-600 rounded-full" />
                                                    <span className="font-medium text-[11px] text-slate-600 dark:text-slate-300">
                                                        Max Attempts: {quiz.maxAttempts || 1}
                                                    </span>
                                                    {Array.isArray(quiz.attachments) && quiz.attachments.length > 0 && (
                                                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 text-[10px] font-semibold border border-indigo-200/80 dark:border-indigo-800">
                                                            <Link2 className="w-3 h-3" />
                                                            {quiz.attachments.length} Ref{quiz.attachments.length > 1 ? 's' : ''}
                                                        </span>
                                                    )}
                                                </div>
                                            </div>

                                            {/* Action Buttons */}
                                            <div className="pt-3 border-t border-slate-100 dark:border-slate-700/80 flex items-center gap-2">
                                                <button
                                                    onClick={() => router.push(`/quiz/join/${quiz.code}`)}
                                                    className="flex-1 py-2 px-3 bg-primary-600 hover:bg-primary-700 text-white rounded-xl text-xs font-bold transition flex items-center justify-center gap-1 shadow-sm"
                                                >
                                                    <Play className="w-3.5 h-3.5 fill-current" />
                                                    Take Quiz
                                                </button>

                                                {/* Staff Actions: Edit, Assign, Submissions, Delete */}
                                                {isInstructorOrAdmin && (
                                                    <>
                                                        <button
                                                            onClick={() => handleOpenEditQuiz(quiz)}
                                                            className="p-2 bg-slate-100 dark:bg-slate-700 hover:bg-amber-50 hover:text-amber-600 text-slate-700 dark:text-slate-300 rounded-xl transition"
                                                            title="Edit Quiz & Questions"
                                                        >
                                                            <Edit3 className="w-4 h-4" />
                                                        </button>
                                                        <button
                                                            onClick={() => handleOpenAssignModal(quiz)}
                                                            className="p-2 bg-slate-100 dark:bg-slate-700 hover:bg-primary-50 hover:text-primary-600 text-slate-700 dark:text-slate-300 rounded-xl transition"
                                                            title="Assign Quiz to Class/Group/Student"
                                                        >
                                                            <Users className="w-4 h-4" />
                                                        </button>
                                                        <button
                                                            onClick={() => handleOpenSubmissionsModal(quiz)}
                                                            className="p-2 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 text-slate-700 dark:text-slate-300 rounded-xl transition"
                                                            title="View Student Submissions & Responses"
                                                        >
                                                            <BarChart3 className="w-4 h-4" />
                                                        </button>
                                                    </>
                                                )}

                                                <button
                                                    onClick={() => handleOpenShare(quiz)}
                                                    className="p-2 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 text-slate-700 dark:text-slate-300 rounded-xl transition"
                                                    title="Share Code & QR"
                                                >
                                                    <Share2 className="w-4 h-4" />
                                                </button>

                                                {isInstructorOrAdmin && (
                                                    <button
                                                        onClick={() => handleDeleteQuiz(quiz.id)}
                                                        className="p-2 bg-slate-100 dark:bg-slate-700 hover:bg-rose-50 hover:text-rose-600 text-slate-500 rounded-xl transition"
                                                        title="Delete Quiz"
                                                    >
                                                        <Trash2 className="w-4 h-4" />
                                                    </button>
                                                )}
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        ) : (
                            /* LIST VIEW */
                            <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl overflow-hidden shadow-sm">
                                <div className="overflow-x-auto">
                                    <table className="w-full text-left border-collapse text-xs">
                                        <thead>
                                            <tr className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400 font-bold uppercase tracking-wider text-[11px]">
                                                {isInstructorOrAdmin && (
                                                    <th className="p-3.5 w-10 text-center">
                                                        <input
                                                            type="checkbox"
                                                            checked={isAllSelected}
                                                            onChange={handleToggleSelectAll}
                                                            className="w-4 h-4 text-primary-600 rounded border-slate-300 dark:border-slate-700 cursor-pointer"
                                                            title={isAllSelected ? 'Deselect All' : 'Select All'}
                                                        />
                                                    </th>
                                                )}
                                                <th className="p-3.5">Code</th>
                                                <th className="p-3.5">Title & Topic</th>
                                                <th className="p-3.5 text-center">Questions</th>
                                                <th className="p-3.5 text-center">Time</th>
                                                <th className="p-3.5 text-center">Attempts</th>
                                                <th className="p-3.5 text-center">Status</th>
                                                <th className="p-3.5 text-right">Actions</th>
                                            </tr>
                                        </thead>
                                        <tbody className="divide-y divide-slate-100 dark:divide-slate-700/60">
                                            {paginatedQuizzes.map((quiz) => {
                                                const isSelected = selectedQuizIds.has(quiz.id);
                                                return (
                                                    <tr 
                                                        key={quiz.id}
                                                        className={`hover:bg-slate-50/80 dark:hover:bg-slate-700/30 transition ${
                                                            isSelected ? 'bg-primary-50/40 dark:bg-primary-950/20' : ''
                                                        }`}
                                                    >
                                                        {isInstructorOrAdmin && (
                                                            <td className="p-3.5 text-center">
                                                                <input
                                                                    type="checkbox"
                                                                    checked={isSelected}
                                                                    onChange={() => handleToggleSelectOne(quiz.id)}
                                                                    className="w-4 h-4 text-primary-600 rounded border-slate-300 dark:border-slate-700 cursor-pointer"
                                                                />
                                                            </td>
                                                        )}
                                                        <td className="p-3.5">
                                                            <span className="font-mono font-bold text-primary-600 dark:text-primary-400 bg-primary-50 dark:bg-primary-950/40 px-2 py-0.5 rounded border border-primary-200 dark:border-primary-800 text-[11px]">
                                                                {quiz.code}
                                                            </span>
                                                        </td>
                                                        <td className="p-3.5">
                                                            <div className="font-bold text-slate-900 dark:text-white leading-tight">
                                                                {quiz.title}
                                                            </div>
                                                            {quiz.keywords && (
                                                                <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate max-w-xs mt-0.5">
                                                                    {quiz.keywords}
                                                                </div>
                                                            )}
                                                        </td>
                                                        <td className="p-3.5 text-center font-semibold text-slate-700 dark:text-slate-300">
                                                            {quiz.totalQuestions}
                                                        </td>
                                                        <td className="p-3.5 text-center text-slate-600 dark:text-slate-400 font-medium">
                                                            {quiz.timeLimitMinutes}m
                                                        </td>
                                                        <td className="p-3.5 text-center text-slate-600 dark:text-slate-400 font-medium">
                                                            {quiz.maxAttempts || 1}
                                                        </td>
                                                        <td className="p-3.5 text-center">
                                                            <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${
                                                                quiz.status === 'published'
                                                                    ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-700/40'
                                                                    : 'bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-700/40'
                                                            }`}>
                                                                {quiz.status}
                                                            </span>
                                                        </td>
                                                        <td className="p-3.5 text-right">
                                                            <div className="flex items-center justify-end gap-1.5">
                                                                <button
                                                                    onClick={() => router.push(`/quiz/join/${quiz.code}`)}
                                                                    className="py-1 px-2.5 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-xs font-bold transition flex items-center gap-1 shadow-xs"
                                                                    title="Take Quiz"
                                                                >
                                                                    <Play className="w-3 h-3 fill-current" />
                                                                    Take
                                                                </button>
                                                                {isInstructorOrAdmin && (
                                                                    <>
                                                                        <button
                                                                            onClick={() => handleOpenEditQuiz(quiz)}
                                                                            className="p-1.5 bg-slate-100 dark:bg-slate-700 hover:bg-amber-50 hover:text-amber-600 text-slate-700 dark:text-slate-300 rounded-lg transition"
                                                                            title="Edit Quiz & Questions"
                                                                        >
                                                                            <Edit3 className="w-3.5 h-3.5" />
                                                                        </button>
                                                                        <button
                                                                            onClick={() => handleOpenAssignModal(quiz)}
                                                                            className="p-1.5 bg-slate-100 dark:bg-slate-700 hover:bg-primary-50 hover:text-primary-600 text-slate-700 dark:text-slate-300 rounded-lg transition"
                                                                            title="Assign to Class/Group/Student"
                                                                        >
                                                                            <Users className="w-3.5 h-3.5" />
                                                                        </button>
                                                                        <button
                                                                            onClick={() => handleOpenSubmissionsModal(quiz)}
                                                                            className="p-1.5 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 text-slate-700 dark:text-slate-300 rounded-lg transition"
                                                                            title="View Submissions"
                                                                        >
                                                                            <BarChart3 className="w-3.5 h-3.5" />
                                                                        </button>
                                                                    </>
                                                                )}
                                                                <button
                                                                    onClick={() => handleOpenShare(quiz)}
                                                                    className="p-1.5 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 text-slate-700 dark:text-slate-300 rounded-lg transition"
                                                                    title="Share Code & QR"
                                                                >
                                                                    <Share2 className="w-3.5 h-3.5" />
                                                                </button>
                                                                {isInstructorOrAdmin && (
                                                                    <button
                                                                        onClick={() => handleDeleteQuiz(quiz.id)}
                                                                        className="p-1.5 bg-slate-100 dark:bg-slate-700 hover:bg-rose-50 hover:text-rose-600 text-slate-500 rounded-lg transition"
                                                                        title="Delete Quiz"
                                                                    >
                                                                        <Trash2 className="w-3.5 h-3.5" />
                                                                    </button>
                                                                )}
                                                            </div>
                                                        </td>
                                                    </tr>
                                                );
                                            })}
                                        </tbody>
                                    </table>
                                </div>
                            </div>
                        )}

                        {/* PAGINATION & PAGE JUMPER */}
                        {!isLoadingQuizzes && totalQuizzes > 0 && (
                            <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200 dark:border-slate-800 text-xs">
                                <div className="text-slate-500 dark:text-slate-400">
                                    Showing <span className="font-semibold text-slate-700 dark:text-slate-200">{(currentPage - 1) * pageSize + 1}</span> to <span className="font-semibold text-slate-700 dark:text-slate-200">{Math.min(currentPage * pageSize, totalQuizzes)}</span> of <span className="font-semibold text-slate-700 dark:text-slate-200">{totalQuizzes}</span> quizzes
                                </div>

                                <div className="flex flex-wrap items-center gap-2">
                                    {/* Pagination Controls */}
                                    <div className="flex items-center gap-1">
                                        <button
                                            type="button"
                                            onClick={() => setCurrentPage(1)}
                                            disabled={currentPage === 1}
                                            className="p-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg disabled:opacity-40 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
                                            title="First Page"
                                        >
                                            <ChevronsLeft className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setCurrentPage(prev => Math.max(1, prev - 1))}
                                            disabled={currentPage === 1}
                                            className="p-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg disabled:opacity-40 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
                                            title="Previous Page"
                                        >
                                            <ChevronLeft className="w-3.5 h-3.5" />
                                        </button>

                                        {/* Page Numbers */}
                                        <div className="flex items-center gap-1 px-1">
                                            {Array.from({ length: totalPages }, (_, i) => i + 1)
                                                .filter(p => p === 1 || p === totalPages || Math.abs(p - currentPage) <= 1)
                                                .reduce((acc, p, idx, arr) => {
                                                    if (idx > 0 && p - arr[idx - 1] > 1) {
                                                        acc.push('ellipsis-' + p);
                                                    }
                                                    acc.push(p);
                                                    return acc;
                                                }, [])
                                                .map(item => {
                                                    if (typeof item === 'string') {
                                                        return <span key={item} className="px-1 text-slate-400">...</span>;
                                                    }
                                                    return (
                                                        <button
                                                            key={item}
                                                            type="button"
                                                            onClick={() => setCurrentPage(item)}
                                                            className={`min-w-[28px] h-7 px-1.5 rounded-lg font-bold text-xs transition ${
                                                                currentPage === item
                                                                    ? 'bg-primary-600 text-white shadow-xs'
                                                                    : 'bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800'
                                                            }`}
                                                        >
                                                            {item}
                                                        </button>
                                                    );
                                                })}
                                        </div>

                                        <button
                                            type="button"
                                            onClick={() => setCurrentPage(prev => Math.min(totalPages, prev + 1))}
                                            disabled={currentPage === totalPages}
                                            className="p-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg disabled:opacity-40 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
                                            title="Next Page"
                                        >
                                            <ChevronRight className="w-3.5 h-3.5" />
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setCurrentPage(totalPages)}
                                            disabled={currentPage === totalPages}
                                            className="p-1.5 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg disabled:opacity-40 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition"
                                            title="Last Page"
                                        >
                                            <ChevronsRight className="w-3.5 h-3.5" />
                                        </button>
                                    </div>

                                    {/* Page Jumper */}
                                    <form onSubmit={handlePageJump} className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400 pl-2 sm:border-l sm:border-slate-200 sm:dark:border-slate-700">
                                        <span className="hidden sm:inline">Page:</span>
                                        <input
                                            type="number"
                                            min={1}
                                            max={totalPages}
                                            value={pageJumperInput}
                                            onChange={(e) => setPageJumperInput(e.target.value)}
                                            placeholder={String(currentPage)}
                                            className="w-12 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg px-1.5 py-1 text-center font-bold text-slate-900 dark:text-white focus:outline-none focus:border-primary-500"
                                        />
                                        <span className="text-[11px]">/ {totalPages}</span>
                                        <button
                                            type="submit"
                                            className="px-2 py-1 bg-slate-100 dark:bg-slate-800 hover:bg-primary-50 hover:text-primary-600 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 rounded-lg font-bold transition"
                                        >
                                            Go
                                        </button>
                                    </form>
                                </div>
                            </div>
                        )}
                    </div>
                )}

                {/* TAB 2: MY RESULTS & SCROLLABLE COLLAPSIBLE RESPONSES */}
                {activeTab === 'completed' && (
                    <div className="space-y-4">
                        {isLoadingResults ? (
                            <div className="py-16 text-center text-slate-500 text-xs animate-pulse">
                                Loading scores...
                            </div>
                        ) : myResults.length === 0 ? (
                            <div className="py-16 text-center space-y-3 bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 shadow-sm p-8">
                                <Award className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto" />
                                <h3 className="text-sm font-bold text-slate-800 dark:text-slate-200">No Completed Quizzes</h3>
                                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mx-auto">
                                    Take an assigned quiz or join with a code to test your knowledge!
                                </p>
                            </div>
                        ) : (
                            <div className="space-y-3">
                                {myResults.map((res) => {
                                    const isExpanded = expandedResultIds.has(res.id);
                                    const answersList = Array.isArray(res.answers) ? res.answers : [];

                                    return (
                                        <div
                                            key={res.id}
                                            className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl p-4.5 shadow-sm space-y-3 transition"
                                        >
                                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                                <div className="space-y-1">
                                                    <div className="flex items-center gap-2">
                                                        <h4 className="font-bold text-sm text-slate-900 dark:text-white">
                                                            {res.quiz?.title || 'Assessment Quiz'}
                                                        </h4>
                                                        <span className="text-[10px] font-mono text-primary-600 bg-primary-50 dark:bg-primary-950/40 px-1.5 py-0.5 rounded border border-primary-200 dark:border-primary-800">
                                                            {res.quiz?.code}
                                                        </span>
                                                    </div>
                                                    <p className="text-xs text-slate-500 dark:text-slate-400">
                                                        Completed: {formatDate(res.submittedAt)} • Time Taken: {Math.floor(res.timeTakenSeconds / 60)}m {res.timeTakenSeconds % 60}s
                                                    </p>
                                                </div>

                                                <div className="flex items-center gap-4">
                                                    <div className="text-right">
                                                        <div className="text-base font-extrabold text-primary-600">
                                                            {res.score} / {res.totalQuestions}
                                                        </div>
                                                        <div className="text-xs font-bold text-emerald-600 dark:text-emerald-400">
                                                            {res.percentage}% Accuracy
                                                        </div>
                                                    </div>

                                                    <button
                                                        type="button"
                                                        onClick={() => setReviewModalSubmission({
                                                            ...res,
                                                            userName: `${user?.firstName || ''} ${user?.lastName || ''}`.trim() || 'My Submission',
                                                            quizTitle: res.quiz?.title,
                                                            quizCode: res.quiz?.code
                                                        })}
                                                        className="py-1.5 px-3 bg-primary-600 hover:bg-primary-700 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-sm"
                                                    >
                                                        <LayoutGrid className="w-3.5 h-3.5" />
                                                        Question Palette
                                                    </button>

                                                    <button
                                                        onClick={() => toggleResultAccordion(res.id)}
                                                        className="py-1.5 px-3 bg-slate-100 dark:bg-slate-700 hover:bg-slate-200 text-slate-700 dark:text-slate-200 rounded-xl text-xs font-semibold transition flex items-center gap-1.5"
                                                    >
                                                        {isExpanded ? 'Hide List' : 'Quick List'}
                                                        {isExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                                                    </button>
                                                </div>
                                            </div>

                                            {/* SCROLLABLE COLLAPSIBLE FOR STUDENT RESPONSES */}
                                            {isExpanded && (
                                                <div className="pt-3 border-t border-slate-100 dark:border-slate-700">
                                                    <h5 className="text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                                                        Question-by-Question Review ({answersList.length} Questions)
                                                    </h5>
                                                    <div className="max-h-80 overflow-y-auto space-y-2.5 pr-1 custom-scrollbar">
                                                        {answersList.length === 0 ? (
                                                            <p className="text-xs text-slate-400 py-2">Detailed question breakdown not recorded for this test.</p>
                                                        ) : (
                                                            answersList.map((ans, idx) => (
                                                                <div
                                                                    key={idx}
                                                                    className={`p-3 rounded-xl border text-xs space-y-1.5 ${
                                                                        ans.isCorrect
                                                                            ? 'bg-emerald-50/70 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800/40 text-slate-800 dark:text-emerald-200'
                                                                            : 'bg-rose-50/70 dark:bg-rose-950/20 border-rose-200 dark:border-rose-800/40 text-slate-800 dark:text-rose-200'
                                                                    }`}
                                                                >
                                                                    {/* Question Title */}
                                                                    <div className="flex items-start justify-between gap-2.5 font-bold">
                                                                        <div className="flex-1">
                                                                            <span className="text-slate-400 mr-1.5">Q{idx + 1}:</span>
                                                                            <MathRenderer content={ans.questionText} inline />
                                                                        </div>
                                                                        {ans.isCorrect ? (
                                                                            <span className="flex items-center gap-1 text-emerald-600 dark:text-emerald-400 font-bold shrink-0">
                                                                                <CheckCircle2 className="w-3.5 h-3.5" /> Correct
                                                                            </span>
                                                                        ) : (
                                                                            <span className="flex items-center gap-1 text-rose-600 dark:text-rose-400 font-bold shrink-0">
                                                                                <XCircle className="w-3.5 h-3.5" /> Incorrect
                                                                            </span>
                                                                        )}
                                                                    </div>

                                                                    {/* All 4 Choices with Green / Red Response Highlighting */}
                                                                    {ans.options && ans.options.length > 0 ? (
                                                                        <div className="space-y-1.5 pt-1">
                                                                            {ans.options.map((opt) => {
                                                                                const optKey = String(opt.key || '').toUpperCase();
                                                                                const isUserSelected = optKey === String(ans.selectedOption || '').toUpperCase();
                                                                                const isCorrectOption = optKey === String(ans.correctOption || '').toUpperCase();

                                                                                let cardClass = 'bg-slate-50 dark:bg-slate-950/70 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200';
                                                                                let badgeClass = 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300';
                                                                                let textClass = 'text-slate-800 dark:text-slate-200';

                                                                                if (isCorrectOption) {
                                                                                    cardClass = 'bg-emerald-600 border-emerald-500 text-white shadow-sm ring-1 ring-emerald-400/40';
                                                                                    badgeClass = 'bg-white text-emerald-700 font-bold';
                                                                                    textClass = 'text-white font-medium';
                                                                                } else if (isUserSelected && !isCorrectOption) {
                                                                                    cardClass = 'bg-rose-600 border-rose-500 text-white shadow-sm ring-1 ring-rose-400/40';
                                                                                    badgeClass = 'bg-white text-rose-700 font-bold';
                                                                                    textClass = 'text-white font-medium';
                                                                                }

                                                                                return (
                                                                                    <div
                                                                                        key={optKey}
                                                                                        className={`p-2.5 rounded-xl border flex items-center gap-2.5 text-xs transition-colors ${cardClass}`}
                                                                                    >
                                                                                        <span className={`w-5 h-5 rounded-md font-bold font-mono text-[11px] flex items-center justify-center shrink-0 ${badgeClass}`}>
                                                                                            {optKey}
                                                                                        </span>
                                                                                        <span className={`flex-1 ${textClass}`}>
                                                                                            <MathRenderer content={opt.text || ''} inline />
                                                                                        </span>
                                                                                    </div>
                                                                                );
                                                                            })}
                                                                        </div>
                                                                    ) : (
                                                                        <div className="text-slate-600 dark:text-slate-300">
                                                                            Your Answer: <strong className="font-mono">{ans.selectedOption || 'None'}</strong> • Correct Answer: <strong className="font-mono text-emerald-600 dark:text-emerald-400">{ans.correctOption}</strong>
                                                                        </div>
                                                                    )}

                                                                    {/* Correct Answer Explanation Box */}
                                                                    {ans.explanation && (
                                                                        <div className="text-[11px] text-slate-700 dark:text-slate-300 bg-amber-500/10 dark:bg-amber-950/20 p-2.5 rounded-xl border border-amber-300 dark:border-amber-800/40 space-y-1">
                                                                            <div className="font-bold text-amber-700 dark:text-amber-400 flex items-center gap-1">
                                                                                <span>💡</span>
                                                                                <span>Explanation</span>
                                                                            </div>
                                                                            <div>
                                                                                <MathRenderer content={ans.explanation} inline />
                                                                            </div>
                                                                        </div>
                                                                    )}
                                                                </div>
                                                            ))
                                                        )}
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    );
                                })}
                            </div>
                        )}
                    </div>
                )}

                {/* TAB 3: QUESTION BANK (PERSISTENT COMPETITIVE EXAM REPOSITORY) */}
                {activeTab === 'bank' && isInstructorOrAdmin && (
                    <div className="space-y-4">
                        {/* Question Bank Top Banner & Quick Actions */}
                        <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 sm:p-5 shadow-sm space-y-4">
                            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                                <div>
                                    <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                                        <Database className="w-5 h-5 text-primary-600" />
                                        Competitive Exam Question Bank
                                        <span className="font-mono text-xs font-bold text-primary-600 bg-primary-50 dark:bg-primary-950/40 px-2 py-0.5 rounded border border-primary-200 dark:border-primary-800">
                                            {bankTotal} Questions
                                        </span>
                                    </h3>
                                    <p className="text-xs text-slate-500 dark:text-slate-400">
                                        Persistent repository of GATE, JEE, NEET, and authentic syllabus problems with formulas and diagrams.
                                    </p>
                                </div>
                                <div className="flex items-center gap-2">
                                    {selectedBankIds.size > 0 && (
                                        <button
                                            type="button"
                                            onClick={() => {
                                                const selectedQuestions = bankQuestions.filter(q => selectedBankIds.has(q.id));
                                                handleCreateQuizFromBank(selectedQuestions);
                                            }}
                                            className="py-2 px-3.5 bg-emerald-600 hover:bg-emerald-700 text-white rounded-xl font-bold text-xs shadow-sm transition flex items-center gap-1.5"
                                        >
                                            <Layers className="w-4 h-4" />
                                            Create Quiz ({selectedBankIds.size})
                                        </button>
                                    )}
                                    <button
                                        type="button"
                                        onClick={handleOpenAddBankModal}
                                        className="py-2 px-3.5 bg-primary-600 hover:bg-primary-700 text-white rounded-xl font-bold text-xs shadow-sm transition flex items-center gap-1.5"
                                    >
                                        <Plus className="w-4 h-4" />
                                        Add Question
                                    </button>
                                </div>
                            </div>

                            {/* Exam Category Breakdown Tags */}
                            {bankStats && bankStats.length > 0 && (
                                <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-100 dark:border-slate-700/60 text-xs">
                                    <span className="text-[11px] font-semibold text-slate-400 mr-1">Exams:</span>
                                    <button
                                        type="button"
                                        onClick={() => { setBankExamType(''); setBankPage(1); }}
                                        className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${
                                            !bankExamType
                                                ? 'bg-primary-600 text-white border-primary-600'
                                                : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:bg-slate-200'
                                        }`}
                                    >
                                        All ({bankTotal})
                                    </button>
                                    {bankStats.map((st) => (
                                        <button
                                            key={st.examType}
                                            type="button"
                                            onClick={() => { setBankExamType(st.examType); setBankPage(1); }}
                                            className={`px-2.5 py-1 rounded-full text-[11px] font-bold border transition ${
                                                bankExamType === st.examType
                                                    ? 'bg-primary-600 text-white border-primary-600'
                                                    : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-800 hover:bg-slate-200'
                                            }`}
                                        >
                                            {st.examType} ({st.count})
                                        </button>
                                    ))}
                                </div>
                            )}
                        </div>

                        {/* Search & Filters Toolbar */}
                        <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl p-4 shadow-sm flex flex-wrap items-center justify-between gap-3">
                            <div className="relative flex-1 min-w-[220px] max-w-md">
                                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
                                <input
                                    type="text"
                                    value={bankSearch}
                                    onChange={(e) => setBankSearch(e.target.value)}
                                    placeholder="Search by topic, problem, or explanation..."
                                    className="w-full bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl pl-9 pr-3 py-2 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-primary-500 shadow-sm"
                                />
                            </div>

                            <div className="flex flex-wrap items-center gap-2 text-xs">
                                {/* Exam Type Filter */}
                                <select
                                    value={bankExamType}
                                    onChange={(e) => { setBankExamType(e.target.value); setBankPage(1); }}
                                    className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-2 font-medium text-slate-700 dark:text-slate-300 focus:outline-none focus:border-primary-500"
                                >
                                    <option value="">All Exams</option>
                                    <option value="GATE">GATE</option>
                                    <option value="JEE">JEE / JEE Advanced</option>
                                    <option value="NEET">NEET</option>
                                    <option value="UGC-NET">UGC-NET</option>
                                    <option value="General">General / Other</option>
                                </select>

                                {/* Exam Year Filter */}
                                <select
                                    value={bankExamYear}
                                    onChange={(e) => { setBankExamYear(e.target.value); setBankPage(1); }}
                                    className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-2 font-medium text-slate-700 dark:text-slate-300 focus:outline-none focus:border-primary-500"
                                >
                                    <option value="">All Years</option>
                                    <option value="2026">2026</option>
                                    <option value="2025">2025</option>
                                    <option value="2024">2024</option>
                                    <option value="2023">2023</option>
                                    <option value="2022">2022</option>
                                </select>

                                {/* Difficulty Filter */}
                                <select
                                    value={bankDifficulty}
                                    onChange={(e) => { setBankDifficulty(e.target.value); setBankPage(1); }}
                                    className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-2 font-medium text-slate-700 dark:text-slate-300 focus:outline-none focus:border-primary-500"
                                >
                                    <option value="">All Difficulties</option>
                                    <option value="easy">Easy</option>
                                    <option value="medium">Medium</option>
                                    <option value="hard">Hard</option>
                                </select>

                                {/* Page Size Selector */}
                                <select
                                    value={bankPageSize}
                                    onChange={(e) => { setBankPageSize(parseInt(e.target.value) || 10); setBankPage(1); }}
                                    className="bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-2 py-2 font-medium text-slate-700 dark:text-slate-300 focus:outline-none focus:border-primary-500"
                                >
                                    <option value={10}>10 per page</option>
                                    <option value={20}>20 per page</option>
                                    <option value={50}>50 per page</option>
                                </select>

                                <button
                                    type="button"
                                    onClick={() => fetchQuestionBank(bankPage)}
                                    className="p-2 rounded-xl bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-800 dark:hover:text-white transition"
                                    title="Refresh Question Bank"
                                >
                                    <RefreshCw className={`w-3.5 h-3.5 ${bankLoading ? 'animate-spin' : ''}`} />
                                </button>
                            </div>
                        </div>

                        {/* Bulk selection bar when items exist */}
                        {bankQuestions.length > 0 && (
                            <div className="flex items-center justify-between text-xs px-2 text-slate-500">
                                <label className="flex items-center gap-2 cursor-pointer font-medium hover:text-slate-900 dark:hover:text-white">
                                    <input
                                        type="checkbox"
                                        checked={selectedBankIds.size === bankQuestions.length && bankQuestions.length > 0}
                                        onChange={handleToggleSelectAllBank}
                                        className="w-4 h-4 text-primary-600 rounded border-slate-300 dark:border-slate-700 cursor-pointer"
                                    />
                                    <span>Select all on this page ({bankQuestions.length})</span>
                                </label>
                                <span>Showing Page {bankPage} of {bankTotalPages} ({bankTotal} total)</span>
                            </div>
                        )}

                        {/* Question Bank Items List */}
                        {bankLoading ? (
                            <div className="py-20 text-center space-y-3 bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-8 shadow-sm">
                                <RefreshCw className="w-8 h-8 text-primary-500 animate-spin mx-auto" />
                                <p className="text-xs text-slate-500">Loading Question Bank questions...</p>
                            </div>
                        ) : bankQuestions.length === 0 ? (
                            <div className="py-16 text-center space-y-3 bg-white dark:bg-slate-800 rounded-2xl border border-slate-200 dark:border-slate-700 p-8 shadow-sm">
                                <Database className="w-12 h-12 text-slate-300 dark:text-slate-600 mx-auto" />
                                <h4 className="font-bold text-sm text-slate-800 dark:text-slate-200">No Questions Found</h4>
                                <p className="text-xs text-slate-500 max-w-sm mx-auto">
                                    Try adjusting your search filters or click &quot;Add Question&quot; to insert authentic exam problems into the bank.
                                </p>
                                <button
                                    type="button"
                                    onClick={handleOpenAddBankModal}
                                    className="py-2 px-4 bg-primary-600 hover:bg-primary-700 text-white rounded-xl font-bold text-xs transition inline-flex items-center gap-1.5 shadow-sm"
                                >
                                    <Plus className="w-3.5 h-3.5" />
                                    Add First Question
                                </button>
                            </div>
                        ) : (
                            <div className="space-y-4">
                                {bankQuestions.map((q, idx) => {
                                    const isSelected = selectedBankIds.has(q.id);
                                    const isExplExpanded = expandedBankExplIds.has(q.id);
                                    const optionsList = Array.isArray(q.options) ? q.options : [];

                                    return (
                                        <div
                                            key={q.id}
                                            className={`bg-white dark:bg-slate-800 border rounded-2xl p-5 shadow-sm space-y-3.5 transition ${
                                                isSelected
                                                    ? 'border-primary-500 ring-2 ring-primary-500/20'
                                                    : 'border-slate-200 dark:border-slate-700 hover:border-slate-300 dark:hover:border-slate-600'
                                            }`}
                                        >
                                            {/* Card Top Header */}
                                            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-700/60 pb-2.5">
                                                <div className="flex items-center gap-2.5">
                                                    <input
                                                        type="checkbox"
                                                        checked={isSelected}
                                                        onChange={() => handleToggleBankSelect(q.id)}
                                                        className="w-4 h-4 text-primary-600 rounded border-slate-300 dark:border-slate-700 cursor-pointer"
                                                    />
                                                    <span className="font-mono text-xs font-bold text-slate-400">
                                                        #{(bankPage - 1) * bankPageSize + idx + 1}
                                                    </span>
                                                    <span className="font-bold text-xs px-2.5 py-0.5 rounded-full bg-primary-50 dark:bg-primary-950/40 text-primary-700 dark:text-primary-300 border border-primary-200 dark:border-primary-800">
                                                        {q.examType || 'General'} {q.examYear ? `• ${q.examYear}` : ''}
                                                    </span>
                                                    <span className="text-[11px] font-semibold text-slate-500 dark:text-slate-400">
                                                        {q.topic}
                                                    </span>
                                                    <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700 uppercase">
                                                        {q.questionType === 'fill_in_the_blank' || q.questionType === 'nat' ? 'NAT / Fill-in' : 'MCQ'}
                                                    </span>
                                                </div>

                                                <div className="flex items-center gap-2">
                                                    <span className={`text-[10px] font-bold uppercase px-2 py-0.5 rounded-full border ${
                                                        q.difficulty === 'hard'
                                                            ? 'bg-rose-50 dark:bg-rose-950/30 text-rose-700 dark:text-rose-300 border-rose-200 dark:border-rose-800'
                                                            : q.difficulty === 'easy'
                                                            ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800'
                                                            : 'bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800'
                                                    }`}>
                                                        {q.difficulty || 'medium'}
                                                    </span>
                                                    <span className="text-[11px] font-mono text-slate-400 bg-slate-100 dark:bg-slate-900 px-2 py-0.5 rounded border border-slate-200 dark:border-slate-700">
                                                        {q.points || 1} Pt
                                                    </span>
                                                </div>
                                            </div>

                                            {/* Question Prompt with LaTeX */}
                                            <div className="text-sm sm:text-base font-bold text-slate-900 dark:text-white leading-relaxed">
                                                <MathRenderer content={q.question} />
                                            </div>

                                            {/* Exam Occurrences Pills */}
                                            {(() => {
                                                const rawOcc = q.examOccurrences || [];
                                                let occList = [];
                                                try {
                                                    occList = typeof rawOcc === 'string' ? JSON.parse(rawOcc) : (Array.isArray(rawOcc) ? rawOcc : []);
                                                } catch {
                                                    occList = [];
                                                }
                                                if (occList.length === 0) return null;

                                                return (
                                                    <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                                        <span className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mr-0.5">Occurred In:</span>
                                                        {occList.map((occ, oIdx) => (
                                                            <span
                                                                key={oIdx}
                                                                className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-800/50 shadow-xs"
                                                            >
                                                                <span>🏛️</span>
                                                                <span>{occ.exam || 'Exam'} {occ.year ? `(${occ.year})` : ''}</span>
                                                            </span>
                                                        ))}
                                                    </div>
                                                );
                                            })()}

                                            {/* Official vs Mock Exam Badge & Web Source */}
                                            <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                                <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border shadow-xs ${
                                                    q.isMock
                                                        ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/60'
                                                        : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60'
                                                }`}>
                                                    <span>{q.isMock ? '📝' : '🏛️'}</span>
                                                    <span>{q.isMock ? 'Mock / Practice Exam' : 'Official Exam PYQ'}</span>
                                                </span>

                                                {q.webSource && (() => {
                                                    const isLink = /^https?:\/\//i.test(q.webSource) || q.webSource.includes('.');
                                                    const href = /^https?:\/\//i.test(q.webSource) ? q.webSource : `https://${q.webSource}`;
                                                    let displayText = q.webSource;
                                                    try {
                                                        if (isLink) {
                                                            const u = new URL(href);
                                                            displayText = u.hostname.replace(/^www\./, '') + (u.pathname.length > 1 ? (u.pathname.length > 25 ? u.pathname.slice(0, 25) + '...' : u.pathname) : '');
                                                        }
                                                    } catch (_) {}

                                                    return isLink ? (
                                                        <a
                                                            href={href}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            title={`Verify authentic source link: ${href}`}
                                                            onClick={(e) => e.stopPropagation()}
                                                            className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800 hover:bg-sky-100 dark:hover:bg-sky-900/60 hover:border-sky-300 transition shadow-xs group cursor-pointer"
                                                        >
                                                            <ExternalLink className="w-3 h-3 text-sky-500 group-hover:scale-110 transition-transform shrink-0" />
                                                            <span className="text-slate-400 font-normal">Source:</span>
                                                            <span className="underline decoration-sky-300 underline-offset-2 truncate max-w-[200px]">{displayText}</span>
                                                            <span className="text-[9px] font-mono opacity-70">↗</span>
                                                        </a>
                                                    ) : (
                                                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-medium bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                                                            <span>🌐</span>
                                                            <span>Source: {q.webSource}</span>
                                                        </span>
                                                    );
                                                })()}
                                            </div>

                                            {/* Vector Diagram or Image (if available) */}
                                            {(q.diagramSvg || q.diagramUrl) && (
                                                <QuestionDiagram
                                                    diagramSvg={q.diagramSvg}
                                                    diagramUrl={q.diagramUrl}
                                                    title={q.topic}
                                                />
                                            )}

                                            {/* Choices or NAT Answer Box */}
                                            {q.questionType === 'fill_in_the_blank' || q.questionType === 'nat' || optionsList.length === 0 ? (
                                                <div className="p-3 rounded-xl border bg-emerald-50 dark:bg-emerald-950/30 border-emerald-300 dark:border-emerald-800 text-xs font-mono flex items-center justify-between">
                                                    <span className="font-sans font-bold text-emerald-800 dark:text-emerald-300">Expected Value / Range:</span>
                                                    <span className="font-extrabold text-sm text-emerald-700 dark:text-emerald-200">{q.correctOption}</span>
                                                </div>
                                            ) : (
                                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
                                                    {optionsList.map((opt) => {
                                                        const isCorrect = String(opt.key || '').toUpperCase() === String(q.correctOption || '').toUpperCase();
                                                        return (
                                                            <div
                                                                key={opt.key}
                                                                className={`p-3 rounded-xl border text-xs font-medium flex items-center gap-2.5 transition ${
                                                                    isCorrect
                                                                        ? 'bg-emerald-600 border-emerald-500 text-white shadow-sm ring-2 ring-emerald-400/40'
                                                                        : 'bg-slate-50 dark:bg-slate-900/60 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200'
                                                                }`}
                                                            >
                                                                <span className={`w-6 h-6 rounded-lg font-mono font-bold text-xs flex items-center justify-center flex-shrink-0 ${
                                                                    isCorrect ? 'bg-white text-emerald-700' : 'bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300'
                                                                }`}>
                                                                    {opt.key}
                                                                </span>
                                                                <div className="flex-1">
                                                                    <MathRenderer content={opt.text || ''} inline />
                                                                </div>
                                                            </div>
                                                        );
                                                    })}
                                                </div>
                                            )}

                                            {/* Collapsible Step-by-Step Solution */}
                                            {q.explanation && (
                                                <div className="pt-1">
                                                    <button
                                                        type="button"
                                                        onClick={() => {
                                                            setExpandedBankExplIds(prev => {
                                                                const next = new Set(prev);
                                                                if (next.has(q.id)) next.delete(q.id);
                                                                else next.add(q.id);
                                                                return next;
                                                            });
                                                        }}
                                                        className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:underline flex items-center gap-1"
                                                    >
                                                        {isExplExpanded ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
                                                        {isExplExpanded ? 'Hide Step-by-Step Derivation' : 'View Step-by-Step Derivation'}
                                                    </button>
                                                    {isExplExpanded && (
                                                        <div className="mt-2.5 p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300 space-y-1.5 animate-fadeIn">
                                                            <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1 text-[11px] uppercase tracking-wider">
                                                                <span>💡</span> Solution & Derivation
                                                            </div>
                                                            <MathRenderer content={q.explanation} />
                                                        </div>
                                                    )}
                                                </div>
                                            )}

                                            {/* Card Action Buttons */}
                                            <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-700/60 text-xs">
                                                <span className="text-[11px] text-slate-400">
                                                    Source: {q.source === 'manual_instructor' ? 'Instructor Manual' : 'Web Grounded & Syllabus Cached'}
                                                </span>
                                                <div className="flex items-center gap-2">
                                                    <button
                                                        type="button"
                                                        onClick={() => handleCreateQuizFromBank([q])}
                                                        className="py-1 px-2.5 bg-primary-50 dark:bg-primary-950/40 text-primary-700 dark:text-primary-300 hover:bg-primary-100 border border-primary-200 dark:border-primary-800 rounded-lg font-bold transition flex items-center gap-1 text-[11px]"
                                                    >
                                                        <Play className="w-3 h-3" />
                                                        Use in Quiz
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleOpenEditBankModal(q)}
                                                        className="py-1 px-2.5 bg-slate-100 dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:bg-slate-200 border border-slate-200 dark:border-slate-700 rounded-lg font-bold transition flex items-center gap-1 text-[11px]"
                                                    >
                                                        <Edit3 className="w-3 h-3" />
                                                        Edit
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => handleDeleteBankQuestion(q.id)}
                                                        className="p-1.5 text-rose-500 hover:text-rose-700 hover:bg-rose-50 dark:hover:bg-rose-950/40 rounded-lg transition"
                                                        title="Delete from Question Bank"
                                                    >
                                                        <Trash2 className="w-3.5 h-3.5" />
                                                    </button>
                                                </div>
                                            </div>
                                        </div>
                                    );
                                })}
                            </div>
                        )}

                        {/* Page Controls (Pagination) */}
                        {bankTotalPages > 1 && (
                            <div className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-2xl p-3.5 shadow-sm flex flex-col sm:flex-row items-center justify-between gap-3 text-xs">
                                <div className="text-slate-500">
                                    Showing questions <span className="font-bold text-slate-800 dark:text-white">{(bankPage - 1) * bankPageSize + 1}</span> to <span className="font-bold text-slate-800 dark:text-white">{Math.min(bankPage * bankPageSize, bankTotal)}</span> of <span className="font-bold text-slate-800 dark:text-white">{bankTotal}</span>
                                </div>
                                <div className="flex items-center gap-1.5">
                                    <button
                                        type="button"
                                        onClick={() => fetchQuestionBank(1)}
                                        disabled={bankPage === 1}
                                        className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-900 transition"
                                        title="First Page"
                                    >
                                        <ChevronsLeft className="w-4 h-4" />
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => fetchQuestionBank(Math.max(1, bankPage - 1))}
                                        disabled={bankPage === 1}
                                        className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-900 transition flex items-center gap-1 font-bold"
                                    >
                                        <ChevronLeft className="w-4 h-4" />
                                        <span>Prev</span>
                                    </button>

                                    {/* Page Number Buttons */}
                                    <div className="flex items-center gap-1 px-1">
                                        {Array.from({ length: Math.min(5, bankTotalPages) }, (_, i) => {
                                            let p = i + 1;
                                            if (bankTotalPages > 5) {
                                                if (bankPage > 3) {
                                                    p = bankPage - 2 + i;
                                                    if (p > bankTotalPages) p = bankTotalPages - (4 - i);
                                                }
                                            }
                                            return (
                                                <button
                                                    key={p}
                                                    type="button"
                                                    onClick={() => fetchQuestionBank(p)}
                                                    className={`w-7 h-7 rounded-lg font-bold text-xs transition ${
                                                        bankPage === p
                                                            ? 'bg-primary-600 text-white shadow-sm'
                                                            : 'border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-900 text-slate-700 dark:text-slate-300'
                                                    }`}
                                                >
                                                    {p}
                                                </button>
                                            );
                                        })}
                                    </div>

                                    <button
                                        type="button"
                                        onClick={() => fetchQuestionBank(Math.min(bankTotalPages, bankPage + 1))}
                                        disabled={bankPage === bankTotalPages}
                                        className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-900 transition flex items-center gap-1 font-bold"
                                    >
                                        <span>Next</span>
                                        <ChevronRight className="w-4 h-4" />
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => fetchQuestionBank(bankTotalPages)}
                                        disabled={bankPage === bankTotalPages}
                                        className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40 hover:bg-slate-100 dark:hover:bg-slate-900 transition"
                                        title="Last Page"
                                    >
                                        <ChevronsRight className="w-4 h-4" />
                                    </button>
                                </div>
                            </div>
                        )}
                    </div>
                )}

                {/* MODAL 0: EDIT QUIZ & QUESTIONS */}
                {editingQuiz && (
                    <div
                        className="fixed inset-0 z-[9999] bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
                        onClick={() => setEditingQuiz(null)}
                    >
                        <div
                            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-4xl w-full max-h-[92vh] flex flex-col shadow-2xl overflow-hidden text-left"
                            onClick={(e) => e.stopPropagation()}
                        >
                            {/* Header */}
                            <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50">
                                <div className="flex items-center gap-2.5">
                                    <div className="w-9 h-9 rounded-xl bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center font-bold">
                                        <Edit3 className="w-5 h-5" />
                                    </div>
                                    <div>
                                        <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                                            Edit Quiz & Questions
                                            <span className="font-mono text-xs font-bold text-primary-600 dark:text-primary-400 bg-primary-50 dark:bg-primary-950/40 px-2 py-0.5 rounded border border-primary-200 dark:border-primary-800">
                                                {editingQuiz.code}
                                            </span>
                                        </h3>
                                        <p className="text-xs text-slate-500 dark:text-slate-400">
                                            Update quiz details, edit questions manually, or add more with AI.
                                        </p>
                                    </div>
                                </div>
                                <button
                                    onClick={() => setEditingQuiz(null)}
                                    className="p-1.5 hover:bg-slate-200 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 rounded-xl transition"
                                >
                                    <X className="w-5 h-5" />
                                </button>
                            </div>

                            {/* Scrollable Body */}
                            <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-6">
                                {/* 1. Quiz Settings Section */}
                                <div className="bg-slate-50 dark:bg-slate-950/50 border border-slate-200 dark:border-slate-800 rounded-2xl p-4 space-y-3.5">
                                    <div className="flex items-center justify-between">
                                        <h4 className="text-xs font-bold uppercase tracking-wider text-slate-600 dark:text-slate-400 flex items-center gap-1.5">
                                            <Settings2 className="w-4 h-4 text-primary-500" />
                                            General Quiz Settings
                                        </h4>
                                        <div className="flex items-center gap-2">
                                            <span className="text-[11px] font-semibold text-slate-500">Status:</span>
                                            <button
                                                type="button"
                                                onClick={() => setEditFormData(p => ({ ...p, status: p.status === 'published' ? 'draft' : 'published' }))}
                                                className={`text-xs font-bold px-2.5 py-0.5 rounded-full border transition ${
                                                    editFormData.status === 'published'
                                                        ? 'bg-emerald-50 dark:bg-emerald-950/30 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700'
                                                        : 'bg-amber-50 dark:bg-amber-950/30 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-700'
                                                }`}
                                            >
                                                {editFormData.status === 'published' ? '● Published' : '○ Draft'}
                                            </button>
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                        <div>
                                            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                                                Quiz Title <span className="text-rose-500">*</span>
                                            </label>
                                            <input
                                                type="text"
                                                value={editFormData.title}
                                                onChange={(e) => setEditFormData(p => ({ ...p, title: e.target.value }))}
                                                placeholder="Quiz Title"
                                                className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs font-semibold text-slate-900 dark:text-white focus:outline-none focus:border-primary-500"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                                                Topic / Keywords
                                            </label>
                                            <input
                                                type="text"
                                                value={editFormData.keywords}
                                                onChange={(e) => setEditFormData(p => ({ ...p, keywords: e.target.value }))}
                                                placeholder="e.g. Organic Chemistry, Ketones"
                                                className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-primary-500"
                                            />
                                        </div>
                                    </div>

                                    <div className="grid grid-cols-3 gap-3">
                                        <div>
                                            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                                                Difficulty
                                            </label>
                                            <select
                                                value={editFormData.difficulty}
                                                onChange={(e) => setEditFormData(p => ({ ...p, difficulty: e.target.value }))}
                                                className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-primary-500"
                                            >
                                                <option value="easy">Easy</option>
                                                <option value="medium">Medium</option>
                                                <option value="hard">Hard</option>
                                                <option value="mixed">Mixed</option>
                                            </select>
                                        </div>
                                        <div>
                                            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                                                Time Limit (Mins)
                                            </label>
                                            <input
                                                type="number"
                                                min="1"
                                                max="180"
                                                value={editFormData.timeLimitMinutes}
                                                onChange={(e) => setEditFormData(p => ({ ...p, timeLimitMinutes: e.target.value }))}
                                                className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-primary-500"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-[11px] font-semibold text-slate-700 dark:text-slate-300 mb-1">
                                                Max Attempts
                                            </label>
                                            <input
                                                type="number"
                                                min="1"
                                                max="50"
                                                value={editFormData.maxAttempts}
                                                onChange={(e) => setEditFormData(p => ({ ...p, maxAttempts: e.target.value }))}
                                                className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-primary-500"
                                            />
                                        </div>
                                    </div>

                                    {/* Link Office & Cloud Reference Materials */}
                                    <div className="p-3 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 space-y-2">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <span className="text-[11px] font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                                                <Link2 className="w-3.5 h-3.5 text-indigo-500" />
                                                Linked Office &amp; Cloud Reference Files (Zero Duplication)
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() => setLinkPickerTarget('edit')}
                                                className="px-2.5 py-1.5 min-h-[34px] rounded-lg bg-indigo-50 dark:bg-indigo-950/50 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800 text-[11px] font-bold hover:bg-indigo-100 transition flex items-center gap-1"
                                            >
                                                <Link2 className="w-3 h-3" /> Browse &amp; Link Files
                                            </button>
                                        </div>
                                        {editLinkedFiles.length > 0 && (
                                            <div className="flex flex-wrap gap-1.5">
                                                {editLinkedFiles.map((rf) => (
                                                    <span
                                                        key={`${rf.source || 'doc'}-${rf.id}`}
                                                        className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-700 dark:text-slate-200"
                                                    >
                                                        <FileText className="w-3 h-3 text-indigo-500 shrink-0" />
                                                        <span className="max-w-[160px] truncate">{rf.name || rf.title}</span>
                                                        <button
                                                            type="button"
                                                            onClick={() => setEditLinkedFiles(prev => prev.filter(item => item.id !== rf.id))}
                                                            className="text-slate-400 hover:text-rose-500"
                                                        >
                                                            <X className="w-3 h-3" />
                                                        </button>
                                                    </span>
                                                ))}
                                            </div>
                                        )}
                                    </div>
                                </div>

                                {/* 2. Questions Header & Action Bar */}
                                <div className="space-y-3">
                                    <div className="flex flex-wrap items-center justify-between gap-2.5">
                                        <div className="flex items-center gap-2">
                                            <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                                                Questions ({editFormData.questions.length})
                                            </h4>
                                            <div className="flex items-center gap-1 text-[11px]">
                                                <button
                                                    type="button"
                                                    onClick={handleExpandAllQuestions}
                                                    className="text-primary-600 dark:text-primary-400 hover:underline font-semibold"
                                                >
                                                    Expand All
                                                </button>
                                                <span className="text-slate-400">•</span>
                                                <button
                                                    type="button"
                                                    onClick={handleCollapseAllQuestions}
                                                    className="text-slate-500 hover:underline font-semibold"
                                                >
                                                    Collapse All
                                                </button>
                                            </div>
                                        </div>

                                        <div className="flex items-center gap-2">
                                            <button
                                                type="button"
                                                onClick={handleAddQuestionManual}
                                                className="py-1.5 px-3 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 rounded-xl text-xs font-bold transition flex items-center gap-1.5 border border-slate-200 dark:border-slate-700 shadow-xs"
                                            >
                                                <Plus className="w-3.5 h-3.5" />
                                                Add Manually
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => setShowAiAddPanel(!showAiAddPanel)}
                                                className={`py-1.5 px-3 rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-xs ${
                                                    showAiAddPanel
                                                        ? 'bg-indigo-600 text-white'
                                                        : 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-700 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/60'
                                                }`}
                                            >
                                                <Sparkles className="w-3.5 h-3.5" />
                                                Add with AI
                                            </button>
                                        </div>
                                    </div>

                                    {/* AI Add More Questions Sub-panel */}
                                    {showAiAddPanel && (
                                        <div className="bg-gradient-to-br from-indigo-500/10 via-purple-500/10 to-indigo-500/5 dark:from-indigo-950/40 dark:via-purple-950/30 dark:to-slate-900 border border-indigo-200 dark:border-indigo-800/80 rounded-2xl p-4 space-y-3 animate-fadeIn">
                                            <div className="flex items-center justify-between">
                                                <div className="flex items-center gap-2">
                                                    <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                                                    <h5 className="text-xs font-bold text-indigo-950 dark:text-indigo-200">
                                                        Generate & Append More Questions with AI
                                                    </h5>
                                                </div>
                                                <button
                                                    type="button"
                                                    onClick={() => setShowAiAddPanel(false)}
                                                    className="text-slate-400 hover:text-slate-600 text-xs"
                                                >
                                                    ✕
                                                </button>
                                            </div>

                                            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                                                <div className="sm:col-span-1">
                                                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                                                        Topic / Specific Focus
                                                    </label>
                                                    <input
                                                        type="text"
                                                        value={aiMoreKeywords}
                                                        onChange={(e) => setAiMoreKeywords(e.target.value)}
                                                        placeholder="e.g. Oxidation reactions, Mechanism"
                                                        className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-3 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                                                    />
                                                </div>
                                                <div>
                                                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                                                        Number of Questions
                                                    </label>
                                                    <input
                                                        type="number"
                                                        min="1"
                                                        max="10"
                                                        value={aiMoreCount}
                                                        onChange={(e) => setAiMoreCount(e.target.value)}
                                                        className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                                                    />
                                                </div>
                                                <div>
                                                    <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                                                        Difficulty
                                                    </label>
                                                    <select
                                                        value={aiMoreDifficulty}
                                                        onChange={(e) => setAiMoreDifficulty(e.target.value)}
                                                        className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-indigo-500"
                                                    >
                                                        <option value="easy">Easy</option>
                                                        <option value="medium">Medium</option>
                                                        <option value="hard">Hard</option>
                                                    </select>
                                                </div>
                                            </div>

                                            <button
                                                type="button"
                                                onClick={handleAddMoreWithAI}
                                                disabled={isGeneratingMoreAI}
                                                className="w-full py-2 bg-indigo-600 hover:bg-indigo-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 shadow-sm"
                                            >
                                                <Sparkles className={`w-3.5 h-3.5 ${isGeneratingMoreAI ? 'animate-spin' : ''}`} />
                                                {isGeneratingMoreAI ? 'Generating New Questions...' : `Generate & Add ${aiMoreCount} Questions`}
                                            </button>
                                        </div>
                                    )}

                                    {/* Questions Cards List */}
                                    <div className="space-y-3.5">
                                        {editFormData.questions.map((q, qIdx) => {
                                            const isExpanded = expandedQuestionIndices.has(qIdx);
                                            const isImproving = aiImprovingQuestionIdx === qIdx;

                                            return (
                                                <div
                                                    key={`q-${qIdx}`}
                                                    className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl overflow-hidden shadow-xs transition hover:border-slate-300 dark:hover:border-slate-700"
                                                >
                                                    {/* Question Card Header */}
                                                    <div 
                                                        className="p-3.5 flex items-center justify-between gap-3 bg-slate-50/70 dark:bg-slate-800/40 cursor-pointer select-none"
                                                        onClick={() => toggleQuestionExpanded(qIdx)}
                                                    >
                                                        <div className="flex items-center gap-2.5 flex-1 min-w-0">
                                                            <span className="w-7 h-7 rounded-lg bg-primary-600 text-white text-xs font-extrabold flex items-center justify-center shrink-0">
                                                                {qIdx + 1}
                                                            </span>
                                                            <div className="truncate text-xs font-bold text-slate-800 dark:text-slate-200 flex-1">
                                                                {q.question ? (
                                                                    <span className="truncate">{q.question}</span>
                                                                ) : (
                                                                    <span className="text-amber-500 italic">Empty Question Prompt</span>
                                                                )}
                                                            </div>
                                                            <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full border shrink-0 ${
                                                                q.isMock
                                                                    ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/60'
                                                                    : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60'
                                                            }`}>
                                                                {q.isMock ? '📝 Mock' : '🏛️ Official'}
                                                            </span>
                                                            <span className="text-[10px] font-bold uppercase px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border border-emerald-200 dark:border-emerald-800/60 shrink-0">
                                                                Ans: {q.correctOption}
                                                            </span>
                                                        </div>

                                                        <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                                                            <button
                                                                type="button"
                                                                onClick={() => handleMoveQuestion(qIdx, qIdx - 1)}
                                                                disabled={qIdx === 0}
                                                                className="p-1 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30 rounded text-slate-500 transition"
                                                                title="Move Up"
                                                            >
                                                                <ArrowUp className="w-3.5 h-3.5" />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => handleMoveQuestion(qIdx, qIdx + 1)}
                                                                disabled={qIdx === editFormData.questions.length - 1}
                                                                className="p-1 hover:bg-slate-200 dark:hover:bg-slate-700 disabled:opacity-30 rounded text-slate-500 transition"
                                                                title="Move Down"
                                                            >
                                                                <ArrowDown className="w-3.5 h-3.5" />
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => toggleQuestionExpanded(qIdx)}
                                                                className="p-1 hover:bg-slate-200 dark:hover:bg-slate-700 rounded text-slate-500 transition"
                                                                title={isExpanded ? 'Collapse' : 'Expand'}
                                                            >
                                                                {isExpanded ? <ChevronUp className="w-4 h-4" /> : <ChevronDown className="w-4 h-4" />}
                                                            </button>
                                                            <button
                                                                type="button"
                                                                onClick={() => handleDeleteQuestion(qIdx)}
                                                                className="p-1 hover:bg-rose-50 hover:text-rose-600 rounded text-slate-400 transition"
                                                                title="Delete Question"
                                                            >
                                                                <Trash2 className="w-3.5 h-3.5" />
                                                            </button>
                                                        </div>
                                                    </div>

                                                    {/* Question Card Expanded Body */}
                                                    {isExpanded && (
                                                        <div className="p-4 space-y-4 border-t border-slate-100 dark:border-slate-800">
                                                            {/* Question Prompt */}
                                                            <div className="space-y-1.5">
                                                                <div className="flex items-center justify-between">
                                                                    <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                                                                        Question Prompt <span className="text-rose-500">*</span>
                                                                    </label>
                                                                    <button
                                                                        type="button"
                                                                        onClick={() => handleImproveQuestionWithAI(qIdx)}
                                                                        disabled={isImproving}
                                                                        className="text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:text-indigo-800 dark:hover:text-indigo-300 flex items-center gap-1 disabled:opacity-50"
                                                                    >
                                                                        <Sparkles className={`w-3 h-3 ${isImproving ? 'animate-spin' : ''}`} />
                                                                        {isImproving ? 'Polishing with AI...' : 'Rephrase with AI'}
                                                                    </button>
                                                                </div>
                                                                <textarea
                                                                    rows={2}
                                                                    value={q.question}
                                                                    onChange={(e) => handleUpdateQuestionField(qIdx, 'question', e.target.value)}
                                                                    placeholder="Enter question text. LaTeX ($E = mc^2$) and Chemistry ($\ce{H2O}$) formulas supported."
                                                                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-primary-500 font-sans leading-relaxed"
                                                                />
                                                                {/* Live Math Preview */}
                                                                {q.question && (
                                                                    <div className="p-2 bg-slate-100/60 dark:bg-slate-800/40 rounded-xl border border-slate-200/80 dark:border-slate-700/60 text-xs">
                                                                        <span className="text-[10px] font-bold uppercase text-slate-400 block mb-1">Preview:</span>
                                                                        <MathRenderer content={q.question} />
                                                                    </div>
                                                                )}
                                                            </div>

                                                            {/* Options Grid (A, B, C, D) */}
                                                            <div className="space-y-2">
                                                                <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block">
                                                                    Options & Correct Answer Selection:
                                                                </label>
                                                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                                                                    {q.options.map((opt) => {
                                                                        const isCorrect = q.correctOption === opt.key;
                                                                        return (
                                                                            <div
                                                                                key={opt.key}
                                                                                className={`p-2.5 rounded-xl border transition ${
                                                                                    isCorrect
                                                                                        ? 'bg-emerald-50/50 dark:bg-emerald-950/20 border-emerald-400 dark:border-emerald-600/60'
                                                                                        : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-700'
                                                                                }`}
                                                                            >
                                                                                <div className="flex items-center justify-between mb-1.5">
                                                                                    <span className="font-mono font-extrabold text-xs text-slate-700 dark:text-slate-300">
                                                                                        Choice {opt.key}
                                                                                    </span>
                                                                                    <button
                                                                                        type="button"
                                                                                        onClick={() => handleSetCorrectOption(qIdx, opt.key)}
                                                                                        className={`text-[10px] font-bold px-2 py-0.5 rounded-full transition flex items-center gap-1 ${
                                                                                            isCorrect
                                                                                                ? 'bg-emerald-600 text-white shadow-xs'
                                                                                                : 'bg-slate-200 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-300'
                                                                                        }`}
                                                                                    >
                                                                                        {isCorrect ? '✓ Correct Answer' : 'Mark Correct'}
                                                                                    </button>
                                                                                </div>
                                                                                <input
                                                                                    type="text"
                                                                                    value={opt.text}
                                                                                    onChange={(e) => handleUpdateOptionText(qIdx, opt.key, e.target.value)}
                                                                                    placeholder={`Text for Option ${opt.key}`}
                                                                                    className="w-full bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-primary-500"
                                                                                />
                                                                                {opt.text && (
                                                                                    <div className="mt-1 text-xs text-slate-600 dark:text-slate-300 px-1">
                                                                                        <MathRenderer content={opt.text} inline />
                                                                                    </div>
                                                                                )}
                                                                            </div>
                                                                        );
                                                                    })}
                                                                </div>
                                                            </div>

                                                            {/* Explanation */}
                                                            <div className="space-y-1">
                                                                <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block">
                                                                    Explanation (Why the correct option is right):
                                                                </label>
                                                                <textarea
                                                                    rows={2}
                                                                    value={q.explanation}
                                                                    onChange={(e) => handleUpdateQuestionField(qIdx, 'explanation', e.target.value)}
                                                                    placeholder="Detailed explanation of the solution..."
                                                                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl p-2.5 text-xs text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-primary-500"
                                                                />
                                                                {q.explanation && (
                                                                    <div className="p-2 bg-amber-50/50 dark:bg-amber-950/20 rounded-xl border border-amber-200 dark:border-amber-800/40 text-xs">
                                                                        <span className="text-[10px] font-bold text-amber-600 dark:text-amber-400 uppercase block mb-0.5">Explanation Preview:</span>
                                                                        <MathRenderer content={q.explanation} inline />
                                                                    </div>
                                                                )}
                                                            </div>

                                                            {/* Authenticity & Web Source Settings */}
                                                            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 p-3 bg-slate-50 dark:bg-slate-950/60 rounded-xl border border-slate-200 dark:border-slate-800">
                                                                <div>
                                                                    <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 block mb-1">
                                                                        Question Classification
                                                                    </label>
                                                                    <div className="flex items-center gap-2">
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => handleUpdateQuestionField(qIdx, 'isMock', false)}
                                                                            className={`flex-1 py-1.5 px-2.5 rounded-lg text-xs font-bold border transition flex items-center justify-center gap-1.5 ${
                                                                                !q.isMock
                                                                                    ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-300 dark:border-emerald-700 shadow-xs'
                                                                                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                                                                            }`}
                                                                        >
                                                                            <span>🏛️ Official PYQ</span>
                                                                        </button>
                                                                        <button
                                                                            type="button"
                                                                            onClick={() => handleUpdateQuestionField(qIdx, 'isMock', true)}
                                                                            className={`flex-1 py-1.5 px-2.5 rounded-lg text-xs font-bold border transition flex items-center justify-center gap-1.5 ${
                                                                                q.isMock
                                                                                    ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-300 dark:border-amber-700 shadow-xs'
                                                                                    : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-400 border-slate-200 dark:border-slate-700 hover:bg-slate-100'
                                                                            }`}
                                                                        >
                                                                            <span>📝 Mock / Practice</span>
                                                                        </button>
                                                                    </div>
                                                                </div>
                                                                 <div>
                                                                    <div className="flex items-center justify-between mb-1">
                                                                        <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                                                                            Web Source / Citation Link
                                                                        </label>
                                                                        {q.webSource && (/^https?:\/\//i.test(q.webSource) || q.webSource.includes('.')) && (
                                                                            <a
                                                                                href={q.webSource.startsWith('http') ? q.webSource : `https://${q.webSource}`}
                                                                                target="_blank"
                                                                                rel="noopener noreferrer"
                                                                                className="text-[10px] text-sky-600 dark:text-sky-400 hover:underline flex items-center gap-0.5 font-medium"
                                                                            >
                                                                                <span>Verify Link</span>
                                                                                <ExternalLink className="w-2.5 h-2.5" />
                                                                            </a>
                                                                        )}
                                                                    </div>
                                                                    <div className="relative">
                                                                        <Globe className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400" />
                                                                        <input
                                                                            type="text"
                                                                            value={q.webSource || ''}
                                                                            onChange={(e) => handleUpdateQuestionField(qIdx, 'webSource', e.target.value)}
                                                                            placeholder="e.g. https://gateoverflow.in/..., https://pseb.ac.in/..."
                                                                            className="w-full pl-8 pr-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 rounded-lg text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-primary-500 font-mono"
                                                                        />
                                                                    </div>
                                                                </div>
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            </div>

                            {/* Footer */}
                            <div className="px-6 py-4 border-t border-slate-200 dark:border-slate-800 bg-slate-50/80 dark:bg-slate-900/80 flex items-center justify-between gap-3">
                                <div className="text-xs text-slate-500">
                                    <span className="font-bold text-slate-800 dark:text-slate-200">{editFormData.questions.length} Questions</span>
                                    <span className="mx-1.5">•</span>
                                    <span>{editFormData.timeLimitMinutes} Mins</span>
                                    <span className="mx-1.5">•</span>
                                    <span className="capitalize">{editFormData.difficulty}</span>
                                </div>

                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setEditingQuiz(null)}
                                        className="py-2 px-4 min-h-[44px] bg-white dark:bg-slate-800 hover:bg-slate-100 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-semibold border border-slate-300 dark:border-slate-700 transition"
                                    >
                                        Cancel
                                    </button>
                                    <button
                                        type="button"
                                        onClick={handleSaveEditedQuiz}
                                        disabled={isSavingEdit}
                                        className="py-2 px-5 min-h-[44px] bg-primary-600 hover:bg-primary-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition flex items-center gap-1.5 shadow-sm"
                                    >
                                        {isSavingEdit ? (
                                            <>
                                                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                                                Saving Changes...
                                            </>
                                        ) : (
                                            'Save Quiz Changes'
                                        )}
                                    </button>
                                </div>
                            </div>
                        </div>
                    </div>
                )}

                {/* MODAL 1: CREATE AI QUIZ (FOR STAFF) */}
                {showCreateModal && (
                    <div
                        className="fixed inset-0 z-[9999] bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
                        onClick={() => setShowCreateModal(false)}
                    >
                        <div
                            className={`bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl w-full p-5 sm:p-6 space-y-4 shadow-2xl text-left my-auto transition-all ${
                                generatedQuestions.length > 0 ? 'max-w-4xl max-h-[92vh] flex flex-col overflow-y-auto' : 'max-w-2xl max-h-[90vh] overflow-y-auto'
                            }`}
                            onClick={(e) => e.stopPropagation()}
                        >
                            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3 flex-shrink-0">
                                <div className="flex items-center gap-2">
                                    <div className="w-8 h-8 rounded-xl bg-primary-100 dark:bg-primary-950/60 text-primary-600 dark:text-primary-400 flex items-center justify-center font-bold">
                                        <Sparkles className="w-4 h-4" />
                                    </div>
                                    <div>
                                        <h3 className="font-bold text-base text-slate-900 dark:text-white">
                                            {generatedQuestions.length > 0 ? 'Interactive Quiz Preview & Palette' : 'Generate AI Quiz with Authentic PYQs'}
                                        </h3>
                                        <p className="text-xs text-slate-500">
                                            {generatedQuestions.length > 0 
                                                ? 'Review questions in draft mode before publishing to students.' 
                                                : 'Select multiple exams & years with strict authenticity guarantee.'}
                                        </p>
                                    </div>
                                </div>
                                <button
                                    onClick={() => setShowCreateModal(false)}
                                    className="p-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 rounded-xl transition"
                                >
                                    ✕
                                </button>
                            </div>

                            {/* 1. SELECTION FORM (when no questions generated yet) */}
                            {generatedQuestions.length === 0 ? (
                                <div className="space-y-4">
                                    {/* Live AI Model Availability Status Banner */}
                                    <div className={`flex items-center justify-between gap-2 px-3 py-2 rounded-xl border text-xs ${
                                        isCheckingAI || aiStatus === 'checking'
                                            ? 'bg-slate-50 dark:bg-slate-950/60 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300'
                                            : aiStatus === 'available'
                                            ? 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-800/60 text-emerald-800 dark:text-emerald-300'
                                            : 'bg-rose-50/80 dark:bg-rose-950/30 border-rose-200 dark:border-rose-800/60 text-rose-800 dark:text-rose-300'
                                    }`}>
                                        <div className="flex items-center gap-2 min-w-0">
                                            <span className={`w-2 h-2 rounded-full shrink-0 ${
                                                isCheckingAI || aiStatus === 'checking'
                                                    ? 'bg-amber-400 animate-pulse'
                                                    : aiStatus === 'available'
                                                    ? 'bg-emerald-500'
                                                    : 'bg-rose-500'
                                            }`} />
                                            <span className="font-semibold truncate">
                                                {isCheckingAI || aiStatus === 'checking'
                                                    ? 'Checking AI model availability...'
                                                    : aiStatus === 'available'
                                                    ? `AI Model Available (${aiProvider}: ${aiModel})`
                                                    : (aiStatusMessage || 'AI Model Unavailable — Check API keys or network')}
                                            </span>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => checkModelAvailability(true)}
                                            disabled={isCheckingAI}
                                            className="px-2 py-0.5 rounded-lg bg-white/80 dark:bg-slate-800 border border-current/20 text-[10px] font-bold hover:opacity-80 transition shrink-0 flex items-center gap-1"
                                        >
                                            <RefreshCw className={`w-3 h-3 ${isCheckingAI ? 'animate-spin' : ''}`} />
                                            Re-check
                                        </button>
                                    </div>

                                    <div>
                                        <label className="block text-xs font-bold text-slate-700 dark:text-slate-300 mb-1">
                                            Topic / Subject / Chapter <span className="text-rose-500">*</span>
                                        </label>
                                        <input
                                            type="text"
                                            value={keywords}
                                            onChange={(e) => setKeywords(e.target.value)}
                                            placeholder="e.g. Computer Science Architecture, Pipelining, Cache Memory"
                                            className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2 text-xs font-semibold text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-primary-500"
                                        />
                                    </div>

                                    {/* Multi-Exam and Multi-Year Selector */}
                                    <ExamYearSelector
                                        selectedExams={selectedExams}
                                        onChangeExams={setSelectedExams}
                                        selectedYears={selectedYears}
                                        onChangeYears={setSelectedYears}
                                        topic={keywords}
                                    />

                                    {/* Question Types Checkboxes */}
                                    <div className="space-y-2">
                                        <div className="flex items-center justify-between">
                                            <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300">
                                                Question Types (Select one or more)
                                            </label>
                                            <span className="text-[10px] text-slate-400">
                                                {selectedQuestionTypes.length} selected
                                            </span>
                                        </div>
                                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                                            {[
                                                { id: 'mcq', label: 'Multiple Choice (MCQ)', desc: '4 options (A–D)' },
                                                { id: 'fill_in_the_blank', label: 'Fill in the Blank / NAT', desc: 'Numerical or short text' },
                                                { id: 'true_false', label: 'True / False', desc: '2 options (True/False)' }
                                            ].map((qt) => {
                                                const checked = selectedQuestionTypes.includes(qt.id);
                                                return (
                                                    <label
                                                        key={qt.id}
                                                        className={`flex items-start gap-2.5 p-2.5 rounded-xl border cursor-pointer transition select-none ${
                                                            checked
                                                                ? 'bg-primary-50/80 dark:bg-primary-950/40 border-primary-400 dark:border-primary-700 text-primary-900 dark:text-primary-200'
                                                                : 'bg-slate-50 dark:bg-slate-950 border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-400 hover:border-slate-300 dark:hover:border-slate-700'
                                                        }`}
                                                    >
                                                        <input
                                                            type="checkbox"
                                                            checked={checked}
                                                            onChange={() => toggleQuestionType(qt.id)}
                                                            className="mt-0.5 h-3.5 w-3.5 rounded border-slate-300 text-primary-600 focus:ring-primary-500 cursor-pointer"
                                                        />
                                                        <div className="min-w-0">
                                                            <div className="text-xs font-bold leading-tight">{qt.label}</div>
                                                            <div className="text-[10px] opacity-75 mt-0.5">{qt.desc}</div>
                                                        </div>
                                                    </label>
                                                );
                                            })}
                                        </div>
                                    </div>

                                    {/* Manual Grounding Source / Domain */}
                                    <div>
                                        <div className="flex items-center justify-between mb-1">
                                            <label className="text-xs font-bold text-slate-700 dark:text-slate-300">
                                                Web Source, Domain, or Search Target <span className="text-[11px] font-normal text-slate-400">(Optional)</span>
                                            </label>
                                            <span className="text-[10px] text-slate-400">e.g. geeksforgeeks.org, gateoverflow, or direct URL</span>
                                        </div>
                                        <input
                                            type="text"
                                            value={customSource}
                                            onChange={(e) => setCustomSource(e.target.value)}
                                            placeholder="e.g. geeksforgeeks.org, gateoverflow, or https://... quiz link"
                                            className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-3.5 py-2 text-xs font-mono text-slate-900 dark:text-white placeholder-slate-400 focus:outline-none focus:border-primary-500"
                                        />
                                        <p className="text-[10px] text-slate-400 dark:text-slate-500 mt-1">
                                            Enter a specific article URL, a domain (e.g. geeksforgeeks.org) to auto-search on that portal, or leave blank to search automatically across archives.
                                        </p>
                                    </div>

                                    {/* Strict Authenticity Notice Banner */}
                                    {noQuestionsNotice && (
                                        <div className="p-4 rounded-2xl bg-amber-500/10 dark:bg-amber-950/20 border border-amber-300 dark:border-amber-800/60 text-xs space-y-2.5 animate-in fade-in duration-200">
                                            <div className="flex items-center gap-2 font-bold text-amber-800 dark:text-amber-300 text-sm">
                                                <span>🛡️ Strict Authenticity Guard</span>
                                            </div>
                                            <p className="text-slate-800 dark:text-slate-200 font-medium leading-relaxed">
                                                {noQuestionsNotice.message}
                                            </p>
                                            {noQuestionsNotice.reason && (
                                                <p className="text-slate-600 dark:text-slate-400 text-[11px] leading-relaxed">
                                                    {noQuestionsNotice.reason}
                                                </p>
                                            )}
                                            {noQuestionsNotice.availableYears?.length > 0 && (
                                                <div className="space-y-1 pt-1">
                                                    <span className="font-semibold text-slate-600 dark:text-slate-400 block text-[11px]">
                                                        Available authentic years in Question Bank:
                                                    </span>
                                                    <div className="flex flex-wrap gap-1.5">
                                                        {noQuestionsNotice.availableYears.map(yr => (
                                                            <button
                                                                key={yr}
                                                                type="button"
                                                                onClick={() => {
                                                                    setSelectedYears([yr]);
                                                                    setNoQuestionsNotice(null);
                                                                }}
                                                                className="px-2.5 py-1 rounded-lg bg-amber-100 dark:bg-amber-900/40 text-amber-900 dark:text-amber-200 hover:bg-amber-200 font-mono font-bold text-xs transition"
                                                            >
                                                                {yr} ↵
                                                            </button>
                                                        ))}
                                                    </div>
                                                </div>
                                            )}
                                            {noQuestionsNotice.relatedExams?.length > 0 && (
                                                <div className="space-y-1 pt-1">
                                                    <span className="font-semibold text-slate-600 dark:text-slate-400 block text-[11px]">
                                                        Related exams with overlapping syllabus:
                                                    </span>
                                                    <div className="flex flex-wrap gap-1.5">
                                                        {noQuestionsNotice.relatedExams.map(ex => (
                                                            <button
                                                                key={ex.name}
                                                                type="button"
                                                                onClick={() => {
                                                                    if (!selectedExams.includes(ex.name)) {
                                                                        setSelectedExams(prev => [...prev, ex.name]);
                                                                    }
                                                                    setNoQuestionsNotice(null);
                                                                }}
                                                                className="px-2.5 py-1 rounded-lg bg-indigo-50 dark:bg-indigo-950 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100 font-bold text-xs border border-indigo-200 dark:border-indigo-800 transition"
                                                            >
                                                                + {ex.name}
                                                            </button>
                                                        ))}
                                                    </div>
                                                </div>
                                            )}
                                        </div>
                                    )}

                                    <div className="grid grid-cols-4 gap-2.5">
                                        <div>
                                            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                                                Difficulty
                                            </label>
                                            <select
                                                value={difficulty}
                                                onChange={(e) => setDifficulty(e.target.value)}
                                                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-2 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-primary-500"
                                            >
                                                <option value="easy">Easy</option>
                                                <option value="medium">Medium</option>
                                                <option value="hard">Hard</option>
                                                <option value="mixed">Mixed</option>
                                            </select>
                                        </div>
                                        <div>
                                            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                                                Questions
                                            </label>
                                            <input
                                                type="number"
                                                min="1"
                                                max="30"
                                                value={questionCount}
                                                onChange={(e) => setQuestionCount(e.target.value)}
                                                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-2 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-primary-500"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                                                Time (Mins)
                                            </label>
                                            <input
                                                type="number"
                                                min="1"
                                                max="120"
                                                value={timeLimitMinutes}
                                                onChange={(e) => setTimeLimitMinutes(e.target.value)}
                                                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-2 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-primary-500"
                                            />
                                        </div>
                                        <div>
                                            <label className="block text-[11px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                                                Max Attempts
                                            </label>
                                            <input
                                                type="number"
                                                min="1"
                                                max="20"
                                                value={maxAttemptsInput}
                                                onChange={(e) => setMaxAttemptsInput(e.target.value)}
                                                className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-300 dark:border-slate-700 rounded-xl px-2 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-primary-500"
                                            />
                                        </div>
                                    </div>

                                    {/* Link Office & Cloud Reference Materials */}
                                    <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-2">
                                        <div className="flex flex-wrap items-center justify-between gap-2">
                                            <span className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                                                <Link2 className="w-3.5 h-3.5 text-indigo-500" />
                                                Link Office &amp; Cloud Reference Files (Optional)
                                            </span>
                                            <button
                                                type="button"
                                                onClick={() => setLinkPickerTarget('create')}
                                                className="px-2.5 py-1.5 min-h-[34px] rounded-xl bg-white dark:bg-slate-900 border border-indigo-200 dark:border-indigo-800 text-[11px] font-bold text-indigo-600 dark:text-indigo-400 hover:bg-indigo-50 transition flex items-center gap-1"
                                            >
                                                <Link2 className="w-3 h-3" /> Browse &amp; Link Files
                                            </button>
                                        </div>
                                        {createLinkedFiles.length > 0 && (
                                            <div className="flex flex-wrap gap-1.5">
                                                {createLinkedFiles.map((rf) => (
                                                    <span
                                                        key={`c-${rf.source || 'doc'}-${rf.id}`}
                                                        className="inline-flex items-center gap-1.5 px-2 py-1 rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-[11px] text-slate-700 dark:text-slate-200"
                                                    >
                                                        <FileText className="w-3 h-3 text-indigo-500 shrink-0" />
                                                        <span className="max-w-[160px] truncate">{rf.name || rf.title}</span>
                                                        <button
                                                            type="button"
                                                            onClick={() => setCreateLinkedFiles(prev => prev.filter(item => item.id !== rf.id))}
                                                            className="text-slate-400 hover:text-rose-500"
                                                        >
                                                            <X className="w-3 h-3" />
                                                        </button>
                                                    </span>
                                                ))}
                                            </div>
                                        )}
                                    </div>

                                    <button
                                        type="button"
                                        onClick={handleGenerateAI}
                                        disabled={isGenerating || !keywords.trim()}
                                        className="w-full py-2.5 min-h-[44px] bg-primary-600 hover:bg-primary-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 shadow-sm"
                                    >
                                        <Sparkles className={`w-4 h-4 ${isGenerating ? 'animate-spin' : ''}`} />
                                        {isGenerating ? 'Generating Authentic Questions...' : 'Generate Questions with AI'}
                                    </button>
                                </div>
                            ) : (
                                /* 2. INTERACTIVE QUIZ PREVIEW PALETTE (Draft mode by default) */
                                <div className="space-y-4">
                                    <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-3 bg-slate-50 dark:bg-slate-950/70 rounded-2xl border border-slate-200 dark:border-slate-800">
                                        <div className="flex-1">
                                            <label className="block text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                                                Quiz Title
                                            </label>
                                            <input
                                                type="text"
                                                value={quizTitle}
                                                onChange={(e) => setQuizTitle(e.target.value)}
                                                className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-3 py-1.5 text-xs font-bold text-slate-900 dark:text-white focus:outline-none focus:border-primary-500"
                                            />
                                        </div>
                                        <div className="flex items-center gap-2 shrink-0">
                                            <button
                                                type="button"
                                                onClick={() => setLinkPickerTarget('create')}
                                                className="px-3 py-2 min-h-[38px] bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200 dark:border-indigo-800 hover:bg-indigo-100 text-indigo-700 dark:text-indigo-300 rounded-xl text-xs font-bold transition flex items-center gap-1"
                                            >
                                                <Link2 className="w-3.5 h-3.5" />
                                                Refs ({createLinkedFiles.length})
                                            </button>
                                            <button
                                                type="button"
                                                onClick={() => {
                                                    setGeneratedQuestions([]);
                                                    setNoQuestionsNotice(null);
                                                }}
                                                className="px-3 py-2 min-h-[38px] bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold transition"
                                            >
                                                ← Re-generate
                                            </button>
                                        </div>
                                    </div>

                                    <QuizPreviewPalette
                                        questions={generatedQuestions}
                                        onUpdateQuestion={(updatedQ, idx) => {
                                            setGeneratedQuestions(prev => {
                                                const next = [...prev];
                                                next[idx] = updatedQ;
                                                return next;
                                            });
                                        }}
                                        onDeleteQuestion={(idx) => {
                                            setGeneratedQuestions(prev => prev.filter((_, i) => i !== idx));
                                        }}
                                        onSaveDraft={() => handleSaveGeneratedQuiz('draft')}
                                        onPublish={() => {
                                            if (!quizTitle.trim()) {
                                                toast.error('Please enter a quiz title first');
                                                return;
                                            }
                                            setPublishConfirmData({
                                                type: 'new',
                                                title: quizTitle.trim(),
                                                questionCount: generatedQuestions.length,
                                                timeLimitMinutes,
                                                maxAttempts: maxAttemptsInput
                                            });
                                            setShowPublishConfirmModal(true);
                                        }}
                                        isSaving={isSaving}
                                        source={generationSource}
                                    />
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {/* MODAL 2: ASSIGN QUIZ (TO CLASSES, GROUPS, AND/OR STUDENTS) */}
                {assignQuizTargets.length > 0 && (
                    <div
                        className="fixed inset-0 z-[9999] bg-black/50 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
                        onClick={() => setAssignQuizTargets([])}
                    >
                        <div
                            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-2xl w-full p-5 sm:p-6 space-y-4 shadow-2xl text-left my-auto max-h-[92vh] flex flex-col"
                            onClick={(e) => e.stopPropagation()}
                        >
                            {/* Modal Header & Quiz Selection */}
                            <div className="flex items-start justify-between border-b border-slate-100 dark:border-slate-800 pb-3 flex-shrink-0">
                                <div className="space-y-1">
                                    <div className="flex items-center gap-2">
                                        <Users className="w-5 h-5 text-primary-600" />
                                        <h3 className="font-bold text-base text-slate-900 dark:text-white">
                                            Assign Quiz {assignQuizTargets.length > 1 ? `(${assignQuizTargets.length} Quizzes Selected)` : ''}
                                        </h3>
                                    </div>
                                    <p className="text-xs text-slate-500">
                                        Assign selected quiz(zes) to multiple classes, groups, or individual students.
                                    </p>
                                </div>
                                <button
                                    onClick={() => setAssignQuizTargets([])}
                                    className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 rounded-lg transition"
                                >
                                    <X className="w-5 h-5" />
                                </button>
                            </div>

                            {/* Quizzes to Assign (Pills + Search/Add) */}
                            <div className="bg-slate-50 dark:bg-slate-950/70 p-3 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-2 flex-shrink-0">
                                <div className="flex items-center justify-between">
                                    <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400 uppercase tracking-wider">
                                        Quizzes to Assign ({assignQuizTargets.length})
                                    </label>
                                    {quizzes.length > assignQuizTargets.length && (
                                        <span className="text-[11px] text-slate-400">
                                            Add more quizzes below
                                        </span>
                                    )}
                                </div>
                                <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto custom-scrollbar">
                                    {assignQuizTargets.map(q => (
                                        <span
                                            key={q.id}
                                            className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-white dark:bg-slate-900 border border-primary-200 dark:border-primary-800 text-xs font-semibold text-primary-700 dark:text-primary-300 shadow-xs"
                                        >
                                            <span className="font-mono text-[10px] text-primary-500">{q.code}</span>
                                            <span className="truncate max-w-[180px]">{q.title}</span>
                                            {assignQuizTargets.length > 1 && (
                                                <button
                                                    type="button"
                                                    onClick={() => handleRemoveQuizFromAssignTargets(q.id)}
                                                    className="p-0.5 hover:bg-rose-100 dark:hover:bg-rose-950/60 text-slate-400 hover:text-rose-600 rounded"
                                                    title="Remove from batch"
                                                >
                                                    <X className="w-3 h-3" />
                                                </button>
                                            )}
                                        </span>
                                    ))}
                                </div>

                                {/* Add more quizzes picker if multiple available */}
                                {quizzes.filter(q => !assignQuizTargets.some(t => t.id === q.id)).length > 0 && (
                                    <div className="flex items-center gap-2 pt-1">
                                        <select
                                            value=""
                                            onChange={(e) => {
                                                const found = quizzes.find(q => q.id === e.target.value);
                                                if (found) handleAddQuizToAssignTargets(found);
                                            }}
                                            className="w-full bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-xs text-slate-700 dark:text-slate-300 focus:outline-none focus:border-primary-500"
                                        >
                                            <option value="">+ Add another quiz to this assignment...</option>
                                            {quizzes
                                                .filter(q => !assignQuizTargets.some(t => t.id === q.id))
                                                .map(q => (
                                                    <option key={q.id} value={q.id}>
                                                        {q.code} - {q.title} ({q.totalQuestions}Q)
                                                    </option>
                                                ))}
                                        </select>
                                    </div>
                                )}
                            </div>

                            {/* Scope Selector Tabs */}
                            <div className="flex items-center bg-slate-100 dark:bg-slate-800/80 p-1 rounded-2xl border border-slate-200 dark:border-slate-700 flex-shrink-0">
                                {[
                                    { id: 'class', label: 'Entire Classes', count: selectedAssignClasses.length },
                                    { id: 'group', label: 'Student Groups', count: selectedAssignGroups.length },
                                    { id: 'student', label: 'Specific Students', count: selectedAssignStudents.length }
                                ].map(tab => (
                                    <button
                                        key={tab.id}
                                        type="button"
                                        onClick={() => setAssignTargetType(tab.id)}
                                        className={`flex-1 py-2 px-3 rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 ${
                                            assignTargetType === tab.id
                                                ? 'bg-white dark:bg-slate-900 text-primary-600 dark:text-primary-400 shadow-sm'
                                                : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                                        }`}
                                    >
                                        <span>{tab.label}</span>
                                        {tab.count > 0 && (
                                            <span className="px-1.5 py-0.2 rounded-full text-[10px] bg-primary-100 dark:bg-primary-950 text-primary-700 dark:text-primary-300">
                                                {tab.count}
                                            </span>
                                        )}
                                    </button>
                                ))}
                            </div>

                            {/* TAB 1: ENTIRE CLASSES */}
                            {assignTargetType === 'class' && (() => {
                                const classSearchQuery = assignClassSearch.toLowerCase().trim();
                                const visibleClasses = classList.filter(c => {
                                    const isChecked = selectedAssignClasses.includes(c.id);
                                    if (isChecked) return true; // checked items always visible on top
                                    if (!classSearchQuery) return true;
                                    const name = (c.name || '').toLowerCase();
                                    const sec = (c.section || '').toLowerCase();
                                    const grade = String(c.gradeLevel || '').toLowerCase();
                                    return name.includes(classSearchQuery) || sec.includes(classSearchQuery) || grade.includes(classSearchQuery);
                                });

                                const sortedClasses = [...visibleClasses].sort((a, b) => {
                                    const aChecked = selectedAssignClasses.includes(a.id);
                                    const bChecked = selectedAssignClasses.includes(b.id);
                                    if (aChecked && !bChecked) return -1;
                                    if (!aChecked && bChecked) return 1;
                                    return (classOriginalIndexMap.get(a.id) ?? 0) - (classOriginalIndexMap.get(b.id) ?? 0);
                                });

                                return (
                                    <div className="space-y-2.5 flex-1 min-h-0 flex flex-col">
                                        {/* Search & Actions */}
                                        <div className="flex items-center gap-2 flex-shrink-0">
                                            <div className="relative flex-1">
                                                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                                                <input
                                                    type="text"
                                                    value={assignClassSearch}
                                                    onChange={(e) => setAssignClassSearch(e.target.value)}
                                                    placeholder="Search classes by name, section, or grade..."
                                                    className="w-full pl-8.5 pr-3 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:border-primary-500"
                                                />
                                            </div>
                                            {sortedClasses.length > 0 && (
                                                <div className="flex items-center gap-1.5">
                                                    <button
                                                        type="button"
                                                        onClick={() => handleSelectAllFilteredClasses(sortedClasses)}
                                                        className="px-2.5 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 rounded-xl text-[11px] font-bold transition"
                                                    >
                                                        Select All
                                                    </button>
                                                    {selectedAssignClasses.length > 0 && (
                                                        <button
                                                            type="button"
                                                            onClick={() => setSelectedAssignClasses([])}
                                                            className="px-2.5 py-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 rounded-xl text-[11px] font-medium transition"
                                                        >
                                                            Clear
                                                        </button>
                                                    )}
                                                </div>
                                            )}
                                        </div>

                                        {/* Class list */}
                                        <div className="flex-1 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-2xl p-2.5 max-h-64 custom-scrollbar bg-slate-50/50 dark:bg-slate-950/50">
                                            {sortedClasses.length === 0 ? (
                                                <p className="text-xs text-slate-400 py-6 text-center">
                                                    {assignClassSearch ? 'No classes match your search query.' : 'No classes found.'}
                                                </p>
                                            ) : (
                                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                                    {sortedClasses.map((c, idx) => {
                                                        const isChecked = selectedAssignClasses.includes(c.id);
                                                        const prevItem = idx > 0 ? sortedClasses[idx - 1] : null;
                                                        const isFirstUnchecked = !isChecked && prevItem && selectedAssignClasses.includes(prevItem.id);

                                                        return (
                                                            <React.Fragment key={c.id}>
                                                                {isFirstUnchecked && (
                                                                    <div className="col-span-full py-1 px-1 flex items-center gap-2">
                                                                        <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                                                                            Available in Pool
                                                                        </span>
                                                                        <div className="h-px bg-slate-200 dark:bg-slate-800 flex-1" />
                                                                    </div>
                                                                )}
                                                                <div
                                                                    onClick={() => handleToggleClassSelection(c.id)}
                                                                    className={`flex items-center justify-between p-2 rounded-xl cursor-pointer text-xs transition border ${
                                                                        isChecked
                                                                            ? 'bg-primary-50/80 dark:bg-primary-950/40 border-primary-300 dark:border-primary-700 shadow-xs'
                                                                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300'
                                                                    }`}
                                                                >
                                                                    <div className="flex items-center gap-2 min-w-0">
                                                                        {isChecked ? (
                                                                            <CheckSquare className="w-4 h-4 text-primary-600 flex-shrink-0" />
                                                                        ) : (
                                                                            <Square className="w-4 h-4 text-slate-400 flex-shrink-0" />
                                                                        )}
                                                                        <div className="truncate">
                                                                            <span className="font-bold text-slate-900 dark:text-white">
                                                                                {c.name}
                                                                            </span>
                                                                            {c.section && (
                                                                                <span className="ml-1 text-slate-500 dark:text-slate-400 font-medium">
                                                                                    ({c.section})
                                                                                </span>
                                                                            )}
                                                                        </div>
                                                                    </div>
                                                                    {c.gradeLevel && (
                                                                        <span className="px-1.5 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold text-slate-600 dark:text-slate-400 flex-shrink-0 ml-1">
                                                                            Gr {c.gradeLevel}
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            </React.Fragment>
                                                        );
                                                    })}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                );
                            })()}

                            {/* TAB 2: STUDENT GROUPS */}
                            {assignTargetType === 'group' && (() => {
                                const groupSearchQuery = assignGroupSearch.toLowerCase().trim();
                                const visibleGroups = allClassGroups.filter(g => {
                                    const isChecked = selectedAssignGroups.includes(g.id);
                                    if (isChecked) return true; // checked groups always visible on top
                                    if (selectedAssignClasses.length > 0 && !selectedAssignClasses.includes(g.classId)) {
                                        return false;
                                    }
                                    if (!groupSearchQuery) return true;
                                    const name = (g.name || '').toLowerCase();
                                    const cName = (g.className || '').toLowerCase();
                                    return name.includes(groupSearchQuery) || cName.includes(groupSearchQuery);
                                });

                                const sortedGroups = [...visibleGroups].sort((a, b) => {
                                    const aChecked = selectedAssignGroups.includes(a.id);
                                    const bChecked = selectedAssignGroups.includes(b.id);
                                    if (aChecked && !bChecked) return -1;
                                    if (!aChecked && bChecked) return 1;
                                    return (groupOriginalIndexMap.get(a.id) ?? 0) - (groupOriginalIndexMap.get(b.id) ?? 0);
                                });

                                return (
                                    <div className="space-y-2.5 flex-1 min-h-0 flex flex-col">
                                        {/* Search & Actions */}
                                        <div className="flex items-center gap-2 flex-shrink-0">
                                            <div className="relative flex-1">
                                                <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                                                <input
                                                    type="text"
                                                    value={assignGroupSearch}
                                                    onChange={(e) => setAssignGroupSearch(e.target.value)}
                                                    placeholder="Search groups by group name or class name..."
                                                    className="w-full pl-8.5 pr-3 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:border-primary-500"
                                                />
                                            </div>
                                            {sortedGroups.length > 0 && (
                                                <div className="flex items-center gap-1.5">
                                                    <button
                                                        type="button"
                                                        onClick={() => handleSelectAllFilteredGroups(sortedGroups)}
                                                        className="px-2.5 py-1.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-700 dark:text-slate-300 rounded-xl text-[11px] font-bold transition"
                                                    >
                                                        Select All
                                                    </button>
                                                    {selectedAssignGroups.length > 0 && (
                                                        <button
                                                            type="button"
                                                            onClick={() => setSelectedAssignGroups([])}
                                                            className="px-2.5 py-1.5 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 rounded-xl text-[11px] font-medium transition"
                                                        >
                                                            Clear
                                                        </button>
                                                    )}
                                                </div>
                                            )}
                                        </div>

                                        {selectedAssignClasses.length > 0 && (
                                            <p className="text-[11px] text-slate-500 dark:text-slate-400 flex-shrink-0">
                                                Filtering groups from {selectedAssignClasses.length} selected class(es).
                                            </p>
                                        )}

                                        {/* Groups List */}
                                        <div className="flex-1 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-2xl p-2.5 max-h-64 custom-scrollbar bg-slate-50/50 dark:bg-slate-950/50">
                                            {sortedGroups.length === 0 ? (
                                                <p className="text-xs text-slate-400 py-6 text-center">
                                                    {assignGroupSearch ? 'No groups match your search query.' : 'No groups available.'}
                                                </p>
                                            ) : (
                                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                                    {sortedGroups.map((g, idx) => {
                                                        const isChecked = selectedAssignGroups.includes(g.id);
                                                        const prevItem = idx > 0 ? sortedGroups[idx - 1] : null;
                                                        const isFirstUnchecked = !isChecked && prevItem && selectedAssignGroups.includes(prevItem.id);

                                                        return (
                                                            <React.Fragment key={g.id}>
                                                                {isFirstUnchecked && (
                                                                    <div className="col-span-full py-1 px-1 flex items-center gap-2">
                                                                        <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                                                                            Available in Pool
                                                                        </span>
                                                                        <div className="h-px bg-slate-200 dark:bg-slate-800 flex-1" />
                                                                    </div>
                                                                )}
                                                                <div
                                                                    onClick={() => handleToggleGroupSelection(g.id)}
                                                                    className={`flex items-center justify-between p-2 rounded-xl cursor-pointer text-xs transition border ${
                                                                        isChecked
                                                                            ? 'bg-primary-50/80 dark:bg-primary-950/40 border-primary-300 dark:border-primary-700 shadow-xs'
                                                                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300'
                                                                    }`}
                                                                >
                                                                    <div className="flex items-center gap-2 min-w-0">
                                                                        {isChecked ? (
                                                                            <CheckSquare className="w-4 h-4 text-primary-600 flex-shrink-0" />
                                                                        ) : (
                                                                            <Square className="w-4 h-4 text-slate-400 flex-shrink-0" />
                                                                        )}
                                                                        <span className="font-bold text-slate-900 dark:text-white truncate">
                                                                            {g.name}
                                                                        </span>
                                                                    </div>
                                                                    {g.className && (
                                                                        <span className="px-1.5 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold text-slate-600 dark:text-slate-400 flex-shrink-0 ml-1">
                                                                            {g.className}
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            </React.Fragment>
                                                        );
                                                    })}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                );
                            })()}

                            {/* TAB 3: SPECIFIC STUDENTS (FILTER BY CLASS, SEARCH & PERSIST) */}
                            {assignTargetType === 'student' && (() => {
                                const studentSearchQuery = assignStudentSearch.toLowerCase().trim();
                                const visibleStudents = allClassStudents.filter(s => {
                                    const isChecked = selectedAssignStudents.includes(s.id);
                                    if (isChecked) return true; // checked students always visible on top
                                    if (studentClassFilter !== 'all' && s.classId !== studentClassFilter) {
                                        return false;
                                    }
                                    if (!studentSearchQuery) return true;
                                    const fullName = `${s.firstName || ''} ${s.lastName || ''}`.toLowerCase();
                                    const email = (s.email || '').toLowerCase();
                                    const sId = (s.studentId || '').toLowerCase();
                                    return fullName.includes(studentSearchQuery) || email.includes(studentSearchQuery) || sId.includes(studentSearchQuery);
                                });

                                const sortedStudents = [...visibleStudents].sort((a, b) => {
                                    const aChecked = selectedAssignStudents.includes(a.id);
                                    const bChecked = selectedAssignStudents.includes(b.id);
                                    if (aChecked && !bChecked) return -1;
                                    if (!aChecked && bChecked) return 1;
                                    return (studentOriginalIndexMap.get(a.id) ?? 0) - (studentOriginalIndexMap.get(b.id) ?? 0);
                                });

                                return (
                                    <div className="space-y-2.5 flex-1 min-h-0 flex flex-col">
                                        {/* Class Filter Bar + Student Search */}
                                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 flex-shrink-0">
                                            {/* Filter Students by Class (Preserves Selections!) */}
                                            <div>
                                                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                                                    Filter by Class
                                                </label>
                                                <select
                                                    value={studentClassFilter}
                                                    onChange={(e) => setStudentClassFilter(e.target.value)}
                                                    className="w-full bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none focus:border-primary-500"
                                                >
                                                    <option value="all">All Enrolled Classes ({allClassStudents.length} students)</option>
                                                    {classList.map(c => (
                                                        <option key={c.id} value={c.id}>
                                                            {c.name} {c.section ? `(${c.section})` : ''} - Grade {c.gradeLevel}
                                                        </option>
                                                    ))}
                                                </select>
                                            </div>

                                            {/* Search inside students */}
                                            <div>
                                                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                                                    Search Student
                                                </label>
                                                <div className="relative">
                                                    <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                                                    <input
                                                        type="text"
                                                        value={assignStudentSearch}
                                                        onChange={(e) => setAssignStudentSearch(e.target.value)}
                                                        placeholder="Name, email, roll ID..."
                                                        className="w-full pl-8.5 pr-3 py-1.5 bg-slate-50 dark:bg-slate-950 border border-slate-200 dark:border-slate-700 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:border-primary-500"
                                                    />
                                                </div>
                                            </div>
                                        </div>

                                        {/* Persistent Selection Summary & Quick Actions */}
                                        <div className="flex flex-wrap items-center justify-between gap-2 p-2 bg-slate-50 dark:bg-slate-950 rounded-xl border border-slate-200 dark:border-slate-800 text-xs flex-shrink-0">
                                            <div className="flex items-center gap-2">
                                                <span className="font-bold text-slate-800 dark:text-slate-200">
                                                    {selectedAssignStudents.length} selected across classes
                                                </span>
                                            </div>

                                            <div className="flex items-center gap-1.5">
                                                <button
                                                    type="button"
                                                    onClick={() => handleSelectAllFilteredStudents(sortedStudents)}
                                                    className="px-2 py-1 bg-white dark:bg-slate-900 hover:bg-slate-100 dark:hover:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-lg text-[11px] font-bold text-slate-700 dark:text-slate-300 transition"
                                                >
                                                    Select All
                                                </button>
                                                {selectedAssignStudents.length > 0 && (
                                                    <button
                                                        type="button"
                                                        onClick={handleClearAllSelectedStudents}
                                                        className="px-2 py-1 hover:bg-rose-50 dark:hover:bg-rose-950/40 text-rose-600 rounded-lg text-[11px] font-medium transition"
                                                    >
                                                        Clear All
                                                    </button>
                                                )}
                                            </div>
                                        </div>

                                        {/* Students list */}
                                        <div className="flex-1 overflow-y-auto border border-slate-200 dark:border-slate-800 rounded-2xl p-2.5 max-h-64 custom-scrollbar bg-slate-50/50 dark:bg-slate-950/50">
                                            {sortedStudents.length === 0 ? (
                                                <p className="text-xs text-slate-400 py-6 text-center">
                                                    {assignStudentSearch ? 'No students match your search filter.' : 'No students found in this class.'}
                                                </p>
                                            ) : (
                                                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                                                    {sortedStudents.map((s, idx) => {
                                                        const isChecked = selectedAssignStudents.includes(s.id);
                                                        const prevItem = idx > 0 ? sortedStudents[idx - 1] : null;
                                                        const isFirstUnchecked = !isChecked && prevItem && selectedAssignStudents.includes(prevItem.id);

                                                        return (
                                                            <React.Fragment key={s.id}>
                                                                {isFirstUnchecked && (
                                                                    <div className="col-span-full py-1 px-1 flex items-center gap-2">
                                                                        <span className="text-[10px] font-bold text-slate-400 dark:text-slate-500 uppercase tracking-wider">
                                                                            Available in Pool
                                                                        </span>
                                                                        <div className="h-px bg-slate-200 dark:bg-slate-800 flex-1" />
                                                                    </div>
                                                                )}
                                                                <div
                                                                    onClick={() => handleToggleStudentSelection(s.id)}
                                                                    className={`flex items-center justify-between p-2 rounded-xl cursor-pointer text-xs transition border ${
                                                                        isChecked
                                                                            ? 'bg-primary-50/80 dark:bg-primary-950/40 border-primary-300 dark:border-primary-700 shadow-xs'
                                                                            : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 hover:border-slate-300'
                                                                    }`}
                                                                >
                                                                    <div className="flex items-center gap-2 min-w-0">
                                                                        {isChecked ? (
                                                                            <CheckSquare className="w-4 h-4 text-primary-600 flex-shrink-0" />
                                                                        ) : (
                                                                            <Square className="w-4 h-4 text-slate-400 flex-shrink-0" />
                                                                        )}
                                                                        <div className="min-w-0">
                                                                            <div className="font-bold text-slate-900 dark:text-white truncate">
                                                                                {s.firstName} {s.lastName}
                                                                            </div>
                                                                            <div className="text-[10px] text-slate-400 truncate">
                                                                                {s.studentId ? `ID: ${s.studentId}` : s.email}
                                                                            </div>
                                                                        </div>
                                                                    </div>
                                                                    {s.className && (
                                                                        <span className="px-1.5 py-0.5 rounded-lg bg-slate-100 dark:bg-slate-800 text-[10px] font-semibold text-slate-600 dark:text-slate-400 flex-shrink-0 ml-1">
                                                                            {s.className}
                                                                        </span>
                                                                    )}
                                                                </div>
                                                            </React.Fragment>
                                                        );
                                                    })}
                                                </div>
                                            )}
                                        </div>
                                    </div>
                                );
                            })()}

                            {/* Confirm Assignment Button */}
                            <div className="pt-2 flex-shrink-0 space-y-2">
                                <button
                                    onClick={handleSaveAssignment}
                                    disabled={
                                        isAssigning ||
                                        (selectedAssignClasses.length === 0 &&
                                            selectedAssignGroups.length === 0 &&
                                            selectedAssignStudents.length === 0)
                                    }
                                    className="w-full py-2.5 bg-primary-600 hover:bg-primary-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition flex items-center justify-center gap-2 shadow-sm"
                                >
                                    <Send className="w-4 h-4" />
                                    {isAssigning
                                        ? 'Assigning Targets...'
                                        : `Confirm Assignment (${[
                                              selectedAssignClasses.length > 0 ? `${selectedAssignClasses.length} Classes` : '',
                                              selectedAssignGroups.length > 0 ? `${selectedAssignGroups.length} Groups` : '',
                                              selectedAssignStudents.length > 0 ? `${selectedAssignStudents.length} Students` : ''
                                          ]
                                              .filter(Boolean)
                                              .join(' • ') || 'Select Targets'})`}
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* MODAL 3: VIEW SUBMISSIONS & RESPONSES (FOR STAFF) */}
                {viewSubmissionsQuiz && (
                    <div
                        className="fixed inset-0 z-[9999] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
                        onClick={() => setViewSubmissionsQuiz(null)}
                    >
                        <div
                            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-2xl w-full p-6 space-y-4 shadow-2xl text-left"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
                                <div>
                                    <h3 className="font-bold text-base text-slate-900 dark:text-white flex items-center gap-2">
                                        <BarChart3 className="w-5 h-5 text-primary-600" />
                                        Quiz Submissions & Responses
                                    </h3>
                                    <p className="text-xs text-slate-500 truncate max-w-md">{viewSubmissionsQuiz.title}</p>
                                </div>
                                <button
                                    onClick={() => setViewSubmissionsQuiz(null)}
                                    className="p-1 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-400 hover:text-slate-700 rounded-lg"
                                >
                                    ✕
                                </button>
                            </div>

                            {isLoadingSubmissions ? (
                                <div className="py-12 text-center text-slate-500 text-xs animate-pulse">
                                    Loading student responses...
                                </div>
                            ) : !submissionsData || submissionsData.submissions?.length === 0 ? (
                                <div className="py-12 text-center text-slate-500 text-xs">
                                    No students have submitted this quiz yet.
                                </div>
                            ) : (
                                <div className="space-y-4">
                                    {/* Summary Banner */}
                                    <div className="grid grid-cols-3 gap-3 bg-slate-50 dark:bg-slate-950 p-3 rounded-2xl border border-slate-200 dark:border-slate-800 text-center">
                                        <div>
                                            <div className="text-[10px] text-slate-500 font-bold uppercase">Participants</div>
                                            <div className="text-base font-extrabold text-slate-900 dark:text-white">
                                                {submissionsData.summary?.totalParticipants}
                                            </div>
                                        </div>
                                        <div>
                                            <div className="text-[10px] text-slate-500 font-bold uppercase">Average Score</div>
                                            <div className="text-base font-extrabold text-primary-600">
                                                {submissionsData.summary?.avgScore} / {submissionsData.summary?.maxPossibleScore}
                                            </div>
                                        </div>
                                        <div>
                                            <div className="text-[10px] text-slate-500 font-bold uppercase">Highest Score</div>
                                            <div className="text-base font-extrabold text-emerald-600">
                                                {submissionsData.summary?.highestScore}
                                            </div>
                                        </div>
                                    </div>

                                    {/* Submissions List with Accordion Responses */}
                                    <div className="max-h-96 overflow-y-auto space-y-2.5 pr-1 custom-scrollbar">
                                        {submissionsData.submissions.map((sub) => {
                                            const isExpanded = expandedSubmissionIds.has(sub.id);
                                            const subAnswers = Array.isArray(sub.answers) ? sub.answers : [];

                                            return (
                                                <div
                                                    key={sub.id}
                                                    className="p-3.5 rounded-2xl bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 space-y-2.5 transition"
                                                >
                                                    <div className="flex items-center justify-between">
                                                        <div>
                                                            <div className="font-bold text-xs text-slate-900 dark:text-white">
                                                                {sub.userName}
                                                            </div>
                                                            <div className="text-[10px] text-slate-400">
                                                                {formatDate(sub.submittedAt)} • {Math.floor(sub.timeTakenSeconds / 60)}m {sub.timeTakenSeconds % 60}s
                                                            </div>
                                                        </div>

                                                        <div className="flex items-center gap-3">
                                                            <div className="text-right">
                                                                <span className="font-extrabold text-xs text-primary-600">
                                                                    {sub.score} / {sub.totalQuestions}
                                                                </span>
                                                                <span className="block text-[10px] font-bold text-emerald-600 dark:text-emerald-400">
                                                                    {sub.percentage}%
                                                                </span>
                                                            </div>
                                                            <button
                                                                type="button"
                                                                onClick={() => setReviewModalSubmission({
                                                                    ...sub,
                                                                    quizTitle: activeSubmissionsQuiz?.title,
                                                                    quizCode: activeSubmissionsQuiz?.code
                                                                })}
                                                                className="py-1 px-2.5 bg-primary-600 hover:bg-primary-700 text-white rounded-lg text-xs font-bold flex items-center gap-1 shadow-sm transition"
                                                            >
                                                                <LayoutGrid className="w-3 h-3" /> Palette
                                                            </button>
                                                            <button
                                                                onClick={() => toggleSubmissionAccordion(sub.id)}
                                                                className="py-1 px-2 bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 rounded-lg text-xs font-semibold flex items-center gap-1 hover:bg-slate-100"
                                                            >
                                                                {isExpanded ? 'Hide' : 'Review'}
                                                                {isExpanded ? <ChevronUp className="w-3 h-3" /> : <ChevronDown className="w-3 h-3" />}
                                                            </button>
                                                        </div>
                                                    </div>

                                                    {/* ACCORDION RESPONSES FOR ADMIN VIEW */}
                                                    {isExpanded && (
                                                        <div className="pt-2 border-t border-slate-200 dark:border-slate-800 space-y-2">
                                                            <div className="max-h-64 overflow-y-auto space-y-2 custom-scrollbar">
                                                                {subAnswers.length === 0 ? (
                                                                    <p className="text-xs text-slate-400">No question breakdown recorded.</p>
                                                                ) : (
                                                                    subAnswers.map((ans, aIdx) => (
                                                                        <div
                                                                            key={aIdx}
                                                                            className={`p-2.5 rounded-xl border text-[11px] space-y-1 ${
                                                                                ans.isCorrect
                                                                                    ? 'bg-emerald-50 dark:bg-emerald-950/20 border-emerald-200 dark:border-emerald-800 text-slate-800 dark:text-emerald-200'
                                                                                    : 'bg-rose-50 dark:bg-rose-950/20 border-rose-200 dark:border-rose-800 text-slate-800 dark:text-rose-200'
                                                                            }`}
                                                                        >
                                                                            {/* Question Statement */}
                                                                            <div className="flex items-start justify-between gap-2 font-bold">
                                                                                <div className="flex-1">
                                                                                    <span className="text-slate-400 mr-1.5">Q{aIdx + 1}:</span>
                                                                                    <MathRenderer content={ans.questionText} inline />
                                                                                </div>
                                                                                <span className={ans.isCorrect ? 'text-emerald-600 font-bold shrink-0' : 'text-rose-600 font-bold shrink-0'}>
                                                                                    {ans.isCorrect ? '✓ Correct' : '✗ Incorrect'}
                                                                                </span>
                                                                            </div>

                                                                            {/* All 4 Choices with Green / Red Response Highlighting */}
                                                                            {ans.options && ans.options.length > 0 ? (
                                                                                <div className="space-y-1 pt-0.5">
                                                                                    {ans.options.map((opt) => {
                                                                                        const optKey = String(opt.key || '').toUpperCase();
                                                                                        const isUserSelected = optKey === String(ans.selectedOption || '').toUpperCase();
                                                                                        const isCorrectOption = optKey === String(ans.correctOption || '').toUpperCase();

                                                                                        let badgeClass = 'bg-slate-100 dark:bg-slate-800 text-slate-500 border-slate-300 dark:border-slate-700';
                                                                                        let pillClass = 'bg-white/80 dark:bg-slate-900/60 border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-300';

                                                                                        if (isCorrectOption) {
                                                                                            pillClass = 'bg-emerald-500/15 border-emerald-500 text-emerald-900 dark:text-emerald-200 font-semibold ring-1 ring-emerald-500/40';
                                                                                            badgeClass = 'bg-emerald-600 text-white border-emerald-600';
                                                                                        } else if (isUserSelected && !isCorrectOption) {
                                                                                            pillClass = 'bg-rose-500/15 border-rose-500 text-rose-900 dark:text-rose-200 font-semibold ring-1 ring-rose-500/40';
                                                                                            badgeClass = 'bg-rose-600 text-white border-rose-600';
                                                                                        }

                                                                                        return (
                                                                                            <div
                                                                                                key={optKey}
                                                                                                className={`p-1.5 rounded-lg border flex items-center justify-between gap-2 text-[10px] ${pillClass}`}
                                                                                            >
                                                                                                <div className="flex items-center gap-1.5 flex-1">
                                                                                                    <span className={`w-4 h-4 rounded font-bold font-mono text-[10px] flex items-center justify-center shrink-0 border ${badgeClass}`}>
                                                                                                        {optKey}
                                                                                                    </span>
                                                                                                    <span className="flex-1">
                                                                                                        <MathRenderer content={opt.text || ''} inline />
                                                                                                    </span>
                                                                                                </div>
                                                                                                <div className="shrink-0 font-bold">
                                                                                                    {isCorrectOption && (
                                                                                                        <span className="text-emerald-600 dark:text-emerald-400 bg-emerald-500/20 px-1 py-0.2 rounded border border-emerald-500/30">
                                                                                                            ✓ Correct
                                                                                                        </span>
                                                                                                    )}
                                                                                                    {isUserSelected && !isCorrectOption && (
                                                                                                        <span className="text-rose-600 dark:text-rose-400 bg-rose-500/20 px-1 py-0.2 rounded border border-rose-500/30">
                                                                                                            ✗ Selected
                                                                                                        </span>
                                                                                                    )}
                                                                                                </div>
                                                                                            </div>
                                                                                        );
                                                                                    })}
                                                                                </div>
                                                                            ) : (
                                                                                <div className="text-slate-600 dark:text-slate-300">
                                                                                    Selected: <strong className="font-mono">{ans.selectedOption || 'None'}</strong> • Correct: <strong className="font-mono text-emerald-600">{ans.correctOption}</strong>
                                                                                </div>
                                                                            )}

                                                                            {/* Explanation Box */}
                                                                            {ans.explanation && (
                                                                                <div className="text-[10px] text-slate-700 dark:text-slate-300 bg-amber-500/10 dark:bg-amber-950/20 p-2 rounded-lg border border-amber-300 dark:border-amber-800/40 space-y-0.5">
                                                                                    <div className="font-bold text-amber-700 dark:text-amber-400 flex items-center gap-1">
                                                                                        <span>💡</span>
                                                                                        <span>Explanation</span>
                                                                                    </div>
                                                                                    <div>
                                                                                        <MathRenderer content={ans.explanation} inline />
                                                                                    </div>
                                                                                </div>
                                                                            )}
                                                                        </div>
                                                                    ))
                                                                )}
                                                            </div>
                                                        </div>
                                                    )}
                                                </div>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}
                        </div>
                    </div>
                )}

                {/* MODAL 4: SHARE & QR CODE */}
                {shareQuiz && (
                    <div
                        className="fixed inset-0 z-[9999] bg-black/50 backdrop-blur-sm flex items-center justify-center p-4"
                        onClick={() => setShareQuiz(null)}
                    >
                        <div
                            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-sm w-full p-6 text-center space-y-4 shadow-2xl"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <div className="w-12 h-12 bg-primary-50 dark:bg-primary-950/40 text-primary-600 rounded-2xl flex items-center justify-center mx-auto">
                                <QrCode className="w-6 h-6" />
                            </div>
                            <h3 className="font-bold text-slate-900 dark:text-white text-base">
                                {shareQuiz.title}
                            </h3>
                            <p className="text-xs text-slate-500 dark:text-slate-400">
                                Scan with camera or use code to join from any device.
                            </p>

                            {qrCodeDataUrl && (
                                <div className="bg-white p-3 rounded-2xl inline-block shadow border border-slate-200">
                                    <img src={qrCodeDataUrl} alt="QR Code" className="w-48 h-48 mx-auto rounded-lg" />
                                </div>
                            )}

                            <div>
                                <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider mb-1">
                                    Quiz Code
                                </div>
                                <div className="text-2xl font-mono font-extrabold text-primary-600 bg-slate-50 dark:bg-slate-950 py-1.5 px-4 rounded-xl border border-slate-200 dark:border-slate-800 inline-block tracking-widest">
                                    {shareQuiz.code}
                                </div>
                            </div>

                            <div className="flex items-center gap-2 bg-slate-50 dark:bg-slate-950 p-2 rounded-xl text-xs font-mono text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-800">
                                <span className="truncate flex-1 text-left">{`${window.location.origin}/quiz/join/${shareQuiz.code}`}</span>
                                <button
                                    onClick={handleCopyLink}
                                    className="p-1.5 bg-primary-600 hover:bg-primary-700 text-white rounded-lg transition"
                                >
                                    {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                                </button>
                            </div>

                            <button
                                onClick={() => setShareQuiz(null)}
                                className="w-full py-2.5 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 text-slate-800 dark:text-slate-200 rounded-xl text-xs font-bold transition"
                            >
                                Done
                            </button>
                        </div>
                    </div>
                )}

                {/* MODAL 5: PUBLISH CONFIRMATION */}
                {showPublishConfirmModal && publishConfirmData && (
                    <div
                        className="fixed inset-0 z-[10000] bg-black/60 backdrop-blur-sm flex items-center justify-center p-4 animate-in fade-in duration-200"
                        onClick={() => {
                            if (!isConfirmingPublish) {
                                setShowPublishConfirmModal(false);
                                setPublishConfirmData(null);
                            }
                        }}
                    >
                        <div
                            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-md w-full p-6 space-y-5 shadow-2xl relative"
                            onClick={(e) => e.stopPropagation()}
                        >
                            <div className="flex items-center gap-3">
                                <div className="w-12 h-12 rounded-2xl bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0 border border-emerald-200 dark:border-emerald-800/40">
                                    <Send className="w-6 h-6" />
                                </div>
                                <div>
                                    <h3 className="font-bold text-slate-900 dark:text-white text-base">
                                        Confirm Quiz Publishing
                                    </h3>
                                    <p className="text-xs text-slate-500 dark:text-slate-400">
                                        {publishConfirmData.type === 'new' 
                                            ? 'Ready to make this quiz live for students?'
                                            : 'Publish this draft quiz and make it accessible?'}
                                    </p>
                                </div>
                            </div>

                            <div className="bg-slate-50 dark:bg-slate-950/60 rounded-2xl p-4 border border-slate-200/80 dark:border-slate-800 space-y-2.5">
                                <div className="font-semibold text-slate-900 dark:text-white text-sm">
                                    {publishConfirmData.type === 'new' 
                                        ? publishConfirmData.title 
                                        : publishConfirmData.quiz?.title}
                                </div>
                                <div className="grid grid-cols-3 gap-2 pt-2 border-t border-slate-200/60 dark:border-slate-800/60 text-center">
                                    <div className="bg-white dark:bg-slate-900 p-2 rounded-xl border border-slate-100 dark:border-slate-800">
                                        <div className="text-[10px] text-slate-400 font-bold uppercase">Questions</div>
                                        <div className="text-sm font-extrabold text-primary-600">
                                            {publishConfirmData.type === 'new' 
                                                ? publishConfirmData.questionCount 
                                                : (publishConfirmData.quiz?.questions?.length || publishConfirmData.quiz?.totalQuestions || 0)}
                                        </div>
                                    </div>
                                    <div className="bg-white dark:bg-slate-900 p-2 rounded-xl border border-slate-100 dark:border-slate-800">
                                        <div className="text-[10px] text-slate-400 font-bold uppercase">Time Limit</div>
                                        <div className="text-sm font-extrabold text-slate-700 dark:text-slate-200">
                                            {(publishConfirmData.type === 'new' ? publishConfirmData.timeLimitMinutes : publishConfirmData.quiz?.timeLimitMinutes) || 10}m
                                        </div>
                                    </div>
                                    <div className="bg-white dark:bg-slate-900 p-2 rounded-xl border border-slate-100 dark:border-slate-800">
                                        <div className="text-[10px] text-slate-400 font-bold uppercase">Max Attempts</div>
                                        <div className="text-sm font-extrabold text-slate-700 dark:text-slate-200">
                                            {(publishConfirmData.type === 'new' ? publishConfirmData.maxAttempts : publishConfirmData.quiz?.maxAttempts) || 1}
                                        </div>
                                    </div>
                                </div>
                            </div>

                            <div className="p-3 bg-amber-500/10 border border-amber-300 dark:border-amber-800/40 rounded-xl flex items-start gap-2.5 text-xs text-amber-800 dark:text-amber-300">
                                <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                                <span>
                                    Once published, students can use the Join Code or assigned class links to take this quiz immediately. You can unpublish it back to draft at any time.
                                </span>
                            </div>

                            <div className="flex items-center gap-3 pt-2">
                                <button
                                    type="button"
                                    disabled={isConfirmingPublish}
                                    onClick={() => {
                                        setShowPublishConfirmModal(false);
                                        setPublishConfirmData(null);
                                    }}
                                    className="flex-1 py-2.5 px-4 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 rounded-xl text-xs font-bold transition"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="button"
                                    disabled={isConfirmingPublish}
                                    onClick={handleConfirmPublish}
                                    className="flex-1 py-2.5 px-4 bg-emerald-600 hover:bg-emerald-700 disabled:opacity-50 text-white rounded-xl text-xs font-bold transition flex items-center justify-center gap-1.5 shadow-md shadow-emerald-600/20"
                                >
                                    {isConfirmingPublish ? (
                                        <>
                                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                                            Publishing...
                                        </>
                                    ) : (
                                        <>
                                            <CheckCircle className="w-3.5 h-3.5" />
                                            Confirm & Publish
                                        </>
                                    )}
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* MODAL 6: ADD / EDIT QUESTION IN QUESTION BANK */}
                {showAddBankModal && (
                    <div
                        className="fixed inset-0 z-[9999] bg-black/60 backdrop-blur-sm flex items-center justify-center p-3 sm:p-4 overflow-y-auto"
                        onClick={() => {
                            if (!isSavingBankQuestion) setShowAddBankModal(false);
                        }}
                    >
                        <div
                            className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-3xl max-w-2xl w-full p-5 sm:p-6 space-y-5 shadow-2xl relative my-8 max-h-[90vh] flex flex-col"
                            onClick={(e) => e.stopPropagation()}
                        >
                            {/* Modal Header */}
                            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800 shrink-0">
                                <div className="flex items-center gap-3">
                                    <div className="w-10 h-10 rounded-xl bg-primary-50 dark:bg-primary-950/50 text-primary-600 flex items-center justify-center font-bold">
                                        <Database className="w-5 h-5" />
                                    </div>
                                    <div>
                                        <h3 className="font-bold text-slate-900 dark:text-white text-base flex items-center gap-2">
                                            {editingBankQuestion ? 'Edit Question in Bank' : 'Add Question to Bank'}
                                            {editingBankQuestion && (
                                                <span className="text-[10px] font-mono px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-500">
                                                    #{editingBankQuestion.id}
                                                </span>
                                            )}
                                        </h3>
                                        <p className="text-xs text-slate-500">
                                            Academic repository question with LaTeX math formulas & crisp vector diagrams.
                                        </p>
                                    </div>
                                </div>
                                <div className="flex items-center gap-2">
                                    <button
                                        type="button"
                                        onClick={() => setPreviewBankQuestion(p => !p)}
                                        className={`py-1.5 px-3 rounded-xl text-xs font-bold transition flex items-center gap-1.5 border ${
                                            previewBankQuestion 
                                                ? 'bg-primary-600 text-white border-primary-600' 
                                                : 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-200'
                                        }`}
                                    >
                                        <Eye className="w-3.5 h-3.5" />
                                        {previewBankQuestion ? 'Edit Mode' : 'Live Preview'}
                                    </button>
                                    <button
                                        type="button"
                                        onClick={() => setShowAddBankModal(false)}
                                        className="p-1.5 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 rounded-lg transition"
                                    >
                                        <X className="w-5 h-5" />
                                    </button>
                                </div>
                            </div>

                            {/* Modal Content - Scrollable */}
                            <div className="flex-1 overflow-y-auto space-y-4 pr-1">
                                {previewBankQuestion ? (
                                    /* PREVIEW MODE */
                                    <div className="p-4 bg-slate-50 dark:bg-slate-950/60 rounded-2xl border border-slate-200 dark:border-slate-800 space-y-4">
                                        <div className="flex items-center justify-between text-xs text-slate-500 pb-2 border-b border-slate-200 dark:border-slate-800">
                                            <span className="font-semibold text-primary-600">
                                                {bankFormData.examType || 'Exam'} {bankFormData.examYear || ''} • {bankFormData.topic || 'Topic'}
                                            </span>
                                            <span className="capitalize px-2 py-0.5 rounded-full bg-slate-200 dark:bg-slate-800 font-bold text-[10px]">
                                                {bankFormData.difficulty} ({bankFormData.points} {bankFormData.points === 1 ? 'pt' : 'pts'})
                                            </span>
                                        </div>

                                        {/* Question Statement */}
                                        <div className="text-sm text-slate-900 dark:text-slate-100 font-medium leading-relaxed">
                                            <MathRenderer content={bankFormData.question || '*(Question statement is empty)*'} />
                                        </div>

                                        {/* Official vs Mock Exam Badge & Web Source */}
                                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                                            <span className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold border shadow-xs ${
                                                bankFormData.isMock
                                                    ? 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 border-amber-200 dark:border-amber-800/60'
                                                    : 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800/60'
                                            }`}>
                                                <span>{bankFormData.isMock ? '📝' : '🏛️'}</span>
                                                <span>{bankFormData.isMock ? 'Mock / Practice Exam' : 'Official Exam PYQ'}</span>
                                            </span>

                                            {bankFormData.webSource && (() => {
                                                const isLink = /^https?:\/\//i.test(bankFormData.webSource) || bankFormData.webSource.includes('.');
                                                const href = /^https?:\/\//i.test(bankFormData.webSource) ? bankFormData.webSource : `https://${bankFormData.webSource}`;
                                                let displayText = bankFormData.webSource;
                                                try {
                                                    if (isLink) {
                                                        const u = new URL(href);
                                                        displayText = u.hostname.replace(/^www\./, '') + (u.pathname.length > 1 ? (u.pathname.length > 25 ? u.pathname.slice(0, 25) + '...' : u.pathname) : '');
                                                    }
                                                } catch (_) {}

                                                return isLink ? (
                                                    <a
                                                        href={href}
                                                        target="_blank"
                                                        rel="noopener noreferrer"
                                                        title={`Verify authentic source link: ${href}`}
                                                        className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-semibold bg-sky-50 dark:bg-sky-950/40 text-sky-700 dark:text-sky-300 border border-sky-200 dark:border-sky-800 hover:bg-sky-100 dark:hover:bg-sky-900/60 hover:border-sky-300 transition shadow-xs group cursor-pointer"
                                                    >
                                                        <ExternalLink className="w-3 h-3 text-sky-500 group-hover:scale-110 transition-transform shrink-0" />
                                                        <span className="text-slate-400 font-normal">Source:</span>
                                                        <span className="underline decoration-sky-300 underline-offset-2 truncate max-w-[200px]">{displayText}</span>
                                                        <span className="text-[9px] font-mono opacity-70">↗</span>
                                                    </a>
                                                ) : (
                                                    <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-medium bg-slate-100 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                                                        <span>🌐</span>
                                                        <span>Source: {bankFormData.webSource}</span>
                                                    </span>
                                                );
                                            })()}
                                        </div>

                                        {/* Diagram Preview */}
                                        {(bankDiagramType === 'svg' && bankFormData.diagramSvg) && (
                                            <div className="py-2">
                                                <QuestionDiagram diagramSvg={bankFormData.diagramSvg} />
                                            </div>
                                        )}
                                        {(bankDiagramType === 'url' && bankFormData.diagramUrl) && (
                                            <div className="py-2">
                                                <QuestionDiagram diagramUrl={bankFormData.diagramUrl} />
                                            </div>
                                        )}

                                        {/* Options Preview */}
                                        <div className="space-y-2 pt-2">
                                            {bankFormData.options.map(opt => {
                                                const isCorrect = bankFormData.correctOption === opt.key;
                                                return (
                                                    <div
                                                        key={opt.key}
                                                        className={`p-3 rounded-xl border text-xs flex items-center gap-3 transition ${
                                                            isCorrect
                                                                ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-950 dark:text-emerald-100 ring-1 ring-emerald-500/30'
                                                                : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200'
                                                        }`}
                                                    >
                                                        <span className={`w-6 h-6 rounded-lg flex items-center justify-center font-bold font-mono shrink-0 text-xs ${
                                                            isCorrect
                                                                ? 'bg-emerald-600 text-white'
                                                                : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                                                        }`}>
                                                            {opt.key}
                                                        </span>
                                                        <span className="flex-1">
                                                            <MathRenderer content={opt.text || ''} inline />
                                                        </span>
                                                    </div>
                                                );
                                            })}
                                        </div>

                                        {/* Explanation Preview */}
                                        {bankFormData.explanation && (
                                            <div className="p-3 bg-amber-500/10 border border-amber-300 dark:border-amber-800/40 rounded-xl space-y-1 text-xs">
                                                <div className="font-bold text-amber-700 dark:text-amber-400 flex items-center gap-1.5">
                                                    <span>💡</span>
                                                    <span>Step-by-Step Solution & Rationale</span>
                                                </div>
                                                <div className="text-slate-700 dark:text-slate-300 leading-relaxed">
                                                    <MathRenderer content={bankFormData.explanation} />
                                                </div>
                                            </div>
                                        )}
                                    </div>
                                ) : (
                                    /* EDIT MODE */
                                    <div className="space-y-4">
                                        {/* Meta: Topic, Exam Type, Year, Difficulty, Points */}
                                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3">
                                            <div className="sm:col-span-2">
                                                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                                                    Topic / Subject *
                                                </label>
                                                <input
                                                    type="text"
                                                    value={bankFormData.topic}
                                                    onChange={e => setBankFormData(f => ({ ...f, topic: e.target.value }))}
                                                    placeholder="e.g. Computer Organization, Thermodynamics..."
                                                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                                                />
                                            </div>
                                            <div>
                                                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                                                    Exam Category
                                                </label>
                                                <input
                                                    type="text"
                                                    value={bankFormData.examType}
                                                    onChange={e => setBankFormData(f => ({ ...f, examType: e.target.value }))}
                                                    placeholder="e.g. GATE, JEE, NEET, University..."
                                                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                                                />
                                            </div>
                                            <div>
                                                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                                                    Exam Year / Tag
                                                </label>
                                                <input
                                                    type="text"
                                                    value={bankFormData.examYear}
                                                    onChange={e => setBankFormData(f => ({ ...f, examYear: e.target.value }))}
                                                    placeholder="e.g. 2026, 2024, PYQ..."
                                                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                                                />
                                            </div>
                                            <div>
                                                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                                                    Difficulty
                                                </label>
                                                <select
                                                    value={bankFormData.difficulty}
                                                    onChange={e => setBankFormData(f => ({ ...f, difficulty: e.target.value }))}
                                                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                                                >
                                                    <option value="easy">Easy</option>
                                                    <option value="medium">Medium</option>
                                                    <option value="hard">Hard</option>
                                                </select>
                                            </div>
                                            <div>
                                                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                                                    Points / Marks
                                                </label>
                                                <input
                                                    type="number"
                                                    min="1"
                                                    max="10"
                                                    value={bankFormData.points}
                                                    onChange={e => setBankFormData(f => ({ ...f, points: Math.max(1, parseInt(e.target.value) || 1) }))}
                                                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                                                />
                                            </div>
                                            <div>
                                                <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400 mb-1">
                                                    Authenticity Type
                                                </label>
                                                <select
                                                    value={bankFormData.isMock ? 'mock' : 'official'}
                                                    onChange={e => setBankFormData(f => ({ ...f, isMock: e.target.value === 'mock' }))}
                                                    className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 font-semibold"
                                                >
                                                    <option value="official">🏛️ Official Exam PYQ</option>
                                                    <option value="mock">📝 Mock / Practice Exam</option>
                                                </select>
                                            </div>
                                            <div className="sm:col-span-2">
                                                <div className="flex items-center justify-between mb-1">
                                                    <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                                                        Web Source / Citation Link
                                                    </label>
                                                    {bankFormData.webSource && (/^https?:\/\//i.test(bankFormData.webSource) || bankFormData.webSource.includes('.')) && (
                                                        <a
                                                            href={bankFormData.webSource.startsWith('http') ? bankFormData.webSource : `https://${bankFormData.webSource}`}
                                                            target="_blank"
                                                            rel="noopener noreferrer"
                                                            className="text-[10px] text-sky-600 dark:text-sky-400 hover:underline flex items-center gap-0.5 font-medium"
                                                        >
                                                            <span>Verify Link</span>
                                                            <ExternalLink className="w-2.5 h-2.5" />
                                                        </a>
                                                    )}
                                                </div>
                                                <div className="relative">
                                                    <Globe className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                                                    <input
                                                        type="text"
                                                        value={bankFormData.webSource}
                                                        onChange={e => setBankFormData(f => ({ ...f, webSource: e.target.value }))}
                                                        placeholder="e.g. https://gateoverflow.in/..., https://pseb.ac.in/..."
                                                        className="w-full pl-8.5 pr-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 font-mono"
                                                    />
                                                </div>
                                            </div>
                                        </div>

                                        {/* Question Statement */}
                                        <div>
                                            <div className="flex items-center justify-between mb-1">
                                                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                                                    Question Statement *
                                                </label>
                                                <span className="text-[10px] text-slate-400">
                                                    LaTeX supported: <code className="bg-slate-100 dark:bg-slate-800 px-1 rounded">$formula$</code> or <code className="bg-slate-100 dark:bg-slate-800 px-1 rounded">$$...$$</code>
                                                </span>
                                            </div>
                                            <textarea
                                                rows={3}
                                                value={bankFormData.question}
                                                onChange={e => setBankFormData(f => ({ ...f, question: e.target.value }))}
                                                placeholder="Enter full question prompt. Unclosed LaTeX $ delimiters are automatically balanced."
                                                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500 font-sans"
                                            />
                                        </div>

                                        {/* Diagram Controls */}
                                        <div className="p-3 bg-slate-50 dark:bg-slate-800/60 rounded-2xl border border-slate-200 dark:border-slate-700 space-y-2.5">
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                <label className="text-[11px] font-bold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                                                    <ImageIcon className="w-3.5 h-3.5 text-primary-500" />
                                                    Clean & Crisp Question Diagram
                                                </label>
                                                <div className="flex items-center gap-1 bg-white dark:bg-slate-900 p-0.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[10px] font-bold">
                                                    <button
                                                        type="button"
                                                        onClick={() => setBankDiagramType('none')}
                                                        className={`px-2 py-0.5 rounded ${bankDiagramType === 'none' ? 'bg-primary-600 text-white' : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'}`}
                                                    >
                                                        None
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setBankDiagramType('svg')}
                                                        className={`px-2 py-0.5 rounded ${bankDiagramType === 'svg' ? 'bg-primary-600 text-white' : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'}`}
                                                    >
                                                        Vector SVG (Crisp)
                                                    </button>
                                                    <button
                                                        type="button"
                                                        onClick={() => setBankDiagramType('url')}
                                                        className={`px-2 py-0.5 rounded ${bankDiagramType === 'url' ? 'bg-primary-600 text-white' : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'}`}
                                                    >
                                                        Image URL
                                                    </button>
                                                </div>
                                            </div>

                                            {bankDiagramType === 'svg' && (
                                                <div className="space-y-2 pt-1">
                                                    <div className="flex items-center justify-between gap-2">
                                                        <span className="text-[10px] text-slate-500">
                                                            Insert inline scalable vector <code className="bg-slate-200 dark:bg-slate-700 px-1 rounded">&lt;svg&gt;</code> string for pin-sharp display.
                                                        </span>
                                                        <select
                                                            onChange={(e) => {
                                                                const presetKey = e.target.value;
                                                                if (presetKey && DIAGRAM_PRESETS && DIAGRAM_PRESETS[presetKey]) {
                                                                    setBankFormData(f => ({ ...f, diagramSvg: DIAGRAM_PRESETS[presetKey] }));
                                                                }
                                                            }}
                                                            className="text-[10px] py-1 px-2 bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg text-slate-700 dark:text-slate-300"
                                                            defaultValue=""
                                                        >
                                                            <option value="" disabled>Load Academic SVG Preset...</option>
                                                            <option value="pipeline">5-Stage CPU Pipeline</option>
                                                            <option value="cacheHierarchy">2-Level Cache Hierarchy</option>
                                                            <option value="mechanicsInclined">Rough Inclined Plane</option>
                                                            <option value="logicGateCircuit">Digital Logic (XOR)</option>
                                                        </select>
                                                    </div>
                                                    <textarea
                                                        rows={3}
                                                        value={bankFormData.diagramSvg}
                                                        onChange={e => setBankFormData(f => ({ ...f, diagramSvg: e.target.value }))}
                                                        placeholder='<svg viewBox="0 0 600 180" xmlns="http://www.w3.org/2000/svg">...</svg>'
                                                        className="w-full px-3 py-2 text-[11px] font-mono bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                                                    />
                                                    {bankFormData.diagramSvg && bankFormData.diagramSvg.trim().startsWith('<svg') && (
                                                        <div className="p-2 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700">
                                                            <div className="text-[10px] font-bold text-slate-400 mb-1">Live Vector Render:</div>
                                                            <QuestionDiagram diagramSvg={bankFormData.diagramSvg} />
                                                        </div>
                                                    )}
                                                </div>
                                            )}

                                            {bankDiagramType === 'url' && (
                                                <div className="space-y-2 pt-1">
                                                    <input
                                                        type="url"
                                                        value={bankFormData.diagramUrl}
                                                        onChange={e => setBankFormData(f => ({ ...f, diagramUrl: e.target.value }))}
                                                        placeholder="https://example.com/diagram.png (High-resolution clean diagram image)"
                                                        className="w-full px-3 py-2 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                                                    />
                                                    {bankFormData.diagramUrl && (
                                                        <div className="p-2 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-700">
                                                            <div className="text-[10px] font-bold text-slate-400 mb-1">Preview:</div>
                                                            <QuestionDiagram diagramUrl={bankFormData.diagramUrl} />
                                                        </div>
                                                    )}
                                                </div>
                                            )}
                                        </div>

                                        {/* Options A, B, C, D */}
                                        <div className="space-y-2">
                                            <label className="block text-[11px] font-bold text-slate-600 dark:text-slate-400">
                                                Options (Select radio for correct answer) *
                                            </label>
                                            <div className="grid grid-cols-1 gap-2">
                                                {bankFormData.options.map((opt, optIdx) => {
                                                    const isCorrect = bankFormData.correctOption === opt.key;
                                                    return (
                                                        <div
                                                            key={opt.key}
                                                            className={`flex items-center gap-2 p-2 rounded-xl border transition ${
                                                                isCorrect
                                                                    ? 'bg-emerald-500/10 border-emerald-500/40 ring-1 ring-emerald-500/30'
                                                                    : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700'
                                                            }`}
                                                        >
                                                            <button
                                                                type="button"
                                                                onClick={() => setBankFormData(f => ({ ...f, correctOption: opt.key }))}
                                                                className={`w-7 h-7 rounded-lg font-bold font-mono text-xs flex items-center justify-center transition shrink-0 ${
                                                                    isCorrect
                                                                        ? 'bg-emerald-600 text-white shadow-sm'
                                                                        : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700 hover:border-emerald-500'
                                                                }`}
                                                                title="Click to set as correct answer"
                                                            >
                                                                {opt.key}
                                                            </button>
                                                            <input
                                                                type="text"
                                                                value={opt.text}
                                                                onChange={e => {
                                                                    const val = e.target.value;
                                                                    setBankFormData(f => {
                                                                        const nextOpts = [...f.options];
                                                                        nextOpts[optIdx] = { ...nextOpts[optIdx], text: val };
                                                                        return { ...f, options: nextOpts };
                                                                    });
                                                                }}
                                                                placeholder={`Option ${opt.key} text (LaTeX supported: $x^2$)`}
                                                                className="flex-1 px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                                                            />
                                                        </div>
                                                    );
                                                })}
                                            </div>
                                        </div>

                                        {/* Explanation */}
                                        <div>
                                            <div className="flex items-center justify-between mb-1">
                                                <label className="text-[11px] font-bold text-slate-600 dark:text-slate-400">
                                                    Explanation / Step-by-Step Solution
                                                </label>
                                                <span className="text-[10px] text-slate-400">
                                                    Shown upon review with full LaTeX rendering
                                                </span>
                                            </div>
                                            <textarea
                                                rows={2}
                                                value={bankFormData.explanation}
                                                onChange={e => setBankFormData(f => ({ ...f, explanation: e.target.value }))}
                                                placeholder="Provide detailed rationale, formulas, and working steps..."
                                                className="w-full px-3 py-2 text-xs bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
                                            />
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* Modal Footer */}
                            <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100 dark:border-slate-800 shrink-0">
                                <button
                                    type="button"
                                    onClick={() => setShowAddBankModal(false)}
                                    disabled={isSavingBankQuestion}
                                    className="py-2 px-4 rounded-xl text-xs font-bold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 transition"
                                >
                                    Cancel
                                </button>
                                <button
                                    type="button"
                                    onClick={handleSaveBankQuestion}
                                    disabled={isSavingBankQuestion}
                                    className="py-2 px-5 rounded-xl text-xs font-bold bg-primary-600 hover:bg-primary-700 disabled:opacity-50 text-white transition flex items-center gap-1.5 shadow-md shadow-primary-600/20"
                                >
                                    {isSavingBankQuestion ? (
                                        <>
                                            <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                                            Saving...
                                        </>
                                    ) : (
                                        <>
                                            <Check className="w-3.5 h-3.5" />
                                            {editingBankQuestion ? 'Update Question' : 'Save Question'}
                                        </>
                                    )}
                                </button>
                            </div>
                        </div>
                    </div>
                )}

                {/* Question Palette Detailed Review Modal */}
                {reviewModalSubmission && (
                    <QuizReviewModal
                        isOpen={Boolean(reviewModalSubmission)}
                        onClose={() => setReviewModalSubmission(null)}
                        submission={reviewModalSubmission}
                    />
                )}

            </main>

            <OfficeCloudFileBrowserModal
                isOpen={Boolean(linkPickerTarget)}
                onClose={() => setLinkPickerTarget(null)}
                mode="link"
                multiple={true}
                title="Link Office & Cloud Reference Files to Quiz"
                selectedIds={(linkPickerTarget === 'edit' ? editLinkedFiles : createLinkedFiles).map(f => f.id)}
                onConfirmLinks={(files) => {
                    if (linkPickerTarget === 'edit') {
                        setEditLinkedFiles(files || []);
                    } else {
                        setCreateLinkedFiles(files || []);
                    }
                    setLinkPickerTarget(null);
                }}
            />
        </div>
    );
}
