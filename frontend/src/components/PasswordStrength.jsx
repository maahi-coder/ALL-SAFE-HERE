import { useState, useMemo, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Lock, Eye, EyeOff, Shield, ShieldCheck, ShieldAlert, Check, X, RefreshCw, Copy, Zap, Clock, Cpu, Timer, AlertTriangle, Server } from 'lucide-react';

const COMMON_WORDS = [
    'password', '123456', 'qwerty', 'letmein', 'admin', 'welcome', 'monkey',
    'dragon', 'master', 'abc123', 'iloveyou', 'sunshine', 'princess', 'shadow',
    'football', 'superman', 'batman', 'login', 'passw0rd', 'mustang', 'trustno1',
    'baseball', 'michael', 'access', 'hello', 'charlie', 'donald', '123456789',
    'password1', '1234567890', 'qwerty123', 'million', 'ashley', 'jesus', 'ninja',
];

const COMMON_PATTERNS = [
    /^[a-z]+$/i,         // all letters
    /^[0-9]+$/,          // all numbers
    /^[a-z]+[0-9]+$/i,   // letters then numbers
    /^[0-9]+[a-z]+$/i,   // numbers then letters
    /^(.)\1+$/,          // all same char
    /^(012|123|234|345|456|567|678|789|890)+$/, // sequential numbers
    /^(abc|bcd|cde|def|efg|fgh|ghi|hij|ijk|jkl|klm|lmn|mno|nop|opq|pqr|qrs|rst|stu|tuv|uvw|vwx|wxy|xyz)+$/i, // sequential letters
];

// ─ Proper entropy calculation
function calculateEntropy(pwd) {
    if (!pwd) return 0;
    let charsetSize = 0;
    if (/[a-z]/.test(pwd)) charsetSize += 26;
    if (/[A-Z]/.test(pwd)) charsetSize += 26;
    if (/\d/.test(pwd)) charsetSize += 10;
    if (/[^A-Za-z0-9]/.test(pwd)) charsetSize += 33;
    if (charsetSize === 0) charsetSize = 26;
    return Math.log2(charsetSize) * pwd.length;
}

// ─ Exact crack time calculation
// Assumptions:
// - Online throttled attack: 100 guesses/second
// - Online unthrottled: 10,000 guesses/second  
// - Offline slow hash (bcrypt): 10,000 guesses/second
// - Offline fast hash (MD5): 10 billion guesses/second
// - Massive GPU cluster: 100 billion guesses/second

const ATTACK_SCENARIOS = [
    { name: 'Online (Throttled)', guessesPerSec: 100, icon: Server, desc: 'Rate-limited web login (100/sec)' },
    { name: 'Online (Fast)', guessesPerSec: 1e4, icon: Cpu, desc: 'Unthrottled web API (10K/sec)' },
    { name: 'Offline (bcrypt)', guessesPerSec: 1e4, icon: Lock, desc: 'Bcrypt/scrypt hashing (10K/sec)' },
    { name: 'Offline (MD5/SHA)', guessesPerSec: 1e10, icon: Zap, desc: 'Fast hash cracking (10B/sec)' },
    { name: 'GPU Cluster', guessesPerSec: 1e11, icon: AlertTriangle, desc: 'Massive GPU farm (100B/sec)' },
];

