'use client';

import React, { useState, useEffect, useId } from 'react';
import {
    Monitor, Laptop, Server, Wifi, Projector, Tv,
    Table as TableIcon, Armchair, Box, HelpCircle
} from 'lucide-react';

/**
 * Maps model number or item type strings to standardized image asset paths.
 */
export function getModelAssetPath(item) {
    if (!item) return null;
    if (item.imageUrl) return item.imageUrl;

    const model = (item.modelNo || item.model || '').toLowerCase();
    const type = (item.itemType || item.type || '').toLowerCase();
    const brand = (item.brand || '').toLowerCase();

    // Model specific matches
    if (model.includes('prodesk') || model.includes('optiplex') || (brand.includes('hp') && type === 'pc')) {
        return '/lab-assets/models/hp-prodesk-400.png';
    }
    if (model.includes('thinkpad') || model.includes('latitude') || type === 'laptop') {
        return '/lab-assets/models/thinkpad-e14.png';
    }
    if (model.includes('catalyst') || model.includes('2960') || (brand.includes('cisco') && type === 'switch')) {
        return '/lab-assets/models/cisco-catalyst-2960.png';
    }
    if (model.includes('ccr2004') || brand.includes('mikrotik') || type === 'router') {
        return '/lab-assets/models/mikrotik-ccr2004.png';
    }
    if (model.includes('eb-e01') || model.includes('mx560') || type === 'projector' || type.includes('project')) {
        return '/lab-assets/models/epson-eb-e01.png';
    }
    if (model.includes('maxhub') || model.includes('ifp7550') || type === 'interactive_panel' || type.includes('panel') || type.includes('board')) {
        return '/lab-assets/models/maxhub-v6-75.png';
    }

    // Generic type matches
    if (type === 'pc') return '/lab-assets/models/hp-prodesk-400.png';
    if (type === 'switch') return '/lab-assets/models/cisco-catalyst-2960.png';

    return null;
}

/**
 * 1. HIGH-FIDELITY VECTOR ILLUSTRATIONS (Tier 2 Fallback)
 */

export function VectorPC({ className = "w-full h-full", itemNumber, label }) {
    const uid = useId().replace(/:/g, '_');
    const screenGradId = `pcScreenGrad_${uid}`;
    const bezelGradId = `pcBezelGrad_${uid}`;
    const shadowId = `pcDropShadow_${uid}`;

    return (
        <svg viewBox="0 0 100 80" className={className} fill="none" xmlns="http://www.w3.org/2000/svg">
            <defs>
                <linearGradient id={screenGradId} x1="0%" y1="0%" x2="100%" y2="100%">
                    <stop offset="0%" stopColor="#1e293b" />
                    <stop offset="60%" stopColor="#0f172a" />
                    <stop offset="100%" stopColor="#0284c7" />
                </linearGradient>
                <linearGradient id={bezelGradId} x1="0%" y1="0%" x2="0%" y2="100%">
                    <stop offset="0%" stopColor="#334155" />
                    <stop offset="100%" stopColor="#0f172a" />
                </linearGradient>
                <filter id={shadowId} x="-10%" y="-10%" width="120%" height="130%">
                    <feDropShadow dx="0" dy="2" stdDeviation="1.5" floodColor="#000" floodOpacity="0.25" />
                </filter>
            </defs>

            {/* Monitor Base & Stand */}
            <ellipse cx="44" cy="52" rx="10" ry="3" fill="#475569" />
            <rect x="42" y="44" width="4" height="8" rx="1" fill="#64748b" />

            {/* Monitor Bezel */}
            <rect x="14" y="10" width="60" height="36" rx="2.5" fill={`url(#${bezelGradId})`} stroke="#1e293b" strokeWidth="1" filter={`url(#${shadowId})`} />
            {/* Monitor Display Screen */}
            <rect x="16" y="12" width="56" height="32" rx="1" fill={`url(#${screenGradId})`} />
            {/* Screen Wallpaper Accent */}
            <path d="M16 32 Q32 20 44 26 T72 36 L72 44 L16 44 Z" fill="rgba(56, 189, 248, 0.25)" />
            <circle cx="21" cy="17" r="1.5" fill="#38bdf8" opacity="0.8" />

            {/* Micro Desktop Tower (HP ProDesk Slim) */}
            <rect x="78" y="12" width="12" height="42" rx="1.5" fill="#1e293b" stroke="#334155" strokeWidth="0.8" filter={`url(#${shadowId})`} />
            {/* Power LED & DVD Slot */}
            <circle cx="84" cy="16" r="0.8" fill="#10b981" />
            <line x1="80" y1="20" x2="88" y2="20" stroke="#475569" strokeWidth="0.8" />
            <rect x="82" y="24" width="4" height="1.5" rx="0.3" fill="#0ea5e9" />
            <rect x="82" y="27" width="4" height="1.5" rx="0.3" fill="#0ea5e9" />

            {/* Slim Keyboard */}
            <rect x="22" y="56" width="44" height="13" rx="1.5" fill="#1e293b" stroke="#334155" strokeWidth="0.8" filter={`url(#${shadowId})`} />
            {/* Key rows hint */}
            <line x1="25" y1="60" x2="63" y2="60" stroke="#475569" strokeWidth="0.6" strokeDasharray="1.5 1" />
            <line x1="25" y1="63" x2="63" y2="63" stroke="#475569" strokeWidth="0.6" strokeDasharray="1.5 1" />
            <line x1="28" y1="66" x2="60" y2="66" stroke="#475569" strokeWidth="0.6" strokeDasharray="4 2" />

            {/* Optical Mouse */}
            <rect x="71" y="58" width="6" height="9" rx="3" fill="#1e293b" stroke="#334155" strokeWidth="0.6" filter={`url(#${shadowId})`} />
            <line x1="74" y1="58" x2="74" y2="62" stroke="#64748b" strokeWidth="0.6" />
        </svg>
    );
}

