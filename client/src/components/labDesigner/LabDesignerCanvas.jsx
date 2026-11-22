'use client';

import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
    MousePointer, Hand, ArrowRight, Trash2, ZoomIn, ZoomOut,
    RotateCcw, RotateCw, Maximize2, Minimize2, Grid, Magnet,
    Layers, Plus, Check, Save, Download, RefreshCw, X,
    Monitor, Armchair, HardDrive, Wifi, Shield, Box, FileText,
    Settings, Eye, ChevronRight, AlertCircle, Info, Lock,
    Sparkles, DoorOpen, Maximize, UserCheck, Calendar, Sliders
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '@/lib/api';
import AlmirahShelfModal from './AlmirahShelfModal';
import ChairStudentAssignmentModal from './ChairStudentAssignmentModal';

const CABLE_COLORS = {
    cat6: { stroke: '#2563eb', label: 'Cat6 UTP', bg: 'bg-blue-500' },
    fiber: { stroke: '#f97316', label: 'Fiber OM3', bg: 'bg-orange-500' },
    power: { stroke: '#10b981', label: 'Power 220V', bg: 'bg-emerald-500' }
};

export default function LabDesignerCanvas({
    labId,
    labName = 'Computer Lab',
    initialLayout = null,
    assignedClasses = [],
    selectedClassId: externalClassId = '',
    onSaveSuccess
}) {
    // 1. Room Physical Boundaries State (Default: 12m length × 8m breadth)
    const [roomDimensions, setRoomDimensions] = useState(() => {
        const saved = initialLayout?.roomDimensions;
        return {
            lengthMeters: saved?.lengthMeters || 12.0,
            breadthMeters: saved?.breadthMeters || 8.0,
            scale: 100 // 1 meter = 100 pixels
        };
    });

    // 2. Class & Academic Session Selection State
    const [classes, setClasses] = useState(assignedClasses || []);
    const [selectedClassId, setSelectedClassId] = useState(externalClassId || '');
    const [selectedSessionId, setSelectedSessionId] = useState('2026-2027');
    const [chairAllocations, setChairAllocations] = useState([]);
    const [classStudents, setClassStudents] = useState([]);

    // 3. Canvas View State
    const [zoom, setZoom] = useState(0.85);
    const [pan, setPan] = useState({ x: 120, y: 70 });
    const [activeTool, setActiveTool] = useState('select'); // 'select' | 'pan' | 'cable'
    const [snapToGrid, setSnapToGrid] = useState(true);
    const [showGrid, setShowGrid] = useState(true);
    const [isPanning, setIsPanning] = useState(false);
    const [panStart, setPanStart] = useState({ x: 0, y: 0 });

    // 4. Inventory & Placement State (Initially Clean/Empty Floor)
    const [inventory, setInventory] = useState([]);
    const [loadingInventory, setLoadingInventory] = useState(false);
    const [showInventoryDrawer, setShowInventoryDrawer] = useState(false);
    const [activeInventoryTab, setActiveInventoryTab] = useState('all');

    // 5. Layout Elements & Cables (Zero dummies - starts empty unless previously saved)
    const [elements, setElements] = useState([]);
    const [cables, setCables] = useState([]);
    const [history, setHistory] = useState([]);
    const [historyIndex, setHistoryIndex] = useState(-1);

    // 6. Selection & Drag State
    const [selectedId, setSelectedId] = useState(null);
    const [selectedCableId, setSelectedCableId] = useState(null);
    const [draggingId, setDraggingId] = useState(null);
    const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
    const [resizingData, setResizingData] = useState(null);

    // 7. Cable Connection Wire State
    const [connectingPort, setConnectingPort] = useState(null);
    const [connectingMousePos, setConnectingMousePos] = useState(null);

    // 8. Modals
    const [activeAlmirah, setActiveAlmirah] = useState(null);
    const [activeChair, setActiveChair] = useState(null);
    const [saving, setSaving] = useState(false);
    const [autoSeating, setAutoSeating] = useState(false);

    const canvasRef = useRef(null);

    // Calculate room dimensions in pixels
    const roomWidthPx = roomDimensions.lengthMeters * roomDimensions.scale;
    const roomHeightPx = roomDimensions.breadthMeters * roomDimensions.scale;

    // Load Initial Layout & Real Inventory
    useEffect(() => {
        if (!labId) return;
        loadLayoutAndInventory();
    }, [labId]);

    // Sync external selected class
    useEffect(() => {
        if (externalClassId) {
            setSelectedClassId(externalClassId);
        }
    }, [externalClassId]);

    // Load Chair Allocations & Students whenever selectedClassId or selectedSessionId changes
    useEffect(() => {
        if (!selectedClassId || !labId) return;
        loadClassAllocations(selectedClassId);
    }, [selectedClassId, selectedSessionId, labId]);

    const loadLayoutAndInventory = async () => {
        setLoadingInventory(true);
        try {
            const [layoutRes, invRes, classesRes] = await Promise.all([
                api.get(`/labs/${labId}/layout`),
                api.get(`/labs/${labId}/inventory-pool`),
                api.get('/classes')
            ]);

            const layoutData = layoutRes.data?.data?.layoutConfig || initialLayout;
            if (layoutData) {
                if (layoutData.roomDimensions) {
                    setRoomDimensions(layoutData.roomDimensions);
                }
                const loadedElements = layoutData.elements || [];
                const loadedCables = layoutData.cables || [];
                setElements(loadedElements);
                setCables(loadedCables);
                setHistory([{ elements: loadedElements, cables: loadedCables }]);
                setHistoryIndex(0);
            } else {
                // Initially empty floor
                setElements([]);
                setCables([]);
                setHistory([{ elements: [], cables: [] }]);
                setHistoryIndex(0);
            }

            const invPool = invRes.data?.data?.inventory || invRes.data?.data?.items || [];
            setInventory(invPool);

            const allClasses = classesRes.data?.data?.classes || [];
            const labClasses = allClasses.filter(c => !c.assignedComputerLabId || c.assignedComputerLabId === labId);
            setClasses(labClasses);

            if (labClasses.length > 0 && !selectedClassId) {
                setSelectedClassId(labClasses[0].id);
            }
        } catch (error) {
            console.error('Failed to load lab layout/inventory:', error);
            toast.error('Failed to load lab inventory');
        } finally {
            setLoadingInventory(false);
        }
    };

    const loadClassAllocations = async (classId) => {
        try {
            const [allocRes, classRes] = await Promise.all([
                api.get(`/labs/${labId}/chair-allocations`, { params: { classId, sessionId: selectedSessionId } }),
                api.get(`/classes/${classId}`)
            ]);

            const allocs = allocRes.data?.data?.allocations || allocRes.data?.allocations || [];
            setChairAllocations(allocs);

            const cls = classRes.data?.data?.class || classRes.data?.data;
            setClassStudents(cls?.students || []);
        } catch (error) {
            console.error('Failed to load class allocations:', error);
        }
    };

    // Push state to undo/redo history
    const recordHistory = (nextElements, nextCables) => {
        const nextState = { elements: nextElements, cables: nextCables };
        const sliced = history.slice(0, historyIndex + 1);
        setHistory([...sliced, nextState]);
        setHistoryIndex(sliced.length);
    };

    const handleUndo = () => {
        if (historyIndex > 0) {
            const prev = history[historyIndex - 1];
            setElements(prev.elements);
            setCables(prev.cables);
            setHistoryIndex(historyIndex - 1);
        }
    };

    const handleRedo = () => {
        if (historyIndex < history.length - 1) {
            const next = history[historyIndex + 1];
            setElements(next.elements);
            setCables(next.cables);
            setHistoryIndex(historyIndex + 1);
        }
    };

    // Calculate placed inventory IDs
    const placedInvIds = useMemo(() => {
        const set = new Set();
        elements.forEach(el => {
            if (el.invId) set.add(el.invId);
            if (el.itemNumber) set.add(el.itemNumber);
        });
        return set;
    }, [elements]);

    // Active selected class object
    const activeClass = useMemo(() => {
        return classes.find(c => c.id === selectedClassId);
    }, [classes, selectedClassId]);

    // Placed Chairs & Computers Counts
    const placedStats = useMemo(() => {
        const chairsCount = elements.filter(el => el.type === 'chair').length;
        const tablesCount = elements.filter(el => el.type === 'table').length;
        const pcsCount = elements.filter(el => el.type === 'pc' || el.type === 'laptop').length;
        const enrolledCount = classStudents.length || 0;
        const allocatedCount = chairAllocations.length || 0;

        const occupancyRate = chairsCount > 0 ? Math.round((allocatedCount / chairsCount) * 100) : 0;
        const isOvercapacity = enrolledCount > (chairsCount || 40);

        return {
            chairsCount,
            tablesCount,
            pcsCount,
            enrolledCount,
            allocatedCount,
            occupancyRate,
            isOvercapacity,
            vacantCount: Math.max(0, chairsCount - allocatedCount)
        };
    }, [elements, classStudents, chairAllocations]);

    // Screen to Canvas Coordinates Converter
    const getCanvasCoords = useCallback((clientX, clientY) => {
        if (!canvasRef.current) return { x: 0, y: 0 };
        const rect = canvasRef.current.getBoundingClientRect();
        return {
            x: (clientX - rect.left - pan.x) / zoom,
            y: (clientY - rect.top - pan.y) / zoom
        };
    }, [pan, zoom]);

    // Grid Snapping Helper
    const snap = useCallback((val, step = 20) => {
        if (!snapToGrid) return Math.round(val);
        return Math.round(val / step) * step;
    }, [snapToGrid]);

    // Get Device Connection Port Coordinates
    const getPortCoordinates = useCallback((element, port) => {
        if (!element) return { x: 0, y: 0 };
        const { x, y, width, height } = element;
        switch (port) {
            case 'top': return { x: x + width / 2, y };
            case 'bottom': return { x: x + width / 2, y: y + height };
            case 'left': return { x, y: y + height / 2 };
            case 'right': return { x: x + width, y: y + height / 2 };
            default: return { x: x + width / 2, y: y + height / 2 };
        }
    }, []);

    // -------------------------------------------------------------
    // Pointer / Mouse Event Handlers
    // -------------------------------------------------------------
    const handleCanvasPointerDown = (e) => {
        if (e.button === 1 || activeTool === 'pan' || e.spaceKey) {
            setIsPanning(true);
            setPanStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
            return;
        }

        if (connectingPort) {
            setConnectingPort(null);
            setConnectingMousePos(null);
            return;
        }

        if (e.target === canvasRef.current || e.target.classList.contains('canvas-room-floor') || e.target.tagName === 'svg') {
            setSelectedId(null);
            setSelectedCableId(null);
        }
    };

    const handleCanvasPointerMove = (e) => {
        if (isPanning) {
            setPan({
                x: e.clientX - panStart.x,
                y: e.clientY - panStart.y
            });
            return;
        }

        const mouse = getCanvasCoords(e.clientX, e.clientY);

        if (connectingPort) {
            setConnectingMousePos(mouse);
            return;
        }

        if (resizingData) {
            const { id, handle, startW, startH, startX, startY, origX, origY } = resizingData;
            const deltaX = (mouse.x - startX);
            const deltaY = (mouse.y - startY);

            setElements(prev => prev.map(el => {
                if (el.id !== id) return el;
                let newW = startW;
                let newH = startH;
                let newX = origX;
                let newY = origY;

                if (handle.includes('right')) newW = Math.max(60, snap(startW + deltaX));
                if (handle.includes('bottom')) newH = Math.max(40, snap(startH + deltaY));
                if (handle.includes('left')) {
                    const candidateW = Math.max(60, snap(startW - deltaX));
                    newX = snap(origX + (startW - candidateW));
                    newW = candidateW;
                }
                if (handle.includes('top')) {
                    const candidateH = Math.max(40, snap(startH - deltaY));
                    newY = snap(origY + (startH - candidateH));
                    newH = candidateH;
                }

                return { ...el, x: newX, y: newY, width: newW, height: newH };
            }));
            return;
        }

        if (draggingId) {
            const targetEl = elements.find(el => el.id === draggingId);
            if (!targetEl) return;

            const newX = snap(mouse.x - dragOffset.x);
            const newY = snap(mouse.y - dragOffset.y);

            const dx = newX - targetEl.x;
            const dy = newY - targetEl.y;

            setElements(prev => prev.map(el => {
                if (el.id === draggingId) {
                    return { ...el, x: newX, y: newY };
                }
                if (el.parentId === draggingId) {
                    return { ...el, x: el.x + dx, y: el.y + dy };
                }
                return el;
            }));
        }
    };

    const handleCanvasPointerUp = () => {
        if (isPanning) setIsPanning(false);
        if (resizingData) {
            setResizingData(null);
            recordHistory(elements, cables);
        }
        if (draggingId) {
            const dragged = elements.find(el => el.id === draggingId);
            if (dragged && (dragged.type === 'pc' || dragged.type === 'laptop')) {
                const tables = elements.filter(el => el.type === 'table');
                const underTable = tables.find(t =>
                    dragged.x >= t.x && dragged.x + dragged.width <= t.x + t.width + 30 &&
                    dragged.y >= t.y && dragged.y + dragged.height <= t.y + t.height + 30
                );

                if (underTable) {
                    setElements(prev => prev.map(el =>
                        el.id === draggingId ? { ...el, parentId: underTable.id } : el
                    ));
                } else if (dragged.parentId) {
                    setElements(prev => prev.map(el =>
                        el.id === draggingId ? { ...el, parentId: null } : el
                    ));
                }
            }

            setDraggingId(null);
            recordHistory(elements, cables);
        }
    };

    const handleWheel = (e) => {
        e.preventDefault();
        const zoomDelta = e.deltaY < 0 ? 1.08 : 0.92;
        const newZoom = Math.min(Math.max(zoom * zoomDelta, 0.3), 2.5);
        setZoom(newZoom);
    };

    // -------------------------------------------------------------
    // Item Placement from Genuine Lab Inventory
    // -------------------------------------------------------------
    const handlePlaceInventoryItem = (item) => {
        if (placedInvIds.has(item.id) || placedInvIds.has(item.itemNumber)) {
            toast('Item already placed on canvas', { icon: 'ℹ️' });
            return;
        }

        let type = 'table';
        let width = 140;
        let height = 70;
        const itemType = (item.itemType || item.category || '').toLowerCase();
        const itemNum = (item.itemNumber || item.name || '').toUpperCase();

        if (itemType.includes('table') || itemNum.includes('-TL-')) {
            type = 'table';
            width = 140;
            height = 70;
        } else if (itemType.includes('chair') || itemNum.includes('-CH-')) {
            type = 'chair';
            width = 46;
            height = 46;
        } else if (itemType.includes('pc') || itemType.includes('computer') || itemNum.includes('-PC-')) {
            type = 'pc';
            width = 54;
            height = 48;
        } else if (itemType.includes('switch') || itemNum.includes('-SW-')) {
            type = 'switch';
            width = 110;
            height = 44;
        } else if (itemType.includes('router') || itemNum.includes('-RT-')) {
            type = 'router';
            width = 80;
            height = 44;
        } else if (itemType.includes('almirah') || itemNum.includes('-AL-')) {
            type = 'almirah';
            width = 120;
            height = 65;
        }

        // Place inside room boundaries
        const centerPos = {
            x: snap(roomWidthPx / 2 - width / 2),
            y: snap(roomHeightPx / 2 - height / 2)
        };

        const newElement = {
            id: `el_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
            invId: item.id,
            itemNumber: item.itemNumber,
            label: item.itemNumber || item.name,
            type,
            x: centerPos.x,
            y: centerPos.y,
            width,
            height,
            rotation: 0,
            parentId: null,
            shelves: type === 'almirah' ? (item.shelves || [
                { id: 'sh-1', name: 'Top Shelf (Stock Registers)', items: ['Stock Register Vol 1'] },
                { id: 'sh-2', name: 'Hardware Spares', items: ['Cat6 Patch Cords (10x)', 'Spare Keyboards (2x)'] },
                { id: 'sh-3', name: 'Software Media', items: ['Ubuntu 22.04 LTS USB', 'Windows 11 Recovery Drive'] },
                { id: 'sh-4', name: 'Tools & Toolkits', items: ['RJ45 Crimping Tool', 'Cable Tester'] },
                { id: 'sh-5', name: 'Bottom Storage', items: ['Toner Cartridge', 'Power Extension Board'] }
            ]) : undefined
        };

        const nextElements = [...elements, newElement];
        setElements(nextElements);
        setSelectedId(newElement.id);
        recordHistory(nextElements, cables);
        toast.success(`Placed ${newElement.label} onto room floor!`, { icon: '📍' });
    };

    // Remove element from canvas (returns to inventory)
    const handleDeleteElement = (id) => {
        const toDelete = elements.find(el => el.id === id);
        const nextElements = elements.filter(el => el.id !== id && el.parentId !== id);
        const nextCables = cables.filter(c => c.fromId !== id && c.toId !== id);

        setElements(nextElements);
        setCables(nextCables);
        setSelectedId(null);
        recordHistory(nextElements, nextCables);
        toast.success(`Returned ${toDelete?.label || 'item'} to inventory`, { icon: '📦' });
    };

    // Clear All Placed Elements from Room
    const handleClearFloor = () => {
        if (elements.length === 0) return;
        if (window.confirm('Clear all placed tables, chairs, and computers from the lab floor? They will return to your inventory.')) {
            setElements([]);
            setCables([]);
            setSelectedId(null);
            recordHistory([], []);
            toast.success('Lab floor cleared. All items are now in the inventory table.', { icon: '🧹' });
        }
    };

    // Quick Action: Place Standard 40-Seat Room Template (4 Rows of 10 Desks, Chairs, PCs)
    const handlePlaceStandardTemplate = () => {
        const tables = inventory.filter(i => (i.itemNumber || '').includes('-TL-') || (i.itemType || '').includes('table'));
        const chairs = inventory.filter(i => (i.itemNumber || '').includes('-CH-') || (i.itemType || '').includes('chair'));
        const pcs = inventory.filter(i => (i.itemNumber || '').includes('-PC-') || (i.itemType || '').includes('pc'));
        const almirahs = inventory.filter(i => (i.itemNumber || '').includes('-AL-') || (i.itemType || '').includes('almirah'));

        if (tables.length === 0) {
            toast.error('No computer tables found in lab inventory');
            return;
        }

        const newElements = [];
        const startX = 80;
        const startY = 120;
        const deskW = 100;
        const deskH = 50;
        const colSpacing = 110;
        const rowSpacing = 140;

        // 4 rows of 10 desks
        let placedCount = 0;
        for (let row = 0; row < 4; row++) {
            for (let col = 0; col < 10; col++) {
                if (placedCount >= 40) break;
                const idx = placedCount;
                const tableItem = tables[idx];
                const chairItem = chairs[idx];
                const pcItem = pcs[idx];

                if (tableItem) {
                    const tableId = `el_tbl_${Date.now()}_${idx}`;
                    const x = startX + col * colSpacing;
                    const y = startY + row * rowSpacing;

                    // 1. Table
                    newElements.push({
                        id: tableId,
                        invId: tableItem.id,
                        itemNumber: tableItem.itemNumber,
                        label: tableItem.itemNumber,
                        type: 'table',
                        x,
                        y,
                        width: deskW,
                        height: deskH,
                        rotation: 0,
                        parentId: null
                    });

                    // 2. PC (placed on top of table)
                    if (pcItem) {
                        newElements.push({
                            id: `el_pc_${Date.now()}_${idx}`,
                            invId: pcItem.id,
                            itemNumber: pcItem.itemNumber,
                            label: pcItem.itemNumber,
                            type: 'pc',
                            x: x + 25,
                            y: y + 4,
                            width: 50,
                            height: 42,
                            rotation: 0,
                            parentId: tableId
                        });
                    }

                    // 3. Chair (placed behind table)
                    if (chairItem) {
                        newElements.push({
                            id: `el_ch_${Date.now()}_${idx}`,
                            invId: chairItem.id,
                            itemNumber: chairItem.itemNumber,
                            label: chairItem.itemNumber,
                            type: 'chair',
                            x: x + 28,
                            y: y + deskH + 10,
                            width: 44,
                            height: 44,
                            rotation: 0,
                            parentId: null
                        });
                    }
                }
                placedCount++;
            }
        }

        // Place Almirahs along back wall
        if (almirahs[0]) {
            newElements.push({
                id: `el_alm_${Date.now()}_0`,
                invId: almirahs[0].id,
                itemNumber: almirahs[0].itemNumber,
                label: almirahs[0].itemNumber,
                type: 'almirah',
                x: 80,
                y: roomHeightPx - 85,
                width: 120,
                height: 60,
                rotation: 0,
                parentId: null
            });
        }
        if (almirahs[1]) {
            newElements.push({
                id: `el_alm_${Date.now()}_1`,
                invId: almirahs[1].id,
                itemNumber: almirahs[1].itemNumber,
                label: almirahs[1].itemNumber,
                type: 'almirah',
                x: roomWidthPx - 200,
                y: roomHeightPx - 85,
                width: 120,
                height: 60,
                rotation: 0,
                parentId: null
            });
        }

        setElements(newElements);
        setCables([]);
        recordHistory(newElements, []);
        toast.success(`Arranged standard 40-seat layout from lab inventory!`, { icon: '🏫' });
    };

    // -------------------------------------------------------------
    // Cable Port Snapping
    // -------------------------------------------------------------
    const handlePortPointerDown = (e, elementId, port) => {
        e.stopPropagation();
        if (connectingPort) {
            completeCableConnection(elementId, port);
            return;
        }

        const sourceEl = elements.find(el => el.id === elementId);
        if (!sourceEl) return;

        setConnectingPort({ elementId, port });
        const pt = getPortCoordinates(sourceEl, port);
        setConnectingMousePos(pt);
    };

    const completeCableConnection = (targetElementId, targetPort = 'left') => {
        if (!connectingPort) return;
        if (connectingPort.elementId === targetElementId) {
            setConnectingPort(null);
            setConnectingMousePos(null);
            return;
        }

        const sourceEl = elements.find(el => el.id === connectingPort.elementId);
        const targetEl = elements.find(el => el.id === targetElementId);

        if (!sourceEl || !targetEl) return;

        const isFiber = (sourceEl.type === 'router' || targetEl.type === 'router');
        const cableType = isFiber ? 'fiber' : 'cat6';

        const newCable = {
            id: `cbl_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
            fromId: connectingPort.elementId,
            fromPort: connectingPort.port,
            toId: targetElementId,
            toPort: targetPort,
            type: cableType,
            label: isFiber ? 'Fiber Trunk' : 'Cat6 Patch'
        };

        const nextCables = [...cables, newCable];
        setCables(nextCables);
        setConnectingPort(null);
        setConnectingMousePos(null);
        recordHistory(elements, nextCables);
        toast.success(`Connected ${sourceEl.label} ↔ ${targetEl.label}`, { icon: '🔌' });
    };

    // Auto-seat entire class to placed chairs & computers
    const handleAutoSeatActive = async () => {
        if (!selectedClassId) {
            toast.error('Please select a class first');
            return;
        }

        setAutoSeating(true);
        try {
            const res = await api.post(`/labs/${labId}/auto-seat-allocation`, {
                classId: selectedClassId,
                sessionId: selectedSessionId
            });

            toast.success(res.data?.message || 'Students allocated to workstations!', { icon: '✨' });
            loadClassAllocations(selectedClassId);
        } catch (error) {
            console.error('Auto seat error:', error);
            toast.error(error.response?.data?.message || 'Failed to auto-seat class');
        } finally {
            setAutoSeating(false);
        }
    };

    // Save Complete Layout to Backend
    const handleSaveLayout = async () => {
        setSaving(true);
        try {
            const layoutConfig = {
                roomDimensions,
                elements,
                cables,
                updatedAt: new Date().toISOString()
            };

            await api.put(`/labs/${labId}/layout`, { layoutConfig });
            toast.success('Lab room dimensions & layout saved successfully!', { icon: '💾' });
            if (onSaveSuccess) onSaveSuccess(layoutConfig);
        } catch (error) {
            console.error('Failed to save layout:', error);
            toast.error(error.response?.data?.message || 'Failed to save layout');
        } finally {
            setSaving(false);
        }
    };

    // Find allocated student for a chair in the active class & session
    const getAllocatedStudent = (chairIdent) => {
        if (!chairIdent) return null;
        return chairAllocations.find(a => a.chairIdentifier === chairIdent);
    };

    const selectedElement = useMemo(() => {
        return elements.find(el => el.id === selectedId);
    }, [elements, selectedId]);

    return (
        <div className="relative w-full h-[calc(100vh-3.5rem)] bg-slate-950 overflow-hidden select-none font-sans flex flex-col">
            {/* 1. TOP DEDICATED CONTROL BAR: CLASS SELECTOR, OCCUPANCY METRICS & ROOM DIMENSIONS */}
            <div className="h-14 bg-slate-900 border-b border-slate-800 px-4 flex items-center justify-between z-30 select-none gap-4">
                {/* Left: Active Class & Academic Session Selector */}
                <div className="flex items-center gap-3">
                    <div className="flex items-center gap-2">
                        <label className="text-3xs uppercase font-bold text-slate-400">Class:</label>
                        <select
                            value={selectedClassId}
                            onChange={(e) => setSelectedClassId(e.target.value)}
                            className="text-xs font-semibold rounded-xl border border-slate-700 bg-slate-800 px-3 py-1.5 text-white focus:ring-2 focus:ring-emerald-500 focus:outline-none"
                        >
                            {classes.map(c => (
                                <option key={c.id} value={c.id}>
                                    {c.name} {c.stream ? `(${c.stream})` : ''}
                                </option>
                            ))}
                        </select>
                    </div>

                    <div className="flex items-center gap-2 border-l border-slate-800 pl-3">
                        <label className="text-3xs uppercase font-bold text-slate-400">Session:</label>
                        <span className="text-xs font-mono font-bold px-2 py-1 rounded bg-slate-800 text-purple-300 border border-slate-700">
                            {selectedSessionId}
                        </span>
                    </div>

                    {/* Auto-Seat Button */}
                    <button
                        type="button"
                        onClick={handleAutoSeatActive}
                        disabled={autoSeating || !selectedClassId || placedStats.chairsCount === 0}
                        className="flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-semibold text-xs shadow-md shadow-emerald-600/20 disabled:opacity-40 transition-all"
                    >
                        {autoSeating ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Sparkles className="w-3.5 h-3.5" />}
                        <span>Auto-Seat Class</span>
                    </button>
                </div>

                {/* Center: Live Lab Occupancy Status Badge */}
                <div className="flex items-center gap-3 text-xs font-mono">
                    <div className={`px-3 py-1.5 rounded-xl border flex items-center gap-2 ${
                        placedStats.isOvercapacity
                            ? 'bg-amber-950/50 border-amber-800 text-amber-300'
                            : 'bg-emerald-950/50 border-emerald-800 text-emerald-300'
                    }`}>
                        <UserCheck className="w-4 h-4 text-emerald-400" />
                        <span>
                            Occupancy: <strong className="text-white">{placedStats.allocatedCount}</strong> / {placedStats.chairsCount || 40} Seats ({placedStats.occupancyRate}%)
                        </span>
                    </div>

                    <div className="hidden lg:flex items-center gap-2 text-slate-400 text-2xs">
                        <span>Enrolled: <strong className="text-white">{placedStats.enrolledCount}</strong></span>
                        <span>•</span>
                        <span>Desks: <strong className="text-white">{placedStats.tablesCount}</strong></span>
                        <span>•</span>
                        <span>PCs: <strong className="text-white">{placedStats.pcsCount}</strong></span>
                        <span>•</span>
                        <span>Vacant: <strong className="text-emerald-400">{placedStats.vacantCount}</strong></span>
                    </div>
                </div>

                {/* Right: Editable Room Dimensions & Inventory Drawer Toggle */}
                <div className="flex items-center gap-2">
                    {/* Room Dimension Editor */}
                    <div className="flex items-center gap-1.5 px-2.5 py-1 rounded-xl bg-slate-800 border border-slate-700 text-slate-300 text-xs font-mono">
                        <span className="text-3xs text-slate-400">Room:</span>
                        <input
                            type="number"
                            min="6"
                            max="30"
                            step="0.5"
                            value={roomDimensions.lengthMeters}
                            onChange={(e) => {
                                const val = parseFloat(e.target.value) || 12;
                                setRoomDimensions(prev => ({ ...prev, lengthMeters: val }));
                            }}
                            className="w-12 px-1 py-0.5 rounded bg-slate-900 border border-slate-700 text-center font-bold text-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                            title="Room Length (meters)"
                        />
                        <span className="text-slate-500">m ×</span>
                        <input
                            type="number"
                            min="4"
                            max="20"
                            step="0.5"
                            value={roomDimensions.breadthMeters}
                            onChange={(e) => {
                                const val = parseFloat(e.target.value) || 8;
                                setRoomDimensions(prev => ({ ...prev, breadthMeters: val }));
                            }}
                            className="w-12 px-1 py-0.5 rounded bg-slate-900 border border-slate-700 text-center font-bold text-white focus:outline-none focus:ring-1 focus:ring-emerald-500"
                            title="Room Breadth (meters)"
                        />
                        <span className="text-slate-500">m</span>
                    </div>

                    {/* Inventory Table Flyout Toggle */}
                    <button
                        type="button"
                        onClick={() => setShowInventoryDrawer(prev => !prev)}
                        className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl font-semibold text-xs border transition-all ${
                            showInventoryDrawer
                                ? 'bg-indigo-600 text-white border-indigo-500 shadow-md shadow-indigo-600/30'
                                : 'bg-slate-800 hover:bg-slate-700 text-slate-200 border-slate-700'
                        }`}
                    >
                        <Layers className="w-3.5 h-3.5 text-indigo-400" />
                        <span>Inventory Pool ({inventory.length - placedInvIds.size} Ready)</span>
                    </button>
                </div>
            </div>

            {/* 2. FLOATING ICON-ONLY TOOLBAR */}
            <div className="absolute top-18 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 p-1.5 rounded-2xl bg-slate-900/90 backdrop-blur-md border border-slate-700/80 shadow-2xl text-slate-300">
                <button
                    type="button"
                    title="Select & Move (V)"
                    onClick={() => { setActiveTool('select'); setConnectingPort(null); }}
                    className={`p-2 rounded-xl transition-all ${
                        activeTool === 'select'
                            ? 'bg-emerald-500 text-white shadow-md shadow-emerald-500/30'
                            : 'hover:bg-slate-800 hover:text-white'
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
                            ? 'bg-emerald-500 text-white shadow-md shadow-emerald-500/30'
                            : 'hover:bg-slate-800 hover:text-white'
                    }`}
                >
                    <Hand className="w-4 h-4" />
                </button>

                <button
                    type="button"
                    title="Connect Network Cables (C) - Snap Cat6/Fiber cables"
                    onClick={() => setActiveTool('cable')}
                    className={`p-2 rounded-xl transition-all ${
                        activeTool === 'cable' || Boolean(connectingPort)
                            ? 'bg-blue-600 text-white shadow-md shadow-blue-500/30'
                            : 'hover:bg-slate-800 hover:text-white'
                    }`}
                >
                    <ArrowRight className="w-4 h-4" />
                </button>

                <div className="w-px h-5 bg-slate-800 my-auto" />

                <button
                    type="button"
                    title={`Snap to 20px Grid: ${snapToGrid ? 'ON' : 'OFF'}`}
                    onClick={() => setSnapToGrid(prev => !prev)}
                    className={`p-2 rounded-xl transition-all ${
                        snapToGrid ? 'text-emerald-400 bg-slate-800/80' : 'text-slate-500 hover:bg-slate-800'
                    }`}
                >
                    <Magnet className="w-4 h-4" />
                </button>

                <button
                    type="button"
                    title={`Toggle Grid: ${showGrid ? 'ON' : 'OFF'}`}
                    onClick={() => setShowGrid(prev => !prev)}
                    className={`p-2 rounded-xl transition-all ${
                        showGrid ? 'text-emerald-400 bg-slate-800/80' : 'text-slate-500 hover:bg-slate-800'
                    }`}
                >
                    <Grid className="w-4 h-4" />
                </button>

                <div className="w-px h-5 bg-slate-800 my-auto" />

                <button
                    type="button"
                    title="Undo (Ctrl+Z)"
                    disabled={historyIndex <= 0}
                    onClick={handleUndo}
                    className="p-2 rounded-xl text-slate-300 hover:bg-slate-800 disabled:opacity-30 disabled:hover:bg-transparent"
                >
                    <RotateCcw className="w-4 h-4" />
                </button>
                <button
                    type="button"
                    title="Redo (Ctrl+Shift+Z)"
                    disabled={historyIndex >= history.length - 1}
                    onClick={handleRedo}
                    className="p-2 rounded-xl text-slate-300 hover:bg-slate-800 disabled:opacity-30 disabled:hover:bg-transparent"
                >
                    <RotateCw className="w-4 h-4" />
                </button>

                <div className="w-px h-5 bg-slate-800 my-auto" />

                <button
                    type="button"
                    title="Zoom Out (-)"
                    onClick={() => setZoom(z => Math.max(z * 0.85, 0.3))}
                    className="p-2 rounded-xl text-slate-300 hover:bg-slate-800"
                >
                    <ZoomOut className="w-4 h-4" />
                </button>
                <span className="text-2xs font-mono font-semibold px-1 text-slate-400 min-w-10 text-center">
                    {Math.round(zoom * 100)}%
                </span>
                <button
                    type="button"
                    title="Zoom In (+)"
                    onClick={() => setZoom(z => Math.min(z * 1.15, 2.5))}
                    className="p-2 rounded-xl text-slate-300 hover:bg-slate-800"
                >
                    <ZoomIn className="w-4 h-4" />
                </button>
                <button
                    type="button"
                    title="Fit to Screen"
                    onClick={() => { setZoom(0.85); setPan({ x: 120, y: 70 }); }}
                    className="p-2 rounded-xl text-slate-300 hover:bg-slate-800"
                >
                    <Maximize2 className="w-4 h-4" />
                </button>

                <div className="w-px h-5 bg-slate-800 my-auto" />

                {/* Quick Templates & Clear */}
                <button
                    type="button"
                    title="Place Standard 40-Seat Room Template (4 Rows of 10 Desks & PCs)"
                    onClick={handlePlaceStandardTemplate}
                    className="p-2 rounded-xl text-indigo-400 hover:bg-slate-800 hover:text-indigo-300 transition-colors"
                >
                    <Sparkles className="w-4 h-4" />
                </button>
                <button
                    type="button"
                    title="Clear All Placed Items from Room Floor"
                    onClick={handleClearFloor}
                    className="p-2 rounded-xl text-rose-400 hover:bg-slate-800 hover:text-rose-300 transition-colors"
                >
                    <Trash2 className="w-4 h-4" />
                </button>

                <div className="w-px h-5 bg-slate-800 my-auto" />

                {/* Save Layout */}
                <button
                    type="button"
                    title="Save Layout (Ctrl+S)"
                    onClick={handleSaveLayout}
                    disabled={saving}
                    className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-semibold text-xs flex items-center gap-1.5 shadow-md shadow-emerald-500/20 disabled:opacity-50 transition-all"
                >
                    {saving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                    <span>Save</span>
                </button>
            </div>

            {/* 3. MAIN CANVAS VIEWPORT */}
            <div
                ref={canvasRef}
                onPointerDown={handleCanvasPointerDown}
                onPointerMove={handleCanvasPointerMove}
                onPointerUp={handleCanvasPointerUp}
                onWheel={handleWheel}
                className={`w-full h-full relative cursor-${
                    activeTool === 'pan' || isPanning ? 'grab' : activeTool === 'cable' ? 'crosshair' : 'default'
                } overflow-hidden`}
                style={{
                    backgroundColor: '#0a0e17'
                }}
            >
                {/* Scaled & Panned Canvas Layer */}
                <div
                    className="absolute origin-top-left"
                    style={{
                        transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`
                    }}
                >
                    {/* ======================================================== */}
                    {/* LAB ROOM ARCHITECTURAL BOUNDARIES & CLEAN WHITE FLOOR    */}
                    {/* ======================================================== */}
                    <div
                        className="canvas-room-floor relative shadow-2xl transition-all"
                        style={{
                            width: `${roomWidthPx}px`,
                            height: `${roomHeightPx}px`,
                            backgroundColor: '#ffffff', // Clean white background for lab floor!
                            backgroundImage: showGrid
                                ? `radial-gradient(circle, rgba(15, 23, 42, 0.12) 1.5px, transparent 1.5px)`
                                : 'none',
                            backgroundSize: '20px 20px',
                            border: '14px solid #1e293b', // Heavy architectural perimeter wall
                            borderRadius: '4px'
                        }}
                    >
                        {/* 1. TOP WALL DIMENSION RULER */}
                        <div className="absolute -top-10 inset-x-0 flex items-center justify-between text-2xs font-mono font-bold text-slate-400 select-none px-2 pointer-events-none">
                            <span>◄</span>
                            <div className="flex-1 border-b border-dashed border-slate-600 mx-2" />
                            <span className="px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-white">
                                {roomDimensions.lengthMeters.toFixed(2)} m (Length)
                            </span>
                            <div className="flex-1 border-b border-dashed border-slate-600 mx-2" />
                            <span>►</span>
                        </div>

                        {/* 2. LEFT WALL DIMENSION RULER */}
                        <div
                            className="absolute -left-12 inset-y-0 flex flex-col items-center justify-between text-2xs font-mono font-bold text-slate-400 select-none py-2 pointer-events-none"
                            style={{ width: '40px' }}
                        >
                            <span>▲</span>
                            <div className="flex-1 border-l border-dashed border-slate-600 my-2" />
                            <span className="px-1.5 py-0.5 rounded bg-slate-900 border border-slate-700 text-white -rotate-90 whitespace-nowrap">
                                {roomDimensions.breadthMeters.toFixed(2)} m
                            </span>
                            <div className="flex-1 border-l border-dashed border-slate-600 my-2" />
                            <span>▼</span>
                        </div>

                        {/* 3. FRONT OF LAB TEACHING ZONE (Whiteboard & Projector) */}
                        <div className="absolute top-2 inset-x-8 h-12 rounded-xl bg-slate-100 border-2 border-slate-300 flex items-center justify-center gap-3 shadow-xs select-none pointer-events-none">
                            <Monitor className="w-5 h-5 text-emerald-600" />
                            <span className="text-xs font-bold text-slate-800 tracking-widest font-mono uppercase">
                                FRONT OF ROOM • TEACHER PODIUM & INTERACTIVE SCREEN
                            </span>
                        </div>

                        {/* 4. MAIN ENTRANCE DOORWAY (Cutout on Bottom Wall) */}
                        <div className="absolute -bottom-3.5 left-16 w-24 h-4 bg-white z-20 flex items-center justify-center pointer-events-none">
                            <span className="text-3xs font-mono font-bold text-emerald-700 uppercase tracking-widest">
                                MAIN DOOR 🚪
                            </span>
                        </div>

                        {/* Empty Floor Helper (when no elements placed yet) */}
                        {elements.length === 0 && (
                            <div className="absolute inset-0 flex flex-col items-center justify-center text-center p-6 select-none pointer-events-none">
                                <div className="w-16 h-16 rounded-2xl bg-indigo-50 border border-indigo-200 text-indigo-600 flex items-center justify-center text-2xl font-bold mb-3 shadow-sm">
                                    📐
                                </div>
                                <h3 className="text-lg font-bold text-slate-800">
                                    Clean Lab Floor ({roomDimensions.lengthMeters}m × {roomDimensions.breadthMeters}m)
                                </h3>
                                <p className="text-xs text-slate-500 max-w-md mt-1">
                                    No furniture or computers are placed on the floor yet. Open the <strong>Inventory Pool</strong> drawer to place tables, chairs, PCs, and almirahs, or click <strong>✨ Template</strong> in the toolbar to place the standard 40-seat layout.
                                </p>
                            </div>
                        )}

                        {/* ======================================================== */}
                        {/* SVG CABLING & WIRE LAYER                                */}
                        {/* ======================================================== */}
                        <svg
                            className="absolute inset-0 w-full h-full overflow-visible pointer-events-auto"
                            style={{ zIndex: 10 }}
                        >
                            <defs>
                                <filter id="glow-cable" x="-20%" y="-20%" width="140%" height="140%">
                                    <feGaussianBlur stdDeviation="3" result="blur" />
                                    <feMerge>
                                        <feMergeNode in="blur" />
                                        <feMergeNode in="SourceGraphic" />
                                    </feMerge>
                                </filter>
                            </defs>

                            {/* Placed Bezier Cables */}
                            {cables.map(cable => {
                                const fromEl = elements.find(el => el.id === cable.fromId);
                                const toEl = elements.find(el => el.id === cable.toId);
                                if (!fromEl || !toEl) return null;

                                const p1 = getPortCoordinates(fromEl, cable.fromPort);
                                const p2 = getPortCoordinates(toEl, cable.toPort);

                                const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
                                const curvature = Math.min(Math.max(dist * 0.4, 30), 120);

                                const normals = {
                                    top: { x: 0, y: -1 },
                                    bottom: { x: 0, y: 1 },
                                    left: { x: -1, y: 0 },
                                    right: { x: 1, y: 0 }
                                };

                                const n1 = normals[cable.fromPort] || { x: 0, y: 1 };
                                const n2 = normals[cable.toPort] || { x: 0, y: -1 };

                                const cp1 = { x: p1.x + n1.x * curvature, y: p1.y + n1.y * curvature };
                                const cp2 = { x: p2.x + n2.x * curvature, y: p2.y + n2.y * curvature };

                                const pathD = `M ${p1.x} ${p1.y} C ${cp1.x} ${cp1.y}, ${cp2.x} ${cp2.y}, ${p2.x} ${p2.y}`;
                                const isSelected = selectedCableId === cable.id;
                                const colorConf = CABLE_COLORS[cable.type] || CABLE_COLORS.cat6;

                                const midX = (p1.x + p2.x) / 2;
                                const midY = (p1.y + p2.y) / 2;

                                return (
                                    <g key={cable.id} className="cursor-pointer">
                                        <path
                                            d={pathD}
                                            fill="none"
                                            stroke="transparent"
                                            strokeWidth={16}
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                setSelectedCableId(cable.id);
                                                setSelectedId(null);
                                            }}
                                        />
                                        <path
                                            d={pathD}
                                            fill="none"
                                            stroke={isSelected ? '#38bdf8' : colorConf.stroke}
                                            strokeWidth={isSelected ? 4 : 2.5}
                                            filter={isSelected ? 'url(#glow-cable)' : undefined}
                                        />
                                        <g
                                            transform={`translate(${midX}, ${midY})`}
                                            onClick={(e) => {
                                                e.stopPropagation();
                                                setSelectedCableId(cable.id);
                                            }}
                                        >
                                            <rect
                                                x={-35}
                                                y={-10}
                                                width={70}
                                                height={20}
                                                rx={6}
                                                fill={isSelected ? '#0369a1' : '#1e293b'}
                                                stroke={isSelected ? '#38bdf8' : '#475569'}
                                                strokeWidth={1}
                                            />
                                            <text
                                                x={0}
                                                y={3}
                                                textAnchor="middle"
                                                fill="#f8fafc"
                                                fontSize={9}
                                                fontWeight={600}
                                                fontFamily="monospace"
                                            >
                                                {cable.label || colorConf.label}
                                            </text>
                                        </g>
                                    </g>
                                );
                            })}

                            {/* Rubber-band Connection Wire */}
                            {connectingPort && connectingMousePos && (() => {
                                const sourceEl = elements.find(el => el.id === connectingPort.elementId);
                                if (!sourceEl) return null;
                                const p1 = getPortCoordinates(sourceEl, connectingPort.port);
                                const p2 = connectingMousePos;

                                const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
                                const curvature = Math.min(Math.max(dist * 0.45, 25), 120);

                                const normals = {
                                    top: { x: 0, y: -1 },
                                    bottom: { x: 0, y: 1 },
                                    left: { x: -1, y: 0 },
                                    right: { x: 1, y: 0 }
                                };
                                const n1 = normals[connectingPort.port] || { x: 0, y: 1 };
                                const cp1 = { x: p1.x + n1.x * curvature, y: p1.y + n1.y * curvature };
                                const liveD = `M ${p1.x} ${p1.y} C ${cp1.x} ${cp1.y}, ${p2.x} ${p2.y}, ${p2.x} ${p2.y}`;

                                return (
                                    <path
                                        d={liveD}
                                        fill="none"
                                        stroke="#eab308"
                                        strokeWidth={3}
                                        strokeDasharray="6 4"
                                        className="pointer-events-none drop-shadow-md"
                                    />
                                );
                            })()}
                        </svg>

                        {/* ======================================================== */}
                        {/* FURNITURE & EQUIPMENT ELEMENTS ON WHITE ROOM FLOOR       */}
                        {/* ======================================================== */}
                        <div className="absolute inset-0 pointer-events-auto" style={{ zIndex: 15 }}>
                            {elements.map(el => {
                                const isSelected = selectedId === el.id;
                                const allocation = el.type === 'chair' ? getAllocatedStudent(el.label || el.itemNumber) : null;
                                const seatedStudent = allocation?.student;

                                return (
                                    <div
                                        key={el.id}
                                        id={el.id}
                                        onPointerDown={(e) => {
                                            if (activeTool === 'cable') return;
                                            e.stopPropagation();
                                            setSelectedId(el.id);
                                            setSelectedCableId(null);
                                            setDraggingId(el.id);
                                            const mouse = getCanvasCoords(e.clientX, e.clientY);
                                            setDragOffset({ x: mouse.x - el.x, y: mouse.y - el.y });
                                        }}
                                        onDoubleClick={(e) => {
                                            e.stopPropagation();
                                            if (el.type === 'almirah') {
                                                setActiveAlmirah(el);
                                            } else if (el.type === 'chair') {
                                                setActiveChair(el);
                                            }
                                        }}
                                        className={`absolute cursor-move select-none transition-shadow ${
                                            isSelected
                                                ? 'ring-2 ring-emerald-500 ring-offset-2 shadow-xl z-30'
                                                : 'hover:ring-1 hover:ring-slate-400'
                                        }`}
                                        style={{
                                            left: `${el.x}px`,
                                            top: `${el.y}px`,
                                            width: `${el.width}px`,
                                            height: `${el.height}px`,
                                            transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined
                                        }}
                                    >
                                        {/* TABLE */}
                                        {el.type === 'table' && (
                                            <div className="w-full h-full rounded-xl bg-gradient-to-b from-amber-100 to-amber-200 border-2 border-amber-600 shadow-md flex flex-col justify-between p-1.5 relative overflow-hidden">
                                                <div className="flex items-center justify-between text-3xs font-mono font-bold text-amber-900">
                                                    <span>{el.label}</span>
                                                    <span>{el.width}×{el.height}</span>
                                                </div>
                                                <div className="text-center text-3xs text-amber-800 font-semibold uppercase">
                                                    Desk
                                                </div>

                                                {/* Resize Handles */}
                                                {isSelected && (
                                                    <>
                                                        {['top-left', 'top', 'top-right', 'right', 'bottom-right', 'bottom', 'bottom-left', 'left'].map(handle => {
                                                            const handlePositions = {
                                                                'top-left': '-top-1.5 -left-1.5 cursor-nwse-resize',
                                                                'top': '-top-1.5 left-1/2 -translate-x-1/2 cursor-ns-resize',
                                                                'top-right': '-top-1.5 -right-1.5 cursor-nesw-resize',
                                                                'right': 'top-1/2 -right-1.5 -translate-y-1/2 cursor-ew-resize',
                                                                'bottom-right': '-bottom-1.5 -right-1.5 cursor-nwse-resize',
                                                                'bottom': '-bottom-1.5 left-1/2 -translate-x-1/2 cursor-ns-resize',
                                                                'bottom-left': '-bottom-1.5 -left-1.5 cursor-nesw-resize',
                                                                'left': 'top-1/2 -left-1.5 -translate-y-1/2 cursor-ew-resize'
                                                            };
                                                            return (
                                                                <div
                                                                    key={handle}
                                                                    onPointerDown={(e) => {
                                                                        e.stopPropagation();
                                                                        const mouse = getCanvasCoords(e.clientX, e.clientY);
                                                                        setResizingData({
                                                                            id: el.id,
                                                                            handle,
                                                                            startW: el.width,
                                                                            startH: el.height,
                                                                            startX: mouse.x,
                                                                            startY: mouse.y,
                                                                            origX: el.x,
                                                                            origY: el.y
                                                                        });
                                                                    }}
                                                                    className={`absolute w-3 h-3 bg-white border-2 border-emerald-500 rounded-sm shadow-md z-30 ${handlePositions[handle]}`}
                                                                />
                                                            );
                                                        })}
                                                    </>
                                                )}
                                            </div>
                                        )}

                                        {/* CHAIR (WITH LIVE STUDENT MAPPING & SESSION BADGE) */}
                                        {el.type === 'chair' && (
                                            <div
                                                onClick={() => setActiveChair(el)}
                                                className={`w-full h-full rounded-2xl border-2 shadow-md flex flex-col items-center justify-between p-1 relative text-center cursor-pointer transition-all ${
                                                    seatedStudent
                                                        ? 'bg-emerald-600 border-emerald-800 text-white shadow-emerald-500/20'
                                                        : 'bg-slate-700 border-slate-900 text-slate-200 hover:bg-slate-600'
                                                }`}
                                            >
                                                <div className="flex items-center justify-between w-full px-0.5 text-3xs font-mono font-bold leading-none">
                                                    <span>{el.label?.replace(/.*-CH-/, 'C')}</span>
                                                    {seatedStudent && (
                                                        <span className="w-1.5 h-1.5 rounded-full bg-emerald-200 animate-pulse" />
                                                    )}
                                                </div>

                                                <Armchair className="w-4 h-4 my-auto shrink-0" />

                                                {seatedStudent ? (
                                                    <div className="w-full text-3xs font-bold truncate leading-tight">
                                                        {seatedStudent.firstName}
                                                    </div>
                                                ) : (
                                                    <span className="text-3xs opacity-60">Vacant</span>
                                                )}
                                            </div>
                                        )}

                                        {/* COMPUTER / PC (SNAPPED TO TABLE) */}
                                        {el.type === 'pc' && (
                                            <div className="w-full h-full rounded-xl bg-slate-900 border-2 border-sky-500 shadow-md flex flex-col items-center justify-center p-1 relative text-sky-300">
                                                <Monitor className="w-5 h-5 text-sky-400" />
                                                <span className="text-3xs font-mono font-bold text-white mt-0.5 truncate max-w-full">
                                                    {el.label?.replace(/.*-PC-/, 'PC') || 'PC'}
                                                </span>

                                                {/* RJ45 Network Ports */}
                                                {['top', 'bottom', 'left', 'right'].map(port => {
                                                    const portClass = {
                                                        top: '-top-1.5 left-1/2 -translate-x-1/2',
                                                        bottom: '-bottom-1.5 left-1/2 -translate-x-1/2',
                                                        left: 'top-1/2 -left-1.5 -translate-y-1/2',
                                                        right: 'top-1/2 -right-1.5 -translate-y-1/2'
                                                    }[port];
                                                    const isPortActive = connectingPort?.elementId === el.id && connectingPort?.port === port;

                                                    return (
                                                        <div
                                                            key={port}
                                                            title={`Connect Port (${port})`}
                                                            onPointerDown={(e) => handlePortPointerDown(e, el.id, port)}
                                                            className={`absolute w-3 h-3 rounded-full cursor-crosshair z-20 transition-transform ${portClass} ${
                                                                isPortActive
                                                                    ? 'bg-amber-400 ring-4 ring-amber-400/40 scale-125'
                                                                    : 'bg-sky-400 hover:scale-125 hover:ring-4 hover:ring-sky-400/40'
                                                            }`}
                                                        />
                                                    );
                                                })}
                                            </div>
                                        )}

                                        {/* 5-SHELF ALMIRAH */}
                                        {el.type === 'almirah' && (
                                            <div
                                                onClick={() => setActiveAlmirah(el)}
                                                className="w-full h-full rounded-xl bg-slate-800 border-2 border-slate-600 shadow-xl flex flex-col justify-between p-2 relative text-slate-200 cursor-pointer hover:border-emerald-400 transition-colors group"
                                            >
                                                <div className="flex items-center justify-between">
                                                    <div className="flex items-center gap-1.5">
                                                        <Box className="w-4 h-4 text-emerald-400" />
                                                        <span className="text-2xs font-mono font-bold text-white">{el.label}</span>
                                                    </div>
                                                    <Lock className="w-3.5 h-3.5 text-amber-400" />
                                                </div>
                                                <div className="text-center text-3xs text-emerald-400 font-semibold uppercase">
                                                    5-Shelf Almirah
                                                </div>
                                                <div className="text-3xs text-slate-400 text-center font-mono">
                                                    Double-click for shelves
                                                </div>
                                            </div>
                                        )}

                                        {/* NETWORK SWITCH */}
                                        {el.type === 'switch' && (
                                            <div className="w-full h-full rounded-xl bg-blue-950 border-2 border-blue-500 shadow-lg flex items-center justify-between px-2.5 relative text-blue-300">
                                                <div className="flex items-center gap-1.5">
                                                    <HardDrive className="w-4 h-4 text-blue-400" />
                                                    <span className="text-2xs font-mono font-bold text-white">{el.label}</span>
                                                </div>
                                                {['top', 'bottom', 'left', 'right'].map(port => {
                                                    const portClass = {
                                                        top: '-top-1.5 left-1/2 -translate-x-1/2',
                                                        bottom: '-bottom-1.5 left-1/2 -translate-x-1/2',
                                                        left: 'top-1/2 -left-1.5 -translate-y-1/2',
                                                        right: 'top-1/2 -right-1.5 -translate-y-1/2'
                                                    }[port];
                                                    return (
                                                        <div
                                                            key={port}
                                                            title={`Switch Port (${port})`}
                                                            onPointerDown={(e) => handlePortPointerDown(e, el.id, port)}
                                                            className={`absolute w-3 h-3 rounded-full cursor-crosshair z-20 bg-blue-400 hover:scale-125 ${portClass}`}
                                                        />
                                                    );
                                                })}
                                            </div>
                                        )}
                                    </div>
                                );
                            })}
                        </div>
                    </div>
                </div>
            </div>

            {/* 4. FLOATING ELEMENT INSPECTOR (BOTTOM-CENTER) */}
            {selectedElement && (
                <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-30 flex items-center gap-3 px-4 py-2.5 rounded-2xl bg-slate-900/90 backdrop-blur-md border border-slate-700 shadow-2xl text-slate-200">
                    <div className="flex items-center gap-2 border-r border-slate-800 pr-3">
                        <span className="text-xs font-bold text-white font-mono">{selectedElement.label}</span>
                        <span className="text-3xs font-semibold px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 uppercase">
                            {selectedElement.type}
                        </span>
                    </div>

                    <div className="flex items-center gap-2 text-xs font-mono">
                        <span className="text-slate-400">W:</span>
                        <input
                            type="number"
                            min="20"
                            max="600"
                            value={selectedElement.width}
                            onChange={(e) => {
                                const val = parseInt(e.target.value, 10) || selectedElement.width;
                                setElements(prev => prev.map(el => el.id === selectedElement.id ? { ...el, width: val } : el));
                            }}
                            className="w-16 px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-white text-center focus:outline-none"
                        />
                        <span className="text-slate-400">H:</span>
                        <input
                            type="number"
                            min="20"
                            max="600"
                            value={selectedElement.height}
                            onChange={(e) => {
                                const val = parseInt(e.target.value, 10) || selectedElement.height;
                                setElements(prev => prev.map(el => el.id === selectedElement.id ? { ...el, height: val } : el));
                            }}
                            className="w-16 px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-white text-center focus:outline-none"
                        />
                    </div>

                    {selectedElement.type === 'chair' && (
                        <button
                            type="button"
                            onClick={() => setActiveChair(selectedElement)}
                            className="px-2.5 py-1 text-xs rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold transition-colors flex items-center gap-1"
                        >
                            <Armchair className="w-3 h-3" />
                            Map Student
                        </button>
                    )}

                    {selectedElement.type === 'almirah' && (
                        <button
                            type="button"
                            onClick={() => setActiveAlmirah(selectedElement)}
                            className="px-2.5 py-1 text-xs rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold transition-colors flex items-center gap-1"
                        >
                            <Box className="w-3 h-3" />
                            Open Shelves
                        </button>
                    )}

                    <button
                        type="button"
                        title="Return to Inventory"
                        onClick={() => handleDeleteElement(selectedElement.id)}
                        className="p-1.5 rounded-lg text-rose-400 hover:text-rose-300 hover:bg-rose-950/60 transition-colors"
                    >
                        <Trash2 className="w-4 h-4" />
                    </button>
                </div>
            )}

            {/* 5. INVENTORY DRAWER TABLE (REAL EQUIPMENT POOL) */}
            {showInventoryDrawer && (
                <div className="absolute top-16 right-4 bottom-6 w-96 z-40 bg-slate-900/95 backdrop-blur-md rounded-2xl border border-slate-700/80 shadow-2xl flex flex-col overflow-hidden animate-slideLeft">
                    <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-900">
                        <div className="flex items-center gap-2">
                            <Layers className="w-5 h-5 text-indigo-400" />
                            <div>
                                <h4 className="text-sm font-bold text-white">Lab Inventory Table</h4>
                                <p className="text-3xs text-slate-400">Genuine items strictly backed by lab_items</p>
                            </div>
                        </div>
                        <button
                            type="button"
                            onClick={() => setShowInventoryDrawer(false)}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
                        >
                            <X className="w-4 h-4" />
                        </button>
                    </div>

                    {/* Filter Pills */}
                    <div className="flex gap-1.5 px-4 py-2 border-b border-slate-800 bg-slate-950/50 overflow-x-auto">
                        {['all', 'table', 'chair', 'pc', 'network', 'almirah'].map(cat => (
                            <button
                                key={cat}
                                type="button"
                                onClick={() => setActiveInventoryTab(cat)}
                                className={`px-2.5 py-1 rounded-lg text-2xs font-semibold capitalize whitespace-nowrap transition-colors ${
                                    activeInventoryTab === cat
                                        ? 'bg-indigo-600 text-white'
                                        : 'text-slate-400 hover:text-slate-200 hover:bg-slate-800'
                                }`}
                            >
                                {cat}
                            </button>
                        ))}
                    </div>

                    {/* Inventory Table Items */}
                    <div className="p-4 overflow-y-auto flex-1 space-y-2">
                        {loadingInventory ? (
                            <div className="py-12 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
                                <RefreshCw className="w-5 h-5 animate-spin text-indigo-400" />
                                Loading real lab inventory...
                            </div>
                        ) : inventory.length === 0 ? (
                            <div className="py-12 text-center text-xs text-slate-500">
                                No items found in this lab's inventory registry.
                            </div>
                        ) : (
                            inventory
                                .filter(item => {
                                    if (activeInventoryTab === 'all') return true;
                                    const cat = (item.itemType || item.category || '').toLowerCase();
                                    const num = (item.itemNumber || '').toLowerCase();
                                    if (activeInventoryTab === 'table') return cat.includes('table') || num.includes('-tl-');
                                    if (activeInventoryTab === 'chair') return cat.includes('chair') || num.includes('-ch-');
                                    if (activeInventoryTab === 'pc') return cat.includes('pc') || cat.includes('computer') || num.includes('-pc-');
                                    if (activeInventoryTab === 'network') return cat.includes('switch') || cat.includes('router') || num.includes('-sw-') || num.includes('-rt-');
                                    if (activeInventoryTab === 'almirah') return cat.includes('almirah') || num.includes('-al-');
                                    return true;
                                })
                                .map(item => {
                                    const isPlaced = placedInvIds.has(item.id) || placedInvIds.has(item.itemNumber);

                                    return (
                                        <div
                                            key={item.id}
                                            className={`p-3 rounded-xl border flex items-center justify-between transition-all ${
                                                isPlaced
                                                    ? 'bg-slate-950/40 border-slate-800/80 opacity-60'
                                                    : 'bg-slate-800/70 hover:bg-slate-800 border-slate-700 text-white shadow-sm'
                                            }`}
                                        >
                                            <div className="flex items-center gap-3">
                                                <div className={`w-8 h-8 rounded-lg flex items-center justify-center text-xs font-bold ${
                                                    (item.itemNumber || '').includes('-TL-') ? 'bg-amber-950 text-amber-400 border border-amber-800' :
                                                    (item.itemNumber || '').includes('-CH-') ? 'bg-emerald-950 text-emerald-400 border border-emerald-800' :
                                                    (item.itemNumber || '').includes('-PC-') ? 'bg-sky-950 text-sky-400 border border-sky-800' :
                                                    (item.itemNumber || '').includes('-SW-') || (item.itemNumber || '').includes('-RT-') ? 'bg-blue-950 text-blue-400 border border-blue-800' :
                                                    'bg-slate-800 text-slate-300 border border-slate-700'
                                                }`}>
                                                    {(item.itemNumber || '').includes('-TL-') ? 'TL' :
                                                     (item.itemNumber || '').includes('-CH-') ? 'CH' :
                                                     (item.itemNumber || '').includes('-PC-') ? 'PC' :
                                                     (item.itemNumber || '').includes('-SW-') ? 'SW' :
                                                     (item.itemNumber || '').includes('-RT-') ? 'RT' :
                                                     (item.itemNumber || '').includes('-AL-') ? 'AL' : 'IT'}
                                                </div>
                                                <div>
                                                    <div className="text-xs font-bold font-mono text-white">
                                                        {item.itemNumber}
                                                    </div>
                                                    <div className="text-3xs text-slate-400">
                                                        {item.itemType || 'Equipment'} {item.brand ? `• ${item.brand}` : ''}
                                                    </div>
                                                </div>
                                            </div>

                                            {isPlaced ? (
                                                <span className="text-3xs font-semibold px-2 py-0.5 rounded-full bg-emerald-950 text-emerald-400 border border-emerald-800 flex items-center gap-1">
                                                    <Check className="w-3 h-3" /> Placed
                                                </span>
                                            ) : (
                                                <button
                                                    type="button"
                                                    onClick={() => handlePlaceInventoryItem(item)}
                                                    className="px-2.5 py-1 text-2xs rounded-lg bg-indigo-600 hover:bg-indigo-500 text-white font-semibold flex items-center gap-1 shadow-sm transition-colors"
                                                >
                                                    <Plus className="w-3 h-3" /> Place
                                                </button>
                                            )}
                                        </div>
                                    );
                                })
                        )}
                    </div>
                </div>
            )}

            {/* 6. ALMIRAH 5-SHELF MODAL */}
            {activeAlmirah && (
                <AlmirahShelfModal
                    isOpen={Boolean(activeAlmirah)}
                    onClose={() => setActiveAlmirah(null)}
                    almirah={activeAlmirah}
                    onSave={(updatedAlmirah) => {
                        setElements(prev => prev.map(el =>
                            el.id === updatedAlmirah.id ? { ...el, ...updatedAlmirah } : el
                        ));
                        setActiveAlmirah(null);
                        recordHistory(elements, cables);
                    }}
                />
            )}

            {/* 7. CHAIR & COMPUTER WORKSTATION STUDENT ASSIGNMENT MODAL */}
            {activeChair && (
                <ChairStudentAssignmentModal
                    isOpen={Boolean(activeChair)}
                    onClose={() => setActiveChair(null)}
                    labId={labId}
                    chair={activeChair}
                    sessionId={selectedSessionId}
                    preSelectedClassId={selectedClassId}
                    onAllocationUpdated={() => {
                        if (selectedClassId) loadClassAllocations(selectedClassId);
                    }}
                />
            )}
        </div>
    );
}