function formatExactTime(seconds) {
    if (!isFinite(seconds) || seconds <= 0) return { text: 'Instantly', parts: [], color: '#ff2e5b' };

    const YEAR = 365.25 * 24 * 3600;
    const MONTH = 30.44 * 24 * 3600;
    const DAY = 24 * 3600;
    const HOUR = 3600;
    const MINUTE = 60;

    // For extremely large times
    if (seconds > 1e18 * YEAR) return { text: '∞ (Heat death of universe)', parts: [{ val: '∞', unit: 'years' }], color: '#00ff88' };
    if (seconds > 1e15 * YEAR) return { text: `${(seconds / YEAR / 1e15).toFixed(1)} quadrillion years`, parts: [{ val: `${(seconds / YEAR / 1e15).toFixed(1)}`, unit: 'quadrillion years' }], color: '#00ff88' };
    if (seconds > 1e12 * YEAR) return { text: `${(seconds / YEAR / 1e12).toFixed(1)} trillion years`, parts: [{ val: `${(seconds / YEAR / 1e12).toFixed(1)}`, unit: 'trillion years' }], color: '#00ff88' };
    if (seconds > 1e9 * YEAR) return { text: `${(seconds / YEAR / 1e9).toFixed(1)} billion years`, parts: [{ val: `${(seconds / YEAR / 1e9).toFixed(1)}`, unit: 'billion years' }], color: '#00ff88' };
    if (seconds > 1e6 * YEAR) return { text: `${(seconds / YEAR / 1e6).toFixed(1)} million years`, parts: [{ val: `${(seconds / YEAR / 1e6).toFixed(1)}`, unit: 'million years' }], color: '#00ff88' };

    const parts = [];
    let remaining = seconds;

    const years = Math.floor(remaining / YEAR);
    if (years > 0) { parts.push({ val: years.toLocaleString(), unit: years === 1 ? 'year' : 'years' }); remaining -= years * YEAR; }

    const months = Math.floor(remaining / MONTH);
    if (months > 0 && parts.length < 3) { parts.push({ val: months, unit: months === 1 ? 'month' : 'months' }); remaining -= months * MONTH; }

    const days = Math.floor(remaining / DAY);
    if (days > 0 && parts.length < 3) { parts.push({ val: days, unit: days === 1 ? 'day' : 'days' }); remaining -= days * DAY; }

    const hours = Math.floor(remaining / HOUR);
    if (hours > 0 && parts.length < 3) { parts.push({ val: hours, unit: hours === 1 ? 'hour' : 'hours' }); remaining -= hours * HOUR; }

    const minutes = Math.floor(remaining / MINUTE);
    if (minutes > 0 && parts.length < 3) { parts.push({ val: minutes, unit: minutes === 1 ? 'minute' : 'minutes' }); remaining -= minutes * MINUTE; }

    const secs = Math.floor(remaining);
    if (secs > 0 && parts.length < 3 && parts.length === 0) { parts.push({ val: secs, unit: secs === 1 ? 'second' : 'seconds' }); }

    if (parts.length === 0) return { text: 'Instantly', parts: [], color: '#ff2e5b' };

    const text = parts.map(p => `${p.val} ${p.unit}`).join(', ');

    // Color based on time
    let color;
    if (seconds < 1) color = '#ff2e5b';
    else if (seconds < 3600) color = '#ff5500';
    else if (seconds < 86400) color = '#f97316';
    else if (seconds < 86400 * 30) color = '#facc15';
    else if (seconds < 86400 * 365) color = '#22d3ee';
    else if (seconds < 86400 * 365 * 100) color = '#00f5ff';
    else color = '#00ff88';

    return { text, parts, color };
}

function calculateCrackSeconds(entropy, guessesPerSec) {
    // Total combinations = 2^entropy
    // Average time = combinations / 2 / guessesPerSec (average case is half the keyspace)
    const combinations = Math.pow(2, entropy);
    return combinations / 2 / guessesPerSec;
}