export function VectorLaptop({ className = "w-full h-full" }) {
    return (
        <svg viewBox="0 0 100 80" className={className} fill="none" xmlns="http://www.w3.org/2000/svg">
            {/* Open Laptop Display */}
            <rect x="20" y="10" width="60" height="38" rx="2" fill="#0f172a" stroke="#334155" strokeWidth="1.2" />
            <rect x="23" y="13" width="54" height="32" rx="1" fill="#1e293b" />
            <path d="M23 35 Q40 25 50 28 T77 38 L77 45 L23 45 Z" fill="rgba(99, 102, 241, 0.2)" />
            <circle cx="50" cy="11.5" r="0.75" fill="#64748b" /> {/* Webcam */}

            {/* Keyboard Deck / Base (Isometric perspective) */}
            <polygon points="12,58 88,58 80,48 20,48" fill="#1e293b" stroke="#334155" strokeWidth="1" />
            {/* ThinkPad TrackPoint red dot */}
            <circle cx="50" cy="52" r="1.2" fill="#ef4444" />
            {/* Trackpad */}
            <rect x="42" y="54" width="16" height="3.5" rx="0.5" fill="#0f172a" stroke="#475569" strokeWidth="0.4" />
        </svg>
    );
}

export function VectorSwitch({ className = "w-full h-full" }) {
    return (
        <svg viewBox="0 0 140 40" className={className} fill="none" xmlns="http://www.w3.org/2000/svg">
            <rect x="4" y="4" width="132" height="32" rx="2" fill="#1e293b" stroke="#0ea5e9" strokeWidth="1.2" />
            {/* Cisco Teal Accent Line */}
            <rect x="6" y="6" width="128" height="2" fill="#06b6d4" />
            {/* Left Status LEDs */}
            <circle cx="12" cy="16" r="1.2" fill="#10b981" />
            <circle cx="12" cy="22" r="1.2" fill="#10b981" />
            <circle cx="12" cy="28" r="1.2" fill="#38bdf8" />
            <text x="16" y="24" fill="#94a3b8" fontSize="4" fontFamily="monospace" fontWeight="bold">CISCO</text>

            {/* 24 RJ45 Ports in 2 Rows */}
            {Array.from({ length: 12 }).map((_, i) => (
                <g key={i}>
                    {/* Top Row Port */}
                    <rect x={36 + i * 6.5} y="13" width="5" height="4.5" rx="0.5" fill="#0f172a" stroke="#475569" strokeWidth="0.5" />
                    <circle cx={38.5 + i * 6.5} cy="11.5" r="0.6" fill={i % 3 === 0 ? '#10b981' : '#22c55e'} />
                    {/* Bottom Row Port */}
                    <rect x={36 + i * 6.5} y="20" width="5" height="4.5" rx="0.5" fill="#0f172a" stroke="#475569" strokeWidth="0.5" />
                    <circle cx={38.5 + i * 6.5} cy="26" r="0.6" fill={i % 2 === 0 ? '#10b981' : '#38bdf8'} />
                </g>
            ))}

            {/* Dual SFP+ Uplinks */}
            <rect x="118" y="14" width="7" height="11" rx="0.8" fill="#0f172a" stroke="#f59e0b" strokeWidth="0.7" />
            <rect x="127" y="14" width="7" height="11" rx="0.8" fill="#0f172a" stroke="#f59e0b" strokeWidth="0.7" />
        </svg>
    );
}

