export function lerp(a, b, t) {
    return a + (b - a) * t;
}

export function applyEasing(t, mode) {
    t = Math.max(0, Math.min(1, t));
    if (mode === "Ease In-Out") {
        return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    }
    if (mode === "Ping-Pong") {
        const pp = t <= 0.5 ? t * 2 : 2 - t * 2;
        return pp < 0.5 ? 2 * pp * pp : 1 - Math.pow(-2 * pp + 2, 2) / 2;
    }
    return t;
}

function hexToRgb(hex) {
    const clean = hex.replace("#", "");
    if (clean.length === 3) {
        return [
            parseInt(clean[0] + clean[0], 16),
            parseInt(clean[1] + clean[1], 16),
            parseInt(clean[2] + clean[2], 16)
        ];
    }
    if (clean.length === 6) {
        return [
            parseInt(clean.slice(0, 2), 16),
            parseInt(clean.slice(2, 4), 16),
            parseInt(clean.slice(4, 6), 16)
        ];
    }
    return null;
}

export function interpVal(s1, s2, t) {
    const a = String(s1).trim();
    const b = String(s2).trim();
    if (a.startsWith("#") && b.startsWith("#")) {
        const c1 = hexToRgb(a), c2 = hexToRgb(b);
        if (c1 && c2) {
            const r = Math.round(lerp(c1[0], c2[0], t)).toString(16).padStart(2, "0");
            const g = Math.round(lerp(c1[1], c2[1], t)).toString(16).padStart(2, "0");
            const bl = Math.round(lerp(c1[2], c2[2], t)).toString(16).padStart(2, "0");
            return `#${r}${g}${bl}`;
        }
    }
    const v1 = parseFloat(a), v2 = parseFloat(b);
    if (!Number.isNaN(v1) && !Number.isNaN(v2) && /^[+-]?(\d+\.?\d*|\.\d+)$/.test(a) && /^[+-]?(\d+\.?\d*|\.\d+)$/.test(b)) {
        return lerp(v1, v2, t).toFixed(2).replace(/\.00$/, "");
    }
    return t < 0.5 ? a : b;
}

export function getMaxEndFrame(keyframes, fallback = 120) {
    let maxF = 0;
    for (const kf of keyframes) {
        maxF = Math.max(maxF, Number(kf.f1) || 0);
    }
    return maxF > 0 ? maxF : fallback;
}

function evalMathExpr(expr) {
    // Allow only numbers, +, -, *, /, %, (, ), and whitespace
    if (!/^[0-9+\-*/%.()\s]+$/.test(expr)) return null;
    try {
        const val = Function(`"use strict"; return (${expr});`)();
        if (typeof val === "number" && Number.isFinite(val)) {
            return Number(val.toFixed(3)).toString();
        }
    } catch { }
    return null;
}


export function evalSvgFrame(rawTemplate, keyframes, frame) {
    const vars = { frame: String(frame) };
    const lockedActive = {};

    for (const kf of keyframes) {
        const varName = (kf.var || "").trim();
        if (!varName) continue;
        const f0 = Number(kf.f0) || 0;
        const f1 = Number(kf.f1) || 0;
        const rawT = f1 > f0 ? (frame - f0) / (f1 - f0) : frame >= f0 ? 1.0 : 0.0;
        const t = applyEasing(rawT, kf.easing || "Linear");
        const val = interpVal(kf.start, kf.end, t);
        const isActive = frame >= f0 && frame <= f1;

        if (isActive) {
            vars[varName] = val;
            lockedActive[varName] = true;
        } else if (!lockedActive[varName] && (!(varName in vars) || frame > f1)) {
            vars[varName] = val;
        }
    }
    return rawTemplate.replace(/\{\{([^}]+)\}\}/g, (match, inner) => {
        const trimmed = inner.trim();
        // 1. Direct variable lookup (e.g. {{ang}} or hex colors like {{#ff0000}})
        if (trimmed in vars) return vars[trimmed];

        // 2. Substitute variables inside math expression (e.g. {{1024 - ang}})
        let expr = trimmed;
        for (const [k, v] of Object.entries(vars)) {
            expr = expr.replace(new RegExp(`\\b${k}\\b`, "g"), `(${v})`);
        }
        const computed = evalMathExpr(expr);
        return computed !== null ? computed : match;
    });
}

export function parseViewBox(xml) {
    const m = xml.match(/viewBox\s*=\s*["']\s*([0-9eE.+-]+)[,\s]+([0-9eE.+-]+)[,\s]+([0-9eE.+-]+)[,\s]+([0-9eE.+-]+)\s*["']/);
    if (m) {
        const w = Math.round(parseFloat(m[3]));
        const h = Math.round(parseFloat(m[4]));
        if (w > 0 && h > 0) return { w, h };
    }
    return { w: 1920, h: 1080 };
}
