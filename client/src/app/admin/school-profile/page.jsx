'use client';

import { useState, useEffect, useCallback } from 'react';
import { Building, Upload, Save, Image, Phone, Mail, MapPin, Globe, Languages, Plus, Trash2 } from 'lucide-react';
import toast from 'react-hot-toast';
import { schoolAPI, translationsAPI } from '@/lib/api';
import PageHeader from '@/components/PageHeader';
import { SUPPORTED_LANGUAGES } from '@/lib/i18n';
import {
    DEFAULT_LOCALE_SETTINGS,
    LOCALE_PRESETS,
    CURRENCY_CATALOG,
    TIMEZONE_OPTIONS,
    formatDateLocale,
    formatTimeLocale,
    formatCurrencyLocale
} from '@/lib/localeUtils';

export default function SchoolProfilePage() {
    const [loading, setLoading] = useState(true);
    const [saving, setSaving] = useState(false);
    const [profile, setProfile] = useState({
        name: '',
        nameHindi: '',
        nameRegional: '',
        address: '',
        state: '',
        district: '',
        pinCode: '',
        email: '',
        phone1: '',
        phone2: '',
        logoUrl: '',
        letterheadUrl: '',
        boardAffiliation: '',
        primaryLanguage: 'en',
        secondaryLanguages: ['hi'],
        academicYearStart: 4,
        localePrefs: { ...DEFAULT_LOCALE_SETTINGS }
    });
    const [termLang, setTermLang] = useState('en');
    const [termOverrides, setTermOverrides] = useState([]);
    const [newTermKey, setNewTermKey] = useState('');
    const [newTermText, setNewTermText] = useState('');
    const [savingTerm, setSavingTerm] = useState(false);

    const loadTerminology = useCallback(async (langCode) => {
        try {
            const res = await translationsAPI.getAll({ lang: langCode });
            if (res.data?.success) {
                setTermOverrides(res.data.data?.translations || []);
            }
        } catch {
            setTermOverrides([]);
        }
    }, []);

    useEffect(() => {
        loadProfile();
    }, []);

    useEffect(() => {
        loadTerminology(termLang);
    }, [termLang, loadTerminology]);

    const loadProfile = async () => {
        try {
            setLoading(true);
            const res = await schoolAPI.getProfile();
            if (res.data.success) {
                const d = res.data.data || {};
                setProfile({
                    name: d.name || '',
                    nameHindi: d.nameHindi || '',
                    nameRegional: d.nameRegional || '',
                    address: d.address || '',
                    state: d.state || '',
                    district: d.district || '',
                    pinCode: d.pinCode || '',
                    email: d.email || '',
                    phone1: d.phone1 || '',
                    phone2: d.phone2 || '',
                    logoUrl: d.logoUrl || '',
                    letterheadUrl: d.letterheadUrl || '',
                    boardAffiliation: d.boardAffiliation || '',
                    primaryLanguage: d.primaryLanguage || 'en',
                    secondaryLanguages: Array.isArray(d.secondaryLanguages) ? d.secondaryLanguages : [],
                    academicYearStart: d.academicYearStart || 4,
                    localePrefs: { ...DEFAULT_LOCALE_SETTINGS, ...(d.localePrefs || {}) }
                });
            }
        } catch (error) {
            console.error('Failed to load profile:', error);
            toast.error('Failed to load school profile');
        } finally {
            setLoading(false);
        }
    };

    const handleSave = async () => {
        try {
            setSaving(true);
            const res = await schoolAPI.updateProfile(profile);
            if (res.data.success) {
                try {
                    localStorage.setItem('school_branding', JSON.stringify({
                        name: profile.name,
                        nameHindi: profile.nameHindi,
                        nameRegional: profile.nameRegional,
                        primaryLanguage: profile.primaryLanguage,
                        logoUrl: profile.logoUrl
                    }));
                } catch (cacheErr) {
                    // ignore
                }
                toast.success('School profile saved successfully');
            }
        } catch (error) {
            console.error('Failed to save profile:', error);
            toast.error('Failed to save school profile');
        } finally {
            setSaving(false);
        }
    };

    const updateLocalePref = (patch) => {
        setProfile((prev) => ({
            ...prev,
            localePrefs: { ...(prev.localePrefs || DEFAULT_LOCALE_SETTINGS), ...patch }
        }));
    };

    const applySchoolPreset = (presetLocale) => {
        const preset = LOCALE_PRESETS.find(p => p.locale === presetLocale);
        if (!preset) {
            updateLocalePref({ locale: presetLocale });
            return;
        }
        updateLocalePref({
            locale: preset.locale,
            currency: preset.currency,
            timezone: preset.timezone,
            dateFormat: preset.dateFormat,
            timeFormat: preset.timeFormat,
            numberSystem: preset.numberSystem,
            paperSize: preset.paperSize,
            firstDayOfWeek: preset.firstDayOfWeek
        });
    };

    const toggleSecondaryLanguage = (code) => {
        setProfile((prev) => {
            const existing = Array.isArray(prev.secondaryLanguages) ? prev.secondaryLanguages : [];
            const next = existing.includes(code)
                ? existing.filter(c => c !== code)
                : [...existing, code];
            return { ...prev, secondaryLanguages: next };
        });
    };

    const handleAddTermOverride = async () => {
        if (!newTermKey.trim() || !newTermText.trim()) {
            toast.error('Both translation key and text are required');
            return;
        }
        try {
            setSavingTerm(true);
            await translationsAPI.upsert({
                key: newTermKey.trim(),
                language: termLang,
                translatedText: newTermText.trim(),
                context: 'school-custom'
            });
            setNewTermKey('');
            setNewTermText('');
            await loadTerminology(termLang);
            toast.success('Custom term saved');
        } catch (err) {
            toast.error(err?.response?.data?.message || 'Could not save translation override');
        } finally {
            setSavingTerm(false);
        }
    };

    const handleDeleteTermOverride = async (id) => {
        try {
            await translationsAPI.remove(id);
            await loadTerminology(termLang);
            toast.success('Removed override');
        } catch {
            toast.error('Failed to remove override');
        }
    };

    const handleLogoUpload = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;

        try {
            toast.loading('Uploading logo...', { id: 'logo-upload' });
            const res = await schoolAPI.uploadLogo(file);
            if (res.data.success) {
                const uploadedUrl = res.data.data.url;
                const updatedProfile = { ...profile, logoUrl: uploadedUrl };
                setProfile(updatedProfile);
                
                // Immediately persist the uploaded logo to the database
                await schoolAPI.updateProfile(updatedProfile);
                try {
                    localStorage.setItem('school_branding', JSON.stringify({
                        name: updatedProfile.name,
                        nameHindi: updatedProfile.nameHindi,
                        logoUrl: uploadedUrl
                    }));
                } catch (cacheErr) {
                    // ignore
                }
                toast.success('Logo uploaded and saved', { id: 'logo-upload' });
            }
        } catch (error) {
            console.error('Logo upload error:', error);
            toast.error('Failed to upload logo', { id: 'logo-upload' });
        }
    };

    const handleLetterheadUpload = async (e) => {
        const file = e.target.files?.[0];
        if (!file) return;

        try {
            toast.loading('Uploading letterhead...', { id: 'letterhead-upload' });
            const res = await schoolAPI.uploadLetterhead(file);
            if (res.data.success) {
                const uploadedUrl = res.data.data.url;
                const updatedProfile = { ...profile, letterheadUrl: uploadedUrl };
                setProfile(updatedProfile);
                await schoolAPI.updateProfile(updatedProfile);
                toast.success('Letterhead uploaded and saved', { id: 'letterhead-upload' });
            }
        } catch (error) {
            console.error('Letterhead upload error:', error);
            toast.error('Failed to upload letterhead', { id: 'letterhead-upload' });
        }
    };

    if (loading) {
        return (
            <div className="p-6 flex items-center justify-center min-h-[400px]">
                <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
            </div>
        );
    }

    return (
        <div className="p-6 max-w-4xl mx-auto">
            <PageHeader
                title="School Profile"
                subtitle="Manage your institution's details for letterheads and documents"
                icon={Building}
            />

            <div className="card mt-6">
                <div className="card-body space-y-6">
                    {/* Logo and Letterhead Upload */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        {/* Logo */}
                        <div className="p-4 border-2 border-dashed border-slate-300 rounded-lg text-center">
                            <h3 className="font-semibold mb-2 flex items-center justify-center gap-2">
                                <Image className="w-4 h-4" /> School Logo
                            </h3>
                            {profile.logoUrl ? (
                                <div className="mb-3">
                                    <img src={profile.logoUrl} alt="School Logo" className="max-h-24 mx-auto rounded" />
                                </div>
                            ) : (
                                <div className="mb-3 p-6 bg-slate-100 rounded">
                                    <Image className="w-12 h-12 mx-auto text-slate-400" />
                                </div>
                            )}
                            <label className="btn btn-secondary text-sm cursor-pointer">
                                <Upload className="w-4 h-4" /> Upload Logo
                                <input type="file" accept="image/*" className="hidden" onChange={handleLogoUpload} />
                            </label>
                            <div className="mt-3">
                                <input
                                    type="text"
                                    placeholder="Or paste Logo Image URL (https://...)"
                                    value={profile.logoUrl}
                                    onChange={(e) => setProfile({ ...profile, logoUrl: e.target.value })}
                                    className="input text-xs w-full text-center"
                                />
                            </div>
                        </div>

                        {/* Letterhead */}
                        <div className="p-4 border-2 border-dashed border-slate-300 rounded-lg text-center">
                            <h3 className="font-semibold mb-2 flex items-center justify-center gap-2">
                                <Image className="w-4 h-4" /> Letterhead Image
                            </h3>
                            {profile.letterheadUrl ? (
                                <div className="mb-3">
                                    <img src={profile.letterheadUrl} alt="Letterhead" className="max-h-24 mx-auto rounded" />
                                </div>
                            ) : (
                                <div className="mb-3 p-6 bg-slate-100 rounded">
                                    <Image className="w-12 h-12 mx-auto text-slate-400" />
                                </div>
                            )}
                            <label className="btn btn-secondary text-sm cursor-pointer">
                                <Upload className="w-4 h-4" /> Upload Letterhead
                                <input type="file" accept="image/*" className="hidden" onChange={handleLetterheadUpload} />
                            </label>
                            <div className="mt-3">
                                <input
                                    type="text"
                                    placeholder="Or paste Letterhead Image URL (https://...)"
                                    value={profile.letterheadUrl}
                                    onChange={(e) => setProfile({ ...profile, letterheadUrl: e.target.value })}
                                    className="input text-xs w-full text-center"
                                />
                            </div>
                        </div>
                    </div>

                    {/* School Name */}
                    <div className="space-y-4">
                        <h3 className="font-semibold border-b pb-2">School Information</h3>
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4">
                            <div>
                                <label className="label">School Name (English) *</label>
                                <input
                                    type="text"
                                    value={profile.name}
                                    onChange={(e) => setProfile({ ...profile, name: e.target.value })}
                                    className="input"
                                    placeholder="School Name"
                                />
                            </div>
                            <div>
                                <label className="label">School Name (Hindi)</label>
                                <input
                                    type="text"
                                    value={profile.nameHindi}
                                    onChange={(e) => setProfile({ ...profile, nameHindi: e.target.value })}
                                    className="input"
                                    placeholder="विद्यालय का नाम"
                                />
                            </div>
                            <div>
                                <label className="label">School Name (Regional Script)</label>
                                <input
                                    type="text"
                                    value={profile.nameRegional}
                                    onChange={(e) => setProfile({ ...profile, nameRegional: e.target.value })}
                                    className="input"
                                    placeholder="Regional language name"
                                />
                            </div>
                            <div>
                                <label className="label">Board Affiliation</label>
                                <input
                                    type="text"
                                    value={profile.boardAffiliation}
                                    onChange={(e) => setProfile({ ...profile, boardAffiliation: e.target.value })}
                                    className="input"
                                    placeholder="e.g., CBSE, ICSE, State Board"
                                />
                            </div>
                        </div>
                    </div>

                    {/* Institutional Languages & Regional Defaults */}
                    <div className="space-y-4">
                        <h3 className="font-semibold border-b pb-2 flex items-center gap-2">
                            <Globe className="w-4 h-4 text-indigo-500" /> Language & Regional Defaults
                        </h3>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <div>
                                <label className="label">Primary Language</label>
                                <select
                                    className="input"
                                    value={profile.primaryLanguage}
                                    onChange={(e) => setProfile({ ...profile, primaryLanguage: e.target.value })}
                                >
                                    {SUPPORTED_LANGUAGES.map((l) => (
                                        <option key={l.code} value={l.code}>
                                            {l.nativeName} ({l.name})
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="label">Regional Format Preset</label>
                                <select
                                    className="input"
                                    value={profile.localePrefs?.locale || 'en-IN'}
                                    onChange={(e) => applySchoolPreset(e.target.value)}
                                >
                                    {LOCALE_PRESETS.map((p) => (
                                        <option key={p.locale} value={p.locale}>
                                            {p.label}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="label">Academic Year Start Month</label>
                                <select
                                    className="input"
                                    value={profile.academicYearStart}
                                    onChange={(e) => setProfile({ ...profile, academicYearStart: Number(e.target.value) })}
                                >
                                    <option value={1}>January</option>
                                    <option value={4}>April (India CBSE/ICSE)</option>
                                    <option value={6}>June</option>
                                    <option value={9}>September</option>
                                </select>
                            </div>
                        </div>

                        <div>
                            <label className="label">Supported Secondary Languages</label>
                            <div className="flex flex-wrap gap-1.5">
                                {SUPPORTED_LANGUAGES.filter(l => l.code !== profile.primaryLanguage).map((l) => {
                                    const active = (profile.secondaryLanguages || []).includes(l.code);
                                    return (
                                        <button
                                            key={l.code}
                                            type="button"
                                            onClick={() => toggleSecondaryLanguage(l.code)}
                                            className={`px-2.5 py-1 rounded-full text-xs border transition ${
                                                active
                                                    ? 'bg-indigo-600 text-white border-indigo-600'
                                                    : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-indigo-400'
                                            }`}
                                        >
                                            {l.nativeName} ({l.code})
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-4 gap-4">
                            <div>
                                <label className="label text-xs">Default Currency</label>
                                <select
                                    className="input text-sm"
                                    value={profile.localePrefs?.currency || 'INR'}
                                    onChange={(e) => updateLocalePref({ currency: e.target.value })}
                                >
                                    {Object.values(CURRENCY_CATALOG).map((c) => (
                                        <option key={c.code} value={c.code}>
                                            {c.symbol} — {c.code}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="label text-xs">Institution Timezone</label>
                                <select
                                    className="input text-sm"
                                    value={profile.localePrefs?.timezone || 'Asia/Kolkata'}
                                    onChange={(e) => updateLocalePref({ timezone: e.target.value })}
                                >
                                    {TIMEZONE_OPTIONS.map((tz) => (
                                        <option key={tz.value} value={tz.value}>
                                            {tz.label}
                                        </option>
                                    ))}
                                </select>
                            </div>
                            <div>
                                <label className="label text-xs">Date Format</label>
                                <select
                                    className="input text-sm"
                                    value={profile.localePrefs?.dateFormat || 'DD/MM/YYYY'}
                                    onChange={(e) => updateLocalePref({ dateFormat: e.target.value })}
                                >
                                    <option value="DD/MM/YYYY">DD/MM/YYYY</option>
                                    <option value="MM/DD/YYYY">MM/DD/YYYY</option>
                                    <option value="YYYY-MM-DD">YYYY-MM-DD</option>
                                    <option value="DD MMM YYYY">DD MMM YYYY</option>
                                </select>
                            </div>
                            <div>
                                <label className="label text-xs">Paper Size & Time</label>
                                <div className="grid grid-cols-2 gap-2">
                                    <select
                                        className="input text-sm"
                                        value={profile.localePrefs?.paperSize || 'A4'}
                                        onChange={(e) => updateLocalePref({ paperSize: e.target.value })}
                                    >
                                        <option value="A4">A4</option>
                                        <option value="Letter">Letter</option>
                                    </select>
                                    <select
                                        className="input text-sm"
                                        value={profile.localePrefs?.timeFormat || '12h'}
                                        onChange={(e) => updateLocalePref({ timeFormat: e.target.value })}
                                    >
                                        <option value="12h">12h</option>
                                        <option value="24h">24h</option>
                                    </select>
                                </div>
                            </div>
                        </div>

                        <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-xs flex flex-wrap gap-6">
                            <span>Date preview: <strong>{formatDateLocale(new Date(), profile.localePrefs)}</strong></span>
                            <span>Time preview: <strong>{formatTimeLocale(new Date(), profile.localePrefs)}</strong></span>
                            <span>Fee format preview: <strong>{formatCurrencyLocale(45000, profile.localePrefs?.currency, profile.localePrefs)}</strong></span>
                        </div>
                    </div>

                    {/* Custom Terminology Overrides */}
                    <div className="space-y-3">
                        <div className="flex flex-wrap items-center justify-between gap-2 border-b pb-2">
                            <h3 className="font-semibold flex items-center gap-2">
                                <Languages className="w-4 h-4 text-emerald-500" /> Custom Institutional Terminology
                            </h3>
                            <select
                                className="input text-xs w-auto"
                                value={termLang}
                                onChange={(e) => setTermLang(e.target.value)}
                            >
                                {SUPPORTED_LANGUAGES.map((l) => (
                                    <option key={l.code} value={l.code}>
                                        {l.nativeName} ({l.code})
                                    </option>
                                ))}
                            </select>
                        </div>
                        <div className="flex flex-col sm:flex-row gap-2">
                            <input
                                type="text"
                                className="input text-sm flex-1"
                                placeholder="Translation key (e.g. nav.labs)"
                                value={newTermKey}
                                onChange={(e) => setNewTermKey(e.target.value)}
                            />
                            <input
                                type="text"
                                className="input text-sm flex-1"
                                placeholder="Institution label (e.g. Computer Centre)"
                                value={newTermText}
                                onChange={(e) => setNewTermText(e.target.value)}
                            />
                            <button
                                type="button"
                                onClick={handleAddTermOverride}
                                disabled={savingTerm}
                                className="btn btn-secondary text-sm shrink-0"
                            >
                                <Plus className="w-4 h-4" />
                                {savingTerm ? 'Saving...' : 'Add Override'}
                            </button>
                        </div>
                        {termOverrides.length > 0 && (
                            <div className="divide-y divide-slate-200 dark:divide-slate-700 border border-slate-200 dark:border-slate-700 rounded-xl overflow-hidden text-xs">
                                {termOverrides.map((item) => (
                                    <div key={item.id || `${item.key}-${item.language}`} className="flex items-center justify-between px-3 py-2 bg-white dark:bg-slate-900">
                                        <div className="min-w-0">
                                            <span className="font-mono text-indigo-600 dark:text-indigo-400">{item.key}</span>
                                            <span className="mx-2 text-slate-400">→</span>
                                            <span className="font-medium text-slate-800 dark:text-slate-100">{item.translatedText}</span>
                                        </div>
                                        <button
                                            type="button"
                                            onClick={() => handleDeleteTermOverride(item.id)}
                                            className="p-1 text-rose-500 hover:bg-rose-50 dark:hover:bg-rose-950 rounded"
                                            title="Remove override"
                                        >
                                            <Trash2 className="w-3.5 h-3.5" />
                                        </button>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Address */}
                    <div className="space-y-4">
                        <h3 className="font-semibold border-b pb-2 flex items-center gap-2">
                            <MapPin className="w-4 h-4" /> Address Details
                        </h3>
                        <div>
                            <label className="label">Full Address</label>
                            <textarea
                                value={profile.address}
                                onChange={(e) => setProfile({ ...profile, address: e.target.value })}
                                className="input min-h-[80px]"
                                placeholder="Complete address including building, street, area..."
                            />
                        </div>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <div>
                                <label className="label">District</label>
                                <input
                                    type="text"
                                    value={profile.district}
                                    onChange={(e) => setProfile({ ...profile, district: e.target.value })}
                                    className="input"
                                    placeholder="District"
                                />
                            </div>
                            <div>
                                <label className="label">State</label>
                                <input
                                    type="text"
                                    value={profile.state}
                                    onChange={(e) => setProfile({ ...profile, state: e.target.value })}
                                    className="input"
                                    placeholder="State"
                                />
                            </div>
                            <div>
                                <label className="label">PIN Code</label>
                                <input
                                    type="text"
                                    value={profile.pinCode}
                                    onChange={(e) => setProfile({ ...profile, pinCode: e.target.value })}
                                    className="input"
                                    placeholder="123456"
                                    maxLength={6}
                                />
                            </div>
                        </div>
                    </div>

                    {/* Contact Details */}
                    <div className="space-y-4">
                        <h3 className="font-semibold border-b pb-2 flex items-center gap-2">
                            <Phone className="w-4 h-4" /> Contact Details
                        </h3>
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                            <div>
                                <label className="label flex items-center gap-1">
                                    <Mail className="w-3 h-3" /> Email Address
                                </label>
                                <input
                                    type="email"
                                    value={profile.email}
                                    onChange={(e) => setProfile({ ...profile, email: e.target.value })}
                                    className="input"
                                    placeholder="school@example.com"
                                />
                            </div>
                            <div>
                                <label className="label flex items-center gap-1">
                                    <Phone className="w-3 h-3" /> Contact Number 1
                                </label>
                                <input
                                    type="tel"
                                    value={profile.phone1}
                                    onChange={(e) => setProfile({ ...profile, phone1: e.target.value })}
                                    className="input"
                                    placeholder="+91 XXXXX XXXXX"
                                />
                            </div>
                            <div>
                                <label className="label flex items-center gap-1">
                                    <Phone className="w-3 h-3" /> Contact Number 2
                                </label>
                                <input
                                    type="tel"
                                    value={profile.phone2}
                                    onChange={(e) => setProfile({ ...profile, phone2: e.target.value })}
                                    className="input"
                                    placeholder="+91 XXXXX XXXXX"
                                />
                            </div>
                        </div>
                    </div>

                    {/* Save Button */}
                    <div className="pt-4 border-t flex justify-end">
                        <button onClick={handleSave} disabled={saving} className="btn btn-primary">
                            {saving ? (
                                <>
                                    <div className="animate-spin rounded-full h-4 w-4 border-b-2 border-white"></div>
                                    Saving...
                                </>
                            ) : (
                                <>
                                    <Save className="w-4 h-4" /> Save Profile
                                </>
                            )}
                        </button>
                    </div>
                </div>
            </div>
        </div>
    );
}