export function VectorRouter({ className = "w-full h-full" }) {
    return (
        <svg viewBox="0 0 120 40" className={className} fill="none" xmlns="http://www.w3.org/2000/svg">
            <rect x="4" y="4" width="112" height="32" rx="2" fill="#f8fafc" stroke="#3b82f6" strokeWidth="1.2" />
            {/* MikroTik Blue Strip */}
            <rect x="6" y="6" width="108" height="2.5" fill="#2563eb" />
            <text x="10" y="22" fill="#1e3a8a" fontSize="5" fontFamily="sans-serif" fontWeight="900">MikroTik</text>

            {/* LCD Screen */}
            <rect x="40" y="12" width="22" height="16" rx="1" fill="#0f172a" stroke="#64748b" strokeWidth="0.6" />
            <text x="43" y="18" fill="#38bdf8" fontSize="2.8" fontFamily="monospace">CCR2004</text>
            <text x="43" y="24" fill="#10b981" fontSize="2.5" fontFamily="monospace">UP: 10G</text>

            {/* Ethernet & SFP+ Ports */}
            {Array.from({ length: 6 }).map((_, i) => (
                <rect key={i} x={68 + i * 6.2} y="16" width="4.8" height="8" rx="0.5" fill="#0f172a" stroke="#64748b" strokeWidth="0.5" />
            ))}
            <rect x="106" y="15" width="6" height="10" rx="0.6" fill="#0f172a" stroke="#f97316" strokeWidth="0.7" />
        </svg>
    );
}

export function VectorProjector({ className = "w-full h-full" }) {
    return (
        <svg viewBox="0 0 80 80" className={className} fill="none" xmlns="http://www.w3.org/2000/svg">
            {/* Projection Light Cone (Semi-transparent) */}
            <polygon points="40,24 15,2 65,2" fill="rgba(250, 204, 21, 0.18)" />

            {/* Projector Body */}
            <rect x="16" y="24" width="48" height="34" rx="4" fill="#ffffff" stroke="#94a3b8" strokeWidth="1.5" />
            {/* Lens Ring & Glass */}
            <circle cx="40" cy="24" r="7" fill="#0f172a" stroke="#64748b" strokeWidth="1" />
            <circle cx="40" cy="24" r="5" fill="#38bdf8" opacity="0.8" />
            <circle cx="40" cy="24" r="2.5" fill="#ffffff" opacity="0.6" />

            {/* Cooling Grille */}
            <line x1="22" y1="36" x2="32" y2="36" stroke="#cbd5e1" strokeWidth="1" />
            <line x1="22" y1="40" x2="32" y2="40" stroke="#cbd5e1" strokeWidth="1" />
            <line x1="22" y1="44" x2="32" y2="44" stroke="#cbd5e1" strokeWidth="1" />

            {/* Status LEDs & Brand */}
            <circle cx="56" cy="36" r="1.2" fill="#10b981" /> {/* Power */}
            <circle cx="56" cy="40" r="1.2" fill="#f59e0b" /> {/* Lamp */}
            <text x="34" y="52" fill="#475569" fontSize="3.5" fontFamily="sans-serif" fontWeight="bold">EPSON</text>
        </svg>
    );
}

