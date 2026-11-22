'use client';

import React, { useState, useRef, useEffect, useMemo } from 'react';
import {
    RotateCw, Maximize2, Minimize2, Eye, Compass,
    Sun, Moon, Lightbulb, Monitor, Armchair, Sparkles, RefreshCw
} from 'lucide-react';
import HardwareAssetRenderer from './HardwareAssets';

export default function Lab3DStudioView({
    roomDimensions = { lengthMeters: 12, breadthMeters: 8, rotation: 0, scale: 100 },
    elements = [],
    cables = [],
    chairAllocations = [],
    activeClassName = '',
    onSelectChair,
    onSelectAlmirah
}) {
    // 3D Camera Orbit State
    const [pitch, setPitch] = useState(55); // Vertical elevation: 20° to 75°
    const [yaw, setYaw] = useState(-32);    // Horizontal orbit: -180° to 180°
    const [zoom, setZoom] = useState(0.85); // 3D Zoom
    const [isOrbiting, setIsOrbiting] = useState(false);
    const [orbitStart, setOrbitStart] = useState({ x: 0, y: 0 });
    const [cameraPreset, setCameraPreset] = useState('isometric'); // 'isometric' | 'teacher' | 'student' | 'top'
    const [showProjectorBeam, setShowProjectorBeam] = useState(true);
    const [lightingMode, setLightingMode] = useState('lab'); // 'lab' | 'daylight' | 'cinematic'

    const containerRef = useRef(null);

    const roomWidthPx = roomDimensions.lengthMeters * roomDimensions.scale;
    const roomHeightPx = roomDimensions.breadthMeters * roomDimensions.scale;

    // Door Configuration from Room Blueprint
    const door = roomDimensions.door || { wall: 'bottom', offset: 140, width: 90, swing: 'inside', label: 'MAIN DOOR' };
    const doorWall = door.wall || 'bottom';
    const doorOffset = Math.max(10, typeof door.offset === 'number' ? door.offset : 140);
    const doorWidth = typeof door.width === 'number' ? door.width : 90;

    // Camera Presets
    const applyCameraPreset = (preset) => {
        setCameraPreset(preset);
        if (preset === 'isometric') {
            setPitch(55);
            setYaw(-32);
            setZoom(0.85);
        } else if (preset === 'teacher') {
            // Looking from teacher podium towards the students
            setPitch(42);
            setYaw(180);
            setZoom(0.95);
        } else if (preset === 'student') {
            // Looking from back of room towards interactive panel / screen
            setPitch(40);
            setYaw(0);
            setZoom(0.95);
        } else if (preset === 'top') {
            // Top-down 3D perspective
            setPitch(75);
            setYaw(0);
            setZoom(0.8);
        }
    };

    // Orbit Drag Listeners
    const handleMouseDown = (e) => {
        if (e.button !== 0) return;
        setIsOrbiting(true);
        setOrbitStart({ x: e.clientX, y: e.clientY });
    };

    useEffect(() => {
        const handleMouseMove = (e) => {
            if (!isOrbiting) return;
            const dx = e.clientX - orbitStart.x;
            const dy = e.clientY - orbitStart.y;

            setYaw(prev => {
                let next = prev + dx * 0.45;
                if (next > 180) next -= 360;
                if (next < -180) next += 360;
                return Math.round(next * 10) / 10;
            });

            setPitch(prev => {
                const next = Math.max(20, Math.min(80, prev - dy * 0.35));
                return Math.round(next * 10) / 10;
            });

            setOrbitStart({ x: e.clientX, y: e.clientY });
            setCameraPreset('custom');
        };

        const handleMouseUp = () => {
            setIsOrbiting(false);
        };

        if (isOrbiting) {
            window.addEventListener('mousemove', handleMouseMove);
            window.addEventListener('mouseup', handleMouseUp);
        }

        return () => {
            window.removeEventListener('mousemove', handleMouseMove);
            window.removeEventListener('mouseup', handleMouseUp);
        };
    }, [isOrbiting, orbitStart]);

    // Mouse Wheel Zoom
    const handleWheel = (e) => {
        e.preventDefault();
        const delta = e.deltaY < 0 ? 0.06 : -0.06;
        setZoom(prev => Math.max(0.4, Math.min(1.8, Math.round((prev + delta) * 100) / 100)));
    };

    // Find student allocated to a chair
    const getAllocatedStudent = (chairIdent) => {
        if (!chairIdent) return null;
        return chairAllocations.find(a => a.chairIdentifier === chairIdent);
    };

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
                    <button
                        type="button"
                        onClick={() => applyCameraPreset('isometric')}
                        className={`px-2.5 py-1 rounded-lg transition-all ${
                            cameraPreset === 'isometric' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                        }`}
                    >
                        🎬 Isometric
                    </button>
                    <button
                        type="button"
                        onClick={() => applyCameraPreset('teacher')}
                        className={`px-2.5 py-1 rounded-lg transition-all ${
                            cameraPreset === 'teacher' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                        }`}
                    >
                        👨‍🏫 Teacher
                    </button>
                    <button
                        type="button"
                        onClick={() => applyCameraPreset('student')}
                        className={`px-2.5 py-1 rounded-lg transition-all ${
                            cameraPreset === 'student' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                        }`}
                    >
                        👥 Student
                    </button>
                    <button
                        type="button"
                        onClick={() => applyCameraPreset('top')}
                        className={`px-2.5 py-1 rounded-lg transition-all ${
                            cameraPreset === 'top' ? 'bg-indigo-600 text-white shadow-xs' : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
                        }`}
                    >
                        🔝 Top
                    </button>
                </div>

                <div className="w-px h-5 bg-slate-200 dark:bg-slate-800 mx-1" />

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

                {/* 3D Angle Indicator */}
                <span className="text-3xs font-mono font-bold text-slate-400 px-1">
                    Yaw: {yaw}° • Pitch: {pitch}°
                </span>
            </div>

            {/* 2. 3D PERSPECTIVE VIEWPORT */}
            <div
                className="w-full h-full flex items-center justify-center"
                style={{
                    perspective: '1300px',
                    perspectiveOrigin: '50% 50%'
                }}
            >
                {/* 3D ROTATABLE STAGE */}
                <div
                    className="relative transition-transform duration-75"
                    style={{
                        width: `${roomWidthPx}px`,
                        height: `${roomHeightPx}px`,
                        transformStyle: 'preserve-3d',
                        transform: `scale3d(${zoom}, ${zoom}, ${zoom}) rotateX(${pitch}deg) rotateZ(${yaw}deg)`
                    }}
                >
                    {/* ======================================================== */}
                    {/* A. 3D ROOM FLOOR (Ceramic Lab Floor with Depth)          */}
                    {/* ======================================================== */}
                    <div
                        className="absolute inset-0 rounded-lg shadow-2xl transition-all"
                        style={{
                            backgroundColor: lightingMode === 'cinematic' ? '#0f172a' : '#ffffff',
                            backgroundImage: `
                                linear-gradient(to right, rgba(148, 163, 184, 0.25) 1px, transparent 1px),
                                linear-gradient(to bottom, rgba(148, 163, 184, 0.25) 1px, transparent 1px)
                            `,
                            backgroundSize: '40px 40px',
                            border: '16px solid #1e293b',
                            boxShadow: lightingMode === 'cinematic'
                                ? '0 50px 100px -20px rgba(0,0,0,0.8), 0 30px 60px -30px rgba(0,0,0,0.9)'
                                : '0 40px 80px -20px rgba(15, 23, 42, 0.35)',
                            transform: 'translateZ(0px)'
                        }}
                    >
                        {/* Front of Room Teacher Podium Zone */}
                        <div
                            className="absolute top-2 inset-x-12 h-12 rounded-xl flex items-center justify-center gap-3 border-2 border-slate-300 shadow-sm"
                            style={{
                                backgroundColor: lightingMode === 'cinematic' ? '#1e293b' : '#f1f5f9',
                                transform: 'translateZ(2px)'
                            }}
                        >
                            <span className="text-2xs font-mono font-bold tracking-widest text-slate-700 dark:text-slate-300 uppercase">
                                👨‍🏫 TEACHING PODIUM & 75" SMART INTERACTIVE SCREEN
                            </span>
                        </div>

                        {/* Dynamic 3D Doorway Cutout & Threshold */}
                        {(() => {
                            let cutoutPos = {};
                            if (doorWall === 'bottom') {
                                cutoutPos = { bottom: '-16px', left: `${doorOffset}px`, width: `${doorWidth}px`, height: '24px' };
                            } else if (doorWall === 'top') {
                                cutoutPos = { top: '-16px', left: `${doorOffset}px`, width: `${doorWidth}px`, height: '24px' };
                            } else if (doorWall === 'left') {
                                cutoutPos = { left: '-16px', top: `${doorOffset}px`, width: '24px', height: `${doorWidth}px` };
                            } else if (doorWall === 'right') {
                                cutoutPos = { right: '-16px', top: `${doorOffset}px`, width: '24px', height: `${doorWidth}px` };
                            }

                            return (
                                <div
                                    className="absolute z-20 flex items-center justify-center border border-slate-300 dark:border-slate-700 shadow-xs"
                                    style={{
                                        ...cutoutPos,
                                        backgroundColor: lightingMode === 'cinematic' ? '#0f172a' : '#ffffff',
                                        transform: 'translateZ(1px)'
                                    }}
                                >
                                    <span className={`text-3xs font-mono font-bold text-emerald-600 dark:text-emerald-400 uppercase tracking-widest whitespace-nowrap ${
                                        doorWall === 'left' || doorWall === 'right' ? '-rotate-90' : ''
                                    }`}>
                                        DOOR 🚪
                                    </span>
                                </div>
                            );
                        })()}
                    </div>

                    {/* ======================================================== */}
                    {/* B. 3D ARCHITECTURAL PERIMETER WALLS & 3D DOOR LEAF      */}
                    {/* ======================================================== */}
                    {/* North Wall (Back) */}
                    {doorWall === 'top' ? (
                        <>
                            {/* Wall Section Left of Doorway */}
                            <div
                                className="absolute top-0 left-0 h-16 origin-top pointer-events-none"
                                style={{
                                    width: `${doorOffset}px`,
                                    backgroundColor: '#334155',
                                    borderBottom: '2px solid #475569',
                                    transform: 'rotateX(-90deg) translateZ(0px)',
                                    opacity: 0.85
                                }}
                            />
                            {/* Wall Section Right of Doorway */}
                            <div
                                className="absolute top-0 right-0 h-16 origin-top pointer-events-none"
                                style={{
                                    left: `${doorOffset + doorWidth}px`,
                                    backgroundColor: '#334155',
                                    borderBottom: '2px solid #475569',
                                    transform: 'rotateX(-90deg) translateZ(0px)',
                                    opacity: 0.85
                                }}
                            />
                            {/* Overhead Lintel Beam */}
                            <div
                                className="absolute top-0 h-3.5 origin-top pointer-events-none"
                                style={{
                                    left: `${doorOffset}px`,
                                    width: `${doorWidth}px`,
                                    backgroundColor: '#1e293b',
                                    borderBottom: '2px solid #475569',
                                    transform: 'rotateX(-90deg) translateZ(0px)',
                                    opacity: 0.95
                                }}
                            />
                            {/* 3D Door Leaf Swung Open into Lab */}
                            <div
                                className="absolute top-0 origin-top-left pointer-events-none shadow-xl flex items-center justify-end pr-2"
                                style={{
                                    left: `${doorOffset}px`,
                                    width: `${doorWidth}px`,
                                    height: '52px',
                                    backgroundColor: '#78350f',
                                    border: '1.5px solid #b45309',
                                    borderRadius: '2px',
                                    transform: 'rotateX(-90deg) rotateY(65deg)',
                                    opacity: 0.95
                                }}
                            >
                                <div className="w-1.5 h-3 bg-amber-200 rounded-full shadow-xs" />
                            </div>
                        </>
                    ) : (
                        <div
                            className="absolute top-0 inset-x-0 h-16 origin-top pointer-events-none"
                            style={{
                                backgroundColor: '#334155',
                                borderBottom: '2px solid #475569',
                                transform: 'rotateX(-90deg) translateZ(0px)',
                                opacity: 0.85
                            }}
                        />
                    )}

                    {/* West Wall (Left) */}
                    {doorWall === 'left' ? (
                        <>
                            {/* Wall Section Top of Doorway */}
                            <div
                                className="absolute top-0 left-0 w-16 origin-left pointer-events-none"
                                style={{
                                    height: `${doorOffset}px`,
                                    backgroundColor: '#1e293b',
                                    borderRight: '2px solid #334155',
                                    transform: 'rotateY(90deg) translateZ(0px)',
                                    opacity: 0.85
                                }}
                            />
                            {/* Wall Section Bottom of Doorway */}
                            <div
                                className="absolute bottom-0 left-0 w-16 origin-left pointer-events-none"
                                style={{
                                    top: `${doorOffset + doorWidth}px`,
                                    backgroundColor: '#1e293b',
                                    borderRight: '2px solid #334155',
                                    transform: 'rotateY(90deg) translateZ(0px)',
                                    opacity: 0.85
                                }}
                            />
                            {/* Overhead Lintel Beam */}
                            <div
                                className="absolute left-0 w-3.5 origin-left pointer-events-none"
                                style={{
                                    top: `${doorOffset}px`,
                                    height: `${doorWidth}px`,
                                    backgroundColor: '#0f172a',
                                    borderRight: '2px solid #334155',
                                    transform: 'rotateY(90deg) translateZ(0px)',
                                    opacity: 0.95
                                }}
                            />
                            {/* 3D Door Leaf Swung Open into Lab */}
                            <div
                                className="absolute left-0 origin-top-left pointer-events-none shadow-xl flex items-center justify-end pr-2"
                                style={{
                                    top: `${doorOffset}px`,
                                    width: '52px',
                                    height: `${doorWidth}px`,
                                    backgroundColor: '#78350f',
                                    border: '1.5px solid #b45309',
                                    borderRadius: '2px',
                                    transform: 'rotateY(90deg) rotateX(65deg)',
                                    opacity: 0.95
                                }}
                            >
                                <div className="w-1.5 h-3 bg-amber-200 rounded-full shadow-xs" />
                            </div>
                        </>
                    ) : (
                        <div
                            className="absolute inset-y-0 left-0 w-16 origin-left pointer-events-none"
                            style={{
                                backgroundColor: '#1e293b',
                                borderRight: '2px solid #334155',
                                transform: 'rotateY(90deg) translateZ(0px)',
                                opacity: 0.85
                            }}
                        />
                    )}

                    {/* Bottom Wall 3D Doorway Leaf & Posts (When door is on Bottom Wall) */}
                    {doorWall === 'bottom' && (
                        <div
                            className="absolute origin-bottom-left pointer-events-none shadow-2xl flex items-center justify-end pr-2"
                            style={{
                                bottom: '0px',
                                left: `${doorOffset}px`,
                                width: `${doorWidth}px`,
                                height: '52px',
                                backgroundColor: '#78350f',
                                border: '1.5px solid #b45309',
                                borderRadius: '2px',
                                transform: 'rotateX(-90deg) rotateY(-65deg)',
                                transformOrigin: 'bottom left',
                                opacity: 0.95
                            }}
                        >
                            <div className="w-1.5 h-3 bg-amber-200 rounded-full shadow-xs" />
                        </div>
                    )}

                    {/* Right Wall 3D Doorway Leaf & Posts (When door is on Right Wall) */}
                    {doorWall === 'right' && (
                        <div
                            className="absolute origin-top-right pointer-events-none shadow-2xl flex items-center justify-end pr-2"
                            style={{
                                right: '0px',
                                top: `${doorOffset}px`,
                                width: '52px',
                                height: `${doorWidth}px`,
                                backgroundColor: '#78350f',
                                border: '1.5px solid #b45309',
                                borderRadius: '2px',
                                transform: 'rotateY(90deg) rotateX(-65deg)',
                                transformOrigin: 'top right',
                                opacity: 0.95
                            }}
                        >
                            <div className="w-1.5 h-3 bg-amber-200 rounded-full shadow-xs" />
                        </div>
                    )}

                    {/* ======================================================== */}
                    {/* C. 3D PROJECTOR CEILING SUSPENSION & GLOWING LIGHT BEAM  */}
                    {/* ======================================================== */}
                    {elements
                        .filter(el => el.type === 'projector')
                        .map(pr => (
                            <div
                                key={pr.id}
                                className="absolute pointer-events-none"
                                style={{
                                    left: `${pr.x}px`,
                                    top: `${pr.y}px`,
                                    width: `${pr.width}px`,
                                    height: `${pr.height}px`,
                                    transformStyle: 'preserve-3d',
                                    transform: 'translateZ(90px)' // Suspended from ceiling!
                                }}
                            >
                                {/* Ceiling Mount Pole */}
                                <div
                                    className="absolute left-1/2 top-1/2 -translate-x-1/2 w-2 bg-slate-700 shadow-md"
                                    style={{
                                        height: '60px',
                                        transform: 'rotateX(90deg) translateZ(-30px)'
                                    }}
                                />

                                {/* Projector Body */}
                                <div
                                    className="w-full h-full rounded-md shadow-2xl p-1 bg-white border border-slate-300"
                                    style={{
                                        transform: 'translateZ(0px)'
                                    }}
                                >
                                    <HardwareAssetRenderer item={pr} className="w-full h-full" />
                                </div>

                                {/* Glowing Light Beam Cone (Projected toward front whiteboard) */}
                                {showProjectorBeam && (
                                    <div
                                        className="absolute -top-32 left-1/2 -translate-x-1/2 origin-bottom pointer-events-none"
                                        style={{
                                            width: '240px',
                                            height: '140px',
                                            background: 'linear-gradient(to top, rgba(250, 204, 21, 0.45), rgba(250, 204, 21, 0.05))',
                                            clipPath: 'polygon(50% 100%, 0% 0%, 100% 0%)',
                                            transform: 'rotateX(-65deg) translateZ(-10px)',
                                            filter: 'blur(1.5px)'
                                        }}
                                    />
                                )}
                            </div>
                        ))}

                    {/* ======================================================== */}
                    {/* D. 3D INTERACTIVE FLAT PANEL (IFP SMART BOARD 75")       */}
                    {/* ======================================================== */}
                    {elements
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
                                    transform: 'translateZ(25px)' // Standing on wall/stand
                                }}
                            >
                                {/* Stand Shadow */}
                                <div
                                    className="absolute inset-x-2 -bottom-2 h-4 rounded-full bg-slate-950/30 blur-xs"
                                    style={{ transform: 'translateZ(-20px)' }}
                                />

                                {/* 3D Vertical Display Screen */}
                                <div
                                    className="w-full h-full rounded-lg shadow-2xl border-2 border-slate-800 bg-slate-900 overflow-hidden flex items-center justify-center"
                                    style={{
                                        transform: 'rotateX(-25deg)', // Slight ergonomic tilt
                                        transformOrigin: 'bottom center'
                                    }}
                                >
                                    <HardwareAssetRenderer item={panel} className="w-full h-full" />
                                </div>
                            </div>
                        ))}

                    {/* ======================================================== */}
                    {/* E. 3D DESKS, PCS, CHAIRS & ALMIRAHS                     */}
                    {/* ======================================================== */}
                    {elements
                        .filter(el => !['projector', 'interactive_panel', 'panel'].includes(el.type))
                        .map(el => {
                            const isChair = el.type === 'chair';
                            const isTable = el.type === 'table';
                            const isPC = el.type === 'pc' || el.type === 'laptop';
                            const isAlmirah = el.type === 'almirah' || el.type === 'furniture';
                            const allocated = isChair ? getAllocatedStudent(el.chairIdentifier || el.itemNumber) : null;

                            // Height elevations (Z-axis in pixels)
                            const elevationZ = isTable ? 22 : isPC ? 28 : isChair ? 12 : isAlmirah ? 45 : 18;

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
                                    onClick={(e) => {
                                        e.stopPropagation();
                                        if (isChair && onSelectChair) onSelectChair(el);
                                        if (isAlmirah && onSelectAlmirah) onSelectAlmirah(el);
                                    }}
                                >
                                    {/* 3D Contact Shadow on Floor */}
                                    <div
                                        className="absolute inset-0 rounded-md bg-slate-950/20 blur-xs"
                                        style={{
                                            transform: `translateZ(-${elevationZ}px) scale(0.95)`,
                                            opacity: 0.6
                                        }}
                                    />

                                    {/* 3D Table Legs */}
                                    {isTable && (
                                        <>
                                            <div
                                                className="absolute top-2 left-2 w-2 bg-slate-600"
                                                style={{ height: '22px', transform: 'rotateX(90deg) translateZ(-11px)' }}
                                            />
                                            <div
                                                className="absolute top-2 right-2 w-2 bg-slate-600"
                                                style={{ height: '22px', transform: 'rotateX(90deg) translateZ(-11px)' }}
                                            />
                                            <div
                                                className="absolute bottom-2 left-2 w-2 bg-slate-600"
                                                style={{ height: '22px', transform: 'rotateX(90deg) translateZ(-11px)' }}
                                            />
                                            <div
                                                className="absolute bottom-2 right-2 w-2 bg-slate-600"
                                                style={{ height: '22px', transform: 'rotateX(90deg) translateZ(-11px)' }}
                                            />
                                        </>
                                    )}

                                    {/* Elevated 3D Object Surface */}
                                    <div
                                        className={`w-full h-full relative flex items-center justify-center rounded-md ${
                                            isTable ? 'bg-slate-50 border border-slate-300 shadow-md' :
                                            isPC ? 'drop-shadow-lg' :
                                            isChair ? 'drop-shadow-md' :
                                            isAlmirah ? 'bg-slate-700 shadow-2xl border-2 border-slate-800' : 'bg-white'
                                        }`}
                                    >
                                        <HardwareAssetRenderer item={el} className="w-full h-full" />

                                        {/* Chair Student Tag in 3D */}
                                        {isChair && (
                                            <div
                                                className={`absolute inset-x-0 -bottom-4 px-1 py-0.5 rounded text-3xs font-mono font-bold text-center truncate shadow-sm border ${
                                                    allocated
                                                        ? 'bg-emerald-600 text-white border-emerald-700'
                                                        : 'bg-white text-slate-600 border-slate-300'
                                                }`}
                                                style={{ transform: 'rotateX(-20deg)' }}
                                            >
                                                {allocated ? allocated.student?.firstName || 'Assigned' : el.label || 'Seat'}
                                            </div>
                                        )}
                                    </div>
                                </div>
                            );
                        })}
                </div>
            </div>

            {/* Bottom 3D Quick Guidance Pill */}
            <div className="absolute bottom-4 left-1/2 -translate-x-1/2 z-20 px-3.5 py-1.5 rounded-full bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border border-slate-200 dark:border-slate-800 text-3xs font-semibold text-slate-500 dark:text-slate-400 shadow-lg pointer-events-none">
                🖱️ Left-Click + Drag to Orbit 360° • Mouse Wheel to Zoom in 3D • Click any chair to inspect student
            </div>
        </div>
    );
}
