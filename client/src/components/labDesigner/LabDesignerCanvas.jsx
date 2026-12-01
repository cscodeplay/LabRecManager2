'use client';

import React, { useState, useEffect, useRef, useCallback, useMemo } from 'react';
import {
    MousePointer, Hand, ArrowRight, Trash2, ZoomIn, ZoomOut,
    RotateCcw, RotateCw, Maximize2, Minimize2, Grid, Magnet,
    Layers, Plus, Check, RefreshCw, X,
    Monitor, Armchair, HardDrive, Wifi, Shield, Box, FileText,
    Settings, Eye, ChevronRight, AlertCircle, Info, Lock,
    Sparkles, DoorOpen, Maximize, UserCheck, Calendar, Sliders,
    HelpCircle, Tv, Projector as ProjectorIcon, Compass
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '@/lib/api';
import { useAuthStore } from '@/lib/store';
import AlmirahShelfModal from './AlmirahShelfModal';
import ChairStudentAssignmentModal from './ChairStudentAssignmentModal';
import HardwareAssetRenderer from './HardwareAssets';
import Lab3DStudioView from './Lab3DStudioView';

const CABLE_COLORS = {
    cat6: { stroke: '#2563eb', label: 'Cat6 UTP', bg: 'bg-blue-500' },
    fiber: { stroke: '#f97316', label: 'Fiber OM3', bg: 'bg-orange-500' },
    power: { stroke: '#10b981', label: 'Power 220V', bg: 'bg-emerald-500' }
};

const COMPUTER_LAB_DEFAULTS = {
    lengthMeters: 7.79,
    breadthMeters: 5.67,
    heightMeters: 3.25,
    scale: 100, // 1 m = 100 px (1 px = 1 cm)
    tableLengthPx: 119,
    tableWidthPx: 60,
    tableHeightMeters: 0.73,
    door: {
        wall: 'bottom',
        offset: 328,
        width: 124,
        heightMeters: 2.04,
        isDouble: true,
        swing: 'inside',
        label: 'MAIN DOUBLE DOOR'
    }
};

function isComputerLabName(name) {
    return String(name || '').toLowerCase().includes('computer');
}

function formatFeetInches(meters) {
    const totalInches = Math.round(Number(meters || 0) * 39.3700787);
    const feet = Math.floor(totalInches / 12);
    const inches = totalInches % 12;
    return `${feet}′ ${inches}″`;
}

function getDefaultRoomDimensions(labName, saved) {
    const isComp = isComputerLabName(labName);
    const defaultDoor = isComp
        ? { ...COMPUTER_LAB_DEFAULTS.door }
        : {
              wall: 'bottom',
              offset: 140,
              width: 90,
              heightMeters: 2.04,
              isDouble: false,
              swing: 'inside',
              label: 'MAIN DOOR'
          };
    const savedDoor = saved?.door || {};
    const doorWidth = typeof savedDoor.width === 'number' ? savedDoor.width : defaultDoor.width;
    return {
        lengthMeters: Number(saved?.lengthMeters || (isComp ? COMPUTER_LAB_DEFAULTS.lengthMeters : 12.0)),
        breadthMeters: Number(saved?.breadthMeters || (isComp ? COMPUTER_LAB_DEFAULTS.breadthMeters : 8.0)),
        heightMeters: Number(saved?.heightMeters || COMPUTER_LAB_DEFAULTS.heightMeters),
        rotation: saved?.rotation || 0,
        scale: saved?.scale || 100,
        door: {
            ...defaultDoor,
            ...savedDoor,
            width: doorWidth,
            heightMeters: Number(savedDoor.heightMeters || defaultDoor.heightMeters),
            isDouble: typeof savedDoor.isDouble === 'boolean' ? savedDoor.isDouble : doorWidth >= 110
        }
    };
}

function normalizeLayoutElement(el) {
    if (!el || typeof el !== 'object') return el;
    const type = String(el.type || '').toLowerCase();
    const isTable = type === 'table' || type === 'desk';
    const fallbackHeight = isTable
        ? COMPUTER_LAB_DEFAULTS.tableWidthPx
        : type === 'chair'
        ? 45
        : type === 'pc' || type === 'computer'
        ? 44
        : 50;
    const resolvedHeight = Number(el.height ?? el.depth ?? fallbackHeight);
    return {
        ...el,
        width: Number(el.width ?? (isTable ? COMPUTER_LAB_DEFAULTS.tableLengthPx : 60)),
        height: resolvedHeight,
        ...(isTable ? { heightMeters: Number(el.heightMeters || COMPUTER_LAB_DEFAULTS.tableHeightMeters) } : {})
    };
}

function buildDoor2DSvg(wall, offset, width, swing, isDouble, roomWidthPx, roomHeightPx) {
    const r = isDouble ? width / 2 : width;
    const mid = offset + r;
    const end = offset + width;
    const sign = swing === 'inside' ? 1 : -1;

    if (!isDouble) {
        if (wall === 'bottom') {
            const y = roomHeightPx;
            const ty = y - sign * r;
            const sweep = swing === 'inside' ? 0 : 1;
            return {
                paths: [`M ${offset} ${y} L ${offset + r} ${y} A ${r} ${r} 0 0 ${sweep} ${offset} ${ty} Z`],
                leaves: [{ x1: offset, y1: y, x2: offset, y2: ty }],
                handles: [{ cx: offset + 6, cy: ty + sign * 14 }]
            };
        }
        if (wall === 'top') {
            const ty = sign * r;
            const sweep = swing === 'inside' ? 1 : 0;
            return {
                paths: [`M ${offset} 0 L ${offset + r} 0 A ${r} ${r} 0 0 ${sweep} ${offset} ${ty} Z`],
                leaves: [{ x1: offset, y1: 0, x2: offset, y2: ty }],
                handles: [{ cx: offset + 6, cy: ty - sign * 14 }]
            };
        }
        if (wall === 'left') {
            const tx = sign * r;
            const sweep = swing === 'inside' ? 0 : 1;
            return {
                paths: [`M 0 ${offset} L 0 ${offset + r} A ${r} ${r} 0 0 ${sweep} ${tx} ${offset} Z`],
                leaves: [{ x1: 0, y1: offset, x2: tx, y2: offset }],
                handles: [{ cx: tx - sign * 14, cy: offset + 6 }]
            };
        }
        const x = roomWidthPx;
        const tx = x - sign * r;
        const sweep = swing === 'inside' ? 1 : 0;
        return {
            paths: [`M ${x} ${offset} L ${x} ${offset + r} A ${r} ${r} 0 0 ${sweep} ${tx} ${offset} Z`],
            leaves: [{ x1: x, y1: offset, x2: tx, y2: offset }],
            handles: [{ cx: tx + sign * 14, cy: offset + 6 }]
        };
    }

    // Twin-leaf architectural double door (half-width leaves meeting at center)
    if (wall === 'bottom') {
        const y = roomHeightPx;
        const ty = y - sign * r;
        const sweepA = swing === 'inside' ? 0 : 1;
        const sweepB = swing === 'inside' ? 1 : 0;
        return {
            paths: [
                `M ${offset} ${y} L ${mid} ${y} A ${r} ${r} 0 0 ${sweepA} ${offset} ${ty} Z`,
                `M ${end} ${y} L ${mid} ${y} A ${r} ${r} 0 0 ${sweepB} ${end} ${ty} Z`
            ],
            leaves: [
                { x1: offset, y1: y, x2: offset, y2: ty },
                { x1: end, y1: y, x2: end, y2: ty }
            ],
            handles: [
                { cx: offset + 5, cy: ty + sign * 12 },
                { cx: end - 5, cy: ty + sign * 12 }
            ]
        };
    }
    if (wall === 'top') {
        const ty = sign * r;
        const sweepA = swing === 'inside' ? 1 : 0;
        const sweepB = swing === 'inside' ? 0 : 1;
        return {
            paths: [
                `M ${offset} 0 L ${mid} 0 A ${r} ${r} 0 0 ${sweepA} ${offset} ${ty} Z`,
                `M ${end} 0 L ${mid} 0 A ${r} ${r} 0 0 ${sweepB} ${end} ${ty} Z`
            ],
            leaves: [
                { x1: offset, y1: 0, x2: offset, y2: ty },
                { x1: end, y1: 0, x2: end, y2: ty }
            ],
            handles: [
                { cx: offset + 5, cy: ty - sign * 12 },
                { cx: end - 5, cy: ty - sign * 12 }
            ]
        };
    }
    if (wall === 'left') {
        const tx = sign * r;
        const sweepA = swing === 'inside' ? 0 : 1;
        const sweepB = swing === 'inside' ? 1 : 0;
        return {
            paths: [
                `M 0 ${offset} L 0 ${mid} A ${r} ${r} 0 0 ${sweepA} ${tx} ${offset} Z`,
                `M 0 ${end} L 0 ${mid} A ${r} ${r} 0 0 ${sweepB} ${tx} ${end} Z`
            ],
            leaves: [
                { x1: 0, y1: offset, x2: tx, y2: offset },
                { x1: 0, y1: end, x2: tx, y2: end }
            ],
            handles: [
                { cx: tx - sign * 12, cy: offset + 5 },
                { cx: tx - sign * 12, cy: end - 5 }
            ]
        };
    }
    const x = roomWidthPx;
    const tx = x - sign * r;
    const sweepA = swing === 'inside' ? 1 : 0;
    const sweepB = swing === 'inside' ? 0 : 1;
    return {
        paths: [
            `M ${x} ${offset} L ${x} ${mid} A ${r} ${r} 0 0 ${sweepA} ${tx} ${offset} Z`,
            `M ${x} ${end} L ${x} ${mid} A ${r} ${r} 0 0 ${sweepB} ${tx} ${end} Z`
        ],
        leaves: [
            { x1: x, y1: offset, x2: tx, y2: offset },
            { x1: x, y1: end, x2: tx, y2: end }
        ],
        handles: [
            { cx: tx + sign * 12, cy: offset + 5 },
            { cx: tx + sign * 12, cy: end - 5 }
        ]
    };
}

export default function LabDesignerCanvas({
    labId,
    labName = 'Computer Lab',
    initialLayout = null,
    assignedClasses = [],
    selectedClassId: externalClassId = ''
}) {
    const { selectedSession } = useAuthStore();
    const activeSessionLabel = selectedSession?.yearLabel || '2026-2027';

    // 1. View Mode (2D Blueprint vs 3D Interactive Studio)
    const [viewMode, setViewMode] = useState('2d'); // '2d' | '3d'

    // 2. Room Physical Boundaries State (Default Computer Lab: 7.79m × 5.67m × 3.25m, 1.24m × 2.04m double door)
    const [roomDimensions, setRoomDimensions] = useState(() =>
        getDefaultRoomDimensions(labName, initialLayout?.roomDimensions)
    );

    // 3. Global Class Selection State
    const [classes, setClasses] = useState(assignedClasses || []);
    const [selectedClassId, setSelectedClassId] = useState(externalClassId || '');
    const [chairAllocations, setChairAllocations] = useState([]);

    // 4. Canvas View State
    const [zoom, setZoom] = useState(0.85);
    const [pan, setPan] = useState({ x: 80, y: 50 });
    const [activeTool, setActiveTool] = useState('select'); // 'select' | 'pan' | 'cable'
    const [snapToGrid, setSnapToGrid] = useState(true);
    const [showGrid, setShowGrid] = useState(true);
    const [isPanning, setIsPanning] = useState(false);
    const [panStart, setPanStart] = useState({ x: 0, y: 0 });
    const spacePressedRef = useRef(false);

    // 5. Inventory & Placement State
    const [inventory, setInventory] = useState([]);
    const [loadingInventory, setLoadingInventory] = useState(false);
    const [showInventoryDrawer, setShowInventoryDrawer] = useState(false);
    const [activeInventoryTab, setActiveInventoryTab] = useState('all');

    // 6. Layout Elements & Cables
    const [elements, setElements] = useState([]);
    const [cables, setCables] = useState([]);
    const [history, setHistory] = useState([]);
    const [historyIndex, setHistoryIndex] = useState(-1);
    const historyRef = useRef([]);
    const historyIndexRef = useRef(-1);

    // 7. Multi-Selection & Marquee State
    const [selectedIds, setSelectedIds] = useState(new Set());
    const [selectedCableId, setSelectedCableId] = useState(null);
    const [selectionBox, setSelectionBox] = useState(null); // { startX, startY, currentX, currentY }

    // 8. Reliable Drag & Rotate Refs (Window-level listeners)
    const dragRef = useRef(null);
    const rotateRef = useRef(null);
    const dragDoorRef = useRef(null);
    const [isDraggingState, setIsDraggingState] = useState(false);
    const [isRotatingState, setIsRotatingState] = useState(false);
    const [isDraggingDoorState, setIsDraggingDoorState] = useState(false);

    // 9. Stable Auto-Save State (ONLY on user changes)
    const [saveStatus, setSaveStatus] = useState('saved'); // 'saved' | 'saving' | 'unsaved' | 'error'
    const autoSaveTimerRef = useRef(null);
    const latestStateRef = useRef({ elements: [], cables: [], roomDimensions: {} });

    // Keep latestStateRef in sync with current state
    useEffect(() => {
        latestStateRef.current = { elements, cables, roomDimensions };
    }, [elements, cables, roomDimensions]);

    // Clear any pending debounce timer on unmount
    useEffect(() => {
        return () => {
            if (autoSaveTimerRef.current) {
                clearTimeout(autoSaveTimerRef.current);
            }
        };
    }, []);

    // 10. Cable Connection State
    const [connectingPort, setConnectingPort] = useState(null);
    const [connectingMousePos, setConnectingMousePos] = useState(null);

    // 11. Modals & Info Popover
    const [activeAlmirah, setActiveAlmirah] = useState(null);
    const [activeChair, setActiveChair] = useState(null);
    const [showInfoPopover, setShowInfoPopover] = useState(false);
    const [autoSeating, setAutoSeating] = useState(false);

    const canvasRef = useRef(null);
    const ROOM_BORDER_PX = 14;

    // Convert viewport client coordinates into interior room coordinates (accounting for pan, zoom, and 14px wall border)
    const clientToRoomCoords = useCallback((clientX, clientY) => {
        if (!canvasRef.current) return { x: 0, y: 0 };
        const rect = canvasRef.current.getBoundingClientRect();
        return {
            x: (clientX - rect.left - pan.x) / zoom - ROOM_BORDER_PX,
            y: (clientY - rect.top - pan.y) / zoom - ROOM_BORDER_PX
        };
    }, [pan.x, pan.y, zoom]);

    // Calculate room dimensions in pixels
    const roomWidthPx = roomDimensions.lengthMeters * roomDimensions.scale;
    const roomHeightPx = roomDimensions.breadthMeters * roomDimensions.scale;

    // Record History for Undo/Redo using refs to prevent stale window listener snapshots
    const recordHistory = useCallback((newElements, newCables) => {
        const base = historyRef.current.slice(0, historyIndexRef.current + 1);
        base.push({
            elements: JSON.parse(JSON.stringify(newElements)),
            cables: JSON.parse(JSON.stringify(newCables))
        });
        if (base.length > 30) base.shift();
        historyRef.current = base;
        historyIndexRef.current = base.length - 1;
        setHistory(base);
        setHistoryIndex(base.length - 1);
    }, []);

    const loadLayoutAndInventory = useCallback(async () => {
        if (!labId) return;
        setLoadingInventory(true);
        try {
            const [layoutRes, invRes, classesRes] = await Promise.all([
                api.get(`/labs/${labId}/layout`),
                api.get(`/labs/${labId}/inventory-pool`),
                api.get('/classes')
            ]);

            const loadedLabName = layoutRes.data?.data?.name || labName;
            const layoutData = layoutRes.data?.data?.layoutConfig || initialLayout;
            let loadedElements = [];
            let loadedCables = [];
            if (layoutData?.roomDimensions) {
                setRoomDimensions(getDefaultRoomDimensions(loadedLabName, layoutData.roomDimensions));
            } else {
                setRoomDimensions(getDefaultRoomDimensions(loadedLabName, null));
            }
            if (layoutData) {
                if (Array.isArray(layoutData.elements)) {
                    loadedElements = layoutData.elements.map(normalizeLayoutElement);
                    setElements(loadedElements);
                }
                if (Array.isArray(layoutData.cables)) {
                    loadedCables = layoutData.cables.map((c, idx) => ({
                        ...c,
                        id: c.id || `cable-${c.fromId || c.from}-${c.toId || c.to}-${idx}`,
                        fromId: c.fromId || c.from,
                        toId: c.toId || c.to
                    }));
                    setCables(loadedCables);
                }
            }
            const seedSnap = [{
                elements: JSON.parse(JSON.stringify(loadedElements)),
                cables: JSON.parse(JSON.stringify(loadedCables))
            }];
            historyRef.current = seedSnap;
            historyIndexRef.current = 0;
            setHistory(seedSnap);
            setHistoryIndex(0);

            const rawInventory = invRes.data?.data?.items || invRes.data?.data?.inventory || invRes.data?.items || [];
            setInventory(rawInventory);

            const allClasses = classesRes.data?.data?.classes || classesRes.data?.classes || [];
            const labClasses = allClasses.filter(c => !c.assignedComputerLabId || c.assignedComputerLabId === labId);
            setClasses(labClasses);

            if (labClasses.length > 0) {
                setSelectedClassId(prev => prev || labClasses[0].id);
            }
        } catch (error) {
            console.error('Failed to load lab data:', error);
            toast.error('Failed to load lab inventory');
        } finally {
            setLoadingInventory(false);
        }
    }, [labId, labName, initialLayout]);

    const loadClassAllocations = useCallback(async (classId) => {
        if (!labId || !classId) return;
        try {
            const res = await api.get(`/labs/${labId}/chair-allocations`, {
                params: { classId }
            });
            const allocs = res.data?.data?.allocations || res.data?.allocations || [];
            setChairAllocations(allocs);
        } catch (error) {
            console.error('Failed to load chair allocations for class:', error);
            toast.error('Failed to load chair allocations');
        }
    }, [labId]);

    // Load Initial Layout & Real Inventory
    useEffect(() => {
        if (!labId) return;
        loadLayoutAndInventory();
    }, [labId, loadLayoutAndInventory]);

    // Sync external selected class
    useEffect(() => {
        if (externalClassId) {
            setSelectedClassId(externalClassId);
        }
    }, [externalClassId]);

    // Load Chair Allocations whenever selectedClassId changes
    useEffect(() => {
        if (!selectedClassId || !labId) return;
        loadClassAllocations(selectedClassId);
    }, [selectedClassId, labId, loadClassAllocations]);

    // ========================================================
    // DISCRETE AUTO-SAVE (CALLED ONLY ON REAL USER ACTIONS)
    // ========================================================
    const markDirtyAndSave = useCallback((overrideElements, overrideCables, overrideDims) => {
        if (!labId) return;
        setSaveStatus('saving');

        if (autoSaveTimerRef.current) {
            clearTimeout(autoSaveTimerRef.current);
        }

        autoSaveTimerRef.current = setTimeout(async () => {
            try {
                const current = latestStateRef.current;
                const layoutConfig = {
                    roomDimensions: overrideDims || current.roomDimensions,
                    elements: overrideElements || current.elements,
                    cables: overrideCables || current.cables,
                    updatedAt: new Date().toISOString()
                };
                await api.put(`/labs/${labId}/layout`, { layoutConfig });
                setSaveStatus('saved');
            } catch (err) {
                console.error('Auto-save error:', err);
                setSaveStatus('error');
            }
        }, 1000);
    }, [labId]);

    // Active Global Class Object
    const activeClass = useMemo(() => {
        return classes.find(c => c.id === selectedClassId) || null;
    }, [classes, selectedClassId]);

    // Placed item lookup sets + count of available (unplaced) inventory items
    const placedInvIds = useMemo(() => {
        const ids = new Set();
        elements.forEach(el => {
            if (el.invId) ids.add(el.invId);
            if (el.itemNumber) ids.add(el.itemNumber);
        });
        return ids;
    }, [elements]);

    const availableInventoryCount = useMemo(() => {
        return inventory.filter(item =>
            !placedInvIds.has(item.id) && !(item.itemNumber && placedInvIds.has(item.itemNumber))
        ).length;
    }, [inventory, placedInvIds]);

    // Live Lab Occupancy Stats (real counts, never masking 0 as 40)
    const placedStats = useMemo(() => {
        const chairsCount = elements.filter(el => el.type === 'chair').length;
        const tablesCount = elements.filter(el => el.type === 'table').length;
        const pcsCount = elements.filter(el => el.type === 'pc' || el.type === 'laptop').length;
        const allocatedCount = chairAllocations.length;
        const enrolledCount = activeClass?._count?.enrollments ?? activeClass?.students?.length ?? 0;
        const occupancyRate = chairsCount > 0 ? Math.round((allocatedCount / chairsCount) * 100) : 0;
        const isOvercapacity = chairsCount > 0 && enrolledCount > chairsCount;
        const vacantCount = Math.max(0, chairsCount - allocatedCount);

        return {
            chairsCount,
            tablesCount,
            pcsCount,
            allocatedCount,
            enrolledCount,
            occupancyRate,
            isOvercapacity,
            vacantCount
        };
    }, [elements, chairAllocations, activeClass]);

    const handleUndo = useCallback(() => {
        if (historyIndexRef.current > 0) {
            const nextIdx = historyIndexRef.current - 1;
            const prevState = historyRef.current[nextIdx];
            historyIndexRef.current = nextIdx;
            setHistoryIndex(nextIdx);
            setElements(prevState.elements);
            setCables(prevState.cables);
            setSelectedIds(new Set());
            setSelectedCableId(null);
            markDirtyAndSave(prevState.elements, prevState.cables);
        }
    }, [markDirtyAndSave]);

    const handleRedo = useCallback(() => {
        if (historyIndexRef.current < historyRef.current.length - 1) {
            const nextIdx = historyIndexRef.current + 1;
            const nextState = historyRef.current[nextIdx];
            historyIndexRef.current = nextIdx;
            setHistoryIndex(nextIdx);
            setElements(nextState.elements);
            setCables(nextState.cables);
            setSelectedIds(new Set());
            setSelectedCableId(null);
            markDirtyAndSave(nextState.elements, nextState.cables);
        }
    }, [markDirtyAndSave]);

    // Delete single or selected elements (safe with latestStateRef)
    const handleDeleteSelected = useCallback(() => {
        const current = latestStateRef.current;
        if (selectedIds.size === 0) return;
        const toDelete = new Set(selectedIds);

        const newElements = current.elements.filter(el => !toDelete.has(el.id));
        const newCables = current.cables.filter(c => !toDelete.has(c.fromId) && !toDelete.has(c.toId));

        setElements(newElements);
        setCables(newCables);
        setSelectedIds(new Set());
        recordHistory(newElements, newCables);
        markDirtyAndSave(newElements, newCables);
        toast.success(`Removed ${toDelete.size} item(s) to inventory`, { icon: '📦' });
    }, [selectedIds, recordHistory, markDirtyAndSave]);

    // ========================================================
    // GLOBAL WINDOW LISTENERS FOR DRAGGING, ROTATING & DOOR
    // ========================================================
    useEffect(() => {
        const handleWindowMouseMove = (e) => {
            // 1. Dragging Element(s) independently
            if (dragRef.current?.isDragging) {
                const { startMouseX, startMouseY, items } = dragRef.current;
                const dx = (e.clientX - startMouseX) / zoom;
                const dy = (e.clientY - startMouseY) / zoom;

                if (Math.hypot(dx, dy) > 2) {
                    dragRef.current.hasMoved = true;
                }

                setElements(prev => prev.map(el => {
                    const snap = items.find(it => it.id === el.id);
                    if (!snap) return el;

                    let nx = snap.startX + dx;
                    let ny = snap.startY + dy;

                    if (snapToGrid) {
                        nx = Math.round(nx / 20) * 20;
                        ny = Math.round(ny / 20) * 20;
                    }

                    nx = Math.max(0, Math.min(roomWidthPx - el.width, nx));
                    ny = Math.max(0, Math.min(roomHeightPx - el.height, ny));

                    return { ...el, x: nx, y: ny };
                }));
                return;
            }

            // 2. Rotating Element relative to room interior center
            if (rotateRef.current?.isRotating && canvasRef.current) {
                const { x: mouseCanvasX, y: mouseCanvasY } = clientToRoomCoords(e.clientX, e.clientY);
                const { centerX, centerY, elementId } = rotateRef.current;

                let angle = Math.round(Math.atan2(mouseCanvasY - centerY, mouseCanvasX - centerX) * (180 / Math.PI) + 90);
                if (e.shiftKey) {
                    angle = Math.round(angle / 15) * 15;
                }
                angle = ((angle % 360) + 360) % 360;

                setElements(prev => prev.map(el =>
                    el.id === elementId ? { ...el, rotation: angle } : el
                ));
                return;
            }

            // 3. Dragging Door along Room Boundary Walls
            if (dragDoorRef.current?.isDragging && canvasRef.current) {
                const { x: mouseCanvasX, y: mouseCanvasY } = clientToRoomCoords(e.clientX, e.clientY);

                // Read latest door width so toggling Single <-> Double never uses stale closure width
                const fallbackDoorW = isComputerLabName(labName) ? 124 : 90;
                const doorW = latestStateRef.current.roomDimensions?.door?.width || fallbackDoorW;
                const distBottom = Math.abs(mouseCanvasY - roomHeightPx);
                const distTop = Math.abs(mouseCanvasY - 0);
                const distLeft = Math.abs(mouseCanvasX - 0);
                const distRight = Math.abs(mouseCanvasX - roomWidthPx);

                const minDist = Math.min(distBottom, distTop, distLeft, distRight);
                let wall = 'bottom';
                let rawOffset = 0;

                if (minDist === distBottom) {
                    wall = 'bottom';
                    rawOffset = mouseCanvasX - doorW / 2;
                } else if (minDist === distTop) {
                    wall = 'top';
                    rawOffset = mouseCanvasX - doorW / 2;
                } else if (minDist === distLeft) {
                    wall = 'left';
                    rawOffset = mouseCanvasY - doorW / 2;
                } else {
                    wall = 'right';
                    rawOffset = mouseCanvasY - doorW / 2;
                }

                // Grid snap BEFORE final corner-safe clamping so offset never snaps below 10 or overflows corner
                const snapped = snapToGrid ? Math.round(rawOffset / 20) * 20 : Math.round(rawOffset);
                const wallLength = (wall === 'bottom' || wall === 'top') ? roomWidthPx : roomHeightPx;
                const maxOffset = Math.max(10, wallLength - doorW - 10);
                const safeOffset = Math.max(10, Math.min(maxOffset, snapped));

                setRoomDimensions(prev => ({
                    ...prev,
                    door: {
                        ...(prev.door || COMPUTER_LAB_DEFAULTS.door),
                        wall,
                        offset: safeOffset
                    }
                }));
            }
        };

        const handleWindowMouseUp = () => {
            // Drag Finished
            if (dragRef.current?.isDragging) {
                const hasMoved = dragRef.current.hasMoved;
                dragRef.current = null;
                setIsDraggingState(false);
                if (hasMoved) {
                    const current = latestStateRef.current;
                    markDirtyAndSave(current.elements, current.cables, current.roomDimensions);
                    recordHistory(current.elements, current.cables);
                }
            }

            // Rotate Finished
            if (rotateRef.current?.isRotating) {
                rotateRef.current = null;
                setIsRotatingState(false);
                const current = latestStateRef.current;
                markDirtyAndSave(current.elements, current.cables, current.roomDimensions);
                recordHistory(current.elements, current.cables);
            }

            // Door Drag Finished (always save latestStateRef so recently placed items are preserved)
            if (dragDoorRef.current?.isDragging) {
                dragDoorRef.current = null;
                setIsDraggingDoorState(false);
                const current = latestStateRef.current;
                markDirtyAndSave(current.elements, current.cables, current.roomDimensions);
                const currentDoor = current.roomDimensions?.door;
                toast.success(`Door placed on ${currentDoor?.wall?.toUpperCase()} wall at ${((currentDoor?.offset || 0) / 100).toFixed(1)}m`, { icon: '🚪' });
            }

            // Clear viewport pan / marquee even if mouse was released outside canvas bounds
            setIsPanning(false);
            setSelectionBox(null);
        };

        window.addEventListener('mousemove', handleWindowMouseMove);
        window.addEventListener('mouseup', handleWindowMouseUp);

        return () => {
            window.removeEventListener('mousemove', handleWindowMouseMove);
            window.removeEventListener('mouseup', handleWindowMouseUp);
        };
    }, [zoom, snapToGrid, roomWidthPx, roomHeightPx, labName, clientToRoomCoords, markDirtyAndSave, recordHistory]);

    // Element MouseDown (Independent or Multi-Select Drag)
    const handleElementMouseDown = (e, el) => {
        if (activeTool === 'pan' || activeTool === 'cable' || spacePressedRef.current) return;
        e.stopPropagation();

        let activeSelection = selectedIds;
        // Shift or Ctrl for multi-selection
        if (e.shiftKey || e.ctrlKey || e.metaKey) {
            activeSelection = new Set(selectedIds);
            if (activeSelection.has(el.id)) activeSelection.delete(el.id);
            else activeSelection.add(el.id);
            setSelectedIds(activeSelection);
        } else if (!selectedIds.has(el.id)) {
            // Single independent selection
            activeSelection = new Set([el.id]);
            setSelectedIds(activeSelection);
        }
        setSelectedCableId(null);

        // Setup Drag Snapshot
        setIsDraggingState(true);
        dragRef.current = {
            isDragging: true,
            startMouseX: e.clientX,
            startMouseY: e.clientY,
            hasMoved: false,
            items: elements
                .filter(item => activeSelection.has(item.id))
                .map(item => ({ id: item.id, startX: item.x, startY: item.y }))
        };
    };

    // Rotation Handle MouseDown
    const handleRotationHandleMouseDown = (e, el) => {
        e.stopPropagation();
        e.preventDefault();
        setIsRotatingState(true);
        rotateRef.current = {
            isRotating: true,
            elementId: el.id,
            centerX: el.x + el.width / 2,
            centerY: el.y + el.height / 2
        };
    };

    // Rotate selected elements by delta (side-effects kept strictly outside setState updater)
    const rotateElementBy = (elementId, delta) => {
        const current = latestStateRef.current;
        const updated = current.elements.map(el => {
            if (el.id === elementId || selectedIds.has(el.id)) {
                return { ...el, rotation: (((el.rotation || 0) + delta) % 360 + 360) % 360 };
            }
            return el;
        });
        setElements(updated);
        recordHistory(updated, current.cables);
        markDirtyAndSave(updated, current.cables);
    };

    // Set exact angle
    const setElementExactAngle = (elementId, angle) => {
        const current = latestStateRef.current;
        const updated = current.elements.map(el =>
            el.id === elementId ? { ...el, rotation: angle } : el
        );
        setElements(updated);
        recordHistory(updated, current.cables);
        markDirtyAndSave(updated, current.cables);
    };

    // Keyboard Shortcuts (Delete, Arrow Keys, Ctrl+A, Ctrl+Z/Y, Space Pan, Escape)
    useEffect(() => {
        const handleKeyDown = (e) => {
            if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
            if (activeChair || activeAlmirah || showInventoryDrawer) return;

            if (e.code === 'Space') {
                e.preventDefault();
                spacePressedRef.current = true;
                return;
            }

            if (e.key === 'Escape') {
                setSelectedIds(new Set());
                setSelectedCableId(null);
                setConnectingPort(null);
                setConnectingMousePos(null);
                return;
            }

            // Select All (Ctrl+A or Cmd+A)
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
                e.preventDefault();
                setSelectedIds(new Set(elements.map(el => el.id)));
                return;
            }

            // Undo / Redo (Ctrl+Z, Ctrl+Shift+Z, Ctrl+Y)
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'z') {
                e.preventDefault();
                if (e.shiftKey) handleRedo();
                else handleUndo();
                return;
            }
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'y') {
                e.preventDefault();
                handleRedo();
                return;
            }

            // Delete / Backspace
            if (e.key === 'Delete' || e.key === 'Backspace') {
                if (selectedIds.size > 0) {
                    e.preventDefault();
                    handleDeleteSelected();
                    return;
                }
                if (selectedCableId) {
                    e.preventDefault();
                    const newCables = cables.filter(c => c.id !== selectedCableId);
                    setCables(newCables);
                    setSelectedCableId(null);
                    recordHistory(elements, newCables);
                    markDirtyAndSave(elements, newCables);
                    return;
                }
            }

            // Arrow Keys: Nudge selected items
            if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
                if (selectedIds.size === 0) return;
                e.preventDefault();

                const step = e.shiftKey ? 40 : (snapToGrid ? 20 : 10);
                const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
                const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;

                const updated = elements.map(el => {
                    if (selectedIds.has(el.id)) {
                        const newX = Math.max(0, Math.min(roomWidthPx - el.width, el.x + dx));
                        const newY = Math.max(0, Math.min(roomHeightPx - el.height, el.y + dy));
                        return { ...el, x: newX, y: newY };
                    }
                    return el;
                });
                setElements(updated);
                markDirtyAndSave(updated, cables);
            }
        };

        const handleKeyUp = (e) => {
            if (e.code === 'Space') {
                spacePressedRef.current = false;
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        window.addEventListener('keyup', handleKeyUp);
        return () => {
            window.removeEventListener('keydown', handleKeyDown);
            window.removeEventListener('keyup', handleKeyUp);
        };
    }, [elements, selectedIds, selectedCableId, activeChair, activeAlmirah, showInventoryDrawer, snapToGrid, roomWidthPx, roomHeightPx, cables, markDirtyAndSave, recordHistory, handleDeleteSelected, handleUndo, handleRedo]);

    // Rotate Room Orientation 90° clockwise (rotates room dimensions, items, and perimeter door consistently)
    const handleRotateRoom = () => {
        const current = latestStateRef.current;
        const prevDims = current.roomDimensions;
        const oldW = prevDims.lengthMeters * prevDims.scale;
        const oldH = prevDims.breadthMeters * prevDims.scale;
        const newW = oldH;
        const newH = oldW;
        const nextRot = ((prevDims.rotation || 0) + 90) % 360;

        // Rotate door wall and offset using (x, y) -> (oldH - y, x)
        const oldDoor = prevDims.door || { wall: 'bottom', offset: 140, width: 90, swing: 'inside', label: 'MAIN DOOR' };
        const doorW = oldDoor.width || 90;
        const oldWall = oldDoor.wall || 'bottom';
        let nextWall = 'bottom';
        let nextOffset = oldDoor.offset || 140;

        if (oldWall === 'bottom') {
            nextWall = 'left';
            nextOffset = oldDoor.offset || 140;
        } else if (oldWall === 'left') {
            nextWall = 'top';
            nextOffset = oldH - (oldDoor.offset || 140) - doorW;
        } else if (oldWall === 'top') {
            nextWall = 'right';
            nextOffset = oldDoor.offset || 140;
        } else {
            nextWall = 'bottom';
            nextOffset = oldH - (oldDoor.offset || 140) - doorW;
        }
        const maxDoorOffset = Math.max(10, ((nextWall === 'bottom' || nextWall === 'top') ? newW : newH) - doorW - 10);
        const safeDoorOffset = Math.max(10, Math.min(maxDoorOffset, Math.round(nextOffset)));

        // Rotate all elements 90° clockwise around room origin and keep them within new room boundaries
        const rotatedElements = current.elements.map(el => {
            const cx = el.x + el.width / 2;
            const cy = el.y + el.height / 2;
            const newCx = oldH - cy;
            const newCy = cx;
            const nx = Math.max(0, Math.min(newW - el.width, Math.round(newCx - el.width / 2)));
            const ny = Math.max(0, Math.min(newH - el.height, Math.round(newCy - el.height / 2)));
            return {
                ...el,
                x: nx,
                y: ny,
                rotation: ((el.rotation || 0) + 90) % 360
            };
        });

        const nextDims = {
            ...prevDims,
            rotation: nextRot,
            lengthMeters: prevDims.breadthMeters,
            breadthMeters: prevDims.lengthMeters,
            door: {
                ...oldDoor,
                wall: nextWall,
                offset: safeDoorOffset
            }
        };

        setRoomDimensions(nextDims);
        setElements(rotatedElements);
        recordHistory(rotatedElements, current.cables);
        markDirtyAndSave(rotatedElements, current.cables, nextDims);
        toast.success(`Room rotated to ${nextRot}°`, { icon: '🔄' });
    };

    // Canvas Background Mouse Events (Pan / Marquee Box Selection)
    const handleCanvasMouseDown = (e) => {
        if (activeTool === 'pan' || e.button === 1 || spacePressedRef.current) {
            setIsPanning(true);
            setPanStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
            return;
        }

        if (e.target.closest('.canvas-element') || e.target.closest('.cable-badge') || e.target.closest('.port-anchor') || e.target.closest('.canvas-door')) {
            return;
        }

        const { x: canvasX, y: canvasY } = clientToRoomCoords(e.clientX, e.clientY);

        // Cancel in-progress cable connect if user clicks blank canvas
        if (connectingPort) {
            setConnectingPort(null);
            setConnectingMousePos(null);
        }

        // Clear selection unless Shift/Ctrl pressed
        if (!e.shiftKey && !e.ctrlKey && !e.metaKey) {
            setSelectedIds(new Set());
            setSelectedCableId(null);
        }

        // Start marquee box
        setSelectionBox({
            startX: canvasX,
            startY: canvasY,
            currentX: canvasX,
            currentY: canvasY
        });
    };

    const handleCanvasMouseMove = (e) => {
        if (isPanning) {
            setPan({
                x: e.clientX - panStart.x,
                y: e.clientY - panStart.y
            });
            return;
        }

        const { x: currentCanvasX, y: currentCanvasY } = clientToRoomCoords(e.clientX, e.clientY);

        // Cable rubberband wire
        if (connectingPort) {
            setConnectingMousePos({ x: currentCanvasX, y: currentCanvasY });
        }

        // Marquee selection box
        if (selectionBox) {
            setSelectionBox(prev => prev ? ({
                ...prev,
                currentX: currentCanvasX,
                currentY: currentCanvasY
            }) : null);

            const minX = Math.min(selectionBox.startX, currentCanvasX);
            const maxX = Math.max(selectionBox.startX, currentCanvasX);
            const minY = Math.min(selectionBox.startY, currentCanvasY);
            const maxY = Math.max(selectionBox.startY, currentCanvasY);

            const newSelected = new Set(e.shiftKey ? selectedIds : []);
            elements.forEach(el => {
                if (
                    el.x < maxX &&
                    el.x + el.width > minX &&
                    el.y < maxY &&
                    el.y + el.height > minY
                ) {
                    newSelected.add(el.id);
                }
            });
            setSelectedIds(newSelected);
        }
    };

    const handleCanvasMouseUp = () => {
        setIsPanning(false);
        setSelectionBox(null);
    };

    // Mouse Wheel Zoom in 2D Viewport
    const handleCanvasWheel = (e) => {
        const delta = e.deltaY < 0 ? 0.08 : -0.08;
        setZoom(z => Math.max(0.4, Math.min(2.5, Math.round((z + delta) * 100) / 100)));
    };

    // Zoom Handlers
    const handleZoomIn = () => setZoom(z => Math.min(2.5, Math.round((z + 0.15) * 100) / 100));
    const handleZoomOut = () => setZoom(z => Math.max(0.4, Math.round((z - 0.15) * 100) / 100));
    const handleFitToScreen = () => {
        if (!canvasRef.current) return;
        const rect = canvasRef.current.getBoundingClientRect();
        const scaleX = (rect.width - 140) / roomWidthPx;
        const scaleY = (rect.height - 140) / roomHeightPx;
        const fitZoom = Math.max(0.4, Math.min(1.2, Math.min(scaleX, scaleY)));
        setZoom(fitZoom);
        setPan({
            x: Math.max(40, (rect.width - roomWidthPx * fitZoom) / 2),
            y: Math.max(30, (rect.height - roomHeightPx * fitZoom) / 2)
        });
    };

    // One-Click Auto Seat Active Class
    const handleAutoSeatActive = async () => {
        if (!selectedClassId) {
            toast.error('Please select a class to auto-seat');
            return;
        }

        setAutoSeating(true);
        try {
            const res = await api.post(`/labs/${labId}/auto-seat-allocation`, {
                classId: selectedClassId,
                sessionId: activeSessionLabel
            });

            toast.success(res.data?.message || 'Students automatically assigned to chairs & computers!', { icon: '✨' });
            loadClassAllocations(selectedClassId);
        } catch (error) {
            console.error('Auto seat error:', error);
            toast.error(error.response?.data?.message || 'Failed to auto-seat class');
        } finally {
            setAutoSeating(false);
        }
    };

    // Place an Item from Inventory Pool onto the Canvas
    const handlePlaceItem = (item) => {
        if (placedInvIds.has(item.id) || (item.itemNumber && placedInvIds.has(item.itemNumber))) {
            toast.error('This item is already placed on the floor');
            return;
        }

        const type = (item.itemType || '').toLowerCase();
        let width = 60;
        let height = 50;
        let heightMeters;

        if (type === 'table' || type === 'desk') {
            width = COMPUTER_LAB_DEFAULTS.tableLengthPx; // 1.19 m
            height = COMPUTER_LAB_DEFAULTS.tableWidthPx; // 0.60 m
            heightMeters = COMPUTER_LAB_DEFAULTS.tableHeightMeters; // 0.73 m
        }
        else if (type === 'chair') { width = 42; height = 42; }
        else if (type === 'pc' || type === 'computer') { width = 48; height = 40; }
        else if (type === 'laptop') { width = 46; height = 38; }
        else if (type === 'tablet') { width = 36; height = 46; }
        else if (type === 'switch' || type === 'router') { width = 100; height = 34; }
        else if (type === 'printer' || type === 'lab_equipment') { width = 56; height = 48; }
        else if (type === 'speaker') { width = 40; height = 46; }
        else if (type === 'projector') { width = 55; height = 48; }
        else if (type === 'interactive_panel' || type === 'panel') { width = 140; height = 46; }
        else if (type === 'furniture' || type === 'almirah') { width = 70; height = 50; }

        // Place near center with slight random offset
        const posX = Math.round((roomWidthPx / 2 - width / 2 + (Math.random() * 80 - 40)) / 20) * 20;
        const posY = Math.round((roomHeightPx / 2 - height / 2 + (Math.random() * 80 - 40)) / 20) * 20;

        const newElement = {
            id: `el_${Date.now()}_${Math.random().toString(36).substr(2, 5)}`,
            invId: item.id,
            itemNumber: item.itemNumber,
            type,
            modelNo: item.modelNo,
            brand: item.brand,
            label: item.itemNumber || item.modelNo || type.toUpperCase(),
            x: Math.max(10, Math.min(roomWidthPx - width - 10, posX)),
            y: Math.max(10, Math.min(roomHeightPx - height - 10, posY)),
            width,
            height,
            ...(heightMeters ? { heightMeters } : {}),
            rotation: 0,
            imageUrl: item.imageUrl || null
        };

        const updated = [...elements, newElement];
        setElements(updated);
        setSelectedIds(new Set([newElement.id]));
        recordHistory(updated, cables);
        markDirtyAndSave(updated, cables);
        toast.success(`Placed ${newElement.label} on floorplan`, { icon: '📐' });
    };

    // Architectural Layout Template using exact 1.19m x 0.60m x 0.73m tables inside active room bounds
    const handleApplyStandardTemplate = () => {
        const standardElements = [];
        const tablePool = inventory.filter(i => (i.itemType || '').toLowerCase() === 'table');
        const chairPool = inventory.filter(i => (i.itemType || '').toLowerCase() === 'chair');
        const pcPool = inventory.filter(i => (i.itemType || '').toLowerCase() === 'pc');
        const almirahPool = inventory.filter(i => (i.itemType || '').toLowerCase() === 'furniture' || (i.itemType || '').toLowerCase() === 'almirah');
        const switchPool = inventory.filter(i => (i.itemType || '').toLowerCase() === 'switch');
        const routerPool = inventory.filter(i => (i.itemType || '').toLowerCase() === 'router');
        const projectorPool = inventory.filter(i => (i.itemType || '').toLowerCase() === 'projector');
        const panelPool = inventory.filter(i => (i.itemType || '').toLowerCase() === 'interactive_panel');

        const firstNamedItem = inventory.find(i => i.itemNumber && i.itemNumber.includes('-'));
        const labPrefix = firstNamedItem
            ? firstNamedItem.itemNumber.split('-')[0]
            : (labName.includes('2') ? 'CL2' : 'CL1');

        const tableW = COMPUTER_LAB_DEFAULTS.tableLengthPx; // 119 px (1.19 m)
        const tableH = COMPUTER_LAB_DEFAULTS.tableWidthPx;  // 60 px (0.60 m)
        const pcW = 48;
        const pcH = 38;
        const chairSize = 40;

        // Fit maximum non-overlapping architectural workstations inside the room
        const cols = Math.max(1, Math.min(8, Math.floor((roomWidthPx - 36) / (tableW + 12))));
        const topStart = 66;
        const bottomReserve = 64; // clears 62cm twin double-door inward swing
        const rowStep = Math.max(tableH + chairSize + 4, Math.floor((roomHeightPx - topStart - bottomReserve) / Math.max(1, Math.floor((roomHeightPx - topStart - bottomReserve) / 106))));
        const maxRows = Math.max(1, Math.floor((roomHeightPx - topStart - bottomReserve) / 106));
        const maxPhysicalSeats = cols * maxRows;
        const requestedSeats = Math.max(tablePool.length, chairPool.length, pcPool.length) || 20;
        const targetSeats = Math.min(40, maxPhysicalSeats, requestedSeats);

        // Compute clean column X positions (including center corridor for 5-column 7.79m computer lab)
        let colXs = [];
        if (cols === 5 && roomWidthPx >= 750 && roomWidthPx <= 820) {
            colXs = [24, 154, 344, 476, 608]; // 71px center aisle between col 1 & 2, 52px right wall bay
        } else {
            const totalGap = Math.max(0, roomWidthPx - 48 - cols * tableW);
            const gap = cols > 1 ? Math.floor(totalGap / (cols - 1)) : 0;
            colXs = Array.from({ length: cols }, (_, c) => 24 + c * (tableW + gap));
        }

        for (let seatIndex = 0; seatIndex < targetSeats; seatIndex++) {
            const r = Math.floor(seatIndex / cols);
            const c = seatIndex % cols;
            const num = String(seatIndex + 1).padStart(3, '0');

            const tableItem = tablePool[seatIndex] || { itemNumber: `${labPrefix}-TL-${num}`, itemType: 'table' };
            const chairItem = chairPool[seatIndex] || { itemNumber: `${labPrefix}-CH-${num}`, itemType: 'chair' };
            const pcItem = pcPool[seatIndex] || { itemNumber: `${labPrefix}-PC-${num}`, itemType: 'pc' };

            const deskX = Math.max(12, Math.min(roomWidthPx - tableW - 12, colXs[c] ?? 24));
            const deskY = Math.max(topStart, Math.min(roomHeightPx - tableH - chairSize - 12, topStart + r * Math.min(112, rowStep)));

            standardElements.push({
                id: `tbl_${seatIndex + 1}`,
                invId: tableItem.id,
                itemNumber: tableItem.itemNumber,
                type: 'table',
                label: tableItem.itemNumber,
                x: deskX,
                y: deskY,
                width: tableW,
                height: tableH,
                heightMeters: COMPUTER_LAB_DEFAULTS.tableHeightMeters,
                rotation: 0
            });

            standardElements.push({
                id: `pc_${seatIndex + 1}`,
                invId: pcItem.id,
                itemNumber: pcItem.itemNumber,
                type: 'pc',
                label: pcItem.itemNumber,
                modelNo: pcItem.modelNo,
                brand: pcItem.brand,
                x: Math.round(deskX + (tableW - pcW) / 2),
                y: deskY + 8,
                width: pcW,
                height: pcH,
                parentId: `tbl_${seatIndex + 1}`,
                rotation: 0,
                imageUrl: pcItem.imageUrl || '/lab-assets/models/hp-prodesk-400.png'
            });

            standardElements.push({
                id: `ch_${seatIndex + 1}`,
                invId: chairItem.id,
                itemNumber: chairItem.itemNumber,
                chairIdentifier: chairItem.itemNumber,
                computerIdentifier: pcItem.itemNumber,
                type: 'chair',
                label: chairItem.itemNumber,
                x: Math.round(deskX + (tableW - chairSize) / 2),
                y: deskY + tableH + 4,
                width: chairSize,
                height: chairSize,
                rotation: 0
            });
        }

        // Almirahs along front-left corner bay
        almirahPool.slice(0, 2).forEach((alm, idx) => {
            standardElements.push({
                id: `alm_${idx + 1}`,
                invId: alm.id,
                itemNumber: alm.itemNumber,
                type: 'almirah',
                label: alm.itemNumber,
                x: idx === 0 ? 18 : 98,
                y: 12,
                width: 72,
                height: 44,
                rotation: 0
            });
        });

        // Switch & Router along front-right networking bay
        if (switchPool[0]) {
            standardElements.push({
                id: 'sw_1',
                invId: switchPool[0].id,
                itemNumber: switchPool[0].itemNumber,
                type: 'switch',
                label: switchPool[0].itemNumber,
                modelNo: switchPool[0].modelNo,
                brand: switchPool[0].brand,
                x: Math.max(460, roomWidthPx - 250),
                y: 14,
                width: 100,
                height: 32,
                rotation: 0,
                imageUrl: switchPool[0].imageUrl || '/lab-assets/models/cisco-catalyst-2960.png'
            });
        }
        if (routerPool[0]) {
            standardElements.push({
                id: 'rt_1',
                invId: routerPool[0].id,
                itemNumber: routerPool[0].itemNumber,
                type: 'router',
                label: routerPool[0].itemNumber,
                modelNo: routerPool[0].modelNo,
                brand: routerPool[0].brand,
                x: Math.max(570, roomWidthPx - 135),
                y: 14,
                width: 100,
                height: 32,
                rotation: 0,
                imageUrl: routerPool[0].imageUrl || '/lab-assets/models/mikrotik-ccr2004.png'
            });
        }

        if (projectorPool[0]) {
            standardElements.push({
                id: 'pr_1',
                invId: projectorPool[0].id,
                itemNumber: projectorPool[0].itemNumber,
                type: 'projector',
                label: projectorPool[0].itemNumber,
                modelNo: projectorPool[0].modelNo,
                brand: projectorPool[0].brand,
                x: Math.round(roomWidthPx / 2 - 28),
                y: 230,
                width: 55,
                height: 48,
                rotation: 0,
                imageUrl: projectorPool[0].imageUrl || '/lab-assets/models/epson-eb-e01.png'
            });
        }
        if (panelPool[0]) {
            standardElements.push({
                id: 'pn_1',
                invId: panelPool[0].id,
                itemNumber: panelPool[0].itemNumber,
                type: 'interactive_panel',
                label: panelPool[0].itemNumber,
                modelNo: panelPool[0].modelNo,
                brand: panelPool[0].brand,
                x: Math.round(roomWidthPx / 2 - 70),
                y: 10,
                width: 140,
                height: 44,
                rotation: 0,
                imageUrl: panelPool[0].imageUrl || '/lab-assets/models/maxhub-v6-75.png'
            });
        }

        setElements(standardElements);
        setCables([]);
        setSelectedIds(new Set());
        setSelectedCableId(null);
        recordHistory(standardElements, []);
        markDirtyAndSave(standardElements, []);
        toast.success(
            `Applied ${targetSeats}-station layout (tables: 1.19×0.60×0.73m inside ${roomDimensions.lengthMeters}×${roomDimensions.breadthMeters}×${roomDimensions.heightMeters || 3.25}m room)`,
            { icon: '✨' }
        );
    };

    // Find allocated student for a chair in active class
    const getAllocatedStudent = (chairIdent) => {
        if (!chairIdent) return null;
        return chairAllocations.find(a => a.chairIdentifier === chairIdent);
    };

    // Find single selected element (for floating action toolbar)
    const singleSelectedElement = useMemo(() => {
        if (selectedIds.size === 1) {
            const id = Array.from(selectedIds)[0];
            return elements.find(el => el.id === id) || null;
        }
        return null;
    }, [selectedIds, elements]);

    return (
        <div className="relative w-full h-[calc(100vh-3.5rem)] bg-slate-100 dark:bg-slate-950 overflow-hidden select-none font-sans flex flex-col">
            {/* ======================================================== */}
            {/* 1. TOP SLEEK CONTROL BAR                                 */}
            {/* ======================================================== */}
            <header className="h-14 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 px-4 flex items-center justify-between z-30 select-none gap-4 shadow-xs">
                {/* Left: Global Class Selector & Auto-Seat */}
                <div className="flex items-center gap-3">
                    <div className="flex items-center gap-2">
                        <label className="text-3xs uppercase font-bold text-slate-500 dark:text-slate-400">Class:</label>
                        <select
                            value={selectedClassId}
                            onChange={(e) => setSelectedClassId(e.target.value)}
                            className="text-xs font-semibold rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-3 py-1.5 text-slate-900 dark:text-white focus:ring-2 focus:ring-indigo-500 focus:outline-none"
                        >
                            {classes.map(c => (
                                <option key={c.id} value={c.id}>
                                    {c.name} {c.stream ? `(${c.stream})` : ''}
                                </option>
                            ))}
                        </select>
                    </div>

                    {/* Auto-Seat Class */}
                    <button
                        type="button"
                        onClick={handleAutoSeatActive}
                        disabled={autoSeating || !selectedClassId || placedStats.chairsCount === 0}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs shadow-xs disabled:opacity-40 transition-all"
                    >
                        {autoSeating ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                        <span>Auto-Seat Class</span>
                    </button>
                </div>

                {/* Center: 2D Blueprint vs 3D Studio Toggle & Live Occupancy */}
                <div className="flex items-center gap-3">
                    {/* 2D / 3D Mode Switcher */}
                    <div className="flex items-center bg-slate-100 dark:bg-slate-800 p-0.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-bold">
                        <button
                            type="button"
                            onClick={() => setViewMode('2d')}
                            className={`flex items-center gap-1.5 px-3 py-1 rounded-lg transition-all ${
                                viewMode === '2d'
                                    ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-xs'
                                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-white'
                            }`}
                        >
                            <span>📐 2D Blueprint</span>
                        </button>
                        <button
                            type="button"
                            onClick={() => setViewMode('3d')}
                            className={`flex items-center gap-1.5 px-3 py-1 rounded-lg transition-all ${
                                viewMode === '3d'
                                    ? 'bg-indigo-600 text-white shadow-xs'
                                    : 'text-slate-500 hover:text-slate-800 dark:hover:text-white'
                            }`}
                        >
                            <span>🌐 3D Studio</span>
                        </button>
                    </div>

                    {/* Live Occupancy Status Badge */}
                    <div className={`px-3 py-1.5 rounded-xl border flex items-center gap-2 text-xs font-mono ${
                        placedStats.isOvercapacity
                            ? 'bg-amber-50 dark:bg-amber-950/50 border-amber-300 dark:border-amber-800 text-amber-800 dark:text-amber-300'
                            : 'bg-emerald-50 dark:bg-emerald-950/50 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300'
                    }`}>
                        <UserCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                        <span>
                            Occupancy: <strong>{placedStats.allocatedCount}</strong> / {placedStats.chairsCount} ({placedStats.occupancyRate}%)
                        </span>
                    </div>
                </div>

                {/* Right: Room Controls, Auto-Save Status, Inventory Toggle */}
                <div className="flex items-center gap-2.5">
                    {/* Auto-Save Indicator (Discrete status) */}
                    <div className="hidden sm:flex items-center">
                        {saveStatus === 'saving' ? (
                            <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-3xs font-semibold bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-400 border border-amber-200 dark:border-amber-800">
                                <RefreshCw className="w-3 h-3 animate-spin" /> Saving...
                            </span>
                        ) : saveStatus === 'unsaved' ? (
                            <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-3xs font-semibold bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700">
                                Modified
                            </span>
                        ) : saveStatus === 'error' ? (
                            <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-3xs font-semibold bg-rose-50 dark:bg-rose-950/50 text-rose-700 dark:text-rose-400 border border-rose-200 dark:border-rose-800">
                                Save Error
                            </span>
                        ) : (
                            <span className="flex items-center gap-1.5 px-2.5 py-1 rounded-full text-3xs font-semibold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-400 border border-emerald-200 dark:border-emerald-800">
                                <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" /> Auto-saved
                            </span>
                        )}
                    </div>

                    {/* Room Dimension Controls */}
                    <div className="flex items-center gap-1 text-xs font-mono bg-slate-100 dark:bg-slate-800/80 px-2 py-1 rounded-xl border border-slate-200 dark:border-slate-700">
                        <span className="text-3xs uppercase font-bold text-slate-500">Room:</span>
                        <input
                            type="number"
                            min="4"
                            max="40"
                            step="0.01"
                            value={roomDimensions.lengthMeters}
                            onChange={(e) => {
                                const parsed = parseFloat(e.target.value);
                                if (Number.isNaN(parsed)) return;
                                const val = Math.max(4, Math.min(40, parsed));
                                const nextW = val * roomDimensions.scale;
                                const curDoor = roomDimensions.door || COMPUTER_LAB_DEFAULTS.door;
                                const nextMaxOffset = (curDoor.wall === 'bottom' || curDoor.wall === 'top')
                                    ? Math.max(10, nextW - (curDoor.width || 124) - 10)
                                    : Math.max(10, roomHeightPx - (curDoor.width || 124) - 10);
                                const next = {
                                    ...roomDimensions,
                                    lengthMeters: val,
                                    door: { ...curDoor, offset: Math.max(10, Math.min(curDoor.offset, nextMaxOffset)) }
                                };
                                setRoomDimensions(next);
                                markDirtyAndSave(elements, cables, next);
                            }}
                            className="w-13 px-1 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-center font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                            title={`Length: ${Math.round(roomDimensions.lengthMeters * 100)} cm (${formatFeetInches(roomDimensions.lengthMeters)})`}
                        />
                        <span className="text-slate-400">×</span>
                        <input
                            type="number"
                            min="4"
                            max="30"
                            step="0.01"
                            value={roomDimensions.breadthMeters}
                            onChange={(e) => {
                                const parsed = parseFloat(e.target.value);
                                if (Number.isNaN(parsed)) return;
                                const val = Math.max(4, Math.min(30, parsed));
                                const nextH = val * roomDimensions.scale;
                                const curDoor = roomDimensions.door || COMPUTER_LAB_DEFAULTS.door;
                                const nextMaxOffset = (curDoor.wall === 'left' || curDoor.wall === 'right')
                                    ? Math.max(10, nextH - (curDoor.width || 124) - 10)
                                    : Math.max(10, roomWidthPx - (curDoor.width || 124) - 10);
                                const next = {
                                    ...roomDimensions,
                                    breadthMeters: val,
                                    door: { ...curDoor, offset: Math.max(10, Math.min(curDoor.offset, nextMaxOffset)) }
                                };
                                setRoomDimensions(next);
                                markDirtyAndSave(elements, cables, next);
                            }}
                            className="w-13 px-1 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-center font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                            title={`Width: ${Math.round(roomDimensions.breadthMeters * 100)} cm (${formatFeetInches(roomDimensions.breadthMeters)})`}
                        />
                        <span className="text-slate-400">×</span>
                        <input
                            type="number"
                            min="2.4"
                            max="8"
                            step="0.01"
                            value={roomDimensions.heightMeters ?? 3.25}
                            onChange={(e) => {
                                const parsed = parseFloat(e.target.value);
                                if (Number.isNaN(parsed)) return;
                                const val = Math.max(2.4, Math.min(8, parsed));
                                const next = { ...roomDimensions, heightMeters: val };
                                setRoomDimensions(next);
                                markDirtyAndSave(elements, cables, next);
                            }}
                            className="w-12 px-1 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-center font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                            title={`Ceiling Height: ${Math.round((roomDimensions.heightMeters ?? 3.25) * 100)} cm (${formatFeetInches(roomDimensions.heightMeters ?? 3.25)})`}
                        />
                        <span className="text-slate-400">m</span>

                        {/* Rotate Room Button */}
                        <button
                            type="button"
                            onClick={handleRotateRoom}
                            title="Rotate Room Orientation (90°)"
                            className="p-1 rounded-md text-slate-500 hover:text-slate-800 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors ml-0.5"
                        >
                            <RotateCw className="w-3.5 h-3.5" />
                        </button>

                        {/* Door Wall Selector & Quick Positioner */}
                        <div className="flex items-center gap-1 ml-1 border-l border-slate-300 dark:border-slate-700 pl-1.5">
                            <DoorOpen className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                            <select
                                value={roomDimensions.door?.wall || 'bottom'}
                                onChange={(e) => {
                                    const nextWall = e.target.value;
                                    const doorW = roomDimensions.door?.width || 124;
                                    const wallLen = (nextWall === 'bottom' || nextWall === 'top') ? roomWidthPx : roomHeightPx;
                                    const maxOffset = Math.max(10, wallLen - doorW - 10);
                                    const curOffset = roomDimensions.door?.offset || 140;
                                    const nextDims = {
                                        ...roomDimensions,
                                        door: {
                                            ...(roomDimensions.door || COMPUTER_LAB_DEFAULTS.door),
                                            wall: nextWall,
                                            offset: Math.max(10, Math.min(curOffset, maxOffset))
                                        }
                                    };
                                    setRoomDimensions(nextDims);
                                    markDirtyAndSave(elements, cables, nextDims);
                                    toast.success(`Door placed on ${nextWall.toUpperCase()} wall`, { icon: '🚪' });
                                }}
                                className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-3xs font-semibold text-slate-800 dark:text-white capitalize focus:outline-none focus:ring-1 focus:ring-emerald-500 cursor-pointer"
                                title="Position door along boundary wall"
                            >
                                <option value="bottom">Bottom Wall</option>
                                <option value="top">Top Wall</option>
                                <option value="left">Left Wall</option>
                                <option value="right">Right Wall</option>
                            </select>
                        </div>
                    </div>

                    {/* Inventory Drawer Toggle */}
                    <button
                        type="button"
                        onClick={() => setShowInventoryDrawer(prev => !prev)}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-semibold text-xs border transition-all ${
                            showInventoryDrawer
                                ? 'bg-indigo-600 text-white border-indigo-500 shadow-xs'
                                : 'bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 border-slate-300 dark:border-slate-700'
                        }`}
                    >
                        <Layers className="w-3.5 h-3.5 text-indigo-500" />
                        <span>Inventory Pool ({availableInventoryCount})</span>
                    </button>

                    {/* Quick Info (i) Icon Popover */}
                    <div className="relative">
                        <button
                            type="button"
                            onClick={() => setShowInfoPopover(prev => !prev)}
                            className="p-2 rounded-xl text-slate-500 hover:text-slate-800 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors"
                            title="Designer Controls & Shortcuts"
                        >
                            <Info className="w-4 h-4" />
                        </button>

                        {showInfoPopover && (
                            <div className="absolute right-0 top-12 w-80 p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-2xl text-xs z-50 animate-in fade-in">
                                <div className="flex items-center justify-between pb-2 border-b border-slate-200 dark:border-slate-800 mb-2.5">
                                    <h4 className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                                        <Info className="w-4 h-4 text-indigo-500" />
                                        Designer Controls & Shortcuts
                                    </h4>
                                    <button onClick={() => setShowInfoPopover(false)} className="text-slate-400 hover:text-slate-600">
                                        <X className="w-4 h-4" />
                                    </button>
                                </div>
                                <ul className="space-y-1.5 text-slate-600 dark:text-slate-300 text-2xs leading-relaxed">
                                    <li>• <strong>Independent Drag</strong>: Click and drag any item anywhere independently.</li>
                                    <li>• <strong>Box Drag</strong>: Drag canvas background to box-select multiple items.</li>
                                    <li>• <strong>Rotate Stem</strong>: Drag the handle above any item or use floating action buttons.</li>
                                    <li>• <strong>Arrow Keys</strong>: Nudge selected items (Shift for 40px steps).</li>
                                    <li>• <strong>Delete / Backspace</strong>: Return selected items to inventory.</li>
                                    <li>• <strong>Auto-Save</strong>: Persists automatically on mouse release (no save button).</li>
                                    <li>• <strong>3D Studio View</strong>: Switch to 3D anytime using the top toggle.</li>
                                </ul>
                            </div>
                        )}
                    </div>
                </div>
            </header>

            {/* ======================================================== */}
            {/* CONDITIONAL RENDERING: 2D BLUEPRINT VS 3D STUDIO         */}
            {/* ======================================================== */}
            {viewMode === '3d' ? (
                <div className="flex-1 w-full h-full relative overflow-hidden">
                    <Lab3DStudioView
                        roomDimensions={roomDimensions}
                        elements={elements}
                        cables={cables}
                        chairAllocations={chairAllocations}
                        activeClassName={activeClass?.name}
                        onSelectChair={(chairEl) => setActiveChair(chairEl)}
                        onSelectAlmirah={(almEl) => setActiveAlmirah(almEl)}
                    />
                </div>
            ) : (
                <div className="flex-1 w-full h-full relative overflow-hidden flex flex-col">
                    {/* FLOATING 2D TOOLBAR (Clean Clearance Below Header) */}
                    <div className="absolute top-4 left-1/2 -translate-x-1/2 z-20 flex items-center gap-1 p-1 rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200/90 dark:border-slate-700/80 shadow-lg text-slate-700 dark:text-slate-300">
                        <button
                            type="button"
                            title="Select & Marquee Box Drag (V)"
                            onClick={() => { setActiveTool('select'); setConnectingPort(null); }}
                            className={`p-2 rounded-xl transition-all ${
                                activeTool === 'select'
                                    ? 'bg-indigo-600 text-white shadow-xs'
                                    : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                        >
                            <MousePointer className="w-4 h-4" />
                        </button>

                        <button
                            type="button"
                            title="Pan Viewport (H / Space+Drag)"
                            onClick={() => { setActiveTool('pan'); setConnectingPort(null); }}
                            className={`p-2 rounded-xl transition-all ${
                                activeTool === 'pan'
                                    ? 'bg-indigo-600 text-white shadow-xs'
                                    : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                        >
                            <Hand className="w-4 h-4" />
                        </button>

                        <button
                            type="button"
                            title="Connect Network Cables (C) - Cat6 / Fiber"
                            onClick={() => setActiveTool('cable')}
                            className={`p-2 rounded-xl transition-all ${
                                activeTool === 'cable' || Boolean(connectingPort)
                                    ? 'bg-blue-600 text-white shadow-xs'
                                    : 'hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                        >
                            <ArrowRight className="w-4 h-4" />
                        </button>

                        <div className="w-px h-5 bg-slate-200 dark:bg-slate-800 my-auto mx-0.5" />

                        <button
                            type="button"
                            title={`Snap to 20px Grid: ${snapToGrid ? 'ON' : 'OFF'}`}
                            onClick={() => setSnapToGrid(prev => !prev)}
                            className={`p-2 rounded-xl transition-all ${
                                snapToGrid ? 'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-slate-800' : 'text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                        >
                            <Magnet className="w-4 h-4" />
                        </button>

                        <button
                            type="button"
                            title={`Toggle Grid: ${showGrid ? 'ON' : 'OFF'}`}
                            onClick={() => setShowGrid(prev => !prev)}
                            className={`p-2 rounded-xl transition-all ${
                                showGrid ? 'text-indigo-600 dark:text-indigo-400 bg-indigo-50 dark:bg-slate-800' : 'text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                            }`}
                        >
                            <Grid className="w-4 h-4" />
                        </button>

                        {/* Multi-Select / Cable Delete */}
                        {(selectedIds.size > 0 || selectedCableId) && (
                            <>
                                <div className="w-px h-5 bg-slate-200 dark:bg-slate-800 my-auto mx-0.5" />
                                <button
                                    type="button"
                                    title="Delete Selected (Delete key)"
                                    onClick={() => {
                                        if (selectedIds.size > 0) {
                                            handleDeleteSelected();
                                        } else if (selectedCableId) {
                                            const newCables = cables.filter(c => c.id !== selectedCableId);
                                            setCables(newCables);
                                            setSelectedCableId(null);
                                            recordHistory(elements, newCables);
                                            markDirtyAndSave(elements, newCables);
                                        }
                                    }}
                                    className="p-2 rounded-xl text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/50 transition-all"
                                >
                                    <Trash2 className="w-4 h-4" />
                                </button>
                            </>
                        )}

                        <div className="w-px h-5 bg-slate-200 dark:bg-slate-800 my-auto mx-0.5" />

                        <button
                            type="button"
                            title="Undo (Ctrl+Z)"
                            disabled={historyIndex <= 0}
                            onClick={handleUndo}
                            className="p-2 rounded-xl text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 transition-all"
                        >
                            <RotateCcw className="w-4 h-4" />
                        </button>

                        <button
                            type="button"
                            title="Redo (Ctrl+Y)"
                            disabled={historyIndex >= history.length - 1}
                            onClick={handleRedo}
                            className="p-2 rounded-xl text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30 transition-all"
                        >
                            <RotateCw className="w-4 h-4" />
                        </button>

                        <div className="w-px h-5 bg-slate-200 dark:bg-slate-800 my-auto mx-0.5" />

                        <button
                            type="button"
                            title="Zoom Out"
                            onClick={handleZoomOut}
                            className="p-2 rounded-xl text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all"
                        >
                            <ZoomOut className="w-4 h-4" />
                        </button>
                        <span className="text-3xs font-mono font-bold px-1 text-slate-500 select-none">
                            {Math.round(zoom * 100)}%
                        </span>
                        <button
                            type="button"
                            title="Zoom In"
                            onClick={handleZoomIn}
                            className="p-2 rounded-xl text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all"
                        >
                            <ZoomIn className="w-4 h-4" />
                        </button>

                        <button
                            type="button"
                            title="Fit to Screen"
                            onClick={handleFitToScreen}
                            className="p-2 rounded-xl text-slate-700 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-all"
                        >
                            <Maximize2 className="w-4 h-4" />
                        </button>

                        {/* 40-Seat Template Shortcut */}
                        <button
                            type="button"
                            title="Apply 40-Seat Standard Layout"
                            onClick={handleApplyStandardTemplate}
                            className="flex items-center gap-1 px-2.5 py-1 rounded-xl text-xs font-semibold bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-100 dark:hover:bg-emerald-900 border border-emerald-200 dark:border-emerald-800 transition-all ml-1"
                        >
                            <Sparkles className="w-3.5 h-3.5" />
                            <span>Template</span>
                        </button>
                    </div>

                    {/* MAIN 2D VIEWPORT */}
                    <div
                        ref={canvasRef}
                        className="relative flex-1 w-full h-full overflow-hidden select-none cursor-default"
                        style={{
                            backgroundColor: '#f1f5f9',
                            backgroundImage: showGrid
                                ? `radial-gradient(circle, rgba(100, 116, 139, 0.2) 1.5px, transparent 1.5px)`
                                : 'none',
                            backgroundSize: '24px 24px'
                        }}
                        onMouseDown={handleCanvasMouseDown}
                        onMouseMove={handleCanvasMouseMove}
                        onMouseUp={handleCanvasMouseUp}
                        onWheel={handleCanvasWheel}
                    >
                        {/* Transform Layer for Pan & Zoom */}
                        <div
                            className="absolute origin-top-left"
                            style={{
                                transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`
                            }}
                        >
                            {/* ARCHITECTURAL LAB ROOM FLOOR */}
                            <div
                                className="canvas-room-floor relative shadow-2xl transition-all"
                                style={{
                                    width: `${roomWidthPx}px`,
                                    height: `${roomHeightPx}px`,
                                    backgroundColor: '#ffffff', // Pure white floor
                                    backgroundImage: showGrid
                                        ? `radial-gradient(circle, rgba(15, 23, 42, 0.08) 1.5px, transparent 1.5px)`
                                        : 'none',
                                    backgroundSize: '20px 20px',
                                    border: '14px solid #1e293b',
                                    borderRadius: '4px'
                                }}
                            >
                                {/* 1. TOP WALL DIMENSION RULER */}
                                <div className="absolute -top-10 inset-x-0 flex items-center justify-between text-2xs font-mono font-bold text-slate-500 select-none px-2 pointer-events-none">
                                    <span>◄</span>
                                    <div className="flex-1 border-b border-dashed border-slate-400 mx-2" />
                                    <span className="px-2 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-white shadow-xs">
                                        {roomDimensions.lengthMeters.toFixed(2)} m ({Math.round(roomDimensions.lengthMeters * 100)} cm • {formatFeetInches(roomDimensions.lengthMeters)})
                                    </span>
                                    <div className="flex-1 border-b border-dashed border-slate-400 mx-2" />
                                    <span>►</span>
                                </div>

                                {/* 2. LEFT WALL DIMENSION RULER */}
                                <div
                                    className="absolute -left-14 inset-y-0 flex flex-col items-center justify-between text-2xs font-mono font-bold text-slate-500 select-none py-2 pointer-events-none"
                                    style={{ width: '48px' }}
                                >
                                    <span>▲</span>
                                    <div className="flex-1 border-l border-dashed border-slate-400 my-2" />
                                    <span className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-white -rotate-90 whitespace-nowrap shadow-xs">
                                        {roomDimensions.breadthMeters.toFixed(2)} m ({Math.round(roomDimensions.breadthMeters * 100)} cm • {formatFeetInches(roomDimensions.breadthMeters)})
                                    </span>
                                    <div className="flex-1 border-l border-dashed border-slate-400 my-2" />
                                    <span>▼</span>
                                </div>

                                {/* 2B. ROOM VOLUME / TABLE SPEC BADGE */}
                                <div className="absolute bottom-2 right-2 z-20 px-2 py-1 rounded-lg bg-slate-900/80 text-white text-3xs font-mono pointer-events-none select-none shadow-xs">
                                    Ceiling: {(roomDimensions.heightMeters ?? 3.25).toFixed(2)}m ({formatFeetInches(roomDimensions.heightMeters ?? 3.25)}) • Table: 1.19×0.60×0.73m
                                </div>

                                {/* 3. FRONT TEACHING ZONE & WHITEBOARD */}
                                <div className="absolute top-2 inset-x-8 h-11 rounded-xl bg-slate-50 border-2 border-slate-200 flex items-center justify-center gap-3 shadow-xs select-none pointer-events-none">
                                    <Monitor className="w-4 h-4 text-emerald-600" />
                                    <span className="text-xs font-bold text-slate-700 tracking-wider font-mono uppercase">
                                        FRONT OF ROOM • TEACHER PODIUM & INTERACTIVE SCREEN
                                    </span>
                                </div>

                                {/* 4. DYNAMIC ARCHITECTURAL DOUBLE / SINGLE DOOR & SWING ARC (Draggable along perimeter) */}
                                {(() => {
                                    const door = roomDimensions.door || COMPUTER_LAB_DEFAULTS.door;
                                    const wall = door.wall || 'bottom';
                                    const width = typeof door.width === 'number' ? door.width : 124;
                                    const doorHeightMeters = Number(door.heightMeters || 2.04);
                                    const isDouble = Boolean(door.isDouble ?? width >= 110);
                                    const swing = door.swing === 'outside' ? 'outside' : 'inside';
                                    const wallLen = (wall === 'bottom' || wall === 'top') ? roomWidthPx : roomHeightPx;
                                    const maxWallOffset = Math.max(10, wallLen - width - 10);
                                    const offset = Math.max(10, Math.min(maxWallOffset, typeof door.offset === 'number' ? door.offset : 140));
                                    const isDragging = isDraggingDoorState;

                                    const doorSvg = buildDoor2DSvg(wall, offset, width, swing, isDouble, roomWidthPx, roomHeightPx);

                                    // Cutout CSS positioning along the 14px exterior wall border
                                    let cutoutStyle = {};
                                    if (wall === 'bottom') {
                                        cutoutStyle = { bottom: '-14px', left: `${offset}px`, width: `${width}px`, height: '24px' };
                                    } else if (wall === 'top') {
                                        cutoutStyle = { top: '-14px', left: `${offset}px`, width: `${width}px`, height: '24px' };
                                    } else if (wall === 'left') {
                                        cutoutStyle = { left: '-14px', top: `${offset}px`, width: '24px', height: `${width}px` };
                                    } else if (wall === 'right') {
                                        cutoutStyle = { right: '-14px', top: `${offset}px`, width: '24px', height: `${width}px` };
                                    }

                                    return (
                                        <React.Fragment key="lab-perimeter-door">
                                            {/* Architectural Swing Arc(s) & Leaf/Leaves (SVG Blueprint layer) */}
                                            <svg className="absolute inset-0 w-full h-full pointer-events-none overflow-visible" style={{ zIndex: 12 }}>
                                                {doorSvg.paths.map((d, idx) => (
                                                    <path
                                                        key={`arc-${idx}`}
                                                        d={d}
                                                        fill={isDragging ? 'rgba(16, 185, 129, 0.22)' : 'rgba(16, 185, 129, 0.08)'}
                                                        stroke="#10b981"
                                                        strokeWidth="1.5"
                                                        strokeDasharray="4 3"
                                                    />
                                                ))}
                                                {doorSvg.leaves.map((leaf, idx) => (
                                                    <line
                                                        key={`leaf-${idx}`}
                                                        x1={leaf.x1}
                                                        y1={leaf.y1}
                                                        x2={leaf.x2}
                                                        y2={leaf.y2}
                                                        stroke="#059669"
                                                        strokeWidth="3.5"
                                                        strokeLinecap="round"
                                                    />
                                                ))}
                                                {doorSvg.handles.map((h, idx) => (
                                                    <circle
                                                        key={`handle-${idx}`}
                                                        cx={h.cx}
                                                        cy={h.cy}
                                                        r="3.2"
                                                        fill="#f59e0b"
                                                        stroke="#b45309"
                                                        strokeWidth="1"
                                                    />
                                                ))}
                                            </svg>

                                            {/* Draggable Cutout & Threshold Component */}
                                            <div
                                                style={{
                                                    ...cutoutStyle,
                                                    zIndex: 25,
                                                    backgroundColor: '#ffffff'
                                                }}
                                                onMouseDown={(e) => {
                                                    e.stopPropagation();
                                                    dragDoorRef.current = { isDragging: true, startX: e.clientX, startY: e.clientY };
                                                    setIsDraggingDoorState(true);
                                                }}
                                                title={`Drag ${isDouble ? 'Double' : 'Single'} Door (${(width / 100).toFixed(2)}m × ${doorHeightMeters.toFixed(2)}m) along any room wall`}
                                                className={`canvas-door group absolute select-none flex items-center justify-center cursor-grab active:cursor-grabbing transition-shadow ${
                                                    isDragging
                                                        ? 'ring-4 ring-emerald-500 shadow-2xl scale-105'
                                                        : 'hover:ring-2 hover:ring-emerald-400 hover:shadow-md'
                                                } ${wall === 'bottom' || wall === 'top' ? 'border-x-2 border-slate-700' : 'border-y-2 border-slate-700'}`}
                                            >
                                                {/* Threshold Label */}
                                                <div className={`w-full h-full flex items-center justify-center p-0.5 ${
                                                    wall === 'left' || wall === 'right' ? '-rotate-90' : ''
                                                }`}>
                                                    <span className="text-3xs font-mono font-extrabold text-emerald-800 tracking-tight flex items-center gap-1 whitespace-nowrap">
                                                        <span className="text-xs">🚪</span>
                                                        <span>{isDouble ? 'DBL DOOR' : 'DOOR'}</span>
                                                        <span className="text-slate-500 font-normal">
                                                            {(width / 100).toFixed(2)}×{doorHeightMeters.toFixed(2)}m
                                                        </span>
                                                    </span>
                                                </div>

                                                {/* Hover Popover with Seamless Hover Bridge (pb-2 removes hover gap) */}
                                                <div className="hidden group-hover:flex flex-col items-center pointer-events-auto absolute bottom-full pb-2 left-1/2 -translate-x-1/2 z-50">
                                                    <div className="bg-slate-900/95 text-white backdrop-blur-md px-2.5 py-1 rounded-xl shadow-2xl flex items-center gap-2 text-3xs font-sans whitespace-nowrap border border-slate-700">
                                                        <span className="text-emerald-400 font-bold flex items-center gap-1">
                                                            <DoorOpen className="w-3.5 h-3.5" /> {wall.toUpperCase()} ({(offset / 100).toFixed(2)}m)
                                                        </span>
                                                        <div className="w-px h-3.5 bg-slate-700 mx-0.5" />
                                                        <button
                                                            type="button"
                                                            onMouseDown={(e) => e.stopPropagation()}
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                const nextWall = wall === 'bottom' ? 'left' : wall === 'left' ? 'top' : wall === 'top' ? 'right' : 'bottom';
                                                                const maxO = Math.max(10, ((nextWall === 'bottom' || nextWall === 'top') ? roomWidthPx : roomHeightPx) - width - 10);
                                                                const nextDims = {
                                                                    ...roomDimensions,
                                                                    door: { ...door, wall: nextWall, offset: Math.max(10, Math.min(offset, maxO)) }
                                                                };
                                                                setRoomDimensions(nextDims);
                                                                markDirtyAndSave(elements, cables, nextDims);
                                                                toast.success(`Door moved to ${nextWall.toUpperCase()} wall`, { icon: '🚪' });
                                                            }}
                                                            className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white transition-colors"
                                                            title="Rotate door to next wall"
                                                        >
                                                            ↻ Next Wall
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onMouseDown={(e) => e.stopPropagation()}
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                const nextIsDouble = !isDouble;
                                                                const nextW = nextIsDouble ? 124 : 90;
                                                                const maxO = Math.max(10, wallLen - nextW - 10);
                                                                const nextDims = {
                                                                    ...roomDimensions,
                                                                    door: {
                                                                        ...door,
                                                                        width: nextW,
                                                                        heightMeters: 2.04,
                                                                        isDouble: nextIsDouble,
                                                                        label: nextIsDouble ? 'MAIN DOUBLE DOOR' : 'MAIN DOOR',
                                                                        offset: Math.max(10, Math.min(offset, maxO))
                                                                    }
                                                                };
                                                                setRoomDimensions(nextDims);
                                                                markDirtyAndSave(elements, cables, nextDims);
                                                                toast.success(`Door set to ${(nextW / 100).toFixed(2)}m × 2.04m (${nextIsDouble ? 'Double' : 'Single'})`, { icon: '🚪' });
                                                            }}
                                                            className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white transition-colors"
                                                            title="Toggle double (1.24m) / single (0.90m) door"
                                                        >
                                                            {isDouble ? '1.24m Double' : '0.90m Single'}
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onMouseDown={(e) => e.stopPropagation()}
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                const nextSwing = swing === 'inside' ? 'outside' : 'inside';
                                                                const nextDims = {
                                                                    ...roomDimensions,
                                                                    door: { ...door, swing: nextSwing }
                                                                };
                                                                setRoomDimensions(nextDims);
                                                                markDirtyAndSave(elements, cables, nextDims);
                                                                toast.success(`Door swings ${nextSwing.toUpperCase()}`, { icon: '🚪' });
                                                            }}
                                                            className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white transition-colors"
                                                            title="Toggle door swing direction"
                                                        >
                                                            {swing === 'inside' ? '⤵ Inside' : '⤴ Outside'}
                                                        </button>
                                                    </div>
                                                </div>
                                            </div>
                                        </React.Fragment>
                                    );
                                })()}

                                {/* Empty Floor Helper */}
                                {elements.length === 0 && (
                                    <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-6 select-none pointer-events-none">
                                        <div className="w-14 h-14 rounded-2xl bg-indigo-50 border border-indigo-200 text-indigo-600 flex items-center justify-center text-2xl font-bold mb-3 shadow-xs">
                                            📐
                                        </div>
                                        <h3 className="text-base font-bold text-slate-800">
                                            Clean Lab Floor ({roomDimensions.lengthMeters}m × {roomDimensions.breadthMeters}m)
                                        </h3>
                                        <p className="text-xs text-slate-500 max-w-md mt-1">
                                            Floor is clean. Open the <strong>Inventory Pool</strong> drawer to place equipment, or click <strong>✨ Template</strong> above to load the standard layout.
                                        </p>
                                    </div>
                                )}

                                {/* SVG CABLING LAYER */}
                                <svg className="absolute inset-0 w-full h-full overflow-visible pointer-events-auto" style={{ zIndex: 10 }}>
                                    {cables.map((cable, idx) => {
                                        const fromId = cable.fromId || cable.from;
                                        const toId = cable.toId || cable.to;
                                        const fromEl = elements.find(el => el.id === fromId);
                                        const toEl = elements.find(el => el.id === toId);
                                        if (!fromEl || !toEl) return null;

                                        const x1 = fromEl.x + fromEl.width / 2;
                                        const y1 = fromEl.y + fromEl.height / 2;
                                        const x2 = toEl.x + toEl.width / 2;
                                        const y2 = toEl.y + toEl.height / 2;
                                        const midX = (x1 + x2) / 2;
                                        const midY = (y1 + y2) / 2;
                                        const pathD = `M ${x1} ${y1} Q ${midX} ${midY - 20} ${x2} ${y2}`;
                                        const cableKey = String(cable.type || 'cat6').toLowerCase().includes('fiber')
                                            ? 'fiber'
                                            : String(cable.type || 'cat6').toLowerCase().includes('power')
                                            ? 'power'
                                            : 'cat6';
                                        const color = CABLE_COLORS[cableKey] || CABLE_COLORS.cat6;
                                        const cableId = cable.id || `cable-${fromId}-${toId}-${idx}`;
                                        const isSelected = selectedCableId === cableId;

                                        return (
                                            <g
                                                key={cableId}
                                                className="cursor-pointer"
                                                onMouseDown={(e) => e.stopPropagation()}
                                                onClick={(e) => {
                                                    e.stopPropagation();
                                                    setSelectedCableId(cableId);
                                                    setSelectedIds(new Set());
                                                }}
                                            >
                                                <path
                                                    d={pathD}
                                                    stroke="transparent"
                                                    strokeWidth="16"
                                                    fill="none"
                                                />
                                                <path
                                                    d={pathD}
                                                    stroke={color.stroke}
                                                    strokeWidth={isSelected ? '3.5' : '2'}
                                                    strokeDasharray={cable.type === 'fiber' ? '6 3' : 'none'}
                                                    fill="none"
                                                    className="transition-all"
                                                />
                                                <foreignObject x={midX - 35} y={midY - 25} width="70" height="24">
                                                    <div
                                                        className={`cable-badge px-1.5 py-0.5 rounded text-3xs font-mono font-bold text-center cursor-pointer transition-all ${
                                                            isSelected
                                                                ? 'bg-amber-400 text-slate-950 ring-2 ring-amber-500 scale-105'
                                                                : 'bg-slate-900/80 text-white hover:bg-slate-900'
                                                        }`}
                                                    >
                                                        {cable.label || color.label}
                                                    </div>
                                                </foreignObject>
                                            </g>
                                        );
                                    })}

                                    {/* Rubberband Wire */}
                                    {connectingPort && connectingMousePos && (
                                        <line
                                            x1={connectingPort.x}
                                            y1={connectingPort.y}
                                            x2={connectingMousePos.x}
                                            y2={connectingMousePos.y}
                                            stroke="#3b82f6"
                                            strokeWidth="2.5"
                                            strokeDasharray="4 4"
                                            className="animate-pulse"
                                        />
                                    )}
                                </svg>

                                {/* ======================================================== */}
                                {/* FURNITURE & EQUIPMENT ELEMENTS ON FLOOR                 */}
                                {/* pointer-events-none on container lets clicks reach cables */}
                                {/* ======================================================== */}
                                <div className="absolute inset-0 pointer-events-none" style={{ zIndex: 15 }}>
                                    {elements.map(el => {
                                        const isSelected = selectedIds.has(el.id);
                                        const allocated = el.type === 'chair' ? getAllocatedStudent(el.chairIdentifier || el.itemNumber) : null;
                                        const elType = (el.type || '').toLowerCase();
                                        // Deterministic depth order: tables under PCs/devices even when placed after PCs
                                        const baseLayerZ =
                                            elType === 'table' || elType === 'desk' ? 10 :
                                            elType === 'chair' ? 14 :
                                            elType === 'almirah' || elType === 'furniture' ? 16 :
                                            elType === 'projector' ? 30 :
                                            elType === 'interactive_panel' || elType === 'panel' ? 26 : 22;
                                        const elementZIndex = baseLayerZ + (isSelected ? 40 : 0);

                                        return (
                                            <div
                                                key={el.id}
                                                className={`canvas-element pointer-events-auto absolute transition-shadow ${
                                                    isSelected ? 'ring-2 ring-indigo-500 ring-offset-2 shadow-xl' : 'hover:ring-1 hover:ring-slate-400 shadow-sm'
                                                }`}
                                                style={{
                                                    left: `${el.x}px`,
                                                    top: `${el.y}px`,
                                                    width: `${el.width}px`,
                                                    height: `${el.height}px`,
                                                    zIndex: elementZIndex,
                                                    transform: `rotate(${el.rotation || 0}deg)`,
                                                    transformOrigin: 'center center',
                                                    cursor: isDraggingState ? 'grabbing' : 'grab'
                                                }}
                                                title={`${el.label || el.itemNumber || elType}${el.modelNo ? ` • ${el.modelNo}` : ''}`}
                                                onMouseDown={(e) => handleElementMouseDown(e, el)}
                                                onDoubleClick={() => {
                                                    if (elType === 'almirah' || elType === 'furniture') {
                                                        setActiveAlmirah(el);
                                                    } else if (elType === 'chair') {
                                                        setActiveChair(el);
                                                    }
                                                }}
                                            >
                                                {/* ROTATION HANDLE STEM (Visible on Selected Item) */}
                                                {isSelected && (
                                                    <div
                                                        className="absolute -top-7 left-1/2 -translate-x-1/2 flex flex-col items-center cursor-crosshair z-40 group"
                                                        onMouseDown={(e) => handleRotationHandleMouseDown(e, el)}
                                                        title="Drag to Rotate (Shift for 15° steps)"
                                                    >
                                                        <div className="w-5 h-5 rounded-full bg-white dark:bg-slate-900 border-2 border-indigo-500 flex items-center justify-center text-indigo-600 shadow-md group-hover:scale-110 transition-transform">
                                                            <RotateCw className="w-2.5 h-2.5" />
                                                        </div>
                                                        <div className="w-0.5 h-2.5 bg-indigo-500" />
                                                    </div>
                                                )}

                                                {/* REALISTIC HARDWARE / FURNITURE VISUALIZATION */}
                                                <div className={`w-full h-full relative flex items-center justify-center rounded-md ${
                                                    elType === 'table' || elType === 'desk' ? '' : 'bg-white/60'
                                                }`}>
                                                    <div className="w-full h-full overflow-hidden rounded-md flex items-center justify-center">
                                                        <HardwareAssetRenderer item={el} blendMode="light" className="w-full h-full" />
                                                    </div>

                                                    {/* Asset Identifier Pill for Non-Chair Elements */}
                                                    {elType !== 'chair' && (el.itemNumber || el.label) && (
                                                        <div
                                                            className={`absolute px-1 py-0.5 rounded text-3xs font-mono font-bold tracking-tight pointer-events-none truncate max-w-full shadow-xs border ${
                                                                elType === 'table' || elType === 'desk'
                                                                    ? 'left-1 bottom-0.5 bg-slate-800/80 text-white border-slate-700'
                                                                    : '-bottom-3.5 left-1/2 -translate-x-1/2 bg-white/95 text-slate-700 border-slate-300'
                                                            }`}
                                                        >
                                                            {el.itemNumber || el.label}
                                                        </div>
                                                    )}

                                                    {/* Chair Allocated Student Tag Overlay (unclipped outside asset box) */}
                                                    {elType === 'chair' && (
                                                        <div
                                                            onMouseDown={(e) => e.stopPropagation()}
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                setActiveChair(el);
                                                            }}
                                                            className={`absolute inset-x-0 -bottom-4 px-1 py-0.5 rounded text-3xs font-bold text-center truncate cursor-pointer transition-all border z-20 ${
                                                                allocated
                                                                    ? 'bg-emerald-600 text-white border-emerald-700 shadow-xs'
                                                                    : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-300 dark:border-slate-700 hover:border-indigo-400'
                                                            }`}
                                                        >
                                                            {allocated ? (
                                                                <span>{allocated.student?.firstName || 'Assigned'}</span>
                                                            ) : (
                                                                <span className="text-slate-400">[Seat]</span>
                                                            )}
                                                        </div>
                                                    )}

                                                    {/* Network RJ45 Connection Anchor Port */}
                                                    {(el.type === 'pc' || el.type === 'laptop' || el.type === 'switch' || el.type === 'router') && (
                                                        <div
                                                            className={`port-anchor absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full border border-white cursor-crosshair z-30 flex items-center justify-center shadow-xs transition-transform ${
                                                                connectingPort?.id === el.id
                                                                    ? 'bg-amber-400 scale-125 ring-2 ring-amber-300'
                                                                    : 'bg-blue-500 hover:bg-blue-400 hover:scale-110'
                                                            }`}
                                                            title="Network RJ45 Port (Click source then destination to connect cable)"
                                                            onMouseDown={(e) => e.stopPropagation()}
                                                            onMouseUp={(e) => e.stopPropagation()}
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                const rad = ((el.rotation || 0) * Math.PI) / 180;
                                                                const cx = el.x + el.width / 2;
                                                                const cy = el.y + el.height / 2;
                                                                const dx = el.width / 2;
                                                                const dy = -el.height / 2;
                                                                const portX = cx + dx * Math.cos(rad) - dy * Math.sin(rad);
                                                                const portY = cy + dx * Math.sin(rad) + dy * Math.cos(rad);

                                                                if (!connectingPort) {
                                                                    setConnectingPort({ id: el.id, x: portX, y: portY });
                                                                } else if (connectingPort.id !== el.id) {
                                                                    const newCable = {
                                                                        id: `c_${Date.now()}`,
                                                                        fromId: connectingPort.id,
                                                                        toId: el.id,
                                                                        type: 'cat6',
                                                                        label: 'Cat6 UTP'
                                                                    };
                                                                    const nextCables = [...cables, newCable];
                                                                    setCables(nextCables);
                                                                    recordHistory(elements, nextCables);
                                                                    markDirtyAndSave(elements, nextCables);
                                                                    setConnectingPort(null);
                                                                    setConnectingMousePos(null);
                                                                    toast.success('Connected Cat6 network cable', { icon: '🔗' });
                                                                } else {
                                                                    setConnectingPort(null);
                                                                    setConnectingMousePos(null);
                                                                }
                                                            }}
                                                        >
                                                            <div className="w-1.5 h-1.5 rounded-full bg-white" />
                                                        </div>
                                                    )}
                                                </div>
                                            </div>
                                        );
                                    })}
                                </div>

                                {/* FLOATING QUICK ACTIONS BAR (Clamped vertically so top-wall items don't clip) */}
                                {singleSelectedElement && (
                                    <div
                                        className="absolute z-30 flex items-center gap-1 px-2 py-1 rounded-xl bg-slate-900/95 text-white shadow-2xl border border-slate-700 text-3xs font-semibold backdrop-blur-md animate-in fade-in"
                                        style={{
                                            left: `${singleSelectedElement.x + singleSelectedElement.width / 2}px`,
                                            top: `${singleSelectedElement.y < 52
                                                ? singleSelectedElement.y + singleSelectedElement.height + 10
                                                : singleSelectedElement.y - 44}px`,
                                            transform: 'translateX(-50%)'
                                        }}
                                        onMouseDown={(e) => e.stopPropagation()}
                                    >
                                        <button
                                            type="button"
                                            onClick={() => rotateElementBy(singleSelectedElement.id, -90)}
                                            className="p-1 rounded hover:bg-slate-800 transition-colors"
                                            title="Rotate -90°"
                                        >
                                            <RotateCcw className="w-3 h-3" />
                                        </button>
                                        <span className="font-mono px-1 font-bold text-amber-400">
                                            {singleSelectedElement.rotation || 0}°
                                        </span>
                                        <button
                                            type="button"
                                            onClick={() => rotateElementBy(singleSelectedElement.id, 90)}
                                            className="p-1 rounded hover:bg-slate-800 transition-colors"
                                            title="Rotate +90°"
                                        >
                                            <RotateCw className="w-3 h-3" />
                                        </button>

                                        <div className="w-px h-3 bg-slate-700 mx-0.5" />

                                        <button
                                            type="button"
                                            onClick={() => setElementExactAngle(singleSelectedElement.id, 0)}
                                            className="px-1.5 py-0.5 rounded hover:bg-slate-800 text-2xs"
                                        >
                                            0°
                                        </button>
                                        <button
                                            type="button"
                                            onClick={() => setElementExactAngle(singleSelectedElement.id, 90)}
                                            className="px-1.5 py-0.5 rounded hover:bg-slate-800 text-2xs"
                                        >
                                            90°
                                        </button>

                                        <div className="w-px h-3 bg-slate-700 mx-0.5" />

                                        <button
                                            type="button"
                                            onClick={handleDeleteSelected}
                                            className="p-1 rounded hover:bg-rose-950 text-rose-400 transition-colors"
                                            title="Delete to Inventory"
                                        >
                                            <Trash2 className="w-3 h-3" />
                                        </button>
                                    </div>
                                )}

                                {/* MARQUEE SELECTION BOX RECTANGLE */}
                                {selectionBox && (
                                    <div
                                        className="absolute border border-indigo-500 bg-indigo-500/15 pointer-events-none z-30"
                                        style={{
                                            left: `${Math.min(selectionBox.startX, selectionBox.currentX)}px`,
                                            top: `${Math.min(selectionBox.startY, selectionBox.currentY)}px`,
                                            width: `${Math.abs(selectionBox.currentX - selectionBox.startX)}px`,
                                            height: `${Math.abs(selectionBox.currentY - selectionBox.startY)}px`
                                        }}
                                    />
                                )}
                            </div>
                        </div>
                    </div>
                </div>
            )}

            {/* ======================================================== */}
            {/* INVENTORY POOL SLIDE-OUT DRAWER                          */}
            {/* ======================================================== */}
            {showInventoryDrawer && (
                <div className="absolute top-14 right-0 bottom-0 w-80 bg-white dark:bg-slate-900 border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col z-40 animate-in slide-in-from-right">
                    {/* Drawer Header */}
                    <div className="p-3.5 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
                        <div className="flex items-center gap-2">
                            <Layers className="w-4 h-4 text-indigo-500" />
                            <h3 className="font-bold text-xs text-slate-800 dark:text-white">
                                Lab Inventory Pool ({availableInventoryCount} Available)
                            </h3>
                        </div>
                        <button
                            type="button"
                            onClick={() => setShowInventoryDrawer(false)}
                            className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-white"
                        >
                            <X className="w-4 h-4" />
                        </button>
                    </div>

                    {/* Category Filter Tabs */}
                    <div className="flex items-center gap-1 p-2 border-b border-slate-200 dark:border-slate-800 overflow-x-auto text-3xs font-semibold">
                        {['all', 'table', 'chair', 'pc', 'network', 'av', 'almirah'].map(tab => (
                            <button
                                key={tab}
                                onClick={() => setActiveInventoryTab(tab)}
                                className={`px-2 py-1 rounded-lg uppercase tracking-wider transition-all whitespace-nowrap ${
                                    activeInventoryTab === tab
                                        ? 'bg-indigo-600 text-white shadow-xs'
                                        : 'text-slate-500 hover:bg-slate-100 dark:hover:bg-slate-800'
                                }`}
                            >
                                {tab}
                            </button>
                        ))}
                    </div>

                    {/* Inventory Items List */}
                    <div className="flex-1 overflow-y-auto p-3 space-y-2">
                        {loadingInventory ? (
                            <div className="py-8 text-center text-slate-400 text-xs">
                                <RefreshCw className="w-5 h-5 animate-spin mx-auto mb-2 text-indigo-500" />
                                Loading inventory...
                            </div>
                        ) : inventory.length === 0 ? (
                            <div className="py-8 text-center text-slate-400 text-xs">
                                No items in inventory.
                            </div>
                        ) : (
                            inventory
                                .filter(item => {
                                    if (activeInventoryTab === 'all') return true;
                                    const t = (item.itemType || '').toLowerCase();
                                    if (activeInventoryTab === 'pc') return t === 'pc' || t === 'laptop' || t === 'tablet' || t === 'computer';
                                    if (activeInventoryTab === 'network') return t === 'switch' || t === 'router';
                                    if (activeInventoryTab === 'av') return t === 'projector' || t === 'interactive_panel' || t === 'panel' || t === 'speaker';
                                    if (activeInventoryTab === 'almirah') return t === 'furniture' || t === 'almirah';
                                    return t === activeInventoryTab;
                                })
                                .map(item => {
                                    const isPlaced = placedInvIds.has(item.id) || (item.itemNumber && placedInvIds.has(item.itemNumber));
                                    return (
                                        <div
                                            key={item.id}
                                            className={`p-2.5 rounded-xl border transition-all flex items-center justify-between ${
                                                isPlaced
                                                    ? 'bg-slate-50 dark:bg-slate-800/40 border-slate-200 dark:border-slate-800 opacity-60'
                                                    : 'bg-white dark:bg-slate-800 border-slate-200 dark:border-slate-700 hover:border-indigo-500 shadow-xs'
                                            }`}
                                        >
                                            <div className="flex items-center gap-2.5">
                                                <div className="w-9 h-9 rounded-lg bg-slate-100 dark:bg-slate-700 flex items-center justify-center p-1 overflow-hidden">
                                                    <HardwareAssetRenderer item={item} className="w-full h-full" />
                                                </div>
                                                <div>
                                                    <h5 className="text-xs font-bold text-slate-800 dark:text-white">
                                                        {item.itemNumber}
                                                    </h5>
                                                    <p className="text-3xs text-slate-500 dark:text-slate-400">
                                                        {item.brand} {item.modelNo || item.itemType}
                                                    </p>
                                                </div>
                                            </div>

                                            {isPlaced ? (
                                                <span className="text-3xs font-bold text-emerald-600 dark:text-emerald-400 px-2 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800">
                                                    Placed
                                                </span>
                                            ) : (
                                                <button
                                                    type="button"
                                                    onClick={() => handlePlaceItem(item)}
                                                    className="px-2.5 py-1 rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold text-xs shadow-xs transition-all flex items-center gap-1"
                                                >
                                                    <Plus className="w-3 h-3" />
                                                    <span>Place</span>
                                                </button>
                                            )}
                                        </div>
                                    );
                                })
                        )}
                    </div>
                </div>
            )}

            {/* MODALS */}
            {activeChair && (
                <ChairStudentAssignmentModal
                    isOpen={Boolean(activeChair)}
                    onClose={() => setActiveChair(null)}
                    labId={labId}
                    classId={selectedClassId}
                    className={activeClass?.name || 'Selected Class'}
                    chair={activeChair}
                    sessionId={activeSessionLabel}
                    onAllocationUpdated={() => {
                        if (selectedClassId) loadClassAllocations(selectedClassId);
                    }}
                />
            )}

            {activeAlmirah && (
                <AlmirahShelfModal
                    isOpen={Boolean(activeAlmirah)}
                    onClose={() => setActiveAlmirah(null)}
                    almirah={activeAlmirah}
                    onSave={(updatedAlmirah) => {
                        const current = latestStateRef.current;
                        const updated = current.elements.map(el =>
                            el.id === updatedAlmirah.id ? { ...el, ...updatedAlmirah } : el
                        );
                        setElements(updated);
                        recordHistory(updated, current.cables);
                        markDirtyAndSave(updated, current.cables);
                        setActiveAlmirah(null);
                    }}
                />
            )}
        </div>
    );
}
