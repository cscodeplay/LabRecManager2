'use client';

import React, { useState, useRef, useEffect, useCallback, useMemo } from 'react';
import {
    MousePointer, Hand, ArrowRight, Trash2, ZoomIn, ZoomOut,
    RotateCcw, RotateCw, Maximize2, Minimize2, Grid, Magnet,
    Layers, Plus, Check, Save, Download, RefreshCw, X,
    Monitor, Armchair, HardDrive, Wifi, Shield, Box, FileText,
    Settings, Eye, ChevronRight, AlertCircle, Info, Lock
} from 'lucide-react';
import toast from 'react-hot-toast';
import api from '@/lib/api';
import AlmirahShelfModal from './AlmirahShelfModal';
import ChairStudentAssignmentModal from './ChairStudentAssignmentModal';

// Cable type color specifications
const CABLE_COLORS = {
    cat6: { stroke: '#2563eb', label: 'Cat6 UTP', bg: 'bg-blue-500' },
    fiber: { stroke: '#f97316', label: 'Fiber OM3', bg: 'bg-orange-500' },
    power: { stroke: '#10b981', label: 'Power 220V', bg: 'bg-emerald-500' }
};

export default function LabDesignerCanvas({
    labId,
    labName = 'Computer Lab',
    initialLayout = null,
    onSaveSuccess
}) {
    // Canvas View State
    const [zoom, setZoom] = useState(1);
    const [pan, setPan] = useState({ x: 80, y: 60 });
    const [activeTool, setActiveTool] = useState('select'); // 'select' | 'pan' | 'cable'
    const [snapToGrid, setSnapToGrid] = useState(true);
    const [showGrid, setShowGrid] = useState(true);
    const [isPanning, setIsPanning] = useState(false);
    const [panStart, setPanStart] = useState({ x: 0, y: 0 });

    // Inventory & Placement State
    const [inventory, setInventory] = useState([]);
    const [loadingInventory, setLoadingInventory] = useState(false);
    const [showInventoryDrawer, setShowInventoryDrawer] = useState(false);
    const [activeInventoryTab, setActiveInventoryTab] = useState('all');

    // Layout Elements & Cables
    const [elements, setElements] = useState([]);
    const [cables, setCables] = useState([]);
    const [history, setHistory] = useState([]);
    const [historyIndex, setHistoryIndex] = useState(-1);

    // Selection & Drag State
    const [selectedId, setSelectedId] = useState(null);
    const [selectedCableId, setSelectedCableId] = useState(null);
    const [draggingId, setDraggingId] = useState(null);
    const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });
    const [resizingData, setResizingData] = useState(null); // { id, handle, startW, startH, startX, startY }

    // Cable Connection Wire State
    const [connectingPort, setConnectingPort] = useState(null); // { elementId, port: 'top'|'bottom'|'left'|'right' }
    const [connectingMousePos, setConnectingMousePos] = useState(null);

    // Modals
    const [activeAlmirah, setActiveAlmirah] = useState(null);
    const [activeChair, setActiveChair] = useState(null);
    const [saving, setSaving] = useState(false);

    const canvasRef = useRef(null);

    // Load Initial Layout & Inventory
    useEffect(() => {
        if (!labId) return;
        loadLayoutAndInventory();
    }, [labId]);

    const loadLayoutAndInventory = async () => {
        setLoadingInventory(true);
        try {
            const [layoutRes, invRes] = await Promise.all([
                api.get(`/labs/${labId}/layout`),
                api.get(`/labs/${labId}/inventory-pool`)
            ]);

            const layoutData = layoutRes.data?.data?.layoutConfig || initialLayout;
            if (layoutData) {
                const loadedElements = layoutData.elements || [];
                const loadedCables = layoutData.cables || [];
                setElements(loadedElements);
                setCables(loadedCables);
                setHistory([{ elements: loadedElements, cables: loadedCables }]);
                setHistoryIndex(0);
            }

            const invPool = invRes.data?.data?.inventory || [];
            setInventory(invPool);
        } catch (error) {
            console.error('Failed to load lab layout/inventory:', error);
            toast.error('Failed to load lab inventory');
        } finally {
            setLoadingInventory(false);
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

    // Calculate which inventory items are placed on canvas
    const placedInvIds = useMemo(() => {
        const set = new Set();
        elements.forEach(el => {
            if (el.invId) set.add(el.invId);
            if (el.itemNumber) set.add(el.itemNumber);
        });
        return set;
    }, [elements]);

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
            case 'top':
                return { x: x + width / 2, y };
            case 'bottom':
                return { x: x + width / 2, y: y + height };
            case 'left':
                return { x, y: y + height / 2 };
            case 'right':
                return { x: x + width, y: y + height / 2 };
            default:
                return { x: x + width / 2, y: y + height / 2 };
        }
    }, []);

    // -------------------------------------------------------------
    // Canvas Mouse / Pointer Event Handlers
    // -------------------------------------------------------------
    const handleCanvasPointerDown = (e) => {
        if (e.button === 1 || activeTool === 'pan' || e.spaceKey) {
            setIsPanning(true);
            setPanStart({ x: e.clientX - pan.x, y: e.clientY - pan.y });
            return;
        }

        // Cancel port connection wire if clicking empty canvas
        if (connectingPort) {
            setConnectingPort(null);
            setConnectingMousePos(null);
            return;
        }

        // Click on background deselects
        if (e.target === canvasRef.current || e.target.tagName === 'svg' || e.target.classList.contains('canvas-bg')) {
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

        // Update active cable dragging line
        if (connectingPort) {
            setConnectingMousePos(mouse);
            return;
        }

        // Resizing Table Handle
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

        // Dragging Elements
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
                // If moving a table, also move all children attached to this table
                if (el.parentId === draggingId) {
                    return { ...el, x: el.x + dx, y: el.y + dy };
                }
                return el;
            }));
        }
    };

    const handleCanvasPointerUp = () => {
        if (isPanning) {
            setIsPanning(false);
        }
        if (resizingData) {
            setResizingData(null);
            recordHistory(elements, cables);
        }
        if (draggingId) {
            // Check if dragged PC/laptop or chair should snap to a Table surface
            const dragged = elements.find(el => el.id === draggingId);
            if (dragged && (dragged.type === 'pc' || dragged.type === 'laptop' || dragged.type === 'tablet')) {
                // Find table under this device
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
                    // Detach from previous parent table
                    setElements(prev => prev.map(el =>
                        el.id === draggingId ? { ...el, parentId: null } : el
                    ));
                }
            }

            setDraggingId(null);
            recordHistory(elements, cables);
        }
    };

    // Zoom on wheel
    const handleWheel = (e) => {
        e.preventDefault();
        const zoomDelta = e.deltaY < 0 ? 1.1 : 0.9;
        const newZoom = Math.min(Math.max(zoom * zoomDelta, 0.3), 3);
        setZoom(newZoom);
    };

    // -------------------------------------------------------------
    // Item Placement from Inventory
    // -------------------------------------------------------------
    const handlePlaceInventoryItem = (item) => {
        if (placedInvIds.has(item.id) || placedInvIds.has(item.itemNumber)) {
            toast('Item already placed on canvas', { icon: 'ℹ️' });
            return;
        }

        // Determine shape dimensions and default styling based on category
        let type = 'table';
        let width = 140;
        let height = 70;
        let category = item.category?.toLowerCase() || '';
        let itemNum = item.itemNumber || item.name || '';

        if (category.includes('table') || itemNum.includes('-TL-')) {
            type = 'table';
            width = 140;
            height = 70;
        } else if (category.includes('chair') || itemNum.includes('-CH-')) {
            type = 'chair';
            width = 44;
            height = 44;
        } else if (category.includes('computer') || category.includes('pc') || itemNum.includes('-PC-')) {
            type = 'pc';
            width = 54;
            height = 46;
        } else if (category.includes('switch') || itemNum.includes('-SW-')) {
            type = 'switch';
            width = 110;
            height = 44;
        } else if (category.includes('router') || itemNum.includes('-RT-')) {
            type = 'router';
            width = 80;
            height = 44;
        } else if (category.includes('almirah') || itemNum.includes('-AL-')) {
            type = 'almirah';
            width = 120;
            height = 65;
        }

        // Position at center of visible canvas
        const centerPos = {
            x: snap((-pan.x + 400) / zoom),
            y: snap((-pan.y + 300) / zoom)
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
        toast.success(`Placed ${newElement.label} on canvas!`, { icon: '📍' });
    };

    // Remove element from canvas (returns to available inventory pool)
    const handleDeleteElement = (id) => {
        const toDelete = elements.find(el => el.id === id);
        const nextElements = elements.filter(el => el.id !== id && el.parentId !== id);
        // Also remove connected cables
        const nextCables = cables.filter(c => c.fromId !== id && c.toId !== id);

        setElements(nextElements);
        setCables(nextCables);
        setSelectedId(null);
        recordHistory(nextElements, nextCables);
        toast.success(`Removed ${toDelete?.label || 'item'} from canvas`, { icon: '🗑️' });
    };

    // -------------------------------------------------------------
    // Cable & Port Connection Handling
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

        // Determine cable type: If router to switch -> Fiber; PC to switch -> Cat6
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
        toast.success(`Connected ${sourceEl.label} ↔ ${targetEl.label} via ${cableType.toUpperCase()}`, { icon: '🔌' });
    };

    // Save Complete Layout to Backend
    const handleSaveLayout = async () => {
        setSaving(true);
        try {
            const layoutConfig = {
                elements,
                cables,
                canvasBounds: { width: 3000, height: 2000 },
                updatedAt: new Date().toISOString()
            };

            await api.put(`/labs/${labId}/layout`, { layoutConfig });
            toast.success('Lab capacity layout saved successfully!', { icon: '💾' });
            if (onSaveSuccess) onSaveSuccess(layoutConfig);
        } catch (error) {
            console.error('Failed to save layout:', error);
            toast.error(error.response?.data?.message || 'Failed to save lab layout');
        } finally {
            setSaving(false);
        }
    };

    // Selected Element Reference
    const selectedElement = useMemo(() => {
        return elements.find(el => el.id === selectedId);
    }, [elements, selectedId]);

    // Keyboard Shortcuts
    useEffect(() => {
        const handleKeyDown = (e) => {
            if (e.target.tagName === 'INPUT' || e.target.tagName === 'TEXTAREA') return;

            if (e.key === 'Delete' || e.key === 'Backspace') {
                if (selectedId) handleDeleteElement(selectedId);
                if (selectedCableId) {
                    const nextCables = cables.filter(c => c.id !== selectedCableId);
                    setCables(nextCables);
                    setSelectedCableId(null);
                    recordHistory(elements, nextCables);
                    toast.success('Cable removed', { icon: '✂️' });
                }
            } else if (e.key === 'v' || e.key === 'V') {
                setActiveTool('select');
            } else if (e.key === 'h' || e.key === 'H') {
                setActiveTool('pan');
            } else if (e.key === 'c' || e.key === 'C') {
                setActiveTool('cable');
            } else if (e.key === 'i' || e.key === 'I') {
                setShowInventoryDrawer(prev => !prev);
            } else if ((e.ctrlKey || e.metaKey) && e.key === 'z') {
                if (e.shiftKey) handleRedo();
                else handleUndo();
            } else if ((e.ctrlKey || e.metaKey) && e.key === 's') {
                e.preventDefault();
                handleSaveLayout();
            }
        };

        window.addEventListener('keydown', handleKeyDown);
        return () => window.removeEventListener('keydown', handleKeyDown);
    }, [selectedId, selectedCableId, elements, cables, historyIndex]);

    return (
        <div className="relative w-full h-[calc(100vh-4rem)] bg-slate-950 overflow-hidden select-none font-sans flex flex-col">
            {/* 1. TOP FLOATING COMPACT ICON-ONLY TOOLBAR */}
            <div className="absolute top-4 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 p-1.5 rounded-2xl bg-slate-900/90 backdrop-blur-md border border-slate-700/80 shadow-2xl text-slate-300">
                {/* Pointer / Select */}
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

                {/* Pan / Hand */}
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

                {/* Cable Connector */}
                <button
                    type="button"
                    title="Connect Cables (C) - Snap Cat6/Fiber cables between devices"
                    onClick={() => { setActiveTool('cable'); }}
                    className={`p-2 rounded-xl transition-all ${
                        activeTool === 'cable' || Boolean(connectingPort)
                            ? 'bg-blue-600 text-white shadow-md shadow-blue-500/30'
                            : 'hover:bg-slate-800 hover:text-white'
                    }`}
                >
                    <ArrowRight className="w-4 h-4" />
                </button>

                <div className="w-px h-5 bg-slate-800 my-auto" />

                {/* Inventory Drawer Toggle */}
                <button
                    type="button"
                    title="Open Inventory Equipment Pool (I)"
                    onClick={() => setShowInventoryDrawer(prev => !prev)}
                    className={`p-2 rounded-xl transition-all relative ${
                        showInventoryDrawer
                            ? 'bg-indigo-600 text-white shadow-md shadow-indigo-500/30'
                            : 'hover:bg-slate-800 hover:text-white'
                    }`}
                >
                    <Layers className="w-4 h-4" />
                    {inventory.length > 0 && (
                        <span className="absolute -top-1 -right-1 w-4 h-4 rounded-full bg-emerald-500 text-slate-950 font-bold text-3xs flex items-center justify-center">
                            {inventory.length - placedInvIds.size}
                        </span>
                    )}
                </button>

                {/* Snap To Grid */}
                <button
                    type="button"
                    title={`Snap to Grid: ${snapToGrid ? 'ON' : 'OFF'}`}
                    onClick={() => setSnapToGrid(prev => !prev)}
                    className={`p-2 rounded-xl transition-all ${
                        snapToGrid ? 'text-emerald-400 bg-slate-800/80' : 'text-slate-500 hover:bg-slate-800'
                    }`}
                >
                    <Magnet className="w-4 h-4" />
                </button>

                {/* Show Grid */}
                <button
                    type="button"
                    title={`Toggle Background Grid: ${showGrid ? 'ON' : 'OFF'}`}
                    onClick={() => setShowGrid(prev => !prev)}
                    className={`p-2 rounded-xl transition-all ${
                        showGrid ? 'text-emerald-400 bg-slate-800/80' : 'text-slate-500 hover:bg-slate-800'
                    }`}
                >
                    <Grid className="w-4 h-4" />
                </button>

                <div className="w-px h-5 bg-slate-800 my-auto" />

                {/* Undo / Redo */}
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

                {/* Zoom In / Out / Reset */}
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
                    onClick={() => setZoom(z => Math.min(z * 1.15, 3))}
                    className="p-2 rounded-xl text-slate-300 hover:bg-slate-800"
                >
                    <ZoomIn className="w-4 h-4" />
                </button>
                <button
                    type="button"
                    title="Fit to Screen"
                    onClick={() => { setZoom(1); setPan({ x: 80, y: 60 }); }}
                    className="p-2 rounded-xl text-slate-300 hover:bg-slate-800"
                >
                    <Maximize2 className="w-4 h-4" />
                </button>

                <div className="w-px h-5 bg-slate-800 my-auto" />

                {/* Save Layout Button */}
                <button
                    type="button"
                    title="Save Lab Layout (Ctrl+S)"
                    onClick={handleSaveLayout}
                    disabled={saving}
                    className="px-3 py-1.5 rounded-xl bg-gradient-to-r from-emerald-600 to-teal-600 hover:from-emerald-500 hover:to-teal-500 text-white font-semibold text-xs flex items-center gap-1.5 shadow-md shadow-emerald-500/20 disabled:opacity-50 transition-all"
                >
                    {saving ? <RefreshCw className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
                    <span>Save</span>
                </button>
            </div>

            {/* 2. LAB TITLE & STATS PILL (TOP-LEFT) */}
            <div className="absolute top-4 left-4 z-20 flex items-center gap-2 px-3 py-2 rounded-xl bg-slate-900/80 backdrop-blur-md border border-slate-800 text-slate-200 shadow-lg pointer-events-auto">
                <div className="w-2.5 h-2.5 rounded-full bg-emerald-500 animate-pulse" />
                <span className="text-xs font-bold">{labName}</span>
                <span className="text-3xs text-slate-400 font-mono">
                    ({elements.length} placed • {cables.length} cables)
                </span>
            </div>

            {/* 3. MAIN INTERACTIVE CANVAS VIEWPORT */}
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
                    backgroundColor: '#090d16',
                    backgroundImage: showGrid
                        ? `radial-gradient(circle, rgba(255, 255, 255, 0.08) 1px, transparent 1px)`
                        : 'none',
                    backgroundSize: `${20 * zoom}px ${20 * zoom}px`,
                    backgroundPosition: `${pan.x}px ${pan.y}px`
                }}
            >
                {/* Unified Scaled & Panned Canvas Layer */}
                <div
                    className="absolute origin-top-left pointer-events-none"
                    style={{
                        transform: `translate(${pan.x}px, ${pan.y}px) scale(${zoom})`,
                        width: '3200px',
                        height: '2200px'
                    }}
                >
                    {/* SVG CABLING & WIRE LAYER */}
                    <svg
                        className="absolute inset-0 w-full h-full overflow-visible pointer-events-auto"
                        style={{ zIndex: 5 }}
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

                        {/* Placed Dynamic Bezier Cables */}
                        {cables.map(cable => {
                            const fromEl = elements.find(el => el.id === cable.fromId);
                            const toEl = elements.find(el => el.id === cable.toId);
                            if (!fromEl || !toEl) return null;

                            const p1 = getPortCoordinates(fromEl, cable.fromPort);
                            const p2 = getPortCoordinates(toEl, cable.toPort);

                            // Bezier Curvature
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
                                    {/* Transparent hit area */}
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
                                    {/* Visual Cable Line */}
                                    <path
                                        d={pathD}
                                        fill="none"
                                        stroke={isSelected ? '#38bdf8' : colorConf.stroke}
                                        strokeWidth={isSelected ? 4 : 2.5}
                                        filter={isSelected ? 'url(#glow-cable)' : undefined}
                                        className="transition-colors"
                                    />
                                    {/* Cable Label Badge */}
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

                        {/* Interactive Dragged Cable Line (Rubber-band Wire) */}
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

                    {/* ELEMENTS LAYER */}
                    <div className="absolute inset-0 pointer-events-auto" style={{ zIndex: 10 }}>
                        {elements.map(el => {
                            const isSelected = selectedId === el.id;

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
                                    className={`absolute cursor-move transition-shadow rounded-lg select-none ${
                                        isSelected
                                            ? 'ring-2 ring-emerald-400 ring-offset-2 ring-offset-slate-950 shadow-xl'
                                            : 'hover:ring-1 hover:ring-slate-500'
                                    }`}
                                    style={{
                                        left: `${el.x}px`,
                                        top: `${el.y}px`,
                                        width: `${el.width}px`,
                                        height: `${el.height}px`,
                                        transform: el.rotation ? `rotate(${el.rotation}deg)` : undefined
                                    }}
                                >
                                    {/* RENDER BY ELEMENT TYPE */}
                                    {el.type === 'table' && (
                                        <div className="w-full h-full rounded-xl bg-gradient-to-b from-amber-900/40 via-amber-950/70 to-amber-900/40 border-2 border-amber-600/70 shadow-lg flex flex-col justify-between p-2 relative overflow-hidden backdrop-blur-xs">
                                            {/* Table Wood Surface Texture Lines */}
                                            <div className="absolute inset-x-0 top-1/2 h-px bg-amber-500/20" />
                                            <div className="flex items-center justify-between z-10">
                                                <span className="text-2xs font-mono font-bold text-amber-200 tracking-wider">
                                                    {el.label || el.itemNumber}
                                                </span>
                                                <span className="text-3xs text-amber-400/80 font-mono">
                                                    {el.width}×{el.height}cm
                                                </span>
                                            </div>

                                            <div className="text-center z-10">
                                                <span className="text-3xs text-amber-300/60 uppercase font-semibold">
                                                    Computer Desk
                                                </span>
                                            </div>

                                            {/* 8-Point Resize Handles (When Table Selected) */}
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

                                    {el.type === 'chair' && (
                                        <div
                                            onClick={() => setActiveChair(el)}
                                            className="w-full h-full rounded-2xl bg-gradient-to-br from-emerald-600 to-teal-800 border-2 border-emerald-400/80 shadow-md flex flex-col items-center justify-center p-1 relative text-white group cursor-pointer hover:scale-105 transition-transform"
                                        >
                                            <Armchair className="w-4 h-4 text-emerald-100" />
                                            <span className="text-3xs font-mono font-bold leading-none mt-0.5 text-center">
                                                {el.label?.replace(/.*-CH-/, 'C') || 'CH'}
                                            </span>
                                            {/* Chair Mapping Indicator Tooltip */}
                                            <div className="absolute -bottom-6 left-1/2 -translate-x-1/2 hidden group-hover:flex items-center px-2 py-0.5 rounded bg-slate-900 border border-slate-700 text-3xs font-mono text-emerald-300 whitespace-nowrap z-30 shadow-lg">
                                                {el.label} (Click to Assign Student)
                                            </div>
                                        </div>
                                    )}

                                    {el.type === 'pc' && (
                                        <div className="w-full h-full rounded-xl bg-gradient-to-br from-slate-800 to-slate-900 border-2 border-sky-500/80 shadow-md flex flex-col items-center justify-center p-1 relative text-sky-300">
                                            <Monitor className="w-5 h-5 text-sky-400" />
                                            <span className="text-3xs font-mono font-bold text-white mt-0.5">
                                                {el.label?.replace(/.*-PC-/, 'PC') || 'PC'}
                                            </span>

                                            {/* RJ45 Network Connection Port Anchors (Top / Bottom) */}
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

                                    {el.type === 'switch' && (
                                        <div className="w-full h-full rounded-xl bg-gradient-to-r from-blue-950 via-slate-900 to-blue-950 border-2 border-blue-500/80 shadow-lg flex items-center justify-between px-2.5 relative text-blue-300">
                                            <div className="flex items-center gap-1.5">
                                                <HardDrive className="w-4 h-4 text-blue-400" />
                                                <div>
                                                    <div className="text-2xs font-mono font-bold text-white leading-tight">
                                                        {el.label || 'Switch'}
                                                    </div>
                                                    <div className="text-3xs text-blue-400 font-mono">
                                                        24-Port GbE
                                                    </div>
                                                </div>
                                            </div>

                                            {/* Ports */}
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
                                                        title={`Network Port (${port})`}
                                                        onPointerDown={(e) => handlePortPointerDown(e, el.id, port)}
                                                        className={`absolute w-3 h-3 rounded-full cursor-crosshair z-20 transition-transform ${portClass} ${
                                                            isPortActive
                                                                ? 'bg-amber-400 ring-4 ring-amber-400/40 scale-125'
                                                                : 'bg-blue-400 hover:scale-125 hover:ring-4 hover:ring-blue-400/40'
                                                        }`}
                                                    />
                                                );
                                            })}
                                        </div>
                                    )}

                                    {el.type === 'router' && (
                                        <div className="w-full h-full rounded-xl bg-gradient-to-r from-indigo-950 via-slate-900 to-indigo-950 border-2 border-indigo-500/80 shadow-lg flex items-center justify-between px-2.5 relative text-indigo-300">
                                            <div className="flex items-center gap-1.5">
                                                <Wifi className="w-4 h-4 text-indigo-400" />
                                                <div>
                                                    <div className="text-2xs font-mono font-bold text-white leading-tight">
                                                        {el.label || 'Router'}
                                                    </div>
                                                    <div className="text-3xs text-indigo-400 font-mono">
                                                        Fiber Gateway
                                                    </div>
                                                </div>
                                            </div>

                                            {/* Ports */}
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
                                                        title={`Gateway Uplink Port (${port})`}
                                                        onPointerDown={(e) => handlePortPointerDown(e, el.id, port)}
                                                        className={`absolute w-3 h-3 rounded-full cursor-crosshair z-20 transition-transform ${portClass} ${
                                                            isPortActive
                                                                ? 'bg-amber-400 ring-4 ring-amber-400/40 scale-125'
                                                                : 'bg-orange-400 hover:scale-125 hover:ring-4 hover:ring-orange-400/40'
                                                        }`}
                                                    />
                                                );
                                            })}
                                        </div>
                                    )}

                                    {el.type === 'almirah' && (
                                        <div
                                            onClick={() => setActiveAlmirah(el)}
                                            className="w-full h-full rounded-xl bg-gradient-to-b from-slate-700 via-slate-800 to-slate-900 border-2 border-slate-400 shadow-xl flex flex-col justify-between p-2 relative text-slate-200 cursor-pointer hover:border-emerald-400 transition-colors group"
                                        >
                                            <div className="flex items-center justify-between">
                                                <div className="flex items-center gap-1.5">
                                                    <Box className="w-4 h-4 text-emerald-400" />
                                                    <span className="text-2xs font-mono font-bold text-white">
                                                        {el.label || el.itemNumber}
                                                    </span>
                                                </div>
                                                <Lock className="w-3.5 h-3.5 text-amber-400" />
                                            </div>

                                            <div className="text-center">
                                                <span className="text-3xs text-emerald-400 font-semibold uppercase tracking-wider">
                                                    5-Shelf Almirah
                                                </span>
                                            </div>

                                            <div className="flex items-center justify-between text-3xs text-slate-400 font-mono">
                                                <span>Shelves: {el.shelves?.length || 5}</span>
                                                <span className="text-emerald-300 group-hover:underline">Double-click</span>
                                            </div>
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                    </div>
                </div>
            </div>

            {/* 4. FLOATING ELEMENT INSPECTOR & DIMENSIONS BAR (BOTTOM-CENTER) */}
            {selectedElement && (
                <div className="absolute bottom-6 left-1/2 -translate-x-1/2 z-30 flex items-center gap-3 px-4 py-2.5 rounded-2xl bg-slate-900/90 backdrop-blur-md border border-slate-700 shadow-2xl text-slate-200">
                    <div className="flex items-center gap-2 border-r border-slate-800 pr-3">
                        <span className="text-xs font-bold text-white font-mono">
                            {selectedElement.label || selectedElement.itemNumber}
                        </span>
                        <span className="text-3xs font-semibold px-2 py-0.5 rounded-full bg-slate-800 text-slate-300 uppercase">
                            {selectedElement.type}
                        </span>
                    </div>

                    {/* Width / Height dimensions */}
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
                            className="w-16 px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-white text-center focus:outline-none focus:ring-1 focus:ring-emerald-500"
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
                            className="w-16 px-1.5 py-0.5 rounded bg-slate-800 border border-slate-700 text-white text-center focus:outline-none focus:ring-1 focus:ring-emerald-500"
                        />
                    </div>

                    {/* Rotation Handle */}
                    <div className="flex items-center gap-1 border-l border-slate-800 pl-3">
                        <button
                            type="button"
                            title="Rotate 45°"
                            onClick={() => {
                                setElements(prev => prev.map(el =>
                                    el.id === selectedElement.id ? { ...el, rotation: ((el.rotation || 0) + 45) % 360 } : el
                                ));
                            }}
                            className="p-1.5 rounded-lg text-slate-400 hover:text-white hover:bg-slate-800"
                        >
                            <RotateCw className="w-3.5 h-3.5" />
                        </button>
                    </div>

                    {/* Quick Action Button for Almirah or Chair */}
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
                    {selectedElement.type === 'chair' && (
                        <button
                            type="button"
                            onClick={() => setActiveChair(selectedElement)}
                            className="px-2.5 py-1 text-xs rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-semibold transition-colors flex items-center gap-1"
                        >
                            <Armchair className="w-3 h-3" />
                            Assign Student
                        </button>
                    )}

                    {/* Delete Element */}
                    <button
                        type="button"
                        title="Remove from Canvas (Del)"
                        onClick={() => handleDeleteElement(selectedElement.id)}
                        className="p-1.5 rounded-lg text-rose-400 hover:text-rose-300 hover:bg-rose-950/60 transition-colors ml-2"
                    >
                        <Trash2 className="w-4 h-4" />
                    </button>
                </div>
            )}

            {/* 5. INVENTORY DRAWER (FLYOUT PANEL) */}
            {showInventoryDrawer && (
                <div className="absolute top-16 right-4 bottom-6 w-96 z-40 bg-slate-900/95 backdrop-blur-md rounded-2xl border border-slate-700/80 shadow-2xl flex flex-col overflow-hidden animate-slideLeft">
                    {/* Drawer Header */}
                    <div className="px-5 py-4 border-b border-slate-800 flex items-center justify-between bg-slate-900">
                        <div className="flex items-center gap-2">
                            <Layers className="w-5 h-5 text-indigo-400" />
                            <div>
                                <h4 className="text-sm font-bold text-white">Lab Inventory Pool</h4>
                                <p className="text-3xs text-slate-400">Strictly placed from lab's asset registry</p>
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

                    {/* Category Filter Pills */}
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

                    {/* Inventory Item List */}
                    <div className="p-4 overflow-y-auto flex-1 space-y-2">
                        {loadingInventory ? (
                            <div className="py-12 text-center text-xs text-slate-500 flex flex-col items-center gap-2">
                                <RefreshCw className="w-5 h-5 animate-spin text-indigo-400" />
                                Loading lab inventory...
                            </div>
                        ) : inventory.length === 0 ? (
                            <div className="py-12 text-center text-xs text-slate-500">
                                No inventory items found for this lab.
                            </div>
                        ) : (
                            inventory
                                .filter(item => {
                                    if (activeInventoryTab === 'all') return true;
                                    const cat = (item.category || '').toLowerCase();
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
                                                        {item.itemNumber || item.name}
                                                    </div>
                                                    <div className="text-3xs text-slate-400">
                                                        {item.name} • {item.category || 'Equipment'}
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

            {/* 6. ALMIRAH 5-SHELF + LOCKER MODAL */}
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

            {/* 7. CHAIR STUDENT ASSIGNMENT MODAL */}
            {activeChair && (
                <ChairStudentAssignmentModal
                    isOpen={Boolean(activeChair)}
                    onClose={() => setActiveChair(null)}
                    labId={labId}
                    chair={activeChair}
                    onAllocationUpdated={() => {
                        // Refresh allocations or stats
                    }}
                />
            )}
        </div>
    );
}
