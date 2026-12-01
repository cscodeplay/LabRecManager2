'use client';

import React, { useState, useRef, useEffect } from 'react';
import {
    Sun, Moon, Lightbulb, Eye
} from 'lucide-react';
import HardwareAssetRenderer from './HardwareAssets';

function buildDoubleDoorLeaves({
    doorWall,
    doorOffset,
    doorWidth,
    doorHeightPx,
    doorSwing,
    isDoubleDoor,
    lightingMode
}) {
    const inside = doorSwing !== 'outside';
    const leafCount = isDoubleDoor ? 2 : 1;
    const leafW = isDoubleDoor ? doorWidth / 2 : doorWidth;
    const leafColor = lightingMode === 'cinematic' ? 'rgba(120, 53, 15, 0.92)' : 'rgba(146, 64, 14, 0.92)';
    const frameBorder = '2px solid #b45309';

    const renderLeafContent = (idx) => (
        <div className="w-full h-full flex flex-col items-center justify-between p-1.5 relative">
            <div className="w-full flex-1 border border-amber-200/40 bg-sky-200/20 rounded-xs flex items-center justify-center">
                <span className="text-[7px] font-mono font-bold text-amber-100/80 tracking-tighter">
                    {(leafW / 100).toFixed(2)}m
                </span>
            </div>
            <div
                className={`absolute top-1/2 -translate-y-1/2 w-1.5 h-5 bg-amber-300 rounded-full shadow-xs ${
                    idx === 0 ? 'right-1.5' : 'left-1.5'
                }`}
            />
        </div>
    );

    return Array.from({ length: leafCount }, (_, idx) => {
        const isFirst = idx === 0;
        let style = {
            backgroundColor: leafColor,
            border: frameBorder,
            borderRadius: '2px',
            backfaceVisibility: 'visible'
        };

        if (doorWall === 'top') {
            const angle = isFirst ? (inside ? 65 : -65) : (inside ? -65 : 65);
            style = {
                ...style,
                top: '0px',
                left: `${isFirst ? doorOffset : doorOffset + leafW}px`,
                width: `${leafW}px`,
                height: `${doorHeightPx}px`,
                transformOrigin: isFirst ? 'top left' : 'top right',
                transform: `rotateX(90deg) rotateY(${angle}deg)`
            };
        } else if (doorWall === 'bottom') {
            const angle = isFirst ? (inside ? 65 : -65) : (inside ? -65 : 65);
            style = {
                ...style,
                bottom: '0px',
                left: `${isFirst ? doorOffset : doorOffset + leafW}px`,
                width: `${leafW}px`,
                height: `${doorHeightPx}px`,
                transformOrigin: isFirst ? 'bottom left' : 'bottom right',
                transform: `rotateX(-90deg) rotateY(${angle}deg)`
            };
        } else if (doorWall === 'left') {
            const angle = isFirst ? (inside ? -65 : 65) : (inside ? 65 : -65);
            style = {
                ...style,
                left: '0px',
                top: `${isFirst ? doorOffset : doorOffset + leafW}px`,
                width: `${doorHeightPx}px`,
                height: `${leafW}px`,
                transformOrigin: isFirst ? 'top left' : 'bottom left',
                transform: `rotateY(-90deg) rotateX(${angle}deg)`
            };
        } else {
            // right wall
            const angle = isFirst ? (inside ? -65 : 65) : (inside ? 65 : -65);
            style = {
                ...style,
                right: '0px',
                top: `${isFirst ? doorOffset : doorOffset + leafW}px`,
                width: `${doorHeightPx}px`,
                height: `${leafW}px`,
                transformOrigin: isFirst ? 'top right' : 'bottom right',
                transform: `rotateY(90deg) rotateX(${angle}deg)`
            };
        }

        return (
            <div
                key={`door-leaf-${doorWall}-${idx}`}
                className="absolute pointer-events-none shadow-2xl"
                style={style}
            >
                {renderLeafContent(idx)}
            </div>
        );
    });
}