function analyzePassword(pwd) {
    if (!pwd) return null;

    const checks = {
        length: { pass: pwd.length >= 12, label: 'At least 12 characters', weight: 1 },
        uppercase: { pass: /[A-Z]/.test(pwd), label: 'Uppercase letter (A–Z)', weight: 1 },
        lowercase: { pass: /[a-z]/.test(pwd), label: 'Lowercase letter (a–z)', weight: 1 },
        numbers: { pass: /\d/.test(pwd), label: 'Contains numbers (0–9)', weight: 1 },
        special: { pass: /[^A-Za-z0-9]/.test(pwd), label: 'Special character (!@#$...)', weight: 1 },
        noCommon: { pass: !COMMON_WORDS.some(w => pwd.toLowerCase().includes(w)), label: 'Not a common word/phrase', weight: 2 },
        longEnough: { pass: pwd.length >= 16, label: 'At least 16 characters (excellent)', weight: 1 },
        noRepeats: { pass: !/(.)(\1{2,})/.test(pwd), label: 'No repeated characters (aaa)', weight: 1 },
        noSequential: { pass: !COMMON_PATTERNS.some(p => p.test(pwd)), label: 'No sequential/predictable patterns', weight: 1 },
        diversity: { pass: new Set(pwd).size >= pwd.length * 0.6, label: 'Good character diversity (>60%)', weight: 1 },
    };

    const passCount = Object.values(checks).filter(c => c.pass).length;
    const total = Object.keys(checks).length;
    const entropy = calculateEntropy(pwd);

    // Calculate crack times for each scenario
    const crackTimes = ATTACK_SCENARIOS.map(scenario => {
        const seconds = calculateCrackSeconds(entropy, scenario.guessesPerSec);
        const formatted = formatExactTime(seconds);
        return {
            ...scenario,
            seconds,
            formatted,
        };
    });

    // Primary crack time: Offline fast hash (most realistic modern attack)
    const primaryCrack = crackTimes[3]; // MD5/SHA scenario

    const pct = Math.round((passCount / total) * 100);
    const strength =
        passCount <= 2 ? { label: 'VERY WEAK', color: '#ff2e5b', lvl: 1 } :
            passCount <= 4 ? { label: 'WEAK', color: '#f97316', lvl: 2 } :
                passCount <= 6 ? { label: 'FAIR', color: '#facc15', lvl: 3 } :
                    passCount <= 8 ? { label: 'STRONG', color: '#00f5ff', lvl: 4 } :
                        { label: 'VERY STRONG', color: '#00ff88', lvl: 5 };

    return { checks, passCount, total, entropy, crackTimes, primaryCrack, strength, pct };
}

// Secure password generator
function generateStrongPassword(length = 20) {
    const upper = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ';
    const lower = 'abcdefghijklmnopqrstuvwxyz';
    const digits = '0123456789';
    const special = '!@#$%^&*()-_=+[]{}|;:,.<>?';
    const all = upper + lower + digits + special;
    const arr = new Uint8Array(length);
    crypto.getRandomValues(arr);
    let pwd = '';
    const classes = [upper, lower, digits, special];
    classes.forEach(cls => {
        const idx = arr[pwd.length] % cls.length;
        pwd += cls[idx];
    });
    for (let i = classes.length; i < length; i++) {
        pwd += all[arr[i] % all.length];
    }
    return pwd.split('').sort(() => Math.random() - 0.5).join('');
}

const StrengthBar = ({ pct, color }) => (
    <div style={{ display: 'flex', gap: 4, marginTop: 12 }}>
        {[20, 40, 60, 80, 100].map(threshold => (
            <motion.div
                key={threshold}
                style={{
                    flex: 1, height: 6, borderRadius: 3,
                    background: pct >= threshold ? color : 'rgba(255,255,255,0.07)',
                    boxShadow: pct >= threshold ? `0 0 8px ${color}60` : 'none',
                }}
                animate={{ background: pct >= threshold ? color : 'rgba(255,255,255,0.07)' }}
                transition={{ duration: 0.4 }}
            />
        ))}
    </div>
);