export function VectorInteractivePanel({ className = "w-full h-full" }) {
    return (
        <svg viewBox="0 0 120 70" className={className} fill="none" xmlns="http://www.w3.org/2000/svg">
            {/* Panel Ultra-slim Dark Frame */}
            <rect x="2" y="2" width="116" height="64" rx="3" fill="#090d16" stroke="#334155" strokeWidth="1.5" />
            {/* 75" Touchscreen Display (Whiteboard Active) */}
            <rect x="5" y="5" width="110" height="54" rx="1.5" fill="#0f172a" />
            {/* Whiteboard Content Lines / Interactive Elements */}
            <path d="M12 25 Q30 15 50 28 T90 20" stroke="#38bdf8" strokeWidth="1.5" fill="none" strokeLinecap="round" />
            <rect x="12" y="36" width="24" height="15" rx="1" fill="rgba(56, 189, 248, 0.15)" stroke="#38bdf8" strokeWidth="0.8" />
            <rect x="42" y="36" width="24" height="15" rx="1" fill="rgba(16, 185, 129, 0.15)" stroke="#10b981" strokeWidth="0.8" />
            <circle cx="85" cy="44" r="6" fill="rgba(244, 63, 94, 0.2)" stroke="#f43f5e" strokeWidth="0.8" />

            {/* Bottom Pen Tray with 2 Styluses */}
            <rect x="35" y="60" width="50" height="3" rx="1" fill="#1e293b" />
            <line x1="40" y1="61.5" x2="55" y2="61.5" stroke="#38bdf8" strokeWidth="1.2" strokeLinecap="round" />
            <line x1="65" y1="61.5" x2="80" y2="61.5" stroke="#ef4444" strokeWidth="1.2" strokeLinecap="round" />
            {/* Brand Logo */}
            <text x="8" y="63" fill="#64748b" fontSize="3" fontFamily="sans-serif" fontWeight="bold">MAXHUB 75"</text>
        </svg>
    );
}

export function VectorTable({ className = "w-full h-full" }) {
    return (
        <svg viewBox="0 0 100 60" className={className} fill="none" xmlns="http://www.w3.org/2000/svg">
            {/* Table Surface with Wood/Slate Finish */}
            <rect x="2" y="2" width="96" height="56" rx="3" fill="#f1f5f9" stroke="#94a3b8" strokeWidth="1.5" />
            <rect x="5" y="5" width="90" height="50" rx="1.5" fill="#f8fafc" stroke="#e2e8f0" strokeWidth="0.8" />
            {/* Cable Pass-Through Grommets */}
            <circle cx="15" cy="12" r="3" fill="#cbd5e1" stroke="#94a3b8" strokeWidth="0.8" />
            <circle cx="85" cy="12" r="3" fill="#cbd5e1" stroke="#94a3b8" strokeWidth="0.8" />
            {/* Subtle Surface Chamfer Line */}
            <line x1="5" y1="18" x2="95" y2="18" stroke="#e2e8f0" strokeWidth="0.8" />
        </svg>
    );
}

export function VectorChair({ className = "w-full h-full" }) {
    return (
        <svg viewBox="0 0 60 60" className={className} fill="none" xmlns="http://www.w3.org/2000/svg">
            {/* 5-Star Swivel Base Shadow */}
            <circle cx="30" cy="30" r="18" fill="rgba(0,0,0,0.06)" />
            {/* Ergonomic Contoured Seat Cushion */}
            <rect x="15" y="20" width="30" height="26" rx="6" fill="#1e293b" stroke="#334155" strokeWidth="1.2" />
            <rect x="18" y="23" width="24" height="20" rx="4" fill="#334155" />
            {/* Curved Breathable Mesh Backrest */}
            <path d="M12 16 Q30 11 48 16" stroke="#0ea5e9" strokeWidth="4" strokeLinecap="round" />
            {/* Armrests */}
            <rect x="10" y="26" width="3.5" height="14" rx="1.5" fill="#0f172a" />
            <rect x="46.5" y="26" width="3.5" height="14" rx="1.5" fill="#0f172a" />
        </svg>
    );
}