function renderPerimeterWall({
    side,
    roomSpan,
    wallHeightPx,
    hasDoor,
    doorOffset,
    doorWidth,
    doorHeightPx,
    doorSwing,
    isDoubleDoor,
    transparentWalls,
    lightingMode
}) {
    const isHorizontal = side === 'top' || side === 'bottom';
    const wallRotate =
        side === 'top'
            ? 'rotateX(90deg)'
            : side === 'bottom'
            ? 'rotateX(-90deg)'
            : side === 'left'
            ? 'rotateY(-90deg)'
            : 'rotateY(90deg)';
    const originClass =
        side === 'top'
            ? 'origin-top'
            : side === 'bottom'
            ? 'origin-bottom'
            : side === 'left'
            ? 'origin-left'
            : 'origin-right';

    const glassBg = transparentWalls
        ? lightingMode === 'cinematic'
            ? 'rgba(56, 189, 248, 0.09)'
            : 'rgba(186, 230, 253, 0.16)'
        : lightingMode === 'cinematic'
        ? 'rgba(30, 41, 59, 0.88)'
        : 'rgba(51, 65, 85, 0.84)';

    const borderColor = transparentWalls
        ? lightingMode === 'cinematic'
            ? 'rgba(56, 189, 248, 0.42)'
            : 'rgba(14, 116, 144, 0.38)'
        : '#475569';

    // Subtle structural vertical/horizontal mullions on full-height glass panes
    const glassGrid = transparentWalls
        ? 'linear-gradient(to right, rgba(148, 163, 184, 0.14) 1px, transparent 1px), linear-gradient(to bottom, rgba(148, 163, 184, 0.12) 1px, transparent 1px)'
        : 'none';

    const sharedStyle = {
        backgroundColor: glassBg,
        backgroundImage: glassGrid,
        backgroundSize: '120px 108px',
        border: `2px solid ${borderColor}`,
        backfaceVisibility: 'visible'
    };

    const makeSegmentStyle = (startPx, lenPx, heightZ = wallHeightPx, baseZ = 0) => {
        if (lenPx <= 0 || heightZ <= 0) return null;
        const pos = isHorizontal
            ? {
                  [side]: '0px',
                  left: `${startPx}px`,
                  width: `${lenPx}px`,
                  height: `${heightZ}px`
              }
            : {
                  [side]: '0px',
                  top: `${startPx}px`,
                  width: `${heightZ}px`,
                  height: `${lenPx}px`
              };
        return {
            ...sharedStyle,
            ...pos,
            transform: `${baseZ ? `translateZ(${baseZ}px) ` : ''}${wallRotate}`
        };
    };

    if (!hasDoor) {
        const fullStyle = makeSegmentStyle(0, roomSpan, wallHeightPx, 0);
        return (
            <div
                key={`wall-${side}`}
                className={`absolute ${originClass} pointer-events-none`}
                style={fullStyle}
            />
        );
    }

    const afterStart = doorOffset + doorWidth;
    const afterLen = Math.max(0, roomSpan - afterStart);
    const transomH = Math.max(0, wallHeightPx - doorHeightPx);

    const beforeStyle = makeSegmentStyle(0, doorOffset, wallHeightPx, 0);
    const afterStyle = makeSegmentStyle(afterStart, afterLen, wallHeightPx, 0);
    const transomStyle = makeSegmentStyle(doorOffset, doorWidth, transomH, doorHeightPx);

    return (
        <React.Fragment key={`wall-${side}-doorway`}>
            {beforeStyle && <div className={`absolute ${originClass} pointer-events-none`} style={beforeStyle} />}
            {afterStyle && <div className={`absolute ${originClass} pointer-events-none`} style={afterStyle} />}
            {transomStyle && (
                <div
                    className={`absolute ${originClass} pointer-events-none flex items-center justify-center`}
                    style={{
                        ...transomStyle,
                        borderColor: transparentWalls ? 'rgba(5, 150, 105, 0.55)' : borderColor
                    }}
                >
                    <span
                        className={`text-[9px] font-mono font-bold px-1.5 py-0.5 rounded bg-emerald-600/80 text-white whitespace-nowrap ${
                            isHorizontal ? '' : '-rotate-90'
                        }`}
                    >
                        {isDoubleDoor ? 'DOUBLE DOOR' : 'DOOR'} {(doorWidth / 100).toFixed(2)}×{(doorHeightPx / 100).toFixed(2)}m
                    </span>
                </div>
            )}
            {buildDoubleDoorLeaves({
                doorWall: side,
                doorOffset,
                doorWidth,
                doorHeightPx,
                doorSwing,
                isDoubleDoor,
                lightingMode
            })}
        </React.Fragment>
    );
}

