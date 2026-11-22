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
import AlmirahShelfModal from './AlmirahShelfModal';
import ChairStudentAssignmentModal from './ChairStudentAssignmentModal';
import HardwareAssetRenderer from './HardwareAssets';
import Lab3DStudioView from './Lab3DStudioView';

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
    selectedClassId: externalClassId = ''
}) {
    // 1. View Mode (2D Blueprint vs 3D Interactive Studio)
    const [viewMode, setViewMode] = useState('2d'); // '2d' | '3d'

    // 2. Room Physical Boundaries State (Default: 12m length × 8m breadth)
    const [roomDimensions, setRoomDimensions] = useState(() => {
        const saved = initialLayout?.roomDimensions;
        return {
            lengthMeters: saved?.lengthMeters || 12.0,
            breadthMeters: saved?.breadthMeters || 8.0,
            rotation: saved?.rotation || 0,
            door: saved?.door || {
                wall: 'bottom', // 'bottom' | 'top' | 'left' | 'right'
                offset: 140,    // distance in pixels along wall
                width: 90,      // door opening width in pixels (0.9m)
                swing: 'inside', // 'inside' | 'outside'
                label: 'MAIN DOOR'
            },
            scale: 100 // 1 meter = 100 pixels
        };
    });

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
    const [selectedDoor, setSelectedDoor] = useState(false);

    // 9. Stable Auto-Save State (ONLY on user changes)
    const [saveStatus, setSaveStatus] = useState('saved'); // 'saved' | 'saving' | 'unsaved' | 'error'
    const autoSaveTimerRef = useRef(null);
    const latestStateRef = useRef({ elements: [], cables: [], roomDimensions: {} });

    // Keep latestStateRef in sync with current state
    useEffect(() => {
        latestStateRef.current = { elements, cables, roomDimensions };
    }, [elements, cables, roomDimensions]);

    // 10. Cable Connection State
    const [connectingPort, setConnectingPort] = useState(null);
    const [connectingMousePos, setConnectingMousePos] = useState(null);

    // 11. Modals & Info Popover
    const [activeAlmirah, setActiveAlmirah] = useState(null);
    const [activeChair, setActiveChair] = useState(null);
    const [showInfoPopover, setShowInfoPopover] = useState(false);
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

    // Load Chair Allocations whenever selectedClassId changes
    useEffect(() => {
        if (!selectedClassId || !labId) return;
        loadClassAllocations(selectedClassId);
    }, [selectedClassId, labId]);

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
                    setRoomDimensions(prev => ({ ...prev, ...layoutData.roomDimensions }));
                }
                if (Array.isArray(layoutData.elements)) {
                    setElements(layoutData.elements);
                }
                if (Array.isArray(layoutData.cables)) {
                    setCables(layoutData.cables);
                }
            }

            const rawInventory = invRes.data?.data?.items || invRes.data?.data?.inventory || invRes.data?.items || [];
            setInventory(rawInventory);

            const allClasses = classesRes.data?.data?.classes || classesRes.data?.classes || [];
            const labClasses = allClasses.filter(c => !c.assignedComputerLabId || c.assignedComputerLabId === labId);
            setClasses(labClasses);

            if (labClasses.length > 0 && !selectedClassId) {
                setSelectedClassId(labClasses[0].id);
            }
        } catch (error) {
            console.error('Failed to load lab data:', error);
            toast.error('Failed to load lab inventory');
        } finally {
            setLoadingInventory(false);
        }
    };

    const loadClassAllocations = async (classId) => {
        if (!labId || !classId) return;
        try {
            const res = await api.get(`/labs/${labId}/chair-allocations`, {
                params: { classId }
            });
            const allocs = res.data?.data?.allocations || res.data?.allocations || [];
            setChairAllocations(allocs);
        } catch (error) {
            console.error('Failed to load chair allocations for class:', error);
        }
    };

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

    // Placed item inventory IDs
    const placedInvIds = useMemo(() => {
        const ids = new Set();
        elements.forEach(el => {
            if (el.invId) ids.add(el.invId);
            if (el.itemNumber) ids.add(el.itemNumber);
        });
        return ids;
    }, [elements]);

    // Live Lab Occupancy Stats
    const placedStats = useMemo(() => {
        const chairsCount = elements.filter(el => el.type === 'chair').length;
        const tablesCount = elements.filter(el => el.type === 'table').length;
        const pcsCount = elements.filter(el => el.type === 'pc' || el.type === 'laptop').length;
        const allocatedCount = chairAllocations.length;
        const enrolledCount = activeClass?._count?.enrollments || activeClass?.students?.length || 40;
        const capacity = chairsCount > 0 ? chairsCount : 40;
        const occupancyRate = capacity > 0 ? Math.round((allocatedCount / capacity) * 100) : 0;
        const isOvercapacity = enrolledCount > capacity;
        const vacantCount = Math.max(0, capacity - allocatedCount);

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

    // Record History for Undo/Redo
    const recordHistory = (newElements, newCables) => {
        const nextHistory = history.slice(0, historyIndex + 1);
        nextHistory.push({
            elements: JSON.parse(JSON.stringify(newElements)),
            cables: JSON.parse(JSON.stringify(newCables))
        });
        if (nextHistory.length > 30) nextHistory.shift();
        setHistory(nextHistory);
        setHistoryIndex(nextHistory.length - 1);
    };

    const handleUndo = () => {
        if (historyIndex > 0) {
            const prevState = history[historyIndex - 1];
            setElements(prevState.elements);
            setCables(prevState.cables);
            setHistoryIndex(historyIndex - 1);
            markDirtyAndSave(prevState.elements, prevState.cables);
        }
    };

    const handleRedo = () => {
        if (historyIndex < history.length - 1) {
            const nextState = history[historyIndex + 1];
            setElements(nextState.elements);
            setCables(nextState.cables);
            setHistoryIndex(historyIndex + 1);
            markDirtyAndSave(nextState.elements, nextState.cables);
        }
    };

    // ========================================================
    // GLOBAL WINDOW LISTENERS FOR DRAGGING & ROTATING
    // ========================================================
    useEffect(() => {
        const handleWindowMouseMove = (e) => {
            // 1. Dragging Element(s)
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

            // 2. Rotating Element
            if (rotateRef.current?.isRotating && canvasRef.current) {
                const rect = canvasRef.current.getBoundingClientRect();
                const mouseCanvasX = (e.clientX - rect.left - pan.x) / zoom;
                const mouseCanvasY = (e.clientY - rect.top - pan.y) / zoom;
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
                const rect = canvasRef.current.getBoundingClientRect();
                const mouseCanvasX = (e.clientX - rect.left - pan.x) / zoom;
                const mouseCanvasY = (e.clientY - rect.top - pan.y) / zoom;

                const doorW = roomDimensions.door?.width || 90;
                const distBottom = Math.abs(mouseCanvasY - roomHeightPx);
                const distTop = Math.abs(mouseCanvasY - 0);
                const distLeft = Math.abs(mouseCanvasX - 0);
                const distRight = Math.abs(mouseCanvasX - roomWidthPx);

                const minDist = Math.min(distBottom, distTop, distLeft, distRight);
                let wall = 'bottom';
                let offset = 0;

                if (minDist === distBottom) {
                    wall = 'bottom';
                    offset = Math.max(10, Math.min(roomWidthPx - doorW - 10, mouseCanvasX - doorW / 2));
                } else if (minDist === distTop) {
                    wall = 'top';
                    offset = Math.max(10, Math.min(roomWidthPx - doorW - 10, mouseCanvasX - doorW / 2));
                } else if (minDist === distLeft) {
                    wall = 'left';
                    offset = Math.max(10, Math.min(roomHeightPx - doorW - 10, mouseCanvasY - doorW / 2));
                } else {
                    wall = 'right';
                    offset = Math.max(10, Math.min(roomHeightPx - doorW - 10, mouseCanvasY - doorW / 2));
                }

                if (snapToGrid) {
                    offset = Math.round(offset / 20) * 20;
                }

                setRoomDimensions(prev => ({
                    ...prev,
                    door: {
                        ...(prev.door || { width: 90, swing: 'inside', label: 'MAIN DOOR' }),
                        wall,
                        offset: Math.round(offset)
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
                    markDirtyAndSave();
                    recordHistory(latestStateRef.current.elements, cables);
                }
            }

            // Rotate Finished
            if (rotateRef.current?.isRotating) {
                rotateRef.current = null;
                setIsRotatingState(false);
                markDirtyAndSave();
                recordHistory(latestStateRef.current.elements, cables);
            }

            // Door Drag Finished
            if (dragDoorRef.current?.isDragging) {
                dragDoorRef.current = null;
                setIsDraggingDoorState(false);
                markDirtyAndSave(elements, cables, latestStateRef.current.roomDimensions);
                const currentDoor = latestStateRef.current.roomDimensions?.door;
                toast.success(`Door placed on ${currentDoor?.wall?.toUpperCase()} wall at ${(currentDoor?.offset / 100).toFixed(1)}m`, { icon: '🚪' });
            }
        };

        window.addEventListener('mousemove', handleWindowMouseMove);
        window.addEventListener('mouseup', handleWindowMouseUp);

        return () => {
            window.removeEventListener('mousemove', handleWindowMouseMove);
            window.removeEventListener('mouseup', handleWindowMouseUp);
        };
    }, [zoom, snapToGrid, roomWidthPx, roomHeightPx, cables, markDirtyAndSave, pan.x, pan.y]);

    // Element MouseDown (Independent or Multi-Select Drag)
    const handleElementMouseDown = (e, el) => {
        if (activeTool === 'pan' || activeTool === 'cable') return;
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

    // Rotate selected elements by delta
    const rotateElementBy = (elementId, delta) => {
        setElements(prev => {
            const updated = prev.map(el => {
                if (el.id === elementId || selectedIds.has(el.id)) {
                    return { ...el, rotation: (((el.rotation || 0) + delta) % 360 + 360) % 360 };
                }
                return el;
            });
            markDirtyAndSave(updated);
            recordHistory(updated, cables);
            return updated;
        });
    };

    // Set exact angle
    const setElementExactAngle = (elementId, angle) => {
        setElements(prev => {
            const updated = prev.map(el => {
                if (el.id === elementId) {
                    return { ...el, rotation: angle };
                }
                return el;
            });
            markDirtyAndSave(updated);
            recordHistory(updated, cables);
            return updated;
        });
    };

    // Delete single or selected elements
    const handleDeleteSelected = () => {
        if (selectedIds.size === 0) return;
        const toDelete = new Set(selectedIds);

        const newElements = elements.filter(el => !toDelete.has(el.id));
        const newCables = cables.filter(c => !toDelete.has(c.fromId) && !toDelete.has(c.toId));

        setElements(newElements);
        setCables(newCables);
        setSelectedIds(new Set());
        recordHistory(newElements, newCables);
        markDirtyAndSave(newElements, newCables);
        toast.success(`Removed ${toDelete.size} item(s) to inventory`, { icon: '📦' });
    };

    // Keyboard Shortcuts (Delete, Arrow Keys, Ctrl+A)
    useEffect(() => {
        const handleKeyDown = (e) => {
            if (['INPUT', 'TEXTAREA', 'SELECT'].includes(e.target.tagName)) return;
            if (activeChair || activeAlmirah || showInventoryDrawer) return;

            // 1. Select All (Ctrl+A or Cmd+A)
            if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'a') {
                e.preventDefault();
                setSelectedIds(new Set(elements.map(el => el.id)));
                return;
            }

            // 2. Delete / Backspace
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
                    markDirtyAndSave(elements, newCables);
                    return;
                }
            }

            // 3. Arrow Keys: Nudge selected items
            if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key)) {
                if (selectedIds.size === 0) return;
                e.preventDefault();

                const step = e.shiftKey ? 40 : (snapToGrid ? 20 : 10);
                const dx = e.key === 'ArrowLeft' ? -step : e.key === 'ArrowRight' ? step : 0;
                const dy = e.key === 'ArrowUp' ? -step : e.key === 'ArrowDown' ? step : 0;

                setElements(prev => {
                    const updated = prev.map(el => {
                        if (selectedIds.has(el.id)) {
                            const newX = Math.max(0, Math.min(roomWidthPx - el.width, el.x + dx));
                            const newY = Math.max(0, Math.min(roomHeightPx - el.height, el.y + dy));
                            return { ...el, x: newX, y: newY };
                        }
                        return el;
                    });
                    markDirtyAndSave(updated);
                    return updated;
                });
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [elements, selectedIds, selectedCableId, activeChair, activeAlmirah, showInventoryDrawer, snapToGrid, roomWidthPx, roomHeightPx, cables, markDirtyAndSave]);

    // Rotate Room Orientation (0° -> 90° -> 180° -> 270°)
    const handleRotateRoom = () => {
        setRoomDimensions(prev => {
            const nextRot = ((prev.rotation || 0) + 90) % 360;
            const nextDims = {
                ...prev,
                rotation: nextRot,
                lengthMeters: prev.breadthMeters,
                breadthMeters: prev.lengthMeters
            };
            markDirtyAndSave(elements, cables, nextDims);
            toast.success(`Room rotated to ${nextRot}°`, { icon: '🔄' });
            return nextDims;
        });
    };

    // Canvas Background Mouse Events (Pan / Marquee Box Selection)
    const handleCanvasMouseDown = (e) => {
        if (activeTool === 'pan' || e.button === 1 || e.spaceKey) {
            setIsPanning(true);
            setPanStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
            return;
        }

        if (e.target.closest('.canvas-element') || e.target.closest('.cable-badge') || e.target.closest('.port-anchor')) {
            return;
        }

        const rect = canvasRef.current.getBoundingClientRect();
        const canvasX = (e.clientX - rect.left - pan.x) / zoom;
        const canvasY = (e.clientY - rect.top - pan.y) / zoom;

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

        const rect = canvasRef.current.getBoundingClientRect();
        const currentCanvasX = (e.clientX - rect.left - pan.x) / zoom;
        const currentCanvasY = (e.clientY - rect.top - pan.y) / zoom;

        // Cable rubberband wire
        if (connectingPort) {
            setConnectingMousePos({ x: currentCanvasX, y: currentCanvasY });
        }

        // Marquee selection box
        if (selectionBox) {
            setSelectionBox(prev => ({
                ...prev,
                currentX: currentCanvasX,
                currentY: currentCanvasY
            }));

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
        setConnectingPort(null);
        setConnectingMousePos(null);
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
                sessionId: '2026-2027'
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
        if (placedInvIds.has(item.itemNumber || item.id)) {
            toast.error('This item is already placed on the floor');
            return;
        }

        const type = (item.itemType || '').toLowerCase();
        let width = 60;
        let height = 50;

        if (type === 'table') { width = 120; height = 60; }
        else if (type === 'chair') { width = 45; height = 45; }
        else if (type === 'pc') { width = 50; height = 45; }
        else if (type === 'laptop') { width = 45; height = 40; }
        else if (type === 'switch' || type === 'router') { width = 110; height = 35; }
        else if (type === 'projector') { width = 55; height = 50; }
        else if (type === 'interactive_panel') { width = 110; height = 45; }
        else if (type === 'furniture' || type === 'almirah') { width = 70; height = 90; }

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
            x: Math.max(20, Math.min(roomWidthPx - width - 20, posX)),
            y: Math.max(20, Math.min(roomHeightPx - height - 20, posY)),
            width,
            height,
            rotation: 0,
            imageUrl: item.imageUrl || null
        };

        const updated = [...elements, newElement];
        setElements(updated);
        setSelectedIds(new Set([newElement.id]));
        recordHistory(updated, cables);
        markDirtyAndSave(updated);
        toast.success(`Placed ${newElement.label} on floorplan`, { icon: '📐' });
    };

    // Standard 40-Seat Template with Independent Items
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

        const rows = 4;
        const cols = 5;
        let seatIndex = 0;

        for (let r = 0; r < rows; r++) {
            for (let c = 0; c < cols; c++) {
                const tableItem = tablePool[seatIndex] || { itemNumber: `CL1-TL-${String(seatIndex + 1).padStart(3, '0')}`, itemType: 'table' };
                const chairItem = chairPool[seatIndex] || { itemNumber: `CL1-CH-${String(seatIndex + 1).padStart(3, '0')}`, itemType: 'chair' };
                const pcItem = pcPool[seatIndex] || { itemNumber: `CL1-PC-${String(seatIndex + 1).padStart(3, '0')}`, itemType: 'pc' };

                const deskX = 140 + c * 180;
                const deskY = 140 + r * 140;

                // Independent Table
                standardElements.push({
                    id: `tbl_${seatIndex + 1}`,
                    invId: tableItem.id,
                    itemNumber: tableItem.itemNumber,
                    type: 'table',
                    label: tableItem.itemNumber,
                    x: deskX,
                    y: deskY,
                    width: 130,
                    height: 65,
                    rotation: 0
                });

                // Independent PC atop table
                standardElements.push({
                    id: `pc_${seatIndex + 1}`,
                    invId: pcItem.id,
                    itemNumber: pcItem.itemNumber,
                    type: 'pc',
                    label: pcItem.itemNumber,
                    x: deskX + 38,
                    y: deskY + 6,
                    width: 52,
                    height: 44,
                    rotation: 0,
                    imageUrl: pcItem.imageUrl || '/lab-assets/models/hp-prodesk-400.png'
                });

                // Independent Chair
                standardElements.push({
                    id: `ch_${seatIndex + 1}`,
                    invId: chairItem.id,
                    itemNumber: chairItem.itemNumber,
                    chairIdentifier: chairItem.itemNumber,
                    computerIdentifier: pcItem.itemNumber,
                    type: 'chair',
                    label: chairItem.itemNumber,
                    x: deskX + 42,
                    y: deskY + 75,
                    width: 44,
                    height: 44,
                    rotation: 0
                });

                seatIndex++;
            }
        }

        // Place Almirahs along back wall
        almirahPool.slice(0, 2).forEach((alm, idx) => {
            standardElements.push({
                id: `alm_${idx + 1}`,
                invId: alm.id,
                itemNumber: alm.itemNumber,
                type: 'almirah',
                label: alm.itemNumber,
                x: 80 + idx * 950,
                y: 660,
                width: 70,
                height: 90,
                rotation: 0
            });
        });

        // Place Switches & Router on networking rack
        if (switchPool[0]) {
            standardElements.push({
                id: 'sw_1',
                invId: switchPool[0].id,
                itemNumber: switchPool[0].itemNumber,
                type: 'switch',
                label: switchPool[0].itemNumber,
                x: 40,
                y: 200,
                width: 100,
                height: 35,
                rotation: 90,
                imageUrl: '/lab-assets/models/cisco-catalyst-2960.png'
            });
        }
        if (routerPool[0]) {
            standardElements.push({
                id: 'rt_1',
                invId: routerPool[0].id,
                itemNumber: routerPool[0].itemNumber,
                type: 'router',
                label: routerPool[0].itemNumber,
                x: 40,
                y: 340,
                width: 100,
                height: 35,
                rotation: 90,
                imageUrl: '/lab-assets/models/mikrotik-ccr2004.png'
            });
        }

        // Place Projector & Smart Interactive Panel (Freely movable)
        if (projectorPool[0]) {
            standardElements.push({
                id: 'pr_1',
                invId: projectorPool[0].id,
                itemNumber: projectorPool[0].itemNumber,
                type: 'projector',
                label: projectorPool[0].itemNumber,
                x: 560,
                y: 80,
                width: 55,
                height: 50,
                rotation: 0,
                imageUrl: '/lab-assets/models/epson-eb-e01.png'
            });
        }
        if (panelPool[0]) {
            standardElements.push({
                id: 'pn_1',
                invId: panelPool[0].id,
                itemNumber: panelPool[0].itemNumber,
                type: 'interactive_panel',
                label: panelPool[0].itemNumber,
                x: 520,
                y: 15,
                width: 140,
                height: 48,
                rotation: 0,
                imageUrl: '/lab-assets/models/maxhub-v6-75.png'
            });
        }

        setElements(standardElements);
        recordHistory(standardElements, []);
        markDirtyAndSave(standardElements, []);
        toast.success('Applied standard 40-seat institutional layout with AV equipment!', { icon: '✨' });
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
                            Occupancy: <strong>{placedStats.allocatedCount}</strong> / {placedStats.chairsCount || 40} ({placedStats.occupancyRate}%)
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
                    <div className="flex items-center gap-1.5 text-xs font-mono bg-slate-100 dark:bg-slate-800/80 px-2.5 py-1 rounded-xl border border-slate-200 dark:border-slate-700">
                        <span className="text-3xs uppercase font-bold text-slate-500">Room:</span>
                        <input
                            type="number"
                            min="6"
                            max="30"
                            step="0.5"
                            value={roomDimensions.lengthMeters}
                            onChange={(e) => {
                                const val = parseFloat(e.target.value) || 12;
                                const next = { ...roomDimensions, lengthMeters: val };
                                setRoomDimensions(next);
                                markDirtyAndSave(elements, cables, next);
                            }}
                            className="w-11 px-1 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-center font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                            title="Room Length (meters)"
                        />
                        <span className="text-slate-400">×</span>
                        <input
                            type="number"
                            min="4"
                            max="20"
                            step="0.5"
                            value={roomDimensions.breadthMeters}
                            onChange={(e) => {
                                const val = parseFloat(e.target.value) || 8;
                                const next = { ...roomDimensions, breadthMeters: val };
                                setRoomDimensions(next);
                                markDirtyAndSave(elements, cables, next);
                            }}
                            className="w-11 px-1 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-center font-bold text-slate-800 dark:text-white focus:outline-none focus:ring-1 focus:ring-indigo-500"
                            title="Room Breadth (meters)"
                        />
                        <span className="text-slate-400">m</span>

                        {/* Rotate Room Button */}
                        <button
                            type="button"
                            onClick={handleRotateRoom}
                            title="Rotate Room Orientation (90°)"
                            className="p-1 rounded-md text-slate-500 hover:text-slate-800 dark:hover:text-white hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors ml-1"
                        >
                            <RotateCw className="w-3.5 h-3.5" />
                        </button>

                        {/* Door Wall Selector & Quick Positioner */}
                        <div className="flex items-center gap-1.5 ml-2 border-l border-slate-300 dark:border-slate-700 pl-2">
                            <DoorOpen className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                            <span className="text-3xs uppercase font-bold text-slate-500">Door:</span>
                            <select
                                value={roomDimensions.door?.wall || 'bottom'}
                                onChange={(e) => {
                                    const nextWall = e.target.value;
                                    const doorW = roomDimensions.door?.width || 90;
                                    const maxOffset = (nextWall === 'bottom' || nextWall === 'top')
                                        ? roomWidthPx - doorW - 20
                                        : roomHeightPx - doorW - 20;
                                    const curOffset = roomDimensions.door?.offset || 140;
                                    const nextDims = {
                                        ...roomDimensions,
                                        door: {
                                            ...(roomDimensions.door || { width: 90, swing: 'inside', label: 'MAIN DOOR' }),
                                            wall: nextWall,
                                            offset: Math.min(curOffset, maxOffset)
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
                        <span>Inventory Pool ({inventory.length - placedInvIds.size})</span>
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

                        {/* Multi-Select Delete */}
                        {selectedIds.size > 0 && (
                            <>
                                <div className="w-px h-5 bg-slate-200 dark:bg-slate-800 my-auto mx-0.5" />
                                <button
                                    type="button"
                                    title="Delete Selected Items (Delete key)"
                                    onClick={handleDeleteSelected}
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
                                        {roomDimensions.lengthMeters.toFixed(2)} m (Length)
                                    </span>
                                    <div className="flex-1 border-b border-dashed border-slate-400 mx-2" />
                                    <span>►</span>
                                </div>

                                {/* 2. LEFT WALL DIMENSION RULER */}
                                <div
                                    className="absolute -left-12 inset-y-0 flex flex-col items-center justify-between text-2xs font-mono font-bold text-slate-500 select-none py-2 pointer-events-none"
                                    style={{ width: '40px' }}
                                >
                                    <span>▲</span>
                                    <div className="flex-1 border-l border-dashed border-slate-400 my-2" />
                                    <span className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-white -rotate-90 whitespace-nowrap shadow-xs">
                                        {roomDimensions.breadthMeters.toFixed(2)} m
                                    </span>
                                    <div className="flex-1 border-l border-dashed border-slate-400 my-2" />
                                    <span>▼</span>
                                </div>

                                {/* 3. FRONT TEACHING ZONE & WHITEBOARD */}
                                <div className="absolute top-2 inset-x-8 h-11 rounded-xl bg-slate-50 border-2 border-slate-200 flex items-center justify-center gap-3 shadow-xs select-none pointer-events-none">
                                    <Monitor className="w-4 h-4 text-emerald-600" />
                                    <span className="text-xs font-bold text-slate-700 tracking-wider font-mono uppercase">
                                        FRONT OF ROOM • TEACHER PODIUM & INTERACTIVE SCREEN
                                    </span>
                                </div>

                                {/* 4. DYNAMIC ARCHITECTURAL DOOR & SWING ARC (Draggable along perimeter) */}
                                {(() => {
                                    const door = roomDimensions.door || { wall: 'bottom', offset: 140, width: 90, swing: 'inside', label: 'MAIN DOOR' };
                                    const wall = door.wall || 'bottom';
                                    const width = typeof door.width === 'number' ? door.width : 90;
                                    const offset = Math.max(10, typeof door.offset === 'number' ? door.offset : 140);
                                    const isDragging = isDraggingDoorState;

                                    // SVG coordinates for leaf & clearance swing arc inside the room
                                    let svgPath = '';
                                    let leafLine = { x1: 0, y1: 0, x2: 0, y2: 0 };
                                    let handlePos = { cx: 0, cy: 0 };

                                    if (wall === 'bottom') {
                                        // Pivot at (offset, roomHeightPx). Leaf reaches up into room (offset, roomHeightPx - width)
                                        svgPath = `M ${offset} ${roomHeightPx} L ${offset + width} ${roomHeightPx} A ${width} ${width} 0 0 0 ${offset} ${roomHeightPx - width} Z`;
                                        leafLine = { x1: offset, y1: roomHeightPx, x2: offset, y2: roomHeightPx - width };
                                        handlePos = { cx: offset + 6, cy: roomHeightPx - width + 14 };
                                    } else if (wall === 'top') {
                                        // Pivot at (offset, 0). Leaf reaches down into room (offset, width)
                                        svgPath = `M ${offset} 0 L ${offset + width} 0 A ${width} ${width} 0 0 1 ${offset} ${width} Z`;
                                        leafLine = { x1: offset, y1: 0, x2: offset, y2: width };
                                        handlePos = { cx: offset + 6, cy: width - 14 };
                                    } else if (wall === 'left') {
                                        // Pivot at (0, offset). Leaf reaches right into room (width, offset)
                                        svgPath = `M 0 ${offset} L 0 ${offset + width} A ${width} ${width} 0 0 0 ${width} ${offset} Z`;
                                        leafLine = { x1: 0, y1: offset, x2: width, y2: offset };
                                        handlePos = { cx: width - 14, cy: offset + 6 };
                                    } else if (wall === 'right') {
                                        // Pivot at (roomWidthPx, offset). Leaf reaches left into room (roomWidthPx - width, offset)
                                        svgPath = `M ${roomWidthPx} ${offset} L ${roomWidthPx} ${offset + width} A ${width} ${width} 0 0 1 ${roomWidthPx - width} ${offset} Z`;
                                        leafLine = { x1: roomWidthPx, y1: offset, x2: roomWidthPx - width, y2: offset };
                                        handlePos = { cx: roomWidthPx - width + 14, cy: offset + 6 };
                                    }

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
                                            {/* Architectural Swing Arc & Leaf (SVG Blueprint layer) */}
                                            <svg className="absolute inset-0 w-full h-full pointer-events-none overflow-visible" style={{ zIndex: 12 }}>
                                                {/* Translucent Clearance Area */}
                                                <path
                                                    d={svgPath}
                                                    fill={isDragging ? 'rgba(16, 185, 129, 0.22)' : 'rgba(16, 185, 129, 0.08)'}
                                                    stroke="#10b981"
                                                    strokeWidth="1.5"
                                                    strokeDasharray="4 3"
                                                />
                                                {/* Solid Architectural Door Leaf */}
                                                <line
                                                    x1={leafLine.x1}
                                                    y1={leafLine.y1}
                                                    x2={leafLine.x2}
                                                    y2={leafLine.y2}
                                                    stroke="#059669"
                                                    strokeWidth="3.5"
                                                    strokeLinecap="round"
                                                />
                                                {/* Brass Door Knob Indicator */}
                                                <circle
                                                    cx={handlePos.cx}
                                                    cy={handlePos.cy}
                                                    r="3.5"
                                                    fill="#f59e0b"
                                                    stroke="#b45309"
                                                    strokeWidth="1"
                                                />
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
                                                title="Drag door anywhere along any room wall"
                                                className={`group absolute select-none flex items-center justify-center cursor-grab active:cursor-grabbing transition-shadow ${
                                                    isDragging
                                                        ? 'ring-4 ring-emerald-500 shadow-2xl scale-105'
                                                        : 'hover:ring-2 hover:ring-emerald-400 hover:shadow-md'
                                                } ${wall === 'bottom' || wall === 'top' ? 'border-x-2 border-slate-700' : 'border-y-2 border-slate-700'}`}
                                            >
                                                {/* Threshold Label */}
                                                <div className={`w-full h-full flex items-center justify-center p-0.5 ${
                                                    wall === 'left' || wall === 'right' ? '-rotate-90' : ''
                                                }`}>
                                                    <span className="text-3xs font-mono font-extrabold text-emerald-800 tracking-wider flex items-center gap-1 whitespace-nowrap">
                                                        <span className="text-xs">🚪</span>
                                                        <span className="hidden sm:inline">DOOR</span>
                                                        <span className="text-slate-500 font-normal">({(offset / 100).toFixed(1)}m)</span>
                                                    </span>
                                                </div>

                                                {/* Hover Popover with Quick Controls */}
                                                <div className="absolute opacity-0 group-hover:opacity-100 transition-opacity pointer-events-auto bg-slate-900/95 text-white backdrop-blur-md px-2.5 py-1 rounded-xl shadow-2xl flex items-center gap-2 text-3xs font-sans whitespace-nowrap border border-slate-700 z-50 bottom-full mb-2 left-1/2 -translate-x-1/2">
                                                    <span className="text-emerald-400 font-bold flex items-center gap-1">
                                                        <DoorOpen className="w-3.5 h-3.5" /> {wall.toUpperCase()} WALL
                                                    </span>
                                                    <div className="w-px h-3.5 bg-slate-700 mx-0.5" />
                                                    <button
                                                        type="button"
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            const nextWall = wall === 'bottom' ? 'left' : wall === 'left' ? 'top' : wall === 'top' ? 'right' : 'bottom';
                                                            const maxO = (nextWall === 'bottom' || nextWall === 'top') ? roomWidthPx - width - 20 : roomHeightPx - width - 20;
                                                            const nextDims = {
                                                                ...roomDimensions,
                                                                door: { ...door, wall: nextWall, offset: Math.min(offset, maxO) }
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
                                                        onClick={(e) => {
                                                            e.stopPropagation();
                                                            const nextW = width === 90 ? 150 : 90;
                                                            const maxO = (wall === 'bottom' || wall === 'top') ? roomWidthPx - nextW - 20 : roomHeightPx - nextW - 20;
                                                            const nextDims = {
                                                                ...roomDimensions,
                                                                door: { ...door, width: nextW, offset: Math.min(offset, maxO) }
                                                            };
                                                            setRoomDimensions(nextDims);
                                                            markDirtyAndSave(elements, cables, nextDims);
                                                            toast.success(`Door width set to ${(nextW / 100).toFixed(1)}m (${nextW === 90 ? 'Single' : 'Double'})`, { icon: '🚪' });
                                                        }}
                                                        className="px-2 py-0.5 rounded bg-slate-800 hover:bg-slate-700 text-slate-200 hover:text-white transition-colors"
                                                        title="Toggle single / double door width"
                                                    >
                                                        {width === 90 ? '0.9m Single' : '1.5m Double'}
                                                    </button>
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
                                    {cables.map(cable => {
                                        const fromEl = elements.find(el => el.id === cable.fromId);
                                        const toEl = elements.find(el => el.id === cable.toId);
                                        if (!fromEl || !toEl) return null;

                                        const x1 = fromEl.x + fromEl.width / 2;
                                        const y1 = fromEl.y + fromEl.height / 2;
                                        const x2 = toEl.x + toEl.width / 2;
                                        const y2 = toEl.y + toEl.height / 2;
                                        const midX = (x1 + x2) / 2;
                                        const midY = (y1 + y2) / 2;
                                        const pathD = `M ${x1} ${y1} Q ${midX} ${midY - 20} ${x2} ${y2}`;
                                        const color = CABLE_COLORS[cable.type || 'cat6'] || CABLE_COLORS.cat6;
                                        const isSelected = selectedCableId === cable.id;

                                        return (
                                            <g key={cable.id} className="cursor-pointer">
                                                <path
                                                    d={pathD}
                                                    stroke="transparent"
                                                    strokeWidth="16"
                                                    onClick={() => setSelectedCableId(cable.id)}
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
                                                        onClick={() => setSelectedCableId(cable.id)}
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
                                {/* ======================================================== */}
                                <div className="absolute inset-0 pointer-events-auto" style={{ zIndex: 15 }}>
                                    {elements.map(el => {
                                        const isSelected = selectedIds.has(el.id);
                                        const allocated = el.type === 'chair' ? getAllocatedStudent(el.chairIdentifier || el.itemNumber) : null;

                                        return (
                                            <div
                                                key={el.id}
                                                className={`canvas-element absolute transition-shadow ${
                                                    isSelected ? 'ring-2 ring-indigo-500 ring-offset-2 shadow-xl z-20' : 'hover:ring-1 hover:ring-slate-400 shadow-sm'
                                                }`}
                                                style={{
                                                    left: `${el.x}px`,
                                                    top: `${el.y}px`,
                                                    width: `${el.width}px`,
                                                    height: `${el.height}px`,
                                                    transform: `rotate(${el.rotation || 0}deg)`,
                                                    transformOrigin: 'center center',
                                                    cursor: isDraggingState ? 'grabbing' : 'grab'
                                                }}
                                                onMouseDown={(e) => handleElementMouseDown(e, el)}
                                                onDoubleClick={() => {
                                                    if (el.type === 'almirah' || el.type === 'furniture') {
                                                        setActiveAlmirah(el);
                                                    } else if (el.type === 'chair') {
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
                                                <div className="w-full h-full relative flex items-center justify-center overflow-hidden rounded-md bg-white/40">
                                                    <HardwareAssetRenderer item={el} className="w-full h-full" />

                                                    {/* Chair Allocated Student Tag Overlay */}
                                                    {el.type === 'chair' && (
                                                        <div
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                setActiveChair(el);
                                                            }}
                                                            className={`absolute inset-x-1 -bottom-4 px-1 py-0.5 rounded text-3xs font-bold text-center truncate cursor-pointer transition-all border ${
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
                                                            className="port-anchor absolute -top-1 -right-1 w-3.5 h-3.5 rounded-full bg-blue-500 hover:bg-blue-400 border border-white cursor-crosshair z-20 flex items-center justify-center shadow-xs"
                                                            title="Network RJ45 Port (Click to connect cable)"
                                                            onClick={(e) => {
                                                                e.stopPropagation();
                                                                if (!connectingPort) {
                                                                    setConnectingPort({ id: el.id, x: el.x + el.width, y: el.y });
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
                                                                    toast.success('Connected Cat6 network cable', { icon: '🔗' });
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

                                {/* FLOATING QUICK ACTIONS BAR (Directly above single selected element) */}
                                {singleSelectedElement && (
                                    <div
                                        className="absolute z-30 flex items-center gap-1 px-2 py-1 rounded-xl bg-slate-900/95 text-white shadow-2xl border border-slate-700 text-3xs font-semibold backdrop-blur-md animate-in fade-in"
                                        style={{
                                            left: `${singleSelectedElement.x + singleSelectedElement.width / 2}px`,
                                            top: `${singleSelectedElement.y - 44}px`,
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
                                Lab Inventory Pool ({inventory.length - placedInvIds.size} Available)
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
                                    if (activeInventoryTab === 'network') return t === 'switch' || t === 'router';
                                    if (activeInventoryTab === 'av') return t === 'projector' || t === 'interactive_panel';
                                    if (activeInventoryTab === 'almirah') return t === 'furniture' || t === 'almirah';
                                    return t === activeInventoryTab;
                                })
                                .map(item => {
                                    const isPlaced = placedInvIds.has(item.itemNumber || item.id);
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
                    sessionId="2026-2027"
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
                        setElements(prev => {
                            const updated = prev.map(el =>
                                el.id === updatedAlmirah.id ? { ...el, ...updatedAlmirah } : el
                            );
                            recordHistory(updated, cables);
                            markDirtyAndSave(updated);
                            return updated;
                        });
                        setActiveAlmirah(null);
                    }}
                />
            )}
        </div>
    );
}