export function VectorAlmirah({ className = "w-full h-full" }) {
    return (
        <svg viewBox="0 0 70 90" className={className} fill="none" xmlns="http://www.w3.org/2000/svg">
            {/* Steel Cabinet Outer Frame */}
            <rect x="2" y="2" width="66" height="86" rx="2.5" fill="#334155" stroke="#1e293b" strokeWidth="1.5" />
            {/* Double Doors */}
            <rect x="5" y="5" width="29" height="80" rx="1" fill="#475569" stroke="#334155" strokeWidth="0.8" />
            <rect x="36" y="5" width="29" height="80" rx="1" fill="#475569" stroke="#334155" strokeWidth="0.8" />
            {/* Chrome Handles & Lock */}
            <rect x="30" y="40" width="3" height="10" rx="1" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="0.5" />
            <rect x="37" y="40" width="3" height="10" rx="1" fill="#e2e8f0" stroke="#94a3b8" strokeWidth="0.5" />
            <circle cx="35" cy="36" r="1.5" fill="#f59e0b" /> {/* Lock Cylinder */}
            {/* Top Ventilation Louvers */}
            <line x1="10" y1="12" x2="28" y2="12" stroke="#334155" strokeWidth="0.8" />
            <line x1="42" y1="12" x2="60" y2="12" stroke="#334155" strokeWidth="0.8" />
        </svg>
    );
}

export function VectorTablet({ className = "w-full h-full" }) {
    return (
        <svg viewBox="0 0 60 80" className={className} fill="none" xmlns="http://www.w3.org/2000/svg">
            <rect x="8" y="6" width="44" height="68" rx="5" fill="#1e293b" stroke="#475569" strokeWidth="1.5" />
            <rect x="11" y="11" width="38" height="56" rx="2" fill="#0f172a" />
            <path d="M11 45 Q24 34 33 38 T49 48 L49 67 L11 67 Z" fill="rgba(56, 189, 248, 0.25)" />
            <circle cx="30" cy="70.5" r="1.5" fill="#64748b" />
        </svg>
    );
}

export function VectorPrinter({ className = "w-full h-full" }) {
    return (
        <svg viewBox="0 0 90 70" className={className} fill="none" xmlns="http://www.w3.org/2000/svg">
            <rect x="24" y="6" width="42" height="16" rx="1.5" fill="#f8fafc" stroke="#94a3b8" strokeWidth="1.2" />
            <rect x="10" y="18" width="70" height="32" rx="4" fill="#334155" stroke="#1e293b" strokeWidth="1.5" />
            <rect x="18" y="23" width="54" height="8" rx="1.5" fill="#1e293b" />
            <circle cx="64" cy="27" r="1.8" fill="#10b981" />
            <rect x="22" y="42" width="46" height="20" rx="1.5" fill="#f1f5f9" stroke="#64748b" strokeWidth="1.2" />
            <line x1="28" y1="48" x2="62" y2="48" stroke="#94a3b8" strokeWidth="1" />
            <line x1="28" y1="53" x2="54" y2="53" stroke="#94a3b8" strokeWidth="1" />
        </svg>
    );
}

export function VectorSpeaker({ className = "w-full h-full" }) {
    return (
        <svg viewBox="0 0 60 70" className={className} fill="none" xmlns="http://www.w3.org/2000/svg">
            <rect x="12" y="6" width="36" height="58" rx="5" fill="#1e293b" stroke="#334155" strokeWidth="1.5" />
            <circle cx="30" cy="21" r="6" fill="#0f172a" stroke="#64748b" strokeWidth="1.2" />
            <circle cx="30" cy="44" r="12" fill="#0f172a" stroke="#64748b" strokeWidth="1.5" />
            <circle cx="30" cy="44" r="5" fill="#334155" />
        </svg>
    );
}