// Animated crack time display
const CrackTimeDisplay = ({ crackTime }) => {
    if (!crackTime) return null;
    const { formatted } = crackTime;

    return (
        <motion.div
            initial={{ opacity: 0, scale: 0.9 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.5, type: 'spring' }}
            style={{
                textAlign: 'center', padding: '24px 20px',
                background: `linear-gradient(135deg, ${formatted.color}08, ${formatted.color}03)`,
                border: `1px solid ${formatted.color}25`,
                borderRadius: 'var(--r-lg)',
                position: 'relative',
                overflow: 'hidden',
            }}
        >
            {/* Animated glow */}
            <motion.div
                animate={{ opacity: [0.3, 0.6, 0.3] }}
                transition={{ duration: 3, repeat: Infinity }}
                style={{
                    position: 'absolute', inset: 0,
                    background: `radial-gradient(circle at center, ${formatted.color}10, transparent 70%)`,
                    pointerEvents: 'none',
                }}
            />
            <div style={{ position: 'relative', zIndex: 1 }}>
                <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', gap: 8, marginBottom: 12 }}>
                    <Clock size={14} color={formatted.color} />
                    <span style={{ fontSize: 10, fontWeight: 800, color: formatted.color, letterSpacing: '.2em' }}>
                        ESTIMATED CRACK TIME
                    </span>
                </div>
                {formatted.parts.length > 0 ? (
                    <div style={{ display: 'flex', justifyContent: 'center', gap: 16, flexWrap: 'wrap' }}>
                        {formatted.parts.map((p, i) => (
                            <motion.div
                                key={i}
                                initial={{ opacity: 0, y: 10 }}
                                animate={{ opacity: 1, y: 0 }}
                                transition={{ delay: i * 0.15 }}
                                style={{ textAlign: 'center' }}
                            >
                                <div className="mono" style={{
                                    fontSize: 32, fontWeight: 900, color: formatted.color,
                                    lineHeight: 1, textShadow: `0 0 20px ${formatted.color}40`,
                                }}>
                                    {p.val}
                                </div>
                                <div style={{
                                    fontSize: 10, fontWeight: 700, color: 'var(--text-3)',
                                    letterSpacing: '.1em', marginTop: 6, textTransform: 'uppercase',
                                }}>
                                    {p.unit}
                                </div>
                            </motion.div>
                        ))}
                    </div>
                ) : (
                    <div className="mono" style={{
                        fontSize: 32, fontWeight: 900, color: formatted.color,
                        textShadow: `0 0 20px ${formatted.color}40`,
                    }}>
                        {formatted.text}
                    </div>
                )}
                <div className="mono" style={{ fontSize: 10, color: 'var(--text-3)', marginTop: 12 }}>
                    vs offline MD5/SHA attack (10 billion guesses/sec)
                </div>
            </div>
        </motion.div>
    );
};