export default function Lab3DStudioView({
    roomDimensions = {
        lengthMeters: 7.79,
        breadthMeters: 5.67,
        heightMeters: 3.25,
        rotation: 0,
        scale: 100
    },
    elements = [],
    cables = [],
    chairAllocations = [],
    activeClassName = '',
    onSelectChair,
    onSelectAlmirah
}) {
    // 3D Camera Orbit State (zoom 0.62 frames full 7.79m × 5.67m × 3.25m volume cleanly)
    const [pitch, setPitch] = useState(56);
    const [yaw, setYaw] = useState(-32);
    const [zoom, setZoom] = useState(0.62);
    const [isOrbiting, setIsOrbiting] = useState(false);
    const orbitStartRef = useRef({ x: 0, y: 0 });
    const dragDistanceRef = useRef(0);
    const [cameraPreset, setCameraPreset] = useState('isometric');
    const [showProjectorBeam, setShowProjectorBeam] = useState(true);
    const [transparentWalls, setTransparentWalls] = useState(true);
    const [lightingMode, setLightingMode] = useState('lab'); // 'lab' | 'cinematic'

    const containerRef = useRef(null);

    const scale = roomDimensions.scale || 100; // 1 m = 100 px (1 px = 1 cm)
    const lengthMeters = Number(roomDimensions.lengthMeters || 7.79);
    const breadthMeters = Number(roomDimensions.breadthMeters || 5.67);
    const heightMeters = Number(roomDimensions.heightMeters || 3.25);

    const roomWidthPx = Math.round(lengthMeters * scale);
    const roomHeightPx = Math.round(breadthMeters * scale);
    const wallHeightPx = Math.round(heightMeters * scale);

    // Door Configuration from Room Blueprint (Double Door: 1.24m × 2.04m default)
    const door = roomDimensions.door || {
        wall: 'bottom',
        offset: 328,
        width: 124,
        heightMeters: 2.04,
        isDouble: true,
        swing: 'inside',
        label: 'MAIN DOUBLE DOOR'
    };
    const doorWall = door.wall || 'bottom';
    const doorWidth = typeof door.width === 'number' ? door.width : 124;
    const doorHeightPx = Math.min(wallHeightPx - 10, Math.round(Number(door.heightMeters || 2.04) * scale));
    const isDoubleDoor = Boolean(door.isDouble ?? doorWidth >= 110);
    const doorSwing = door.swing === 'outside' ? 'outside' : 'inside';
    const wallLength = (doorWall === 'bottom' || doorWall === 'top') ? roomWidthPx : roomHeightPx;
    const rawOffset = typeof door.offset === 'number' ? door.offset : 140;
    const doorOffset = Math.max(10, Math.min(Math.max(10, wallLength - doorWidth - 10), rawOffset));

    // Camera Presets
    const applyCameraPreset = (preset) => {
        setCameraPreset(preset);
        if (preset === 'isometric') {
            setPitch(56);
            setYaw(-32);
            setZoom(0.62);
        } else if (preset === 'teacher') {
            setPitch(44);
            setYaw(180);
            setZoom(0.68);
        } else if (preset === 'student') {
            setPitch(42);
            setYaw(0);
            setZoom(0.68);
        } else if (preset === 'top') {
            setPitch(76);
            setYaw(0);
            setZoom(0.65);
        }
    };

    // Orbit Drag Listeners
    const handleMouseDown = (e) => {
        if (e.button !== 0) return;
        setIsOrbiting(true);
        orbitStartRef.current = { x: e.clientX, y: e.clientY };
        dragDistanceRef.current = 0;
    };

    useEffect(() => {
        if (!isOrbiting) return;

        const handleMouseMove = (e) => {
            const dx = e.clientX - orbitStartRef.current.x;
            const dy = e.clientY - orbitStartRef.current.y;
            dragDistanceRef.current += Math.hypot(dx, dy);
            orbitStartRef.current = { x: e.clientX, y: e.clientY };

            setYaw(prev => {
                let next = prev + dx * 0.45;
                if (next > 180) next -= 360;
                if (next < -180) next += 360;
                return Math.round(next * 10) / 10;
            });

            setPitch(prev => {
                const next = Math.max(18, Math.min(82, prev - dy * 0.35));
                return Math.round(next * 10) / 10;
            });

            setCameraPreset('custom');
        };

        const handleMouseUp = () => {
            setIsOrbiting(false);
        };

        window.addEventListener('mousemove', handleMouseMove);
        window.addEventListener('mouseup', handleMouseUp);

        return () => {
            window.removeEventListener('mousemove', handleMouseMove);
            window.removeEventListener('mouseup', handleMouseUp);
        };
    }, [isOrbiting]);

    // Mouse Wheel Zoom
    const handleWheel = (e) => {
        const delta = e.deltaY < 0 ? 0.05 : -0.05;
        setZoom(prev => Math.max(0.3, Math.min(1.8, Math.round((prev + delta) * 100) / 100)));
    };

    const getAllocatedStudent = (chairIdent) => {
        if (!chairIdent) return null;
        return chairAllocations.find(a => a.chairIdentifier === chairIdent);
    };

    const normalizedElements = elements.map(el => ({
        ...el,
        width: Number(el.width || 60),
        height: Number(el.height ?? el.depth ?? 50)
    }));

    return (
        <div
            ref={containerRef}
            className="relative w-full h-full overflow-hidden select-none cursor-grab active:cursor-grabbing flex items-center justify-center"
            style={{
                backgroundColor: lightingMode === 'cinematic' ? '#090d16' : '#f8fafc',
                backgroundImage: lightingMode === 'cinematic'
                    ? 'radial-gradient(circle, rgba(255,255,255,0.05) 1px, transparent 1px)'
                    : 'radial-gradient(circle, rgba(100,116,139,0.15) 1.5px, transparent 1.5px)',
                backgroundSize: '24px 24px'
            }}
            onMouseDown={handleMouseDown}
            onWheel={handleWheel}
        >
            {/* 1. FLOATING 3D CAMERA CONTROLS BAR */}
            <div className="absolute top-4 left-1/2 -translate-x-1/2 z-30 flex items-center gap-1.5 p-1.5 rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200 dark:border-slate-800 shadow-xl text-xs font-semibold text-slate-700 dark:text-slate-300">
                <div className="flex items-center gap-1 bg-slate-100 dark:bg-slate-800 p-0.5 rounded-xl text-3xs uppercase tracking-wider">
                    {[
                        { key: 'isometric', label: '🎬 Isometric' },
                        { key: 'teacher', label: '👨‍🏫 Teacher' },
                        { key: 'student', label: '👥 Student' },
                        { key: 'top', label: '🔝 Top' }
                    ].map(p => (
                        <button
                            key={p.key}
                            type="button"
                            onClick={() => applyCameraPreset(p.key)}
                            className={`px-2.5 py-1 rounded-lg transition-all ${
                                cameraPreset === p.key ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                            }`}
                        >
                            {p.label}
                        </button>
                    ))}
                </div>

                <div className="w-px h-5 bg-slate-200 dark:bg-slate-800 mx-1" />

                {/* Transparent Glass Walls Toggle */}
                <button
                    type="button"
                    onClick={() => setTransparentWalls(prev => !prev)}
                    title="Toggle Transparent Glass Walls vs Solid Walls"
                    className={`flex items-center gap-1 px-2 py-1 rounded-xl text-3xs font-semibold transition-all ${
                        transparentWalls
                            ? 'bg-sky-100 dark:bg-sky-950/60 text-sky-800 dark:text-sky-300 border border-sky-300 dark:border-sky-800'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300'
                    }`}
                >
                    <Eye className="w-3.5 h-3.5" />
                    <span>{transparentWalls ? 'Glass Walls' : 'Solid Walls'}</span>
                </button>

                {/* Projector Beam Toggle */}
                <button
                    type="button"
                    onClick={() => setShowProjectorBeam(prev => !prev)}
                    title="Toggle Projector Light Beam"
                    className={`flex items-center gap-1 px-2 py-1 rounded-xl text-3xs font-semibold transition-all ${
                        showProjectorBeam
                            ? 'bg-amber-100 dark:bg-amber-950/60 text-amber-800 dark:text-amber-300 border border-amber-300 dark:border-amber-800'
                            : 'text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                >
                    <Lightbulb className="w-3.5 h-3.5" />
                    <span>Beam</span>
                </button>

                {/* Lighting Toggle */}
                <button
                    type="button"
                    onClick={() => setLightingMode(prev => prev === 'lab' ? 'cinematic' : 'lab')}
                    title="Toggle 3D Ambient Lighting"
                    className="p-1.5 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500 hover:text-slate-800 dark:hover:text-white transition-colors"
                >
                    {lightingMode === 'lab' ? <Sun className="w-4 h-4 text-amber-500" /> : <Moon className="w-4 h-4 text-indigo-400" />}
                </button>

                <div className="w-px h-5 bg-slate-200 dark:bg-slate-800 mx-1" />

                <span className="text-3xs font-mono font-bold text-slate-500 px-1 whitespace-nowrap">
                    {activeClassName ? `${activeClassName} • ` : ''}
                    {lengthMeters.toFixed(2)}×{breadthMeters.toFixed(2)}×{heightMeters.toFixed(2)}m • {Math.round(zoom * 100)}%
                </span>
            </div>

            {/* 2. 3D PERSPECTIVE VIEWPORT */}
            <div
                className="w-full h-full flex items-center justify-center"
                style={{
                    perspective: '1500px',
                    perspectiveOrigin: '50% 52%'
                }}
            >
                {/* 3D ROTATABLE STAGE */}
                <div
                    className={`relative ${isOrbiting ? '' : 'transition-transform duration-200'}`}
                    style={{
                        width: `${roomWidthPx}px`,
                        height: `${roomHeightPx}px`,
                        transformStyle: 'preserve-3d',
                        transform: `scale3d(${zoom}, ${zoom}, ${zoom}) rotateX(${pitch}deg) rotateZ(${yaw}deg)`
                    }}
                >
                    {/* ======================================================== */}
                    {/* A. 3D ROOM FLOOR (1 px = 1 cm Architectural Floor)       */}
                    {/* ======================================================== */}
                    <div
                        className="absolute inset-0 rounded-lg shadow-2xl transition-all"
                        style={{
                            backgroundColor: lightingMode === 'cinematic' ? '#0f172a' : '#ffffff',
                            backgroundImage: `
                                linear-gradient(to right, rgba(148, 163, 184, 0.25) 1px, transparent 1px),
                                linear-gradient(to bottom, rgba(148, 163, 184, 0.25) 1px, transparent 1px)
                            `,
                            backgroundSize: '50px 50px',
                            border: '14px solid #1e293b',
                            boxShadow: lightingMode === 'cinematic'
                                ? '0 50px 100px -20px rgba(0,0,0,0.8), 0 30px 60px -30px rgba(0,0,0,0.9)'
                                : '0 40px 80px -20px rgba(15, 23, 42, 0.35)',
                            transform: 'translateZ(0px)'
                        }}
                    >
                        {/* Front of Room Teacher Zone */}
                        <div
                            className="absolute top-2 inset-x-10 h-11 rounded-xl flex items-center justify-center gap-3 border-2 border-slate-300 shadow-sm"
                            style={{
                                backgroundColor: lightingMode === 'cinematic' ? '#1e293b' : '#f1f5f9',
                                transform: 'translateZ(2px)'
                            }}
                        >
                            <span className="text-2xs font-mono font-bold tracking-widest text-slate-700 dark:text-slate-300 uppercase">
                                👨‍🏫 FRONT ZONE • 75&quot; INTERACTIVE PANEL ({lengthMeters.toFixed(2)}m × {breadthMeters.toFixed(2)}m × {heightMeters.toFixed(2)}m)
                            </span>
                        </div>

                        {/* Floor Network Cabling Layer in 3D */}
                        {cables.length > 0 && (
                            <svg className="absolute inset-0 w-full h-full pointer-events-none overflow-visible" style={{ transform: 'translateZ(2px)' }}>
                                {cables.map((cable, idx) => {
                                    const fromId = cable.fromId || cable.from;
                                    const toId = cable.toId || cable.to;
                                    const fromEl = normalizedElements.find(el => el.id === fromId);
                                    const toEl = normalizedElements.find(el => el.id === toId);
                                    if (!fromEl || !toEl) return null;
                                    const x1 = fromEl.x + fromEl.width / 2;
                                    const y1 = fromEl.y + fromEl.height / 2;
                                    const x2 = toEl.x + toEl.width / 2;
                                    const y2 = toEl.y + toEl.height / 2;
                                    const cableType = String(cable.type || '').toLowerCase();
                                    return (
                                        <line
                                            key={cable.id || `c3d-${idx}`}
                                            x1={x1}
                                            y1={y1}
                                            x2={x2}
                                            y2={y2}
                                            stroke={cableType.includes('fiber') ? '#f97316' : cableType.includes('power') ? '#10b981' : '#3b82f6'}
                                            strokeWidth="2"
                                            strokeDasharray={cableType.includes('fiber') ? '5 3' : 'none'}
                                            opacity="0.7"
                                        />
                                    );
                                })}
                            </svg>
                        )}

                        {/* Dynamic 3D Doorway Threshold Strip */}
                        {(() => {
                            let cutoutPos = {};
                            if (doorWall === 'bottom') {
                                cutoutPos = { bottom: '-14px', left: `${doorOffset}px`, width: `${doorWidth}px`, height: '24px' };
                            } else if (doorWall === 'top') {
                                cutoutPos = { top: '-14px', left: `${doorOffset}px`, width: `${doorWidth}px`, height: '24px' };
                            } else if (doorWall === 'left') {
                                cutoutPos = { left: '-14px', top: `${doorOffset}px`, width: '24px', height: `${doorWidth}px` };
                            } else if (doorWall === 'right') {
                                cutoutPos = { right: '-14px', top: `${doorOffset}px`, width: '24px', height: `${doorWidth}px` };
                            }

                            return (
                                <div
                                    className="absolute z-20 flex items-center justify-center border border-emerald-500 shadow-xs"
                                    style={{
                                        ...cutoutPos,
                                        backgroundColor: lightingMode === 'cinematic' ? '#0f172a' : '#ecfdf5',
                                        transform: 'translateZ(1px)'
                                    }}
                                >
                                    <span
                                        className={`text-[9px] font-mono font-bold text-emerald-700 dark:text-emerald-400 uppercase tracking-wider whitespace-nowrap ${
                                            doorWall === 'left' || doorWall === 'right' ? '-rotate-90' : ''
                                        }`}
                                    >
                                        {isDoubleDoor ? 'DBL DOOR' : 'DOOR'} {(doorWidth / 100).toFixed(2)}m
                                    </span>
                                </div>
                            );
                        })()}
                    </div>

                    {/* ======================================================== */}
                    {/* B. COMPLETE ENCLOSED 4-WALL TRANSPARENT ROOM (3.25m H)   */}
                    {/* North, South, West & East transparent walls + transom    */}
                    {/* ======================================================== */}
                    {renderPerimeterWall({
                        side: 'top',
                        roomSpan: roomWidthPx,
                        wallHeightPx,
                        hasDoor: doorWall === 'top',
                        doorOffset,
                        doorWidth,
                        doorHeightPx,
                        doorSwing,
                        isDoubleDoor,
                        transparentWalls,
                        lightingMode
                    })}
                    {renderPerimeterWall({
                        side: 'bottom',
                        roomSpan: roomWidthPx,
                        wallHeightPx,
                        hasDoor: doorWall === 'bottom',
                        doorOffset,
                        doorWidth,
                        doorHeightPx,
                        doorSwing,
                        isDoubleDoor,
                        transparentWalls,
                        lightingMode
                    })}
                    {renderPerimeterWall({
                        side: 'left',
                        roomSpan: roomHeightPx,
                        wallHeightPx,
                        hasDoor: doorWall === 'left',
                        doorOffset,
                        doorWidth,
                        doorHeightPx,
                        doorSwing,
                        isDoubleDoor,
                        transparentWalls,
                        lightingMode
                    })}
                    {renderPerimeterWall({
                        side: 'right',
                        roomSpan: roomHeightPx,
                        wallHeightPx,
                        hasDoor: doorWall === 'right',
                        doorOffset,
                        doorWidth,
                        doorHeightPx,
                        doorSwing,
                        isDoubleDoor,
                        transparentWalls,
                        lightingMode
                    })}

                    {/* Translucent Ceiling Perimeter Ring & Roof Plane at Z = wallHeightPx (3.25m) */}
                    <div
                        className="absolute inset-0 pointer-events-none"
                        style={{
                            transform: `translateZ(${wallHeightPx}px)`,
                            border: transparentWalls
                                ? lightingMode === 'cinematic'
                                    ? '2.5px dashed rgba(56, 189, 248, 0.5)'
                                    : '2.5px dashed rgba(14, 116, 144, 0.45)'
                                : '3px solid #475569',
                            backgroundColor: lightingMode === 'cinematic'
                                ? 'rgba(56, 189, 248, 0.03)'
                                : 'rgba(186, 230, 253, 0.05)',
                            backfaceVisibility: 'visible'
                        }}
                    >
                        <div className="absolute -top-6 right-0 px-2 py-0.5 rounded bg-slate-900/85 text-white text-[10px] font-mono font-bold shadow-xs whitespace-nowrap">
                            Ceiling: {heightMeters.toFixed(2)}m ({wallHeightPx} cm)
                        </div>
                    </div>

                    {/* ======================================================== */}
                    {/* C. 3D PROJECTOR CEILING SUSPENSION & GLOWING LIGHT BEAM  */}
                    {/* ======================================================== */}
                    {normalizedElements
                        .filter(el => el.type === 'projector')
                        .map(pr => {
                            const projectorZ = Math.max(140, wallHeightPx - 65);
                            const poleHeight = Math.max(20, wallHeightPx - projectorZ);
                            return (
                                <div
                                    key={pr.id}
                                    className="absolute pointer-events-none"
                                    style={{
                                        left: `${pr.x}px`,
                                        top: `${pr.y}px`,
                                        width: `${pr.width}px`,
                                        height: `${pr.height}px`,
                                        transformStyle: 'preserve-3d',
                                        transform: `translateZ(${projectorZ}px) rotate(${pr.rotation || 0}deg)`
                                    }}
                                >
                                    {/* Ceiling Mount Pole (Extends UP from projectorZ cleanly to ceiling Z=wallHeightPx) */}
                                    <div
                                        className="absolute left-1/2 top-1/2 w-2 bg-slate-700 shadow-md"
                                        style={{
                                            height: `${poleHeight}px`,
                                            transformOrigin: 'top center',
                                            transform: 'translateX(-50%) rotateX(90deg)'
                                        }}
                                    />

                                    {/* Projector Body */}
                                    <div
                                        className="w-full h-full rounded-md shadow-2xl p-1 bg-white border border-slate-300"
                                        style={{ transform: 'translateZ(0px)' }}
                                    >
                                        <HardwareAssetRenderer item={pr} blendMode="light" className="w-full h-full" />
                                    </div>

                                    {/* Glowing Light Beam Cone */}
                                    {showProjectorBeam && (
                                        <div
                                            className="absolute bottom-full left-1/2 pointer-events-none"
                                            style={{
                                                width: '210px',
                                                height: '185px',
                                                background: 'linear-gradient(to top, rgba(250, 204, 21, 0.42), rgba(250, 204, 21, 0.03))',
                                                clipPath: 'polygon(50% 100%, 0% 0%, 100% 0%)',
                                                transformOrigin: 'bottom center',
                                                transform: 'translateX(-50%) rotateX(52deg)',
                                                filter: 'blur(1.5px)'
                                            }}
                                        />
                                    )}
                                </div>
                            );
                        })}

                    {/* ======================================================== */}
                    {/* D. 3D INTERACTIVE FLAT PANEL (IFP SMART BOARD 75")       */}
                    {/* ======================================================== */}
                    {normalizedElements
                        .filter(el => el.type === 'interactive_panel' || el.type === 'panel')
                        .map(panel => (
                            <div
                                key={panel.id}
                                className="absolute"
                                style={{
                                    left: `${panel.x}px`,
                                    top: `${panel.y}px`,
                                    width: `${panel.width}px`,
                                    height: `${panel.height}px`,
                                    transformStyle: 'preserve-3d',
                                    transform: `translateZ(2px) rotate(${panel.rotation || 0}deg)`
                                }}
                            >
                                {/* Stand Shadow on Floor */}
                                <div
                                    className="absolute inset-x-2 -bottom-2 h-4 rounded-full bg-slate-950/30 blur-xs"
                                    style={{ transform: 'translateZ(-1px)' }}
                                />

                                {/* Upright 3D Interactive Board (~1.25m on mobile stand) */}
                                <div
                                    className={`w-full rounded-xl shadow-2xl flex items-center justify-center p-1 border ${
                                        lightingMode === 'cinematic'
                                            ? 'bg-slate-800/95 border-slate-600'
                                            : 'bg-white/95 border-slate-300'
                                    }`}
                                    style={{
                                        height: `${Math.max(panel.height, 120)}px`,
                                        transform: 'rotateX(-78deg)',
                                        transformOrigin: 'bottom center'
                                    }}
                                >
                                    <HardwareAssetRenderer
                                        item={panel}
                                        blendMode={lightingMode === 'cinematic' ? 'dark' : 'light'}
                                        className="w-full h-full"
                                    />
                                </div>
                            </div>
                        ))}

                    {/* ======================================================== */}
                    {/* E. 3D TABLES (1.19×0.60×0.73m), PCS, CHAIRS & ALMIRAHS   */}
                    {/* ======================================================== */}
                    {normalizedElements
                        .filter(el => !['projector', 'interactive_panel', 'panel'].includes((el.type || '').toLowerCase()))
                        .map(el => {
                            const elType = (el.type || '').toLowerCase();
                            const isChair = elType === 'chair';
                            const isTable = elType === 'table' || elType === 'desk';
                            const isPC = elType === 'pc' || elType === 'laptop' || elType === 'computer';
                            const isAlmirah = elType === 'almirah' || elType === 'furniture';
                            const isNetwork = elType === 'switch' || elType === 'router';
                            const allocated = isChair ? getAllocatedStudent(el.chairIdentifier || el.itemNumber) : null;
                            const surfaceBlend = lightingMode === 'cinematic' ? 'dark' : 'light';

                            // True metric Z elevations (1 px = 1 cm) inside 3.25m (325px) room:
                            // Table top at 0.73m (73px), PCs on tabletop at 74px, Chairs at 0.45m (45px), Almirah 0..195px
                            const tableZ = Math.round(Number(el.heightMeters || 0.73) * scale);
                            const chairSeatZ = 45;
                            const networkZ = 95;
                            const elevationZ = isAlmirah
                                ? 0
                                : isTable
                                ? tableZ
                                : isPC
                                ? tableZ + 1
                                : isChair
                                ? chairSeatZ
                                : isNetwork
                                ? networkZ
                                : 50;
                            const almirahHeight = 195;

                            return (
                                <div
                                    key={el.id}
                                    className="absolute transition-transform cursor-pointer"
                                    style={{
                                        left: `${el.x}px`,
                                        top: `${el.y}px`,
                                        width: `${el.width}px`,
                                        height: `${el.height}px`,
                                        transformStyle: 'preserve-3d',
                                        transform: `translateZ(${elevationZ}px) rotate(${el.rotation || 0}deg)`
                                    }}
                                    title={`${el.label || el.itemNumber || elType}${
                                        isTable ? ` • ${(el.width / 100).toFixed(2)}m × ${(el.height / 100).toFixed(2)}m × ${(elevationZ / 100).toFixed(2)}m` : ''
                                    }${el.modelNo ? ` • ${el.modelNo}` : ''}`}
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        if (dragDistanceRef.current > 5) return;
                                        if (isChair && onSelectChair) onSelectChair(el);
                                        if (isAlmirah && onSelectAlmirah) onSelectAlmirah(el);
                                    }}
                                >
                                    {/* 3D Contact Shadow on Floor */}
                                    <div
                                        className="absolute inset-0 rounded-md bg-slate-950/20 blur-xs pointer-events-none"
                                        style={{
                                            transform: `translateZ(-${elevationZ}px) scale(0.95)`,
                                            opacity: isPC ? 0.2 : 0.45
                                        }}
                                    />

                                    {/* 3D Table Legs & Front Apron (0.73m = 73px tall dropping cleanly to Z=0) */}
                                    {isTable && (
                                        <>
                                            <div className="absolute top-2 left-2 w-2 bg-slate-600" style={{ height: `${tableZ}px`, transformOrigin: 'top center', transform: 'rotateX(-90deg)' }} />
                                            <div className="absolute top-2 right-2 w-2 bg-slate-600" style={{ height: `${tableZ}px`, transformOrigin: 'top center', transform: 'rotateX(-90deg)' }} />
                                            <div className="absolute bottom-2 left-2 w-2 bg-slate-600" style={{ height: `${tableZ}px`, transformOrigin: 'top center', transform: 'rotateX(-90deg)' }} />
                                            <div className="absolute bottom-2 right-2 w-2 bg-slate-600" style={{ height: `${tableZ}px`, transformOrigin: 'top center', transform: 'rotateX(-90deg)' }} />
                                        </>
                                    )}

                                    {/* 3D Chair Legs & Backrest (0.45m seat + 0.38m backrest) */}
                                    {isChair && (
                                        <>
                                            <div className="absolute top-1 left-2 w-1.5 bg-slate-700" style={{ height: `${chairSeatZ}px`, transformOrigin: 'top center', transform: 'rotateX(-90deg)' }} />
                                            <div className="absolute top-1 right-2 w-1.5 bg-slate-700" style={{ height: `${chairSeatZ}px`, transformOrigin: 'top center', transform: 'rotateX(-90deg)' }} />
                                            <div className="absolute bottom-1 left-2 w-1.5 bg-slate-700" style={{ height: `${chairSeatZ}px`, transformOrigin: 'top center', transform: 'rotateX(-90deg)' }} />
                                            <div className="absolute bottom-1 right-2 w-1.5 bg-slate-700" style={{ height: `${chairSeatZ}px`, transformOrigin: 'top center', transform: 'rotateX(-90deg)' }} />
                                            <div
                                                className="absolute top-0 inset-x-1 rounded-t-md bg-sky-600 border border-sky-700 shadow-sm pointer-events-none"
                                                style={{ height: '38px', transformOrigin: 'top center', transform: 'rotateX(78deg)' }}
                                            />
                                        </>
                                    )}

                                    {/* 3D Standing PC / Laptop Unit atop Desk at Z = 0.74m */}
                                    {isPC ? (
                                        <div className="w-full h-full relative" style={{ transformStyle: 'preserve-3d' }}>
                                            <div
                                                className="absolute inset-x-1 bottom-0.5 h-3.5 rounded-xs bg-slate-800 border border-slate-600 shadow-sm"
                                                style={{ transform: 'translateZ(1px)' }}
                                            />
                                            <div
                                                className={`w-full rounded-md p-0.5 shadow-xl border flex items-center justify-center ${
                                                    lightingMode === 'cinematic'
                                                        ? 'bg-slate-800 border-slate-600'
                                                        : 'bg-white/95 border-slate-300'
                                                }`}
                                                style={{
                                                    height: `${Math.max(el.height, 38)}px`,
                                                    transformOrigin: 'bottom center',
                                                    transform: 'rotateX(-72deg)'
                                                }}
                                            >
                                                <HardwareAssetRenderer item={el} blendMode={surfaceBlend} className="w-full h-full" />
                                            </div>
                                        </div>
                                    ) : isAlmirah ? (
                                        /* Full 5-Face Grounded 3D Steel Almirah Prism (Z: 0..195px) */
                                        <div className="w-full h-full relative" style={{ transformStyle: 'preserve-3d' }}>
                                            <div
                                                className="absolute inset-0 bg-slate-700 border-2 border-slate-800 shadow-lg flex items-center justify-center text-3xs font-mono font-bold text-slate-200"
                                                style={{ transform: `translateZ(${almirahHeight}px)` }}
                                            >
                                                {el.itemNumber || el.label}
                                            </div>
                                            <div
                                                className="absolute bottom-0 left-0 bg-slate-600 border border-slate-800 shadow-md overflow-hidden flex items-center justify-center"
                                                style={{
                                                    width: `${el.width}px`,
                                                    height: `${almirahHeight}px`,
                                                    transformOrigin: 'bottom center',
                                                    transform: 'rotateX(-90deg)'
                                                }}
                                            >
                                                <HardwareAssetRenderer item={el} blendMode={surfaceBlend} className="w-full h-full" />
                                            </div>
                                            <div
                                                className="absolute top-0 left-0 bg-slate-800 border border-slate-900"
                                                style={{
                                                    width: `${el.width}px`,
                                                    height: `${almirahHeight}px`,
                                                    transformOrigin: 'top center',
                                                    transform: 'rotateX(90deg)'
                                                }}
                                            />
                                            <div
                                                className="absolute top-0 left-0 bg-slate-800 border border-slate-900"
                                                style={{
                                                    width: `${almirahHeight}px`,
                                                    height: `${el.height}px`,
                                                    transformOrigin: 'left center',
                                                    transform: 'rotateY(-90deg)'
                                                }}
                                            />
                                            <div
                                                className="absolute top-0 right-0 bg-slate-700 border border-slate-800"
                                                style={{
                                                    width: `${almirahHeight}px`,
                                                    height: `${el.height}px`,
                                                    transformOrigin: 'right center',
                                                    transform: 'rotateY(90deg)'
                                                }}
                                            />
                                        </div>
                                    ) : (
                                        /* Table, Chair, Network Rack Device, Printer, etc. */
                                        <div
                                            className={`w-full h-full relative flex items-center justify-center rounded-md ${
                                                isTable
                                                    ? lightingMode === 'cinematic'
                                                        ? 'bg-slate-800 border-2 border-slate-600 shadow-lg'
                                                        : 'bg-amber-50/95 border border-amber-300 shadow-md'
                                                    : isChair
                                                    ? 'drop-shadow-md'
                                                    : isNetwork
                                                    ? 'bg-slate-900 border border-slate-700 shadow-xl p-0.5'
                                                    : 'bg-white/95 border border-slate-200 shadow-md'
                                            }`}
                                        >
                                            <HardwareAssetRenderer
                                                item={el}
                                                blendMode={isNetwork || lightingMode === 'cinematic' ? 'dark' : 'light'}
                                                className="w-full h-full"
                                            />

                                            {/* Table ID & Metric Size in 3D */}
                                            {isTable && (el.itemNumber || el.label) && (
                                                <span className="absolute left-1 bottom-0.5 text-[8px] font-mono font-bold text-slate-600 dark:text-slate-300 pointer-events-none">
                                                    {el.itemNumber || el.label} ({(el.width / 100).toFixed(2)}×{(el.height / 100).toFixed(2)}m)
                                                </span>
                                            )}

                                            {/* Chair Student Tag in 3D */}
                                            {isChair && (
                                                <div
                                                    className={`absolute inset-x-0 -bottom-4 px-1 py-0.5 rounded text-3xs font-mono font-bold text-center truncate shadow-sm border ${
                                                        allocated
                                                            ? 'bg-emerald-600 text-white border-emerald-700'
                                                            : 'bg-white text-slate-600 border-slate-300'
                                                    }`}
                                                    style={{ transform: 'rotateX(-25deg)' }}
                                                >
                                                    {allocated ? allocated.student?.firstName || 'Assigned' : el.label || 'Seat'}
                                                </div>
                                            )}
                                        </div>
                                    )}
                                </div>
                            );
                        })}
                </div>
            </div>

            {/* Bottom 3D Quick Guidance & Exact Spec Pill */}
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 px-4 py-1.5 rounded-full bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border border-slate-200 dark:border-slate-800 text-3xs font-semibold text-slate-600 dark:text-slate-300 shadow-lg pointer-events-none whitespace-nowrap">
                🖱️ Drag to Orbit 360° • Scroll to Zoom • Room {lengthMeters.toFixed(2)}×{breadthMeters.toFixed(2)}×{heightMeters.toFixed(2)}m • {isDoubleDoor ? 'Double Door' : 'Door'} {(doorWidth / 100).toFixed(2)}×{(doorHeightPx / 100).toFixed(2)}m • Table 1.19×0.60×0.73m
            </div>
        </div>
    );
}