export function VectorLabEquipment({ className = "w-full h-full" }) {
    return (
        <svg viewBox="0 0 80 70" className={className} fill="none" xmlns="http://www.w3.org/2000/svg">
            <rect x="6" y="12" width="68" height="46" rx="4" fill="#1e293b" stroke="#475569" strokeWidth="1.5" />
            <rect x="12" y="18" width="36" height="26" rx="2" fill="#064e3b" stroke="#10b981" strokeWidth="1" />
            <path d="M14 31 Q20 20 26 31 T38 31 T46 31" stroke="#34d399" strokeWidth="1.5" fill="none" />
            <circle cx="60" cy="24" r="4" fill="#475569" stroke="#94a3b8" strokeWidth="1" />
            <circle cx="60" cy="36" r="4" fill="#475569" stroke="#94a3b8" strokeWidth="1" />
            <circle cx="20" cy="51" r="2.2" fill="#f59e0b" />
            <circle cx="30" cy="51" r="2.2" fill="#38bdf8" />
        </svg>
    );
}

/**
 * 2. MASTER HARDWARE COMPONENT WITH 3-TIER FALLBACK HIERARCHY
 * - Tier 1: AI Model Image (if exists)
 * - Tier 2: Model-Specific Vector Illustration
 * - Tier 3: Clean Generic Icon
 */
export default function HardwareAssetRenderer({
    item,
    className = "w-full h-full",
    blendMode = 'light',
    showLabel = false
}) {
    const [imgFailed, setImgFailed] = useState(false);
    const imagePath = getModelAssetPath(item);

    useEffect(() => {
        setImgFailed(false);
    }, [imagePath]);

    const type = (item?.itemType || item?.type || '').toLowerCase();
    const model = (item?.modelNo || item?.model || '').toLowerCase();

    // If image path exists and hasn't failed to load: render realistic image
    // mix-blend-multiply dissolves white studio photo backdrops seamlessly onto light canvas/desks
    if (imagePath && !imgFailed) {
        return (
            <div className={`relative flex items-center justify-center ${
                blendMode === 'dark' ? 'bg-white/95 rounded p-0.5' : ''
            } ${className}`}>
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                    src={imagePath}
                    alt={item?.itemNumber || model || type}
                    className={`max-w-full max-h-full object-contain drop-shadow-sm select-none pointer-events-none ${
                        blendMode === 'light' ? 'mix-blend-multiply' : ''
                    }`}
                    onError={() => setImgFailed(true)}
                    loading="lazy"
                />
            </div>
        );
    }

    // Tier 2 Fallback: Vector Rendering
    if (type === 'pc' || type === 'computer') {
        return <VectorPC className={className} itemNumber={item?.itemNumber} />;
    }
    if (type === 'laptop') {
        return <VectorLaptop className={className} />;
    }
    if (type === 'tablet') {
        return <VectorTablet className={className} />;
    }
    if (type === 'printer') {
        return <VectorPrinter className={className} />;
    }
    if (type === 'speaker') {
        return <VectorSpeaker className={className} />;
    }
    if (type === 'lab_equipment') {
        return <VectorLabEquipment className={className} />;
    }
    if (type === 'switch') {
        return <VectorSwitch className={className} />;
    }
    if (type === 'router') {
        return <VectorRouter className={className} />;
    }
    if (type === 'projector') {
        return <VectorProjector className={className} />;
    }
    if (type === 'interactive_panel' || type === 'panel' || type === 'smart_board') {
        return <VectorInteractivePanel className={className} />;
    }
    if (type === 'table' || type === 'desk') {
        return <VectorTable className={className} />;
    }
    if (type === 'chair') {
        return <VectorChair className={className} />;
    }
    if (type === 'almirah' || type === 'furniture') {
        return <VectorAlmirah className={className} />;
    }

    // Tier 3 Safety Net: Generic Icons
    return (
        <div className={`flex items-center justify-center p-2 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 ${className}`}>
            <Box className="w-5 h-5" />
        </div>
    );
}