export default function PasswordStrength() {
    const [pwd, setPwd] = useState('');
    const [show, setShow] = useState(false);
    const [copied, setCopied] = useState(false);
    const [showScenarios, setShowScenarios] = useState(false);
    const result = useMemo(() => analyzePassword(pwd), [pwd]);

    const handleGenerate = useCallback(() => {
        const newPwd = generateStrongPassword(20);
        setPwd(newPwd);
        setShow(true);
    }, []);

    const handleCopy = useCallback(async () => {
        if (!pwd) return;
        try {
            await navigator.clipboard.writeText(pwd);
            setCopied(true);
            setTimeout(() => setCopied(false), 2000);
        } catch { }
    }, [pwd]);

    const ShieldIcon = result
        ? (result.strength.lvl >= 4 ? ShieldCheck : result.strength.lvl >= 3 ? Shield : ShieldAlert)
        : Shield;

    return (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 20 }}>
            {/* Header */}
            <div style={{ textAlign: 'center' }}>
                <div className="section-eyebrow" style={{ display: 'inline-flex', marginBottom: 12 }}>
                    <Lock size={12} /> Password Analyzer
                </div>
                <h2 className="syne" style={{ fontSize: 28, fontWeight: 800 }}>
                    Password <span className="glow-text">Strength</span> Checker
                </h2>
                <p style={{ color: 'var(--text-2)', fontSize: 13, marginTop: 6 }}>
                    100% local analysis — nothing ever leaves your browser. See exact crack times.
                </p>
            </div>

            {/* Input Card */}
            <div className="glass" style={{ padding: 24 }}>
                {/* Input row */}
                <div style={{
                    display: 'flex', alignItems: 'center', gap: 10,
                    background: 'rgba(0,0,0,0.3)', border: '1px solid var(--border)',
                    borderRadius: 'var(--r-md)', padding: '12px 16px',
                    transition: 'border-color .3s',
                }}>
                    <Lock size={16} color="var(--cyan)" style={{ flexShrink: 0 }} />
                    <input
                        type={show ? 'text' : 'password'}
                        value={pwd}
                        onChange={e => setPwd(e.target.value)}
                        placeholder="Type or generate a password..."
                        style={{
                            flex: 1, background: 'none', border: 'none', outline: 'none',
                            color: 'var(--text-1)', fontSize: 16,
                            fontFamily: 'JetBrains Mono, monospace',
                            letterSpacing: show ? 'normal' : pwd ? '0.15em' : 'normal',
                        }}
                    />
                    <button
                        onClick={handleCopy}
                        title="Copy password"
                        style={{ background: 'none', border: 'none', color: copied ? 'var(--green)' : 'var(--text-3)', cursor: 'pointer', padding: 4 }}
                    >
                        {copied ? <Check size={15} /> : <Copy size={15} />}
                    </button>
                    <button
                        onClick={() => setShow(p => !p)}
                        title={show ? 'Hide password' : 'Show password'}
                        style={{ background: 'none', border: 'none', color: 'var(--text-3)', cursor: 'pointer', padding: 4 }}
                    >
                        {show ? <EyeOff size={16} /> : <Eye size={16} />}
                    </button>
                </div>

                {/* Action buttons */}
                <div style={{ display: 'flex', gap: 10, marginTop: 14 }}>
                    <motion.button
                        onClick={handleGenerate}
                        whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}
                        className="btn-primary"
                        style={{ flex: 1, padding: '11px 16px', fontSize: 12, justifyContent: 'center' }}
                    >
                        <RefreshCw size={13} /> Generate Strong Password
                    </motion.button>
                    {pwd && (
                        <motion.button
                            onClick={() => setPwd('')}
                            whileHover={{ scale: 1.03 }} whileTap={{ scale: 0.97 }}
                            className="btn-ghost"
                            style={{ padding: '11px 16px', fontSize: 12 }}
                        >
                            <X size={13} /> Clear
                        </motion.button>
                    )}
                </div>

                {/* Strength bar + label */}
                <AnimatePresence>
                    {result && (
                        <motion.div
                            initial={{ opacity: 0, height: 0 }}
                            animate={{ opacity: 1, height: 'auto' }}
                            exit={{ opacity: 0, height: 0 }}
                            style={{ marginTop: 16, overflow: 'hidden' }}
                        >
                            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 4 }}>
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                    <ShieldIcon size={14} color={result.strength.color} />
                                    <span style={{ fontSize: 12, fontWeight: 800, color: result.strength.color, letterSpacing: '.1em' }}>
                                        {result.strength.label}
                                    </span>
                                </div>
                                <span className="mono" style={{ fontSize: 11, color: 'var(--text-3)' }}>
                                    {result.passCount}/{result.total} criteria
                                </span>
                            </div>
                            <StrengthBar pct={result.pct} color={result.strength.color} />
                        </motion.div>
                    )}
                </AnimatePresence>
            </div>

            {/* Crack Time Display - PROMINENT */}
            <AnimatePresence>
                {result && (
                    <motion.div
                        initial={{ opacity: 0, y: 16 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -8 }}
                    >
                        <CrackTimeDisplay crackTime={result.primaryCrack} />
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Analysis Results */}
            <AnimatePresence>
                {result && (
                    <motion.div
                        initial={{ opacity: 0, y: 16 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -8 }}
                        style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 16 }}
                    >
                        {/* Metrics panel */}
                        <div className="glass" style={{ padding: 22 }}>
                            <div style={{ fontSize: 10, fontWeight: 800, color: 'var(--text-3)', letterSpacing: '.15em', marginBottom: 18 }}>
                                ANALYSIS METRICS
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
                                <MetricRow label="Entropy" value={`${result.entropy.toFixed(1)} bits`} color="var(--cyan)" />
                                <MetricRow label="Crack Time" value={result.primaryCrack.formatted.text} color={result.primaryCrack.formatted.color} />
                                <MetricRow label="Length" value={`${pwd.length} chars`} color="var(--text-1)" />
                                <MetricRow label="Unique Chars" value={`${new Set(pwd).size} / ${pwd.length}`} color="var(--text-1)" />
                                <MetricRow label="Strength" value={result.strength.label} color={result.strength.color} />
                            </div>

                            {/* Entropy bar */}
                            <div style={{ marginTop: 18 }}>
                                <div style={{ display: 'flex', justifyContent: 'space-between', fontSize: 10, color: 'var(--text-3)', marginBottom: 6 }}>
                                    <span>ENTROPY</span>
                                    <span>{result.entropy.toFixed(1)} / 128 bits</span>
                                </div>
                                <div style={{ height: 4, background: 'rgba(255,255,255,.06)', borderRadius: 2, overflow: 'hidden' }}>
                                    <motion.div
                                        animate={{ width: `${Math.min(100, (result.entropy / 128) * 100)}%` }}
                                        transition={{ duration: 0.6, ease: 'easeOut' }}
                                        style={{
                                            height: '100%', borderRadius: 2,
                                            background: `linear-gradient(90deg, var(--red), ${result.strength.color})`,
                                            boxShadow: `0 0 8px ${result.strength.color}60`
                                        }}
                                    />
                                </div>
                            </div>
                        </div>

                        {/* Criteria checklist */}
                        <div className="glass" style={{ padding: 22 }}>
                            <div style={{ fontSize: 10, fontWeight: 800, color: 'var(--text-3)', letterSpacing: '.15em', marginBottom: 18 }}>
                                SECURITY CRITERIA
                            </div>
                            <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                                {Object.entries(result.checks).map(([key, check]) => (
                                    <motion.div
                                        key={key}
                                        initial={{ opacity: 0, x: -10 }}
                                        animate={{ opacity: 1, x: 0 }}
                                        style={{ display: 'flex', alignItems: 'center', gap: 9 }}
                                    >
                                        <div style={{
                                            width: 18, height: 18, borderRadius: '50%', flexShrink: 0,
                                            background: check.pass ? 'rgba(0,255,136,0.12)' : 'rgba(255,46,91,0.1)',
                                            border: `1px solid ${check.pass ? 'rgba(0,255,136,0.25)' : 'rgba(255,46,91,0.2)'}`,
                                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                                        }}>
                                            {check.pass
                                                ? <Check size={10} color="var(--green)" />
                                                : <X size={10} color="var(--red)" />
                                            }
                                        </div>
                                        <span style={{
                                            fontSize: 11,
                                            color: check.pass ? 'var(--text-2)' : 'var(--text-3)',
                                        }}>
                                            {check.label}
                                        </span>
                                    </motion.div>
                                ))}
                            </div>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Attack Scenario Comparison */}
            <AnimatePresence>
                {result && (
                    <motion.div
                        initial={{ opacity: 0, y: 16 }}
                        animate={{ opacity: 1, y: 0 }}
                        exit={{ opacity: 0, y: -8 }}
                    >
                        <div className="glass" style={{ padding: 22, overflow: 'hidden' }}>
                            <div
                                onClick={() => setShowScenarios(p => !p)}
                                style={{
                                    display: 'flex', justifyContent: 'space-between', alignItems: 'center',
                                    cursor: 'pointer', marginBottom: showScenarios ? 16 : 0,
                                }}
                            >
                                <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                                    <Timer size={14} color="var(--violet)" />
                                    <span style={{ fontSize: 10, fontWeight: 800, color: 'var(--text-3)', letterSpacing: '.15em' }}>
                                        ATTACK SCENARIO COMPARISON
                                    </span>
                                </div>
                                <motion.span
                                    animate={{ rotate: showScenarios ? 180 : 0 }}
                                    style={{ fontSize: 12, color: 'var(--text-3)' }}
                                >
                                    ▼
                                </motion.span>
                            </div>

                            <AnimatePresence>
                                {showScenarios && (
                                    <motion.div
                                        initial={{ opacity: 0, height: 0 }}
                                        animate={{ opacity: 1, height: 'auto' }}
                                        exit={{ opacity: 0, height: 0 }}
                                        style={{ overflow: 'hidden' }}
                                    >
                                        <div style={{ display: 'flex', flexDirection: 'column', gap: 10 }}>
                                            {result.crackTimes.map((ct, i) => {
                                                const Icon = ct.icon;
                                                return (
                                                    <motion.div
                                                        key={ct.name}
                                                        initial={{ opacity: 0, x: -20 }}
                                                        animate={{ opacity: 1, x: 0 }}
                                                        transition={{ delay: i * 0.08 }}
                                                        style={{
                                                            display: 'flex', alignItems: 'center', gap: 12,
                                                            padding: '12px 14px', borderRadius: 'var(--r-md)',
                                                            background: `${ct.formatted.color}06`,
                                                            border: `1px solid ${ct.formatted.color}15`,
                                                        }}
                                                    >
                                                        <div style={{
                                                            width: 32, height: 32, borderRadius: 8,
                                                            background: `${ct.formatted.color}12`,
                                                            display: 'flex', alignItems: 'center', justifyContent: 'center',
                                                            flexShrink: 0,
                                                        }}>
                                                            <Icon size={14} color={ct.formatted.color} />
                                                        </div>
                                                        <div style={{ flex: 1, minWidth: 0 }}>
                                                            <div style={{ fontSize: 12, fontWeight: 700, color: 'var(--text-1)', marginBottom: 2 }}>
                                                                {ct.name}
                                                            </div>
                                                            <div style={{ fontSize: 10, color: 'var(--text-3)' }}>
                                                                {ct.desc}
                                                            </div>
                                                        </div>
                                                        <div className="mono" style={{
                                                            fontSize: 12, fontWeight: 700, color: ct.formatted.color,
                                                            textAlign: 'right', flexShrink: 0,
                                                            textShadow: `0 0 12px ${ct.formatted.color}30`,
                                                        }}>
                                                            {ct.formatted.text}
                                                        </div>
                                                    </motion.div>
                                                );
                                            })}
                                        </div>
                                        <div style={{
                                            marginTop: 12, padding: '8px 12px', borderRadius: 'var(--r-sm)',
                                            background: 'rgba(255,255,255,0.02)',
                                            fontSize: 10, color: 'var(--text-3)', lineHeight: 1.5,
                                        }}>
                                            💡 Crack times assume brute-force attack on the full keyspace. Dictionary and pattern-based attacks may be significantly faster for weak passwords.
                                        </div>
                                    </motion.div>
                                )}
                            </AnimatePresence>
                        </div>
                    </motion.div>
                )}
            </AnimatePresence>

            {/* Tips */}
            {result && result.strength.lvl < 4 && (
                <motion.div
                    initial={{ opacity: 0 }}
                    animate={{ opacity: 1 }}
                    style={{
                        padding: '14px 18px', borderRadius: 'var(--r-md)',
                        background: 'linear-gradient(135deg, rgba(124,58,237,.08), rgba(0,245,255,.04))',
                        border: '1px solid rgba(124,58,237,.2)',
                        display: 'flex', gap: 12, alignItems: 'flex-start'
                    }}
                >
                    <Zap size={14} color="var(--violet)" style={{ flexShrink: 0, marginTop: 1 }} />
                    <div style={{ fontSize: 12, color: 'var(--text-2)', lineHeight: 1.6 }}>
                        <strong style={{ color: 'var(--violet)' }}>Security Tip: </strong>
                        {result.strength.lvl <= 2
                            ? 'Your password could be cracked almost instantly. Use the generator above for a cryptographically secure password, or combine 4+ unrelated words with numbers and symbols.'
                            : 'Add more length, special characters, or use the generator to create a truly strong password. Aim for 16+ characters with mixed types.'
                        }
                    </div>
                </motion.div>
            )}
        </div>
    );
}

function MetricRow({ label, value, color }) {
    return (
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
            <span style={{ fontSize: 12, color: 'var(--text-2)' }}>{label}</span>
            <span className="mono" style={{ fontSize: 12, color, fontWeight: 700, maxWidth: '60%', textAlign: 'right', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{value}</span>
        </div>
    );
}
